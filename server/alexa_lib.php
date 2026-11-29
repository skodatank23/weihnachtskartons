<?php
// Alexa-Skill „Inventar“: Einkaufsliste per Sprache.
// Wird von api.php eingebunden (nginx leitet https://inventar.miami17.de/alexa auf api.php?r=/alexa).
// Jede Anfrage wird nach Amazons Vorgaben geprüft: Zertifikat, Unterschrift (SHA-256), Zeitstempel und Skill-ID.
//   „Alexa, sag Inventar, setz Milch und zwei Packungen Eier auf die Liste“
//   „Alexa, frag Inventar, was auf der Liste steht“
//   „Alexa, sag Inventar, nimm Brot von der Liste“

function alexaSay(string $text, bool $end = true, ?string $reprompt = null): void {
  $r = ['version' => '1.0', 'response' => ['outputSpeech' => ['type' => 'PlainText', 'text' => $text], 'shouldEndSession' => $end]];
  if (!$end && $reprompt) $r['response']['reprompt'] = ['outputSpeech' => ['type' => 'PlainText', 'text' => $reprompt]];
  header('Content-Type: application/json; charset=utf-8');
  echo json_encode($r, JSON_UNESCAPED_UNICODE);
  exit;
}
function alexaReject(string $why): void {
  global $DATA;
  @file_put_contents($DATA . '/alexa.log', date('Y-m-d H:i:s') . " abgelehnt: $why\n", FILE_APPEND);
  http_response_code(400); exit;
}

// ---------- Prüfung nach https://developer.amazon.com/docs/custom-skills/host-a-custom-skill-as-a-web-service.html ----------
function alexaVerify(string $raw): array {
  global $CFG, $DATA;
  $certUrl = $_SERVER['HTTP_SIGNATURECERTCHAINURL'] ?? '';
  $sig = $_SERVER['HTTP_SIGNATURE_256'] ?? '';
  $u = parse_url($certUrl);
  if (!$u || strtolower($u['scheme'] ?? '') !== 'https' || strtolower($u['host'] ?? '') !== 's3.amazonaws.com'
      || (isset($u['port']) && (int)$u['port'] !== 443) || !str_starts_with(preg_replace('#/+#', '/', $u['path'] ?? ''), '/echo.api/')
      || str_contains($u['path'] ?? '', '..')) alexaReject('Zertifikat-URL');
  // Zertifikatskette holen (zwischengespeichert)
  $cache = $DATA . '/alexa_cert_' . hash('sha256', $certUrl) . '.pem';
  if (!is_file($cache) || filemtime($cache) < time() - 86400) {
    $ch = curl_init($certUrl);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 5, CURLOPT_FOLLOWLOCATION => false]);
    $pem = curl_exec($ch); curl_close($ch);
    if (!is_string($pem) || !str_contains($pem, 'BEGIN CERTIFICATE')) alexaReject('Zertifikat nicht ladbar');
    file_put_contents($cache, $pem);
  }
  $pem = file_get_contents($cache);
  preg_match_all('/-----BEGIN CERTIFICATE-----.+?-----END CERTIFICATE-----/s', $pem, $m);
  if (!$m[0]) alexaReject('Zertifikat leer');
  $leaf = openssl_x509_read($m[0][0]); $info = $leaf ? openssl_x509_parse($leaf) : null;
  if (!$info || $info['validFrom_time_t'] > time() || $info['validTo_time_t'] < time()) alexaReject('Zertifikat abgelaufen');
  if (!str_contains($info['extensions']['subjectAltName'] ?? '', 'DNS:echo-api.amazon.com')) alexaReject('Zertifikat-Name');
  $chain = tempnam(sys_get_temp_dir(), 'alx'); file_put_contents($chain, implode("\n", array_slice($m[0], 1)));
  $ok = openssl_x509_checkpurpose($leaf, X509_PURPOSE_ANY, ['/etc/ssl/certs/ca-certificates.crt'], $chain);
  @unlink($chain);
  if ($ok !== true) alexaReject('Zertifikatskette');
  if ($sig === '' || openssl_verify($raw, base64_decode($sig), openssl_pkey_get_public($leaf), OPENSSL_ALGO_SHA256) !== 1) alexaReject('Unterschrift');
  $req = json_decode($raw, true);
  if (!is_array($req)) alexaReject('kein JSON');
  $ts = strtotime($req['request']['timestamp'] ?? '');
  if (!$ts || abs(time() - $ts) > 150) alexaReject('Zeitstempel');
  $app = $req['context']['System']['application']['applicationId'] ?? ($req['session']['application']['applicationId'] ?? '');
  if (empty($CFG['alexa_skill_id'])) { alexaReject("Skill-ID noch nicht eingetragen (Anfrage kam von $app)"); }
  if (!hash_equals((string)$CFG['alexa_skill_id'], (string)$app)) alexaReject("fremder Skill $app");
  return $req;
}

