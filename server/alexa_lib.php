<?php
// Alexa-Skill „Inventar“: Einkaufsliste per Sprache.
// Wird von api.php eingebunden (nginx leitet https://inventar.miami17.de/alexa auf api.php?r=/alexa).
// Jede Anfrage wird nach Amazons Vorgaben geprüft: Zertifikat, Unterschrift (SHA-256), Zeitstempel und Skill-ID.
//   „Alexa, sag Inventar, setz Milch und zwei Packungen Eier auf die Liste“
//   „Alexa, frag Inventar, was auf der Liste steht“
//   „Alexa, sag Inventar, nimm Brot von der Liste“
//   „Alexa, frag Inventar, ob wir noch Milch haben“  /  „Alexa, frag Inventar, was im Kühlschrank ist“

function alexaSay(string $text, bool $end = true, ?string $reprompt = null, ?array $attrs = null): void {
  $r = ['version' => '1.0', 'response' => ['outputSpeech' => ['type' => 'PlainText', 'text' => $text], 'shouldEndSession' => $end]];
  if (!$end && $reprompt) $r['response']['reprompt'] = ['outputSpeech' => ['type' => 'PlainText', 'text' => $reprompt]];
  if ($attrs) $r['sessionAttributes'] = $attrs;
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
  $js = (string)@file_get_contents(is_file(__DIR__ . '/katalog.js') ? __DIR__ . '/katalog.js' : dirname(__DIR__) . '/docs/katalog.js');   // Server: daneben, im Repo: docs/
  $kat = preg_match('/const SHOP_KATALOG = (\{.*?\});\n/s', $js, $m) ? json_decode($m[1], true) : [];
  $ali = preg_match('/const SHOP_ALIASE = (\{.*?\});\n/s', $js, $m) ? json_decode($m[1], true) : [];
  global $DATA;
  $eigen = [];
  if (preg_match('/const SHOP_ERSATZ = (\{.*?\});\n/s', $js, $m) && is_array($er = json_decode($m[1], true))) foreach ($er as $a => $t) $eigen[alexaKey((string)$a)] = (string)$t;   // Familien-Wörter aus katalog.js
  foreach (readFileJson($DATA . '/alias_eigene.json', []) as $a => $t) if (is_string($a) && is_string($t)) { $ali[$a] = $t; $eigen[alexaKey($a)] = $t; }   // in der App zugeordnet („Alexa hat nicht erkannt“)
  $byKey = []; $catOf = [];
  foreach ($kat as $cat => $names) foreach ($names as $n) { $byKey[alexaKey($n)] = $n; $catOf[$n] = $cat; }
  foreach ($ali as $a => $target) if (!isset($byKey[alexaKey($a)])) $byKey[alexaKey($a)] = $a;
  foreach ($ali as $a => $target) $catOf[$a] = $catOf[$target] ?? '';
  $items = []; foreach ($kat as $cat => $names) foreach ($names as $n) $items[] = [mb_strtolower($n), $n, $cat];
  $aliases = []; $lower = []; foreach ($kat as $cat => $names) foreach ($names as $n) $lower[mb_strtolower($n)] = $n;
  foreach ($ali as $a => $target) if (isset($lower[mb_strtolower($target)]) && strlen(alexaKey($a)) >= 3)
    { $w = alexaWords($a); if ($w) $aliases[$w[0]][] = [$w, strlen(alexaKey($a)), $lower[mb_strtolower($target)]]; }   // nach erstem Wort
  $aliKey = []; foreach ($ali as $a => $t) if (isset($lower[mb_strtolower($t)]) && !isset($aliKey[alexaKey($a)])) $aliKey[alexaKey($a)] = $lower[mb_strtolower($t)];
  $sorten = preg_match('/const SHOP_SORTEN = (\{.*?\});\n/s', $js, $m) ? (json_decode($m[1], true) ?: []) : [];
  $namen = preg_match('/const SHOP_SORTEN_NAMEN = (\{.*?\});\n/s', $js, $m) ? (json_decode($m[1], true) ?: []) : [];
  return $c = ['byKey' => $byKey, 'catOf' => $catOf, 'items' => $items, 'aliases' => $aliases, 'lower' => $lower, 'aliKey' => $aliKey, 'sorten' => $sorten, 'namen' => $namen, 'eigen' => $eigen];
}
function alexaWords(string $s): array {
  $s = strtr(mb_strtolower($s), ['ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'ß' => 'ss', 'é' => 'e', 'è' => 'e', 'á' => 'a', 'à' => 'a']);
  return array_values(array_filter(preg_split('/[^a-z0-9]+/', $s), 'strlen'));
}
// Katalogartikel zu einem Namen, wie catalogItem() in docs/einkauf.js: genauer Treffer, Markenname/Synonym, sonst der längste Treffer
// (Katalogname im Namen: „Vollmilch“ -> Milch; Markenname als ganzes Wort: „Haribo Colorado“ -> Gummibärchen). Rückgabe [Name, Kategorie] oder null.
function alexaCatalogItem(string $name): ?array {
  static $memo = [];
  if (array_key_exists($name, $memo)) return $memo[$name];
  return $memo[$name] = alexaCatalogItemUncached($name);
}
function alexaCatalogItemUncached(string $name): ?array {
  $c = alexaCatalog(); $n = mb_strtolower(trim($name));
  if (isset($c['lower'][$n])) { $x = $c['lower'][$n]; return [$x, $c['catOf'][$x] ?? '']; }
  $nk = alexaKey($name);
  if (isset($c['aliKey'][$nk])) { $x = $c['aliKey'][$nk]; return [$x, $c['catOf'][$x] ?? '']; }
  $best = null; $len = 0;
  foreach ($c['items'] as [$k, $x, $cat]) if (mb_strlen($k) >= 4 && mb_strlen($k) > $len && str_contains($n, $k)) { $best = [$x, $cat]; $len = mb_strlen($k); }
  $ws = alexaWords($name);
  foreach ($ws as $i => $w) foreach ($c['aliases'][$w] ?? [] as [$aw, $alen, $x])
    if ($alen >= $len && array_slice($ws, $i, count($aw)) === $aw) { $best = [$x, $c['catOf'][$x] ?? '']; $len = $alen; }
  return $best;
}
function alexaKey(string $s): string {
  $s = mb_strtolower($s); $s = strtr($s, ['ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'ß' => 'ss']);
  return preg_replace('/[^a-z0-9]/', '', $s);
}

// „Waldfruchtmarmelade“ / „Marmelade Waldfrucht“ -> ['Marmelade', 'Waldfrucht'] (wie splitSorte() in docs/einkauf.js), sonst null
function alexaSorte(string $text): ?array {
  $c = alexaCatalog(); $low = mb_strtolower(trim($text));
  $own = $c['lower'][$low] ?? null;
  foreach ($c['sorten'] as $item => $sorten) {
    $il = mb_strtolower($item);
    if ($low === $il || ($own !== null && $own !== $item)) continue;
    $al = $c['aliKey'][alexaKey($text)] ?? null; if ($al !== null && $al !== $item) continue;
    $rest = null;
    foreach (array_merge([$il], array_map('mb_strtolower', $c['namen'][$item] ?? [])) as $nl) {
      if (mb_strlen($low) > mb_strlen($nl) && str_ends_with($low, $nl)) { $rest = rtrim(mb_substr($low, 0, mb_strlen($low) - mb_strlen($nl)), " -"); break; }
      if (preg_match('/^' . preg_quote($nl, '/') . '[\s,-]+(?:mit\s+|aus\s+|sorte\s+)?(.+)$/u', $low, $m)) { $rest = $m[1]; break; }
    }
    if ($rest === null || mb_strlen($rest) < 3) continue;
    $stem = fn($x) => preg_replace('/(en|e|n|s)$/u', '', mb_strtolower($x));
    $r = $stem($rest); $hit = null;
    foreach ($sorten as $so) { $st = $stem($so); if ($r === $st || (mb_strlen($r) >= 4 && (str_starts_with($st, $r) || str_starts_with($r, $st)))) { $hit = $so; break; } }
    return [$item, $hit ?? mb_convert_case($rest, MB_CASE_TITLE)];
  }
  // Marke + „Zero“ („Fanta Zero“, „Zero Sprite“) -> Artikel der Marke mit Sorte Zero
  if (preg_match('/^(.+?)[\s-]+zero$/u', $low, $z) || preg_match('/^zero[\s-]+(.+)$/u', $low, $z)) {
    $it = $c['byKey'][alexaKey($z[1])] ?? null; $it = $it !== null ? ($c['aliKey'][alexaKey($it)] ?? $it) : null;
    if ($it !== null && in_array('Zero', $c['sorten'][$it] ?? [], true)) return [$it, 'Zero'];
  }
  return null;
}

// „gefrorene Erdbeeren“, „Spinat tiefgekühlt“, „TK Pommes“ -> Tiefkühl-Artikel [Name, Sorte, Kategorie] oder null
function alexaTiefkuehl(string $text): ?array {
  $low = mb_strtolower(trim($text));
  $mark = '(?:gefroren(?:e[nsrm]?)?|tiefgefroren(?:e[nsrm]?)?|tiefgek(?:ü|ue)hlt(?:e[nsrm]?)?|tiefk(?:ü|ue)hl|tk|eingefroren(?:e[nsrm]?)?)';
  if ((!preg_match('/^tk[a-zäöü]/u', $low) && preg_match('/^' . $mark . '[\s-]*(.+)$/u', $low, $m)) || preg_match('/^(.+?)[\s-]+' . $mark . '$/u', $low, $m)) $base = trim($m[1]);
  else return null;
  if (mb_strlen($base) < 3) return null;
  $beeren = ['erdbeeren', 'erdbeere', 'himbeeren', 'himbeere', 'heidelbeeren', 'heidelbeere', 'blaubeeren', 'brombeeren', 'johannisbeeren', 'kirschen', 'mango', 'mangos', 'mangostücke', 'waldbeeren', 'beeren', 'beerenmischung', 'obst', 'früchte'];
  $b = preg_replace('/(?:n)$/u', 'n', $base);
  if (in_array($base, $beeren, true)) {
    $gemischt = in_array($base, ['beeren', 'waldbeeren', 'beerenmischung', 'obst', 'früchte'], true);
    $sorte = $gemischt ? ($base === 'waldbeeren' ? 'Waldbeeren' : '') : mb_convert_case($base === 'erdbeere' ? 'erdbeeren' : ($base === 'himbeere' ? 'himbeeren' : ($base === 'heidelbeere' ? 'heidelbeeren' : $base)), MB_CASE_TITLE);
    return ['TK-Beeren', $sorte, 'Tiefkühl'];
  }
  if (preg_match('/^(?:spinat|blattspinat|rahmspinat)$/u', $base)) return ['TK-Spinat', '', 'Tiefkühl'];
  if (preg_match('/^(?:gemüse|gemüsemischung|suppengemüse|brokkoli|blumenkohl|bohnen|karotten|möhren|mais|paprika)$/u', $base))
    return ['TK-Gemüse', $base === 'gemüse' || $base === 'gemüsemischung' ? '' : mb_convert_case($base, MB_CASE_TITLE), 'Tiefkühl'];
  if (preg_match('/^(?:kräuter|petersilie|schnittlauch|dill|basilikum)$/u', $base)) return ['TK-Kräuter', $base === 'kräuter' ? '' : mb_convert_case($base, MB_CASE_TITLE), 'Tiefkühl'];
  if ($it = alexaCatalogItem($base)) {
    if ($it[1] === 'Tiefkühl') return [$it[0], '', 'Tiefkühl'];
  }
  return ['TK-' . mb_convert_case($base, MB_CASE_TITLE), '', 'Tiefkühl'];
}

// „milch eier butter“ (Alexa schreibt Aufzählungen oft ohne Komma und ohne „und“): in einzelne Artikel teilen,
// aber nur, wenn jedes Stück ein bekannter Artikel ist. Sonst bleibt der Text unverändert („Orangensaft“, „Pizza Salami“).
function alexaTrennen(string $part, array $byKey): array {
  $w = preg_split('/\s+/u', trim($part), -1, PREG_SPLIT_NO_EMPTY); $n = count($w);
  if ($n < 2 || isset($byKey[alexaKey($part)])) return [$part];
  $seg = [0 => []];
  for ($i = 1; $i <= $n; $i++) {
    for ($len = min(4, $i); $len >= 1; $len--) {
      $j = $i - $len; if (!isset($seg[$j])) continue;
      $s = implode(' ', array_slice($w, $j, $len));
      if (isset($byKey[alexaKey($s)])) { $seg[$i] = [...$seg[$j], $s]; break; }
    }
  }
  return isset($seg[$n]) && count($seg[$n]) > 1 ? $seg[$n] : [$part];
}
// Eine Zahl mitten im Satz beginnt einen neuen Artikel („milch zwei eier drei butter“), danach wird ohne Trennwort geteilt.
function alexaAufteilen(string $raw, array $byKey, string $units): array {
  $raw = trim($raw);
  if ($raw === '' || alexaTiefkuehl($raw) || alexaSorte($raw)) return [$raw];
  $stuecke = preg_split('/(?<=\p{L})\s+(?=(?:\d+(?:\.\d+)?|zwei|drei|vier|fünf|sechs|sieben|acht|neun|zehn|zwölf)\s+(?:' . $units . '\s+)?+\p{L}{3,})/u', $raw) ?: [$raw];
  $out = [];
  foreach ($stuecke as $s) foreach (alexaTrennen($s, $byKey) as $t) $out[] = $t;
  return $out;
}

// ---------- Mengen und Einheiten ----------
// Gewichte und Hohlmaße -> Grundeinheit (g, ml) und Faktor; Stückangaben zählen als Anzahl
const ALEXA_MASSE = ['gramm' => ['g', 1], 'gr' => ['g', 1], 'g' => ['g', 1], 'kilo' => ['g', 1000], 'kilogramm' => ['g', 1000], 'kg' => ['g', 1000], 'pfund' => ['g', 500],
  'liter' => ['ml', 1000], 'l' => ['ml', 1000], 'milliliter' => ['ml', 1], 'ml' => ['ml', 1], 'zentiliter' => ['ml', 10], 'cl' => ['ml', 10], 'deziliter' => ['ml', 100]];
const ALEXA_STUECK = 'packung(?:en)?|pack(?:ungen|s)?|paket(?:e)?|flasche(?:n)?|dose(?:n)?|stück(?:e)?|stk|beutel|tüte(?:n)?|kiste(?:n)?|kasten|kästen|glas|gläser|becher|rolle(?:n)?|tafel(?:n)?|bund|bunde|kopf|köpfe|netz(?:e)?|schale(?:n)?|tube(?:n)?|riegel|sack|säcke|karton(?:s)?|stange(?:n)?|mal|x|dutzend';
function alexaEinheiten(): string {
  return '(?:' . implode('|', array_map(fn($k) => preg_quote((string)$k, '/'), array_keys(ALEXA_MASSE))) . '|scheibe(?:n)?|' . ALEXA_STUECK . ')';
}
// „fünfundzwanzig“ -> 25, „zweihundertfünfzig“ -> 250 (Alexa schreibt meist Ziffern, aber nicht immer)
function alexaZahlWort(string $w): ?int {
  static $z = ['null' => 0, 'ein' => 1, 'eins' => 1, 'eine' => 1, 'einen' => 1, 'einem' => 1, 'einer' => 1, 'zwei' => 2, 'drei' => 3, 'vier' => 4, 'fünf' => 5, 'sechs' => 6, 'sieben' => 7,
    'acht' => 8, 'neun' => 9, 'zehn' => 10, 'elf' => 11, 'zwölf' => 12, 'dreizehn' => 13, 'vierzehn' => 14, 'fünfzehn' => 15, 'sechzehn' => 16, 'siebzehn' => 17, 'achtzehn' => 18,
    'neunzehn' => 19, 'zwanzig' => 20, 'dreißig' => 30, 'dreissig' => 30, 'vierzig' => 40, 'fünfzig' => 50, 'sechzig' => 60, 'siebzig' => 70, 'achtzig' => 80, 'neunzig' => 90];
  $w = mb_strtolower(trim($w)); if ($w === '') return null;
  if (isset($z[$w])) return $z[$w];
  if (($p = mb_strpos($w, 'hundert')) !== false) {
    $l = mb_substr($w, 0, $p); $r = mb_substr($w, $p + 7);
    $h = $l === '' ? 1 : ($z[$l] ?? null); if ($h === null || $h < 1 || $h > 9) return null;
    $rest = $r === '' ? 0 : alexaZahlWort($r); if ($rest === null || $rest >= 100) return null;
    return $h * 100 + $rest;
  }
  if (preg_match('/^(.+?)und(.+)$/u', $w, $m)) {
    $e = $z[$m[1]] ?? null; $t = $z[$m[2]] ?? null;
    if ($e !== null && $e >= 1 && $e <= 9 && $t !== null && $t >= 20 && $t % 10 === 0) return $e + $t;
  }
  return null;
}
function alexaZahlText(float $v): string { return rtrim(rtrim(number_format($v, 2, ',', ''), '0'), ','); }
// Mengenangabe am Anfang lesen („zwei“, „500 Gramm“, „ein halbes Kilo“, „1,5 Liter“, „ein Dutzend“).
// Rückgabe: ['qty' => Anzahl, 'spec' => Angabe für die Liste („500 g“), 'sag' => zum Vorlesen („500 Gramm“), 'rest' => der Artikel] oder null
function alexaMengeLesen(string $p): ?array {
  $e = alexaEinheiten(); $v = null; $unit = ''; $rest = '';
  if (preg_match('/^(?:ein|eine|einen)\s+(halbe[rsn]?|viertel)\s+(?!' . $e . '\s)(.+)$/u', $p, $m)) {                // „eine halbe Gurke“ (ohne Einheit)
    $t = str_starts_with($m[1], 'halb') ? 'eine halbe' : 'ein Viertel'; $k = str_starts_with($m[1], 'halb') ? '1/2' : '1/4';
    return ['qty' => 1, 'spec' => $k, 'sag' => $t, 'rest' => trim($m[2])];
  }
  if (preg_match('/^(?:(ein|eine|einen|drei)\s+)?(halb\p{L}*|viertel|dreiviertel|anderthalb|\p{L}*einhalb)\s+(' . $e . ')(?=\s)\s+(.+)$/u', $p, $m)) {   // Brüche
    $f = $m[2];
    if (str_starts_with($f, 'halb')) $v = 0.5;
    elseif ($f === 'viertel') $v = $m[1] === 'drei' ? 0.75 : 0.25;
    elseif ($f === 'dreiviertel') $v = 0.75;
    elseif ($f === 'anderthalb') $v = 1.5;
    elseif (preg_match('/^(\p{L}+)einhalb$/u', $f, $q) && ($n = alexaZahlWort($q[1])) !== null) $v = $n + 0.5;
    if ($v === null) return null;
    $unit = $m[3]; $rest = $m[4];
  } elseif (preg_match('/^(\d+(?:\.\d+)?)(?:\s*(' . $e . ')(?=\s)|\s)\s*(.+)$/u', $p, $m)) {                     // Ziffern
    $v = (float)$m[1]; $unit = $m[2]; $rest = $m[3];
  } elseif (preg_match('/^(\p{L}+)\s+(' . $e . ')(?=\s)\s+(.+)$/u', $p, $m) && ($n = alexaZahlWort($m[1])) !== null) {   // Zahlwort + Einheit
    $v = (float)$n; $unit = $m[2]; $rest = $m[3];
  } elseif (preg_match('/^(\p{L}+)\s+(.+)$/u', $p, $m) && ($n = alexaZahlWort($m[1])) !== null) {                // nur Zahlwort
    $v = (float)$n; $rest = $m[2];
  } else return null;
  $rest = trim($rest); if ($rest === '' || $v <= 0) return null;
  if (isset(ALEXA_MASSE[$unit])) {
    [$base, $faktor] = ALEXA_MASSE[$unit]; $gesamt = $v * $faktor;
    if ($base === 'g') { $gross = $gesamt >= 1000; $zahl = alexaZahlText($gross ? $gesamt / 1000 : $gesamt); $kurz = $zahl . ($gross ? ' kg' : ' g'); $lang = $zahl . ($gross ? ' Kilo' : ' Gramm'); }
    else { $gross = $gesamt >= 1000; $zahl = alexaZahlText($gross ? $gesamt / 1000 : $gesamt); $kurz = $zahl . ($gross ? ' l' : ' ml'); $lang = $zahl . ($gross ? ' Liter' : ' Milliliter'); }
    return ['qty' => 1, 'spec' => $kurz, 'sag' => $lang, 'rest' => $rest];
  }
  if (str_starts_with($unit, 'scheibe')) { $t = alexaZahlText($v) . ' Scheiben'; return ['qty' => 1, 'spec' => $t, 'sag' => $t, 'rest' => $rest]; }
  if ($unit === 'dutzend') $v *= 12;
  return ['qty' => max(1, min(99, (int)round($v))), 'spec' => '', 'sag' => '', 'rest' => $rest];
}

// „milch und zwei packungen eier sowie brot“ -> [[Milch,1],[Eier,2],[Brot,1]]
function alexaParse(string $text): array {
  $units = alexaEinheiten();
  $cat = alexaCatalog(); $out = [];
  $teile = [];
  $text = preg_replace('/(\d)\s*(?:,|komma)\s*(\d)/u', '$1.$2', mb_strtolower(trim($text)));
  $text = preg_replace('/\b(\p{L}+)\s+hundert\b/u', '$1hundert', $text);                                    // „fünf hundert“ -> „fünfhundert“       // „1,5 Liter“: Komma ist keine Trennung
  foreach (preg_split('/\s*(?:,|\bund\b|\bsowie\b|\bplus\b|\bauch\b)\s*/iu', $text) as $roh)
    foreach (alexaAufteilen($roh, $cat['byKey'], $units) as $t) $teile[] = $t;
  foreach ($teile as $part) {
    $part = trim(preg_replace('/^(?:(?:noch|bitte|etwas|ein bisschen|neue[ns]?|frische[ns]?)\s+)+/u', '', trim($part)));
    $part = trim(preg_replace('/\s+(?:bitte|noch)$/u', '', $part));
    if ($part === '' || preg_match('/^(?:was|etwas|sachen|was neues)$/u', $part)) continue;   // „ich will was auf die Liste setzen“: nachfragen, nicht „Was“ eintragen
    $qty = 1; $mspec = ''; $msag = '';
    if ($mg = alexaMengeLesen($part)) { $qty = $mg['qty']; $mspec = $mg['spec']; $msag = $mg['sag']; $part = $mg['rest']; }   // „500 Gramm Hack“, „zwei Liter Milch“
    $part = trim($part); if ($part === '') continue;
    if ($tk = alexaTiefkuehl($part)) {
      $out[] = ['name' => $tk[0], 'spec' => implode(', ', array_filter([$tk[1], $mspec])), 'sorte' => $tk[1], 'sag' => $msag, 'qty' => max(1, min(99, $qty)), 'cat' => $tk[2]];
      continue;
    }
    $known = $cat['eigen'][alexaKey($part)] ?? $cat['byKey'][alexaKey($part)] ?? null;   // selbst zugeordnete Wörter -> richtiger Artikelname
    $name = $known ?? mb_convert_case($part, MB_CASE_TITLE);
    $spec = '';
    if ($sp = alexaSorte($part)) { [$name, $spec] = $sp; }               // „Waldfruchtmarmelade“ -> Marmelade, Waldfrucht
    $out[] = ['name' => mb_substr($name, 0, 80), 'spec' => implode(', ', array_filter([$spec, $mspec])), 'sorte' => $spec, 'sag' => $msag, 'qty' => max(1, min(99, $qty)), 'cat' => $cat['catOf'][$name] ?? (alexaCatalogItem($name)[1] ?? '')];
  }
  return $out;
}
function alexaJoin(array $names): string {
  if (count($names) <= 1) return implode('', $names);
  return implode(', ', array_slice($names, 0, -1)) . ' und ' . end($names);
}

// ---------- Einkaufsliste ----------
// merkt sich, was gesagt oder getippt wurde, aber nicht im Katalog steht (Einstellungen -> „Nicht im Katalog“)
function alexaUnbekannt(array $items, string $via = 'alexa'): void {
  global $DATA, $EMAIL;
  $neu = array_values(array_filter($items, fn($x) => ($x['cat'] ?? '') === '' && !str_starts_with($x['name'], 'TK-')));
  if (!$neu) return;
  withFile($DATA . '/alexa_unbekannt.json', function (&$u, &$ch) use ($neu, $EMAIL, $via) {
    foreach ($neu as $x) {
      $k = alexaKey($x['name']); if ($k === '') continue;
      $u[$k] = ['name' => $x['name'], 'anzahl' => (int)($u[$k]['anzahl'] ?? 0) + 1, 'zuletzt' => now(), 'wer' => $EMAIL, 'via' => $via];
    }
    uasort($u, fn($a, $b) => strcmp($b['zuletzt'], $a['zuletzt']));
    $u = array_slice($u, 0, 100, true); $ch = true;
  }, []);
}
// fügt die Artikel hinzu, schickt die Push-Nachricht und gibt den Satz für Alexa zurück
function alexaAdd(array $items): string {
  $added = []; $said = [];
  try { alexaUnbekannt($items); } catch (Throwable $e) { error_log('Alexa unbekannt: ' . $e->getMessage()); }
  db(function (&$d, &$ch) use ($items, &$added, &$said) {
    foreach ($items as $x) {
      $before = count($d['shopping'] ?? []);
      shopAdd($d, $x['name'], $x['spec'] ?? '', '', $x['cat']);
      $i = null; foreach ($d['shopping'] as $k => $s) if (mb_strtolower($s['name']) === mb_strtolower($x['name'])) { $i = $k; break; }
      if ($i !== null && $x['qty'] > 1) $d['shopping'][$i]['qty'] = $x['qty'];
      if (count($d['shopping']) > $before) $added[] = $x['name'];
      $sorte = $x['sorte'] ?? ($x['spec'] ?? '');                                  // ohne die Mengenangabe („500 g“), die wird davor gesagt
      $sag = str_starts_with($x['name'], 'TK-') ? 'Tiefkühl ' . ($sorte !== '' ? $sorte : substr($x['name'], 3)) : $x['name'] . ($sorte !== '' ? ' ' . $sorte : '');
      $said[] = (($x['sag'] ?? '') !== '' ? $x['sag'] . ' ' : ($x['qty'] > 1 ? $x['qty'] . ' mal ' : '')) . $sag;
    }
    $ch = true;
  });
  if ($added) { try { notifyShop($added); } catch (Throwable $e) { error_log('Alexa Push: ' . $e->getMessage()); } }
  return 'Okay, ich habe ' . alexaJoin($said) . ' auf die Einkaufsliste gesetzt.';
}

// ---------- Gekauftes verräumen („Milch in den Kühlschrank“, „alles einräumen“) ----------
// üblicher Platz, wenn niemand einen Ort sagt (wie guessLocation() in docs/vorrat.js)
function alexaGuessOrt(string $name, string $cat): string {
  if ($cat === 'Tiefkühl' || str_starts_with($name, 'TK-')) return 'Gefriertruhe';
  if ($cat === 'Milch & Käse' || $cat === 'Fleisch & Fisch') return 'Kühlschrank';
  return 'Vorratskammer';
}
// $namen: Liste von Artikelnamen, oder null = alles aus „Noch verräumen“; $ort '' = üblicher Platz je Artikel
function alexaVerraeumenTun(?array $namen, string $ort): string {
  global $EMAIL;
  $sagt = [];
  db(function (&$d, &$ch) use ($namen, $ort, &$sagt, $EMAIL) {
    $d['pantry_inbox'] = $d['pantry_inbox'] ?? [];
    $ids = [];
    if ($namen === null) foreach ($d['pantry_inbox'] as $e) $ids[] = $e['id'];
    else foreach ($namen as $n) {
      $hit = false;
      foreach ($d['pantry_inbox'] as $e) if (alexaMatches($e['name'], $n)) { $ids[] = $e['id']; $hit = true; }
      if (!$hit) {                                    // nicht auf „Noch verräumen“ (z. B. ohne Liste gekauft): trotzdem anlegen und einlagern
        $e = ['id' => uuid(), 'name' => mb_substr($n, 0, 80), 'qty' => 1, 'spec' => '', 'ean' => '', 'cat' => alexaCatalogItem($n)[1] ?? '',
          'addedAt' => null, 'boughtAt' => now(), 'boughtBy' => $EMAIL];
        array_unshift($d['pantry_inbox'], $e); $ids[] = $e['id'];
      }
    }
    foreach (array_unique($ids) as $id) {
      $k = findIdx($d['pantry_inbox'], 'id', $id); if ($k < 0) continue;
      $x = $d['pantry_inbox'][$k];
      $cat = (string)($x['cat'] ?? '') ?: (alexaCatalogItem((string)$x['name'])[1] ?? '');
      $loc = $ort !== '' ? $ort : alexaGuessOrt((string)$x['name'], $cat);
      inboxStore($d, $k, $loc);
      $sagt[] = alexaMenge((int)$x['qty'], $x['name']) . ' ' . alexaOrt($loc);
    }
    $ch = true;
  });
  if (!$sagt) return 'Da gab es nichts zu verräumen.';
  return 'Okay: ' . alexaJoin(array_slice($sagt, 0, 8)) . (count($sagt) > 8 ? ' und noch ' . (count($sagt) - 8) . ' weitere' : '') . '.';
}
function alexaVerraeumen(string $intent, string $slot, string $ortSlot, array $attrs): void {
  $ort = alexaOrtSlot($ortSlot);
  if (($attrs['frage'] ?? '') === 'raeumen') {
    if ($intent === 'AMAZON.YesIntent') alexaSay(alexaVerraeumenTun(null, ''));
    alexaSay('Okay, dann bleibt es unter „Noch verräumen“ in der App.');
  }
  if ($intent === 'OrtIntent') {                      // Antwort auf „Wohin kommt …?“
    $namen = array_values(array_filter((array)($attrs['namen'] ?? []), 'is_string'));
    if (($attrs['frage'] ?? '') !== 'ort' || !$namen) alexaSay('Was soll dorthin? Sag zum Beispiel: Milch in den Kühlschrank.');
    if ($ort === '') alexaSay('Wohin damit? Kühlschrank, Vorratskammer oder Gefriertruhe?', false, 'Kühlschrank, Vorratskammer oder Gefriertruhe?', ['frage' => 'ort', 'namen' => $namen]);
    alexaSay(alexaVerraeumenTun($namen, $ort));
  }
  if ($intent !== 'StoreIntent') alexaSay('Okay.');
  $low = alexaKey($slot);
  if ($slot === '') {                                  // „Was muss ich verräumen?“
    $d = dbRead(); $inbox = $d['pantry_inbox'] ?? [];
    if (!$inbox) alexaSay('Es ist alles verräumt.');
    $namen = array_map(fn($e) => alexaMenge((int)$e['qty'], $e['name']), array_slice($inbox, 0, 8));
    alexaSay('Noch zu verräumen: ' . alexaJoin($namen) . (count($inbox) > 8 ? ' und noch ' . (count($inbox) - 8) . ' weitere' : '') . '. Soll ich alles an den üblichen Platz räumen?', false,
      'Soll ich alles einräumen? Sag ja oder nein.', ['frage' => 'raeumen']);
  }
  if (in_array($low, ['alles', 'allesandere', 'allessonst', 'allesein', 'alle'], true)) alexaSay(alexaVerraeumenTun(null, $ort));
  $namen = array_values(array_filter(array_map(fn($x) => (string)$x['name'], alexaParse($slot))));
  if (!$namen) alexaSay('Was soll ich verräumen?');
  if ($ort === '') alexaSay('Wohin kommt ' . alexaJoin($namen) . '? Kühlschrank, Vorratskammer oder Gefriertruhe?', false, 'Kühlschrank, Vorratskammer oder Gefriertruhe?', ['frage' => 'ort', 'namen' => $namen]);
  alexaSay(alexaVerraeumenTun($namen, $ort));
}

// ---------- Mindestbestand und Ablauf per Sprache ----------
// „Wir wollen immer 2 Milch haben“ / „kein Mindestbestand für Milch“. $n = 0 schaltet ihn aus.
function alexaMindest(string $name, int $n): void {
  $n = max(0, min(99, $n)); $say = '';
  db(function (&$d, &$ch) use ($name, $n, &$say) {
    $pi = -1; $q = alexaKey($name);
    foreach ($d['pantry_products'] ?? [] as $i => $p) if (alexaKey($p['name']) === $q) { $pi = $i; break; }
    if ($pi < 0) foreach ($d['pantry_products'] ?? [] as $i => $p) if (alexaMatches($p['name'], $name, true)) { $pi = $i; break; }
    if ($pi < 0) {                                          // noch nie im Vorrat: Produkt anlegen, damit der Mindestbestand gilt
      if ($n === 0) { $say = 'Für ' . $name . ' war kein Mindestbestand eingestellt.'; return; }
      $kat = alexaCatalogItem($name); $pname = $kat ? $kat[0] : mb_convert_case($name, MB_CASE_TITLE);
      $d['pantry_products'][] = ['ean' => 'ohne-' . substr(uuid(), 0, 8), 'name' => mb_substr($pname, 0, 80), 'brand' => '', 'quantity' => '', 'imageUrl' => '', 'photo' => '', 'createdAt' => now()];
      $pi = count($d['pantry_products']) - 1;
    }
    $p = &$d['pantry_products'][$pi]; $p['minQty'] = $n; $ean = $p['ean']; $pn = $p['name']; unset($p);
    if ($n === 0) { $say = 'Okay, für ' . $pn . ' gibt es keinen Mindestbestand mehr.'; $ch = true; return; }
    $da = stockOf($d, $ean);
    checkMin($d, $ean);
    $aufListe = false; foreach ($d['shopping'] ?? [] as $x) if (($x['ean'] ?? '') === $ean || mb_strtolower($x['name']) === mb_strtolower($pn)) $aufListe = true;
    $say = 'Okay, von ' . $pn . ' sollen immer mindestens ' . $n . ' da sein.'
      . ($da < $n ? ' Gerade ' . ($da === 0 ? 'ist keins da' : ($da === 1 ? 'ist nur eins da' : "sind nur $da da")) . ($aufListe ? ', ich habe es auf die Einkaufsliste gesetzt.' : '.') : ' Gerade ' . ($da === 1 ? 'ist eins' : "sind $da") . ' da, das reicht.');
    $ch = true;
  });
  alexaSay($say);
}
// „Was läuft bald ab?“ – abgelaufen und in den nächsten Tagen ablaufend
function alexaAblauf(int $tage = 4): void {
  $d = dbRead(); $heute = strtotime('today');
  $ab = []; $bald = [];
  foreach (alexaStock($d) as $e) {
    if (!$e['mhd']) continue;
    $t = (int)floor((strtotime($e['mhd']) - $heute) / 86400);
    if ($t < 0) $ab[] = [$t, $e]; elseif ($t <= $tage) $bald[] = [$t, $e];
  }
  usort($ab, fn($a, $b) => $a[0] <=> $b[0]); usort($bald, fn($a, $b) => $a[0] <=> $b[0]);
  if (!$ab && !$bald) alexaSay('Nichts läuft in den nächsten ' . $tage . ' Tagen ab. Alles in Ordnung.');
  $mon = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  $wann = function (int $t, string $iso) use ($mon) {
    $ts = strtotime($iso);
    return $t === 0 ? 'heute' : ($t === 1 ? 'morgen' : 'am ' . date('j', $ts) . '. ' . $mon[(int)date('n', $ts) - 1]);
  };
  $sag = [];
  if ($ab) {
    $sag[] = 'Schon abgelaufen: ' . alexaJoin(array_map(fn($x) => alexaMenge($x[1]['qty'], $x[1]['name']), array_slice($ab, 0, 6))) . (count($ab) > 6 ? ' und ' . (count($ab) - 6) . ' weitere' : '') . '.';
  }
  if ($bald) {
    $sag[] = 'Bald dran: ' . alexaJoin(array_map(fn($x) => $x[1]['name'] . ' ' . $wann($x[0], $x[1]['mhd']), array_slice($bald, 0, 6))) . (count($bald) > 6 ? ' und ' . (count($bald) - 6) . ' weitere' : '') . '.';
  }
  alexaSay(implode(' ', $sag));
}

// ---------- Im Laden: „Milch ist im Korb“ ----------
// Wie der Scan im Laden, nur per Sprache: Steht der Artikel auf der Liste, wird er abgehakt, sonst kommt er trotzdem in „Noch verräumen“.
function alexaImKorb(array $items): void {
  global $EMAIL;
  $ok = []; $rest = [];
  db(function (&$d, &$ch) use ($items, $EMAIL, &$ok, &$rest) {
    $d['pantry_inbox'] = $d['pantry_inbox'] ?? [];
    $kat = fn($s) => alexaCatalogItem((string)$s)[0] ?? '';
    foreach ($items as $x) {
      $i = -1;
      foreach ($d['shopping'] ?? [] as $n => $s)
        if (alexaKey($s['name']) === alexaKey($x['name']) || ($kat($s['name']) !== '' && $kat($s['name']) === $kat($x['name']))) { $i = $n; break; }
      if ($i >= 0) {
        $name = $d['shopping'][$i]['name'];
        if ($x['qty'] > 1) $d['shopping'][$i]['qty'] = $x['qty'];
        shopDone($d, $i); $d['pantry_inbox'][0]['cart'] = true; $ok[] = $name;
      } else {
        $cat = $x['cat'] ?: (alexaCatalogItem($x['name'])[1] ?? '');
        $e = ['id' => uuid(), 'name' => $x['name'], 'qty' => $x['qty'], 'spec' => $x['spec'] ?? '', 'ean' => '', 'cat' => $cat, 'addedAt' => null, 'boughtAt' => now(), 'boughtBy' => $EMAIL, 'cart' => true];
        array_unshift($d['pantry_inbox'], $e); $d['pantry_inbox'] = array_slice($d['pantry_inbox'], 0, 150);
        histCount($d, $x['name'], $cat); $ok[] = $x['name'] . ' (stand nicht auf der Liste)';
      }
    }
    $d['laden'] = ['by' => $EMAIL, 'at' => now()];             // die anderen sehen auf der Liste, dass jemand einkauft
    $rest = array_map(fn($s) => $s['name'], $d['shopping'] ?? []);
    $ch = true;
  });
  $satz = 'Okay, ' . alexaJoin(array_map(fn($n) => str_replace(' (stand nicht auf der Liste)', '', $n), $ok)) . (count($ok) > 1 ? ' sind' : ' ist') . ' im Korb.';
  $neu = array_values(array_filter($ok, fn($n) => str_contains($n, 'nicht auf der Liste')));
  if ($neu) $satz .= ' ' . alexaJoin(array_map(fn($n) => str_replace(' (stand nicht auf der Liste)', '', $n), $neu)) . ' stand nicht auf der Liste, ich habe es trotzdem vermerkt.';
  if (!$rest) alexaSay($satz . ' Die Einkaufsliste ist jetzt leer.');
  alexaSay($satz . ' Noch auf der Liste: ' . alexaJoin(array_slice($rest, 0, 8)) . (count($rest) > 8 ? ' und ' . (count($rest) - 8) . ' weitere' : '') . '.');
}

// ---------- Vorrat ----------
const ALEXA_ORTE = ['Vorratskammer' => 'in der Vorratskammer', 'Kühlschrank' => 'im Kühlschrank', 'Gefriertruhe' => 'in der Gefriertruhe'];
function alexaOrt(string $loc): string { return ALEXA_ORTE[$loc] ?? ($loc === '' ? 'ohne festen Platz' : 'bei ' . $loc); }
// gesprochener Ort -> Lagerort der App; '' = ganzer Vorrat
function alexaOrtSlot(string $s): string {
  $k = alexaKey($s);
  if ($k === '' || $k === 'vorrat') return '';
  if (str_contains($k, 'gefrier') || str_contains($k, 'tiefk') || str_contains($k, 'truhe') || str_contains($k, 'eisfach')) return 'Gefriertruhe';
  if (str_contains($k, 'kuhl')) return 'Kühlschrank';
  if (str_contains($k, 'kammer') || str_contains($k, 'vorrat') || str_contains($k, 'regal')) return 'Vorratskammer';
  return '';
}
// Vorrat nach Artikel zusammengefasst: [[name, qty, orte => [ort => qty], offen, mhd], ...]
// $ort: null = alles, '' = nur Packungen ohne Lagerort, sonst nur dieser Lagerort
function alexaStock(array $d, ?string $ort = null): array {
  $prod = []; foreach ($d['pantry_products'] ?? [] as $p) $prod[$p['ean']] = $p;
  $g = [];
  foreach ($d['pantry_items'] ?? [] as $l) {
    $loc = (string)($l['location'] ?? '');
    if ($ort !== null && $loc !== $ort) continue;
    $p = $prod[$l['ean']] ?? null; if (!$p) continue;
    $name = trim((string)($p['name'] ?? '')) ?: 'Unbekannt';
    $e = &$g[$l['ean']];
    $e ??= ['name' => $name, 'brand' => (string)($p['brand'] ?? ''), 'qty' => 0, 'orte' => [], 'offen' => 0, 'mhd' => null];
    $e['qty'] += (int)$l['qty'];
    $e['orte'][$loc] = ($e['orte'][$loc] ?? 0) + (int)$l['qty'];
    if (!empty($l['openedAt'])) $e['offen'] += (int)$l['qty'];
    if (!empty($l['bestBefore']) && ($e['mhd'] === null || $l['bestBefore'] < $e['mhd'])) $e['mhd'] = $l['bestBefore'];
    unset($e);
  }
  $g = array_values($g);
  usort($g, fn($a, $b) => strcoll($a['name'], $b['name']));
  return $g;
}
// passt ein Vorratsartikel zu dem, wonach gefragt wurde? („Milch“ findet „H-Milch“, „Eier“ findet „Freilandeier“)
// $wortanfang: nur Treffer am Wortanfang zählen („H-Milch“ ja, „Alpenmilch“ nein)
function alexaMatches(string $name, string $q, bool $wortanfang = false): bool {
  $q = alexaKey($q); if ($q === '') return false;
  if ($wortanfang) {
    $words = array_map('alexaKey', preg_split('/[\s\-\/,]+/u', $name));
    foreach (array_filter([$q, preg_replace('/(en|er|n|e|s)$/', '', $q)], fn($s) => strlen($s) >= 2) as $s)
      foreach ($words as $w) if ($w !== '' && str_starts_with($w, $s)) return true;
    return false;
  }
  $words = array_map('alexaKey', preg_split('/[\s\-\/,]+/u', $name));
  if (strlen($q) < 3) { foreach ($words as $w) if ($w !== '' && str_starts_with($w, $q)) return true; return false; }   // „Ei“ findet „Eier“
  $stems = array_unique(array_filter([$q, preg_replace('/(en|er|n|e|s)$/', '', $q)], fn($s) => strlen($s) >= 3));
  $whole = alexaKey($name);
  foreach ($stems as $s) {
    if (strlen($s) >= 4 && str_contains($whole, $s)) return true;
    foreach ($words as $w) if ($w !== '' && str_starts_with($w, $s)) return true;
  }
  return false;
}
function alexaMhd(string $iso): string {
  $t = strtotime($iso); $days = (int)floor(($t - strtotime('today')) / 86400);
  $mon = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
  if ($days < 0) return 'ist seit ' . date('j', $t) . '. ' . $mon[(int)date('n', $t) - 1] . ' abgelaufen';
  if ($days === 0) return 'läuft heute ab';
  if ($days === 1) return 'läuft morgen ab';
  return 'ist bis ' . date('j', $t) . '. ' . $mon[(int)date('n', $t) - 1] . ' haltbar';
}
function alexaMenge(int $n, string $name): string { return $n > 1 ? "$n mal $name" : $name; }

// Wo liegt es? „in der Vorratskammer“ / „2 Stück in der Vorratskammer und 1 im Kühlschrank“
function alexaWo(array $e): string {
  $multi = count($e['orte']) > 1;
  $parts = [];
  foreach ($e['orte'] as $l => $n) $parts[] = ($multi ? ($n > 1 ? "$n Stück " : '1 ') : '') . alexaOrt($l);
  return (!$multi && $e['qty'] > 1 ? $e['qty'] . ' Stück ' : '') . alexaJoin($parts);
}
// Zusatz nur, wenn er wichtig ist: geöffnet oder läuft in den nächsten 3 Tagen ab
function alexaHinweis(array $e): string {
  $s = '';
  if ($e['offen']) $s .= $e['qty'] === 1 ? ' Sie ist schon offen.' : ($e['offen'] === $e['qty'] ? ' Alle sind schon offen.' : ($e['offen'] === 1 ? ' Eine ist schon offen.' : " {$e['offen']} sind schon offen."));
  if ($e['mhd'] && strtotime($e['mhd']) <= strtotime('+3 days', strtotime('today')))
    $s .= ' ' . ($e['qty'] > 1 ? 'Die erste ' : 'Sie ') . alexaMhd($e['mhd']) . '.';
  return $s;
}
// Oberbegriffe: „Haben wir Nudeln?“ findet auch Spaghetti, „Käse“ auch Gouda usw.
const ALEXA_OBERBEGRIFFE = [
  'nudeln|nudel|pasta' => 'spaghetti spaghettini penne fusilli farfalle tagliatelle makkaroni maccaroni rigatoni linguine lasagne tortellini ravioli gnocchi spätzle bandnudeln eiernudeln hörnchen orecchiette conchiglie vermicelli suppennudeln sternchennudeln mie glasnudeln reisnudeln udon ramen cannelloni pappardelle',
  'käse' => 'gouda emmentaler edamer mozzarella feta schafskäse parmesan grana pecorino camembert brie cheddar butterkäse bergkäse frischkäse hüttenkäse mascarpone ricotta halloumi raclette tilsiter gorgonzola schmelzkäse reibekäse',
  'wurst|aufschnitt' => 'salami schinken kochschinken mortadella leberwurst teewurst bierschinken lyoner fleischwurst wiener würstchen bockwurst bratwurst chorizo cabanossi mettwurst',
  'fleisch' => 'hackfleisch hack gehacktes hähnchen hühnchen hühnerbrust pute putenbrust schnitzel steak rind rindfleisch schwein schweinefleisch gulasch braten kotelett filet geschnetzeltes',
  'fisch' => 'lachs thunfisch hering forelle kabeljau seelachs fischstäbchen garnelen krabben sardinen makrele matjes',
  'reis' => 'basmati jasminreis langkornreis milchreis risotto vollkornreis parboiled wildreis',
  'brot' => 'toast toastbrot vollkornbrot mischbrot roggenbrot baguette brötchen knäckebrot pumpernickel ciabatta fladenbrot wraps tortilla',
  'süßigkeiten|süßes|naschzeug' => 'schokolade kekse gummibärchen fruchtgummi bonbons riegel pralinen lakritz',
  'knabberzeug|snacks|knabbereien' => 'chips flips salzstangen erdnüsse nüsse cracker popcorn brezeln',
  'kekse|plätzchen' => 'butterkeks cookies waffeln zwieback löffelbiskuit',
  'saft' => 'orangensaft apfelsaft multivitaminsaft traubensaft nektar',
  'getränke' => 'wasser mineralwasser sprudel cola limonade limo fanta sprite saft schorle eistee bier wein energy',
  'wasser' => 'mineralwasser sprudel sprudelwasser',
  'limo|limonade|softdrinks' => 'cola fanta sprite limonade spezi mezzo',
  'alkohol' => 'bier wein sekt rotwein weißwein prosecco schnaps wodka rum gin whisky likör',
  'müsli|cerealien|frühstücksflocken|flocken' => 'cornflakes haferflocken müsli granola crunchy knuspermüsli porridge',
  'joghurt' => 'naturjoghurt fruchtjoghurt skyr',
  'sahne' => 'schlagsahne kochsahne schmand crème fraîche creme fraiche',
  'gemüse' => 'tomaten gurke paprika karotten möhren zwiebeln kartoffeln brokkoli blumenkohl zucchini aubergine salat spinat erbsen bohnen mais kohl lauch porree sellerie champignons pilze kürbis radieschen knoblauch',
  'obst' => 'äpfel apfel bananen birnen orangen mandarinen clementinen trauben erdbeeren himbeeren heidelbeeren kiwi ananas mango zitronen pfirsiche nektarinen pflaumen melone kirschen',
  'tomaten' => 'passata passierte dosentomaten tomatenmark pizzatomaten cherrytomaten rispentomaten stückige',
  'bohnen' => 'kidneybohnen weiße grüne',
  'öl' => 'olivenöl rapsöl sonnenblumenöl speiseöl kokosöl sesamöl',
  'essig' => 'balsamico weißweinessig apfelessig',
  'mehl' => 'weizenmehl dinkelmehl roggenmehl vollkornmehl',
  'zucker' => 'puderzucker rohrzucker vanillezucker gelierzucker würfelzucker',
  'gewürze' => 'salz pfeffer paprikapulver curry oregano basilikum zimt muskat chili kreuzkümmel kurkuma',
  'soße|sauce|soßen|saucen' => 'ketchup mayonnaise senf pesto sojasauce bbq tomatensoße dressing remoulade',
  'kaffee' => 'espresso kaffeebohnen pads kapseln cappuccino',
  'tee' => 'schwarztee grüntee kräutertee pfefferminztee früchtetee kamillentee rooibos',
  'pommes|tiefkühlkartoffeln' => 'pommes kroketten rösti wedges',
  'pizza' => 'flammkuchen tiefkühlpizza',
  'putzmittel|reiniger' => 'spülmittel allzweckreiniger glasreiniger wc-reiniger scheuermilch entkalker',
  'waschmittel' => 'vollwaschmittel colorwaschmittel weichspüler waschpulver',
];
// Oberbegriffe, die eine ganze Katalog-Kategorie umfassen
const ALEXA_OBER_KAT = [
  'süßigkeiten' => 'Süßes & Knabbern', 'süßes' => 'Süßes & Knabbern', 'naschzeug' => 'Süßes & Knabbern', 'knabberzeug' => 'Süßes & Knabbern',
  'snacks' => 'Süßes & Knabbern', 'knabbereien' => 'Süßes & Knabbern', 'getränke' => 'Getränke', 'drogerie' => 'Drogerie', 'haushalt' => 'Haushalt',
  'tiefkühl' => 'Tiefkühl', 'tiefkühlsachen' => 'Tiefkühl', 'frühstück' => 'Frühstück', 'backzutaten' => 'Backen & Gewürze',
];
// gefragter Begriff -> Unterbegriffe (leer, wenn es kein Oberbegriff ist)
function alexaUnterbegriffe(string $q): array {
  $k = alexaKey($q); $out = [];
  foreach (ALEXA_OBERBEGRIFFE as $keys => $list)
    foreach (explode('|', $keys) as $key) if (alexaKey($key) === $k) { $out = array_merge($out, explode(' ', $list)); break; }
  return array_values(array_unique($out));
}

// „Haben wir Nudeln?“ → „Ja, in der Vorratskammer.“ / „Nein.“ (+ Rückfrage im Handler); $missing sammelt, was fehlt.
// $nennen: bei mehreren gefragten Artikeln den Namen voranstellen („Milch: ja, im Kühlschrank.“)
// Passt ein Vorratsartikel zu dem, wonach gefragt wurde? Gibt [direkt, passt] zurück (zwei Prüf-Funktionen für Einträge aus alexaStock)
function alexaStockMatcher(string $q): array {
  $unter = alexaUnterbegriffe($q);
  // Treffer im Namen; steckt der Begriff nur mitten in einem Wort („Alpenmilch“), zählt er nur,
  // wenn der Katalog nichts anderes sagt (Milka Alpenmilch ist Schokolade, keine Milch)
  $direct = function ($e) use ($q) {
    $full = $e['name'] . ' ' . $e['brand'];
    if (!alexaMatches($full, $q)) return false;
    if (alexaMatches($full, $q, true)) return true;
    $kat = alexaCatalogItem(trim($e['brand'] . ' ' . $e['name']))[0] ?? '';
    return $kat === '' || alexaMatches($kat, $q);
  };
  // auch über den Katalog: „Haribo Colorado“ ist Gummibärchen, also Süßigkeiten
  $match = function ($e) use ($direct, $unter, $q) {
    if ($direct($e)) return true;
    $kat = alexaCatalogItem(trim($e['brand'] . ' ' . $e['name']))[0] ?? (alexaCatalogItem($e['name'])[0] ?? '');
    if ($kat !== '' && alexaMatches($kat, $q)) return true;
    $okat = ALEXA_OBER_KAT[mb_strtolower(trim($q))] ?? null;
    if ($okat && $kat !== '' && (alexaCatalog()['catOf'][$kat] ?? '') === $okat) return true;
    foreach ($unter as $u) if (alexaMatches($e['name'], $u) || ($kat !== '' && alexaMatches($kat, $u))) return true;
    return false;
  };
  return [$direct, $match];
}
// Packungsgröße aus dem Produkt („1000g“, „0,5 l“, „750 ml“, „200 gram“) -> ['g'|'ml', Menge] oder null
function alexaPackGroesse(string $q): ?array {
  if (!preg_match('/^\s*([\d.,]+)\s*(kg|g|gr|gram|gramm|l|ml|cl)\b/iu', $q, $m)) return null;
  $v = (float)str_replace(',', '.', $m[1]); $u = mb_strtolower($m[2]);
  $f = ['kg' => ['g', 1000], 'g' => ['g', 1], 'gr' => ['g', 1], 'gram' => ['g', 1], 'gramm' => ['g', 1], 'l' => ['ml', 1000], 'ml' => ['ml', 1], 'cl' => ['ml', 10]][$u];
  return $v > 0 ? [$f[0], $v * $f[1]] : null;
}
function alexaMasseSagen(float $v, string $basis): string {
  if ($basis === 'g') return $v >= 1000 ? alexaZahlText($v / 1000) . ' Kilo' : alexaZahlText($v) . ' Gramm';
  return $v >= 1000 ? alexaZahlText($v / 1000) . ' Liter' : alexaZahlText($v) . ' Milliliter';
}
// „Streiche 1 Hase Wasser“ / „ziehe 200 Gramm Mehl ab“ / „ich habe eine Cola genommen“:
// Stück aus dem Vorrat abbuchen (älteste Packung zuerst), bei Gramm/Liter den Rest der angebrochenen Packung merken
function alexaVorratNehmen(string $slot, float $menge, string $einheit = ''): void {
  $x = alexaParse($slot)[0] ?? null;
  if (!$x) alexaSay('Was hast du genommen?', false, 'Sag zum Beispiel: streiche eine Cola.');
  $name = $x['name'];
  $mass = ALEXA_MASSE[mb_strtolower(trim($einheit))] ?? null;
  if (!$mass && trim($einheit) !== '' && preg_match('/^(halb|viertel|anderthalb|eineinhalb|dreiviertel)/iu', $einheit)) {   // „halbes Kilo“
    $r = alexaMengeLesen('ein ' . $einheit . ' x');
    if ($r && preg_match('/^([\d,.]+)\s*(g|ml|kg|l)$/', (string)$r['spec'], $mm)) { $mass = [in_array($mm[2], ['kg', 'g'], true) ? 'g' : 'ml', in_array($mm[2], ['kg', 'l'], true) ? 1000 : 1]; $menge = (float)str_replace(',', '.', $mm[1]); }
  }
  $n = max(1, min((int)round($menge), 99));
  $d = dbRead(); [$direct, $match] = alexaStockMatcher($name);
  $hits = array_values(array_filter(alexaStock($d), $match));
  if (count($hits) > 1) {       // ein genau passender Name gewinnt, sonst nachfragen
    $exact = array_values(array_filter($hits, fn($e) => alexaKey($e['name']) === alexaKey($name)));
    if (count($exact) === 1) $hits = $exact;
  }
  if (!$hits) alexaSay($name . ' ist nicht im Vorrat.');
  if (count($hits) > 1) alexaSay('Da passen mehrere: ' . alexaJoin(array_map(fn($e) => $e['name'], array_slice($hits, 0, 4))) . '. Sag es bitte genauer.', false, 'Welches meinst du?');
  $e = $hits[0]; $prod = null;
  foreach ($d['pantry_products'] ?? [] as $p) if (trim((string)($p['name'] ?? '')) === $e['name'] && (string)($p['brand'] ?? '') === $e['brand']) { $prod = $p; break; }
  $ean = $prod['ean'] ?? '';
  // Ende: wie viel ist noch da, bei Leer Angebot für die Einkaufsliste
  $ende = function (string $satz, bool $leer) use ($d, $e): void {
    if (!$leer) alexaSay($satz);
    foreach ($d['shopping'] ?? [] as $s) if (alexaKey($s['name']) === alexaKey($e['name'])) alexaSay($satz . ' Das war das letzte. Es steht schon auf der Einkaufsliste.');
    alexaSay($satz . ' Das war das letzte. Soll ich ' . $e['name'] . ' auf die Einkaufsliste setzen?', false, 'Soll ich es auf die Einkaufsliste setzen? Sag ja oder nein.', ['angebot' => [$e['name']]]);
  };

  if ($mass) {                  // Gramm/Liter von einer Packung abziehen
    $size = alexaPackGroesse((string)($prod['quantity'] ?? ''));
    if (!$size || $size[0] !== $mass[0]) alexaSay('Von ' . $e['name'] . ' kenne ich die Packungsgröße in ' . ($mass[0] === 'g' ? 'Gramm' : 'Litern') . ' nicht. Sag einfach: streiche eine ' . $e['name'] . '.');
    $amount = $menge * $mass[1]; $left = $amount; $rest = 0.0; $packs = 0;
    db(function (&$dd, &$ch) use ($ean, $size, &$left, &$rest, &$packs) {
      while ($left > 0) {
        $c = array_values(array_filter($dd['pantry_items'], fn($l) => $l['ean'] === $ean));
        if (!$c) break;
        usort($c, fn($a, $b) => isset($b['rest']) <=> isset($a['rest']));       // angebrochene zuerst
        if (!isset($c[0]['rest'])) { $c = array_values(array_filter($dd['pantry_items'], fn($l) => $l['ean'] === $ean)); lotSort($c); }
        $i = findIdx($dd['pantry_items'], 'id', $c[0]['id']);
        if ($dd['pantry_items'][$i]['qty'] > 1) $i = splitLot($dd, $i, 1);
        $have = (float)($dd['pantry_items'][$i]['rest'] ?? $size[1]);
        if ($left >= $have) { $left -= $have; array_splice($dd['pantry_items'], $i, 1); logUse($dd, $ean, 1, 'used'); $packs++; }
        else { $dd['pantry_items'][$i]['rest'] = $have - $left; $dd['pantry_items'][$i]['restEinheit'] = $size[0]; if (empty($dd['pantry_items'][$i]['openedAt'])) $dd['pantry_items'][$i]['openedAt'] = date('Y-m-d'); $left = 0; }
        $ch = true;
      }
      checkMin($dd, $ean);
      foreach ($dd['pantry_items'] as $l) if ($l['ean'] === $ean) $rest += isset($l['rest']) ? (float)$l['rest'] : $size[1] * $l['qty'];
    });
    $got = $amount - $left;
    if ($got <= 0) alexaSay($e['name'] . ' ist nicht mehr da.');
    $satz = 'Okay, ' . alexaMasseSagen($got, $mass[0]) . ' ' . $e['name'] . ' abgezogen.' . ($left > 0 ? ' Mehr war nicht da.' : '');
    if ($rest > 0) $satz .= ' Es sind noch ' . alexaMasseSagen($rest, $mass[0]) . ' da.';
    $ende($satz, $rest <= 0);
  }

  $got = 0; $rest = 0;
  db(function (&$dd, &$ch) use ($ean, $n, &$got, &$rest) {
    $before = stockOf($dd, $ean); takeFefo($dd, $ean, $n, 'used');
    $rest = stockOf($dd, $ean); $got = $before - $rest; if ($got) $ch = true;
  });
  if (!$got) alexaSay($e['name'] . ' ist nicht mehr da.');
  $satz = 'Okay, ' . alexaMenge($got, $e['name']) . ' rausgenommen.' . ($got < $n ? ' Mehr waren nicht da.' : '');
  if ($rest > 0) $satz .= $rest === 1 ? ' Es ist noch eins da.' : " Es sind noch $rest da.";
  $ende($satz, $rest <= 0);
}
function alexaCheckOne(array $d, string $q, string $ort, array &$missing, bool $nennen = false): string {
  $name = alexaParse($q)[0]['name'] ?? $q;
  $pre = $nennen ? "$name: " : '';
  $ja = $nennen ? 'ja' : 'Ja'; $nein = $nennen ? 'nein' : 'Nein';
  [$direct, $match] = alexaStockMatcher($q);
  $all = array_values(array_filter(alexaStock($d), $match));
  $hits = $ort === '' ? $all : array_values(array_filter(alexaStock($d, $ort), $match));
  if ($hits) {
    if (count($hits) === 1) {
      $e = $hits[0];
      $wo = $ort === '' ? alexaWo($e) : ($e['qty'] > 1 ? $e['qty'] . ' Stück ' : '') . alexaOrt($ort);
      // über den Oberbegriff gefunden: sagen, was es genau ist („Ja, Spaghetti in der Vorratskammer.“)
      if (!$direct($e)) $wo = $e['name'] . (ctype_digit($wo[0]) ? ', ' : ' ') . $wo;
      return "$pre$ja, $wo." . alexaHinweis($e);
    }
    // mehrere passende Produkte („H-Milch“ und „Hafermilch“): Namen nennen
    $parts = array_map(function ($e) use ($ort) { $w = $ort === '' ? alexaWo($e) : alexaOrt($ort); return $e['name'] . (ctype_digit($w[0]) ? ', ' : ' ') . $w . '.' . alexaHinweis($e); }, $hits);
    return "$pre$ja. " . implode(' ', $parts);
  }
  if ($ort !== '' && $all) return "$pre$nein, nicht " . alexaOrt($ort) . ', aber ' . ($direct($all[0]) ? '' : $all[0]['name'] . ($all[0]['qty'] > 1 ? ', ' : ' ')) . alexaWo($all[0]) . '.';
  foreach ($d['pantry_inbox'] ?? [] as $x) if ($match(['name' => $x['name'], 'brand' => '']))
    return "$pre$ja, " . (alexaMatches($x['name'], $q) ? '' : $x['name'] . ', ') . 'gekauft, aber noch nicht verräumt.';
  foreach ($d['shopping'] ?? [] as $s) if (alexaKey($s['name']) === alexaKey($name))
    return "$pre$nein. Das steht aber schon auf der Einkaufsliste.";
  $missing[] = $name;
  return "$pre$nein" . ($ort !== '' ? ', nicht ' . alexaOrt($ort) : '') . '.';
}

// ---------- „Ich weiß nicht, was ich essen soll“: Vorschlag nach Uhrzeit und Vorrat ----------
function alexaMahlzeit(int $h, int $m): string {
  $t = $h * 60 + $m;
  if ($t >= 300 && $t < 630) return 'fürs Frühstück';
  if ($t >= 630 && $t < 870) return 'fürs Mittagessen';
  if ($t >= 870 && $t < 1020) return 'für einen Snack zum Kaffee';
  if ($t >= 1020 && $t < 1290) return 'fürs Abendessen';
  return 'für einen kleinen Spätsnack';
}
// Bestand als Liste für die KI; bald Ablaufendes und Geöffnetes markiert
function alexaBestand(array $d, array &$bald): array {
  $prod = []; foreach ($d['pantry_products'] ?? [] as $p) $prod[$p['ean']] = $p;
  $today = strtotime('today'); $lines = [];
  foreach ($d['pantry_items'] ?? [] as $l) {
    $p = $prod[$l['ean']] ?? null; if (!$p) continue;
    $n = trim(($p['brand'] ?? '') !== '' && stripos($p['name'], $p['brand']) === false ? $p['brand'] . ' ' . $p['name'] : $p['name']);
    $x = "- $n, {$l['qty']}×" . (($l['location'] ?? '') !== '' ? ", {$l['location']}" : '');
    $soon = false;
    if (!empty($l['bestBefore'])) { $days = (int)floor((strtotime($l['bestBefore']) - $today) / 86400); $x .= $days < 0 ? ', abgelaufen' : ", MHD in $days Tagen"; $soon = $days <= 3; }
    if (!empty($l['openedAt'])) { $x .= ', geöffnet'; $soon = true; }
    if ($soon) { $x .= ' – BALD VERBRAUCHEN'; $bald[$p['name']] = true; }
    $lines[] = $x;
  }
  return $lines;
}
function alexaGericht(array $g): string {
  $s = $g['titel'] . (($g['dauer'] ?? 0) > 0 ? ', in etwa ' . $g['dauer'] . ' Minuten fertig.' : '.');
  if (($g['warum'] ?? '') !== '') $s .= ' ' . $g['warum'];
  return $s;
}
// Ein Gericht ansagen und – falls etwas fehlt – anbieten, es auf die Liste zu setzen
function alexaGerichtSagen(string $intro, array $g, array $rest): void {
  $text = $intro . alexaGericht($g);
  $attrs = ['ideen' => $rest, 'frage' => 'idee'];
  if ($g['fehlt']) {
    $attrs['angebot'] = $g['fehlt']; $attrs['frage'] = 'liste';
    $text .= ' Dafür braucht ihr noch ' . alexaJoin($g['fehlt']) . '. Soll ich das auf die Einkaufsliste setzen?';
    $re = 'Soll ich ' . alexaJoin($g['fehlt']) . ' auf die Einkaufsliste setzen? Oder sag: noch eine Idee.';
  } else {
    $text .= ' Dafür habt ihr alles da.' . ($rest ? ' Möchtest du noch eine Idee?' : '');
    $re = $rest ? 'Sag: noch eine Idee. Oder: stopp.' : null;
  }
  if (!$rest && !$g['fehlt']) alexaSay($text);
  alexaSay($text, false, $re ?? 'Sag ja oder nein.', $attrs);
}
function alexaKochen(): void {
  global $CFG, $DATA;
  $now = new DateTimeImmutable('now', new DateTimeZone('Europe/Berlin'));
  $h = (int)$now->format('G'); $mi = (int)$now->format('i');
  $mahl = alexaMahlzeit($h, $mi);
  $uhr = "Es ist $h Uhr" . ($mi ? " $mi" : '') . ', ';
  $d = dbRead(); $bald = [];
  $lines = alexaBestand($d, $bald);
  if (!$lines) alexaSay($uhr . 'aber im Vorrat ist noch nichts eingelagert. Lagere erst ein paar Sachen in der App ein, dann kann ich dir etwas vorschlagen.');
  $fallback = function () use ($uhr, $mahl, $bald) {
    $b = array_slice(array_keys($bald), 0, 3);
    alexaSay($uhr . "Zeit $mahl. Ich komme gerade nicht an die Rezeptideen."
      . ($b ? ' Bald verbrauchen solltet ihr ' . alexaJoin($b) . '.' : '') . ' Schau sonst in der App unter: Was kann ich kochen.');
  };
  $key = ($f = $CFG['n8n_key_file'] ?? '') ? trim((string)@file_get_contents($f)) : '';
  if ($key === '') $fallback();
  // gemeinsame Grenze mit der App: 20 Vorschläge pro Stunde
  $ok = withFile($DATA . '/kochen_log.json', function (&$log, &$ch) {
    $log = array_values(array_filter($log, fn($t) => $t > time() - 3600));
    if (count($log) >= 20) return false;
    $log[] = time(); $ch = true; return true;
  }, []);
  if (!$ok) alexaSay($uhr . 'aber für diese Stunde habe ich schon genug Ideen geliefert. Frag mich später noch einmal.');

  $system = 'Du bist ein Hobbykoch und schlägst einer Familie in Deutschland per Sprachassistent vor, was sie jetzt essen kann. '
    . "Es ist gerade $h:" . sprintf('%02d', $mi) . " Uhr, also passt etwas $mahl. Schlage 3 verschiedene, alltagstaugliche Gerichte vor, "
    . 'die zur Tageszeit passen und möglichst viel aus dem Bestand nutzen; Zutaten mit „BALD VERBRAUCHEN“ bevorzugt. '
    . 'Salz, Pfeffer, Öl, Zucker, Mehl und Wasser gelten als vorhanden. Was sonst fehlt, unter "fehlt" (höchstens 2 Dinge, kurze Namen wie „Parmesan“). '
    . 'Antworte NUR mit kompaktem JSON ohne Markdown: {"gerichte":[{"titel":"kurzer Name","dauer_min":20,"warum":"ein kurzer Satz mit höchstens 15 Wörtern, z. B. welche bald ablaufende Zutat verbraucht wird","fehlt":["..."]}]}. '
    . 'Titel und Sätze müssen sich gut vorlesen lassen: keine Abkürzungen, keine Klammern, keine Sonderzeichen. Sprich die Familie mit „ihr“ an, nie mit „Sie“.';
  global $EMAIL;
  $user = "Unser Vorrat:\n" . implode("\n", array_slice($lines, 0, 120)) . foodPrefsPrompt($d, $EMAIL === 'alexa' ? '' : $EMAIL);
  $ch = curl_init('https://n8n.miami17.de/webhook/taktik-ai');
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_TIMEOUT => 6, CURLOPT_CONNECTTIMEOUT => 2,   // Alexa wartet nur etwa 8 Sekunden
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Taktik-Key: ' . $key],
    CURLOPT_POSTFIELDS => json_encode(['type' => 'training', 'max_tokens' => 500, 'system' => $system,
      'messages' => [['role' => 'user', 'content' => $user]]], JSON_UNESCAPED_UNICODE),
  ]);
  $raw = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
  $res = is_string($raw) ? json_decode($raw, true) : null;
  if (!is_array($res) || $code >= 400) { @file_put_contents($DATA . '/alexa.log', date('Y-m-d H:i:s') . " Kochen: KI nicht erreichbar ($code)\n", FILE_APPEND); $fallback(); }
  $text = ''; foreach ($res['content'] ?? [] as $c) if (($c['type'] ?? '') === 'text') $text .= $c['text'];
  $i = strpos($text, '{'); $j = strrpos($text, '}');
  $data = ($i !== false && $j > $i) ? json_decode(substr($text, $i, $j - $i + 1), true) : null;
  $clean = fn($s, $n) => mb_substr(trim(preg_replace('/[\[\]{}()*#_<>"]/u', '', (string)$s)), 0, $n);
  $ideen = [];
  foreach (is_array($data['gerichte'] ?? null) ? $data['gerichte'] : [] as $g) {
    if (!is_array($g) || empty($g['titel'])) continue;
    $ideen[] = ['titel' => $clean($g['titel'], 80), 'dauer' => max(0, min(240, (int)($g['dauer_min'] ?? 0))), 'warum' => $clean($g['warum'] ?? '', 160),
      'fehlt' => array_values(array_slice(array_filter(array_map(fn($x) => is_scalar($x) ? $clean($x, 40) : '', (array)($g['fehlt'] ?? [])), 'strlen'), 0, 2))];
  }
  if (!$ideen) $fallback();
  alexaGerichtSagen($uhr . "Zeit $mahl. Mein Vorschlag: ", $ideen[0], array_slice($ideen, 1, 2));
}

// ---------- Wer spricht? (Alexa-Stimmprofile) ----------
// Mit Stimmprofil schickt Alexa eine feste Kennung pro Person (personId), aber keinen Namen.
// „Ich bin Annett“ verknüpft sie einmalig mit der Anmeldung annett@… der App (Datei alexa_personen.json).
function alexaPersonen(): array { global $DATA; return readFileJson($DATA . '/alexa_personen.json', []); }
function alexaAnzeigename(string $email): string { return mb_convert_case(explode('@', $email)[0], MB_CASE_TITLE); }
function alexaIchBin(string $personId, string $name): void {
  global $DATA;
  if ($personId === '') alexaSay('Ich erkenne deine Stimme noch nicht. Richte in der Alexa-App unter Mehr, Einstellungen, Ihr Profil ein Stimmprofil ein. Danach sag mir noch einmal, wer du bist.');
  if (trim($name) === '') alexaSay('Wie heißt du?', false, 'Sag zum Beispiel: ich bin Annett.');
  $k = alexaKey($name); $hit = null;
  foreach (array_keys(users()) as $email) { $lk = alexaKey(explode('@', $email)[0]); if ($lk === $k || ($k !== '' && str_starts_with($lk, $k))) { $hit = $email; break; } }
  if (!$hit) alexaSay('Ich finde niemanden mit dem Namen ' . $name . ' in der App. Angemeldet sind '
    . alexaJoin(array_map('alexaAnzeigename', array_keys(users()))) . '.');
  // Gesperrt: eine Stimme gehört genau einer Person, und eine Person hat genau eine Stimme.
  // Umbiegen per Sprache geht nicht; lösen nur mit der eigenen Stimme („vergiss wer ich bin“) oder in der App.
  $res = withFile($DATA . '/alexa_personen.json', function (&$p, &$ch) use ($personId, $hit) {
    if (isset($p[$personId])) return $p[$personId]['email'] === $hit ? 'schon' : 'andere:' . $p[$personId]['email'];
    foreach ($p as $id => $x) if ($x['email'] === $hit) return 'vergeben';
    $p[$personId] = ['email' => $hit, 'seit' => date('c')]; $ch = true; return 'ok';
  }, []);
  $n = alexaAnzeigename($hit);
  if ($res === 'schon') alexaSay("Ich weiß schon, dass du $n bist.");
  if (str_starts_with($res, 'andere:')) alexaSay('Deine Stimme gehört schon zu ' . alexaAnzeigename(substr($res, 7)) . '. Wenn das falsch ist, sag zuerst: vergiss wer ich bin.');
  if ($res === 'vergeben') alexaSay("$n ist schon mit einer anderen Stimme verknüpft. Ändern geht nur in der Inventar-App unter Einstellungen.");
  alexaSay("Hallo $n! Ab jetzt erkenne ich dich an deiner Stimme. Was du auf die Liste setzt, steht dann unter deinem Namen.");
}

// ---------- Essensvorlieben: „Ich esse keinen Fisch“, „Annett mag Nudeln“ ----------
// Für wen? Genannter Name („Lillien isst keinen Spinat“), sonst die erkannte Stimme.
function alexaFuerWen(array $req, string $person): string {
  $slot = $req['request']['intent']['slots']['name'] ?? [];
  $name = trim((string)($slot['resolutions']['resolutionsPerAuthority'][0]['values'][0]['value']['name'] ?? $slot['value'] ?? ''));
  if ($name === '') return $person;
  $k = alexaKey($name);
  foreach (array_keys(users()) as $e) { $lk = alexaKey(explode('@', $e)[0]); if ($lk === $k || ($k !== '' && str_starts_with($lk, $k))) return $e; }
  alexaSay("Ich finde niemanden mit dem Namen $name in der App. Angemeldet sind " . alexaJoin(array_map('alexaAnzeigename', array_keys(users()))) . '.');
}
function alexaVorlieben(string $intent, array $req, string $person, string $slot): void {
  $wer = alexaFuerWen($req, $person);
  $genannt = trim((string)($req['request']['intent']['slots']['name']['value'] ?? '')) !== '';
  if ($wer === '') alexaSay('Ich weiß noch nicht, wer du bist. Sag zuerst: ich bin, und deinen Namen. Oder sag zum Beispiel: Frank isst keinen Fisch.', false, 'Sag zum Beispiel: ich bin Frank.');
  $name = alexaAnzeigename($wer);
  $du = !$genannt && $wer === $person;                                   // spricht über sich selbst
  if ($intent === 'PrefListIntent') {
    $p = foodPrefsAll(dbRead())[$wer] ?? ['mag' => [], 'magNicht' => []];
    if (!$p['mag'] && !$p['magNicht']) alexaSay(($du ? 'Von dir' : "Von $name") . ' weiß ich noch nichts. Sag zum Beispiel: ' . ($du ? 'ich esse keinen Fisch.' : "$name isst keinen Fisch."));
    $t = [];
    if ($p['magNicht']) $t[] = ($du ? 'Du isst nicht: ' : "$name isst nicht: ") . alexaJoin($p['magNicht']) . '.';
    if ($p['mag']) $t[] = ($du ? 'Du magst gern: ' : "$name mag gern: ") . alexaJoin($p['mag']) . '.';
    alexaSay(implode(' ', $t));
  }
  $slot = preg_replace('/^\s*(?:keinen|keinem|keiner|keines|keine|kein|so gerne|so gern|sehr gerne|sehr gern|gerne|gern)\b\s*/iu', '', $slot);   // „keinen Fisch“ -> „Fisch“
  $slot = preg_replace('/\s+(?:und\s+)?(?:keinen|keinem|keiner|keines|keine|kein|auch kein\w*)\b\s*/iu', ', ', $slot);   // „Fisch keinen Spinat“ -> „Fisch, Spinat“
  $items = array_map(fn($x) => $x['name'], alexaParse($slot));
  if (!$items) alexaSay('Was genau?', false, 'Sag zum Beispiel: ich esse keinen Fisch.');
  $liste = alexaJoin($items);
  if ($intent === 'PrefNoIntent') {
    foodPrefsChange($wer, 'magNicht', $items);
    alexaSay("Okay, ich merke mir: $liste " . ($du ? 'isst du' : "isst $name") . ' nicht. Das lasse ich bei Kochvorschlägen weg.');
  }
  if ($intent === 'PrefYesIntent') {
    foodPrefsChange($wer, 'mag', $items);
    alexaSay("Okay, ich merke mir: $liste " . ($du ? 'magst du' : "mag $name") . ' gern.');
  }
  if ($intent === 'PrefUndoIntent') {
    foodPrefsChange($wer, 'magNicht', [], $items);
    alexaSay("Okay, $liste kommt bei " . ($du ? 'dir' : $name) . ' wieder in Frage.');
  }
}

// ---------- Anfrage beantworten ----------
function alexaHandle(string $raw, bool $verify = true): void {
  global $EMAIL, $DATA;
  $req = $verify ? alexaVerify($raw) : json_decode($raw, true);
  $personId = (string)($req['context']['System']['person']['personId'] ?? '');
  $person = $personId !== '' ? (alexaPersonen()[$personId]['email'] ?? '') : '';
  if ($person !== '' && !isset(users()[$person])) $person = '';         // Anmeldung inzwischen gelöscht
  $EMAIL = $person !== '' ? $person : 'alexa';                         // Absender auf der Liste und in Push-Nachrichten
  $type = $req['request']['type'] ?? '';
  $intent = $req['request']['intent']['name'] ?? '';
  $slot = trim((string)($req['request']['intent']['slots']['artikel']['value'] ?? $req['request']['intent']['slots']['essen']['value'] ?? ''));
  $wer = $person !== '' ? alexaAnzeigename($person) : ($personId !== '' ? 'unbekannte Stimme' : 'ohne Stimmprofil');
  @file_put_contents($DATA . '/alexa.log', date('Y-m-d H:i:s') . " [$wer] $type $intent $slot\n", FILE_APPEND);

  // „Alexa, Inventar“ -> kurz nachfragen; danach einfach „Käse“ sagen, auch mehrmals hintereinander
  if ($type === 'LaunchRequest') alexaSay(($person !== '' ? 'Hallo ' . alexaAnzeigename($person) . ', was brauchst du?' : 'Was brauchst du?'), false,
    'Sag einfach, was auf die Liste soll, zum Beispiel Käse. Oder frag: haben wir noch Nudeln?', ['frage' => 'mehr']);
  if ($type === 'IntentRequest' && $intent === 'IAmIntent') alexaIchBin($personId, trim((string)($req['request']['intent']['slots']['name']['resolutions']['resolutionsPerAuthority'][0]['values'][0]['value']['name']
    ?? $req['request']['intent']['slots']['name']['value'] ?? '')));   // Schreibvariante („Lilien“) -> Name aus der Liste („Lillien“)
  if ($type === 'IntentRequest' && $intent === 'WhoAmIIntent') {
    if ($person !== '') alexaSay('Du bist ' . alexaAnzeigename($person) . '.');
    alexaSay($personId === '' ? 'Ich erkenne deine Stimme noch nicht. Dafür braucht jede Person in der Alexa-App ein eigenes Stimmprofil.'
      : 'Deine Stimme kenne ich, aber noch nicht deinen Namen. Sag: ich bin, und dann deinen Namen.', false, 'Sag zum Beispiel: ich bin Annett.');
  }
  if ($type === 'IntentRequest' && $intent === 'ForgetMeIntent') {
    if ($personId !== '') withFile($DATA . '/alexa_personen.json', function (&$p, &$ch) use ($personId) { unset($p[$personId]); $ch = true; }, []);
    alexaSay('Okay, ich habe vergessen, wer du bist. Deine Einträge stehen jetzt wieder unter Alexa.');
  }
  if ($type === 'SessionEndedRequest') alexaSay('', true);
  if ($type !== 'IntentRequest') alexaSay('Das habe ich nicht verstanden.');

  $attrs = $req['session']['attributes'] ?? [];
  $ortSlot = trim((string)($req['request']['intent']['slots']['ort']['value'] ?? ''));

  if ($intent === 'AddItemsIntent') {
    // Menge und Einheit kommen in eigenen Feldern („zwei“, „Liter“, „Milch“); bis zu drei Artikel mit eigener Menge
    $sl = $req['request']['intent']['slots'] ?? [];
    $sv = fn(string $n) => trim((string)($sl[$n]['value'] ?? ''));
    $zahl = fn(string $n) => is_numeric($sv($n)) ? $sv($n) : '';
    $zeilen = [];
    foreach (['', '_b', '_c'] as $k) { $z = trim($zahl('menge' . $k) . ' ' . $sv('einheit' . $k) . ' ' . $sv('artikel' . $k)); if ($z !== '') $zeilen[] = $z; }
    if ($zeilen) $slot = implode(' und ', $zeilen);
    $items = alexaParse($slot);
    if (!$items) alexaSay('Was soll auf die Liste?', false, 'Sag zum Beispiel: Milch und Brot.');
    $satz = alexaAdd($items);
    // im Gespräch (nach „Alexa, Inventar“): offen bleiben für den nächsten Artikel
    if (($req['session']['new'] ?? true) === false) alexaSay($satz . ' Noch etwas?', false, 'Noch etwas für die Liste? Sag einfach den Artikel, oder nein.', ['frage' => 'mehr']);
    alexaSay($satz);
  }
  // „Noch etwas?“ – ja: weiter, nein: fertig
  if (($attrs['frage'] ?? '') === 'mehr') {
    if ($intent === 'AMAZON.YesIntent') alexaSay('Was noch?', false, 'Sag einfach den Artikel.', ['frage' => 'mehr']);
    if (in_array($intent, ['AMAZON.NoIntent', 'AMAZON.StopIntent', 'AMAZON.CancelIntent'], true)) alexaSay('Okay.');
  }
  if (in_array($intent, ['PrefNoIntent', 'PrefYesIntent', 'PrefUndoIntent', 'PrefListIntent'], true))
    alexaVorlieben($intent, $req, $person, trim((string)($req['request']['intent']['slots']['essen']['value'] ?? '')));
  if ($intent === 'CookIntent') alexaKochen();
  // „Möchtest du noch eine Idee?“ – ja = nächste Idee, nein = fertig
  if (($attrs['frage'] ?? '') === 'idee') {
    if ($intent === 'AMAZON.YesIntent') $intent = 'MoreIdeaIntent';
    elseif ($intent === 'AMAZON.NoIntent') alexaSay('Okay, guten Appetit!');
  }
  // „noch eine Idee“ (oder „nein“ auf die Einkaufslisten-Frage, wenn noch Ideen da sind)
  if ($intent === 'MoreIdeaIntent' || ($intent === 'AMAZON.NoIntent' && !empty($attrs['ideen']))) {
    $rest = array_values(array_filter((array)($attrs['ideen'] ?? []), 'is_array'));
    if (!$rest) alexaSay($intent === 'AMAZON.NoIntent' ? 'Okay.' : 'Mehr Ideen habe ich gerade nicht. Schau sonst in der App unter: Was kann ich kochen.');
    $g = $rest[0];
    $g = ['titel' => (string)($g['titel'] ?? ''), 'dauer' => (int)($g['dauer'] ?? 0), 'warum' => (string)($g['warum'] ?? ''),
      'fehlt' => array_values(array_filter((array)($g['fehlt'] ?? []), 'is_string'))];
    alexaGerichtSagen(($intent === 'AMAZON.NoIntent' ? 'Okay. ' : '') . 'Oder: ', $g, array_slice($rest, 1));
  }
  // Gekauftes verräumen: „Milch in den Kühlschrank“, „was muss ich verräumen?“, Antwort auf „Wohin?“ und „Soll ich alles einräumen?“
  if (in_array($intent, ['StoreIntent', 'OrtIntent'], true) || (($attrs['frage'] ?? '') === 'raeumen' && in_array($intent, ['AMAZON.YesIntent', 'AMAZON.NoIntent'], true)))
    alexaVerraeumen($intent, $slot, $ortSlot, $attrs);
  // Antwort auf „Soll ich … auf die Einkaufsliste setzen?“
  if ($intent === 'AMAZON.YesIntent') {
    $names = array_values(array_filter((array)($attrs['angebot'] ?? []), 'is_string'));
    if (!$names) alexaSay('Was soll auf die Liste?', false, 'Sag zum Beispiel: Milch und Brot.');
    $cat = alexaCatalog();
    alexaSay(alexaAdd(array_map(fn($n) => ['name' => mb_substr($n, 0, 80), 'qty' => 1, 'cat' => $cat['catOf'][$n] ?? ''], array_slice($names, 0, 10))));
  }
  if ($intent === 'AMAZON.NoIntent' && !empty($attrs['angebot'])) alexaSay('Okay.');
  if ($intent === 'InCartIntent') {
    $items = alexaParse($slot);
    if (!$items) alexaSay('Was liegt im Korb?', false, 'Sag zum Beispiel: Milch ist im Korb.');
    alexaImKorb($items);
  }
  if ($intent === 'MinSetIntent' || $intent === 'MinOffIntent') {
    if ($slot === '') alexaSay('Wovon soll immer etwas da sein?', false, 'Sag zum Beispiel: ich will immer zwei Milch haben.');
    $zahl = (int)($req['request']['intent']['slots']['zahl']['value'] ?? 0);
    if ($intent === 'MinSetIntent' && $zahl < 1) alexaSay('Wie viele sollen es mindestens sein?', false, 'Sag zum Beispiel: immer zwei Milch.');
    alexaMindest($slot, $intent === 'MinOffIntent' ? 0 : $zahl);
  }
  if ($intent === 'ExpireIntent') alexaAblauf();
  if ($intent === 'StockCheckIntent') {
    if ($slot === '') alexaSay('Wonach soll ich im Vorrat schauen?', false, 'Frag zum Beispiel: haben wir noch Milch?');
    $d = dbRead(); $ort = alexaOrtSlot($ortSlot); $missing = []; $answers = [];
    $parts = alexaParse($slot);
    $parts = array_slice($parts ?: [['name' => $slot]], 0, 5);
    foreach ($parts as $x) $answers[] = alexaCheckOne($d, $x['name'], $ort, $missing, count($parts) > 1);
    $text = implode(' ', $answers);
    if ($missing) alexaSay($text . ' Soll ich ' . alexaJoin($missing) . ' im Inventar auf die Einkaufsliste setzen?', false,
      'Soll ich ' . alexaJoin($missing) . ' auf die Einkaufsliste setzen? Sag ja oder nein.', ['angebot' => $missing]);
    alexaSay($text);
  }
  if ($intent === 'StockListIntent') {
    $d = dbRead(); $ort = alexaOrtSlot($ortSlot);
    $stock = alexaStock($d, $ort === '' ? null : $ort);
    $inbox = count($d['pantry_inbox'] ?? []);
    $extra = $inbox && $ort === '' ? ' ' . ($inbox === 1 ? 'Ein gekaufter Artikel ist' : "$inbox gekaufte Artikel sind") . ' noch nicht verräumt.' : '';
    if (!$stock) alexaSay(($ort !== '' ? 'Es ist nichts ' . alexaOrt($ort) . '.' : 'Im Vorrat ist gerade nichts.') . $extra);
    $say = fn(array $list) => alexaJoin(array_map(fn($e) => alexaMenge($e['qty'], $e['name']), $list));
    if ($ort !== '') {
      $n = count($stock);
      alexaSay(ucfirst(alexaOrt($ort)) . ($n === 1 ? ' ist: ' : " sind $n Sachen: ") . $say(array_slice($stock, 0, 25)) . ($n > 25 ? ' und noch ' . ($n - 25) . ' weitere.' : '.'));
    }
    // ganzer Vorrat: nach Lagerort gegliedert
    $byOrt = [];
    foreach ($d['pantry_items'] ?? [] as $l) $byOrt[(string)($l['location'] ?? '')] = true;
    $order = array_merge(array_keys(ALEXA_ORTE), array_diff(array_keys($byOrt), array_keys(ALEXA_ORTE)));
    $sentences = []; $total = 0;
    foreach ($order as $o) {
      if (!isset($byOrt[$o])) continue;
      $list = alexaStock($d, $o); if (!$list) continue;
      $total += count($list);
      $sentences[] = ucfirst(alexaOrt($o)) . ': ' . $say(array_slice($list, 0, 15)) . (count($list) > 15 ? ' und noch ' . (count($list) - 15) . ' weitere' : '') . '.';
    }
    alexaSay(implode(' ', $sentences) . $extra);
  }
  if ($intent === 'UseItemIntent') {
    $sl = $req['request']['intent']['slots'] ?? [];
    $m = trim((string)($sl['menge']['value'] ?? ''));
    alexaVorratNehmen($slot, is_numeric($m) ? (float)$m : 1.0, trim((string)($sl['einheit']['value'] ?? '')));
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
  if ($intent === 'AMAZON.HelpIntent') alexaSay('Sag zum Beispiel: setz Milch und Brot auf die Liste. Oder: was steht auf der Liste? Oder: haben wir noch Nudeln? Oder: was ist im Kühlschrank?', false, 'Was möchtest du wissen?');
  if (in_array($intent, ['AMAZON.StopIntent', 'AMAZON.CancelIntent', 'AMAZON.NoIntent'], true)) alexaSay('Bis später.');
  alexaSay('Das habe ich nicht verstanden. Sag zum Beispiel: setz Milch auf die Liste.', false, 'Was soll auf die Liste?');
}