// ---------- Katalog (aus katalog.js) für saubere Namen und Kategorien ----------
function alexaCatalog(): array {
  static $c = null; if ($c) return $c;
  $js = (string)@file_get_contents(__DIR__ . '/katalog.js');
  $kat = preg_match('/const SHOP_KATALOG = (\{.*?\});\n/s', $js, $m) ? json_decode($m[1], true) : [];
  $ali = preg_match('/const SHOP_ALIASE = (\{.*?\});\n/s', $js, $m) ? json_decode($m[1], true) : [];
  $byKey = []; $catOf = [];
  foreach ($kat as $cat => $names) foreach ($names as $n) { $byKey[alexaKey($n)] = $n; $catOf[$n] = $cat; }
  foreach ($ali as $a => $target) if (!isset($byKey[alexaKey($a)])) $byKey[alexaKey($a)] = $a;
  foreach ($ali as $a => $target) $catOf[$a] = $catOf[$target] ?? '';
  return $c = ['byKey' => $byKey, 'catOf' => $catOf];
}
function alexaKey(string $s): string {
  $s = mb_strtolower($s); $s = strtr($s, ['ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'ß' => 'ss']);
  return preg_replace('/[^a-z0-9]/', '', $s);
}

// „milch und zwei packungen eier sowie brot“ -> [[Milch,1],[Eier,2],[Brot,1]]
function alexaParse(string $text): array {
  $num = ['ein' => 1, 'eine' => 1, 'einen' => 1, 'eins' => 1, 'zwei' => 2, 'drei' => 3, 'vier' => 4, 'fünf' => 5, 'sechs' => 6, 'sieben' => 7, 'acht' => 8,
    'neun' => 9, 'zehn' => 10, 'elf' => 11, 'zwölf' => 12, 'zwanzig' => 20, 'dreißig' => 30];
  $units = '(?:packung(?:en)?|pack(?:ungen)?|flasche(?:n)?|dose(?:n)?|stück|beutel|tüte(?:n)?|kiste(?:n)?|kasten|kästen|glas|gläser|becher|liter|rolle(?:n)?|mal|x)';
  $cat = alexaCatalog(); $out = [];
  foreach (preg_split('/\s*(?:,|\bund\b|\bsowie\b|\bplus\b|\bauch\b)\s*/iu', mb_strtolower(trim($text))) as $part) {
    $part = trim(preg_replace('/^(?:noch|bitte|etwas|ein bisschen|neue[ns]?|frische[ns]?)\s+/u', '', trim($part)));
    $part = trim(preg_replace('/\s+(?:bitte|noch)$/u', '', $part));
    if ($part === '') continue;
    $qty = 1;
    if (preg_match('/^(\d+|' . implode('|', array_keys($num)) . ')\s+(?:' . $units . '\s+)?(.+)$/u', $part, $m)) {
      $qty = ctype_digit($m[1]) ? (int)$m[1] : $num[$m[1]]; $part = $m[2];
    }
    $part = trim($part); if ($part === '') continue;
    $known = $cat['byKey'][alexaKey($part)] ?? null;
    $name = $known ?? mb_convert_case($part, MB_CASE_TITLE);
    $out[] = ['name' => mb_substr($name, 0, 80), 'qty' => max(1, min(99, $qty)), 'cat' => $cat['catOf'][$name] ?? ''];
  }
  return $out;
}
function alexaJoin(array $names): string {
  if (count($names) <= 1) return implode('', $names);
  return implode(', ', array_slice($names, 0, -1)) . ' und ' . end($names);
}

// ---------- Anfrage beantworten ----------
function alexaHandle(string $raw, bool $verify = true): void {
  global $EMAIL, $DATA;
  $req = $verify ? alexaVerify($raw) : json_decode($raw, true);
  $EMAIL = 'alexa';                                         // Absender auf der Liste und in Push-Nachrichten
  $type = $req['request']['type'] ?? '';
  $intent = $req['request']['intent']['name'] ?? '';
  $slot = trim((string)($req['request']['intent']['slots']['artikel']['value'] ?? ''));
  @file_put_contents($DATA . '/alexa.log', date('Y-m-d H:i:s') . " $type $intent $slot\n", FILE_APPEND);

  if ($type === 'LaunchRequest') alexaSay('Was soll auf die Einkaufsliste?', false, 'Sag zum Beispiel: Milch und Brot.');
  if ($type === 'SessionEndedRequest') alexaSay('', true);
  if ($type !== 'IntentRequest') alexaSay('Das habe ich nicht verstanden.');

  if ($intent === 'AddItemsIntent') {
    $items = alexaParse($slot);
    if (!$items) alexaSay('Was soll auf die Liste?', false, 'Sag zum Beispiel: Milch und Brot.');
    $added = []; $said = [];
    db(function (&$d, &$ch) use ($items, &$added, &$said) {
      foreach ($items as $x) {
        $before = count($d['shopping'] ?? []);
        shopAdd($d, $x['name'], '', '', $x['cat']);
        $i = null; foreach ($d['shopping'] as $k => $s) if (mb_strtolower($s['name']) === mb_strtolower($x['name'])) { $i = $k; break; }
        if ($i !== null && $x['qty'] > 1) $d['shopping'][$i]['qty'] = $x['qty'];
        if (count($d['shopping']) > $before) $added[] = $x['name'];
        $said[] = ($x['qty'] > 1 ? $x['qty'] . ' mal ' : '') . $x['name'];
      }
      $ch = true;
    });
    if ($added) { try { notifyShop($added); } catch (Throwable $e) { error_log('Alexa Push: ' . $e->getMessage()); } }
    alexaSay(alexaJoin($said) . (count($said) > 1 ? ' stehen' : ' steht') . ' auf der Einkaufsliste.');
  }
  if ($intent === 'RemoveItemIntent') {
    $items = alexaParse($slot); $gone = [];
    db(function (&$d, &$ch) use ($items, &$gone) {
      foreach ($items as $x) foreach ($d['shopping'] ?? [] as $k => $s)
        if (alexaKey($s['name']) === alexaKey($x['name'])) { array_splice($d['shopping'], $k, 1); $gone[] = $s['name']; $ch = true; break; }
    });
    alexaSay($gone ? alexaJoin($gone) . ' ist von der Liste genommen.' : 'Das steht nicht auf der Liste.');
  }
  if ($intent === 'ListIntent') {
    $list = dbRead()['shopping'] ?? [];
    if (!$list) alexaSay('Die Einkaufsliste ist leer.');
    usort($list, fn($a, $b) => strcoll($a['name'], $b['name']));
    $names = array_map(fn($s) => (($s['qty'] ?? 1) > 1 ? $s['qty'] . ' mal ' : '') . $s['name'], $list);
    $n = count($names);
    alexaSay(($n === 1 ? 'Auf der Liste steht: ' : "Auf der Liste stehen $n Sachen: ") . alexaJoin(array_slice($names, 0, 25)) . ($n > 25 ? ' und noch ' . ($n - 25) . ' weitere.' : '.'));
  }
  if ($intent === 'AMAZON.HelpIntent') alexaSay('Sag zum Beispiel: setz Milch und Brot auf die Liste. Oder: was steht auf der Liste?', false, 'Was soll auf die Liste?');
  if (in_array($intent, ['AMAZON.StopIntent', 'AMAZON.CancelIntent', 'AMAZON.NoIntent'], true)) alexaSay('Bis später.');
  alexaSay('Das habe ich nicht verstanden. Sag zum Beispiel: setz Milch auf die Liste.', false, 'Was soll auf die Liste?');
}
