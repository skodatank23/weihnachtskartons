<?php
// Weihnachtskartons + Vorrat – Server-Teil für den eigenen Server.
// Aufruf: api.php?r=/boxes  (Bearer-Token aus /login). Fotos über signierte Links: api.php?r=/photo&p=..&e=..&s=..
// Daten liegen außerhalb des Web-Ordners (siehe kartons-config.php): db.json, users.json, sessions.json, photos/, backups/.
declare(strict_types=1);

$cfgFile = getenv('KARTONS_CONFIG') ?: dirname(__DIR__) . '/kartons-config.php';
if (!is_file($cfgFile)) { http_response_code(500); exit('{"error":"Konfiguration fehlt"}'); }
$CFG = require $cfgFile;
$DATA = rtrim($CFG['data_dir'], '/\\');
$SECRET = $CFG['secret'];
@mkdir($DATA . '/photos', 0750, true);
@mkdir($DATA . '/backups', 0750, true);

const LOCATIONS = ['Vorratskammer', 'Kühlschrank', 'Gefriertruhe'];
const SESSION_DAYS = 365;   // gleitend: jede Nutzung verlängert wieder auf 365 Tage

// ---------- Helfer ----------
function out($data, int $status = 200): void {
  http_response_code($status);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  exit;
}
function fail(string $msg, int $status = 400): void { out(['error' => $msg], $status); }
// Antwort sofort an das Handy schicken, danach (ohne dass jemand wartet) noch etwas erledigen, z. B. Push senden
function outThen($data, callable $after): void {
  http_response_code(200);
  header('Content-Type: application/json; charset=utf-8');
  header('Cache-Control: no-store');
  echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
  if (function_exists('fastcgi_finish_request')) fastcgi_finish_request();
  try { $after(); } catch (Throwable $e) { error_log('Inventar Push: ' . $e->getMessage()); }
  exit;
}
function str($v, int $max = 500): string { return is_string($v) ? mb_substr(trim($v), 0, $max) : ''; }
function qty($v): int { $n = (int)$v; return max(1, min(9999, $n ?: 1)); }
function uuid(): string { $b = random_bytes(16); $b[6] = chr(ord($b[6]) & 0x0f | 0x40); $b[8] = chr(ord($b[8]) & 0x3f | 0x80); return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($b), 4)); }
function now(): string { return gmdate('Y-m-d\TH:i:s.v\Z'); }
function body(): array { $j = json_decode(file_get_contents('php://input') ?: '{}', true); return is_array($j) ? $j : []; }
function isoDate($v): ?string { return is_string($v) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $v) ? $v : null; }

// JSON-Datei mit Sperre lesen/ändern (alle Änderungen laufen nacheinander)
function withFile(string $file, callable $fn, $default) {
  $h = fopen($file, 'c+'); if (!$h) fail('Speicher nicht erreichbar.', 500);
  flock($h, LOCK_EX);
  $raw = stream_get_contents($h);
  $data = $raw ? json_decode($raw, true) : $default;
  if (!is_array($data)) { flock($h, LOCK_UN); fclose($h); fail('Datenfehler.', 500); }
  $changed = false;
  $result = $fn($data, $changed);
  if ($changed) { ftruncate($h, 0); rewind($h); fwrite($h, json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)); fflush($h); }
  flock($h, LOCK_UN); fclose($h);
  return $result;
}
function readFileJson(string $file, $default) { $raw = @file_get_contents($file); $d = $raw ? json_decode($raw, true) : null; return is_array($d) ? $d : $default; }
$EMPTY = ['boxes' => [], 'items' => [], 'pantry_products' => [], 'pantry_items' => []];
function db(callable $fn) { global $DATA, $EMPTY; return withFile($DATA . '/db.json', $fn, $EMPTY); }
function dbRead(): array { global $DATA, $EMPTY; return readFileJson($DATA . '/db.json', $EMPTY) + $EMPTY; }

// Tägliche Sicherung (die letzten 30 Tage)
function dailyBackup(): void {
  global $DATA;
  $f = $DATA . '/backups/db_' . date('Y-m-d') . '.json';
  if (!is_file($f) && is_file($DATA . '/db.json')) {
    @copy($DATA . '/db.json', $f);
    foreach (glob($DATA . '/backups/db_*.json') as $old) if (filemtime($old) < time() - 30 * 86400) @unlink($old);
  }
}

// ---------- Anmeldung ----------
function users(): array { global $DATA; return readFileJson($DATA . '/users.json', []); }
function auth(): string {
  global $DATA;
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (!preg_match('/^Bearer\s+([a-f0-9]{64})$/', $h, $m)) fail('Bitte anmelden.', 401);
  $hash = hash('sha256', $m[1]);
  $sessions = readFileJson($DATA . '/sessions.json', []);
  $s = $sessions[$hash] ?? null;
  if (!$s || $s['until'] < time() || !isset(users()[$s['email']])) fail('Bitte neu anmelden.', 401);
  // Angemeldet bleiben: höchstens einmal am Tag die Laufzeit wieder auf volle Länge setzen
  if ($s['until'] < time() + (SESSION_DAYS - 1) * 86400) {
    withFile($DATA . '/sessions.json', function (&$all, &$ch) use ($hash) {
      if (isset($all[$hash])) { $all[$hash]['until'] = time() + SESSION_DAYS * 86400; $ch = true; }
    }, []);
  }
  return $s['email'];
}
// einfache Bremse gegen Durchprobieren: max. 10 Fehlversuche pro Stunde und Adresse
function throttleCheck(): void {
  global $DATA;
  $ip = $_SERVER['REMOTE_ADDR'] ?? '?';
  $tooMany = withFile($DATA . '/login_fails.json', function (&$f, &$ch) use ($ip) {
    $f = array_filter($f, fn($t) => $t > time() - 3600); $ch = true;
    return count(array_filter(array_keys($f), fn($k) => str_starts_with($k, $ip . '|'))) >= 10;
  }, []);
  if ($tooMany) fail('Zu viele Versuche. Bitte in einer Stunde nochmal.', 429);
}
function throttleFail(): void {
  global $DATA;
  $ip = $_SERVER['REMOTE_ADDR'] ?? '?';
  withFile($DATA . '/login_fails.json', function (&$f, &$ch) use ($ip) { $f[$ip . '|' . bin2hex(random_bytes(4))] = time(); $ch = true; }, []);
  usleep(400000);
}
function login(array $b): void {
  $email = strtolower(str($b['email'] ?? '', 200)); $pw = (string)($b['password'] ?? '');
  throttleCheck();
  $u = users()[$email] ?? null;
  if (!$u || empty($u['hash']) || !password_verify($pw, $u['hash'])) { throttleFail(); fail('E-Mail oder Passwort stimmt nicht.', 400); }
  startSession($email);
}
// Anmelde-Link einlösen: gilt nur einmal und höchstens 7 Tage (angelegt mit user.php link <name>)
function redeem(array $b): void {
  global $DATA;
  throttleCheck();
  $code = (string)($b['code'] ?? '');
  $who = preg_match('/^[a-f0-9]{64}$/', $code) ? withFile($DATA . '/invites.json', function (&$inv, &$ch) use ($code) {
    $inv = array_filter($inv, fn($x) => $x['until'] > time()); $ch = true;
    $h = hash('sha256', $code);
    if (!isset($inv[$h])) return null;
    $who = $inv[$h]['email']; unset($inv[$h]);            // nur einmal benutzbar
    return $who;
  }, []) : null;
  if (!$who || !isset(users()[$who])) { throttleFail(); fail('Dieser Anmelde-Link wurde schon benutzt oder ist abgelaufen. Bitte lass dir einen neuen schicken.', 400); }
  startSession($who);
}
function startSession(string $email): void {
  global $DATA;
  $token = bin2hex(random_bytes(32));
  $until = time() + SESSION_DAYS * 86400;
  withFile($DATA . '/sessions.json', function (&$s, &$ch) use ($token, $email, $until) {
    $s = array_filter($s, fn($x) => $x['until'] > time());
    $s[hash('sha256', $token)] = ['email' => $email, 'until' => $until]; $ch = true;
  }, []);
  out(['token' => $token, 'email' => $email, 'expiresAt' => $until * 1000]);
}
function logout(): void {
  global $DATA;
  $h = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
  if (preg_match('/^Bearer\s+([a-f0-9]{64})$/', $h, $m)) {
    withFile($DATA . '/sessions.json', function (&$s, &$ch) use ($m) { unset($s[hash('sha256', $m[1])]); $ch = true; }, []);
  }
  out(['ok' => true]);
}

// ---------- Fotos ----------
// Name wie "itemId/zufall" → Dateien "<name>.jpg" (groß) und "<name>_t.jpg" (Vorschau)
function photoPath(string $rel): string {
  global $DATA;
  if (!preg_match('#^[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)*(_t)?\.jpg$#', $rel)) fail('Ungültiger Pfad.');
  return $DATA . '/photos/' . $rel;
}
function saveUpload(string $field, string $rel): void {
  $f = $_FILES[$field] ?? null;
  if (!$f || $f['error'] !== UPLOAD_ERR_OK) fail('Foto fehlt oder ist zu groß.');
  if ($f['size'] > 10 * 1024 * 1024) fail('Foto ist zu groß.');
  $head = file_get_contents($f['tmp_name'], false, null, 0, 3);
  if ($head !== "\xFF\xD8\xFF") fail('Nur JPEG-Bilder.');
  $dest = photoPath($rel);
  @mkdir(dirname($dest), 0750, true);
  if (!move_uploaded_file($f['tmp_name'], $dest)) fail('Foto konnte nicht gespeichert werden.', 500);
}
function deletePhotos(array $names): void {
  global $DATA;
  foreach ($names as $n) foreach (['.jpg', '_t.jpg'] as $suf) {
    $p = photoPath($n . $suf); if (is_file($p)) @unlink($p);
    $o = $DATA . '/photos_original/' . $n . $suf; if (is_file($o)) @unlink($o);
  }
}
// Neues Foto zum Freistellen vormerken (freisteller.py, ausgelöst von inventar-freisteller.path)
function queueCutout(string $name): void {
  global $DATA;
  @mkdir($DATA . '/freistellen', 0770, true);
  @touch($DATA . '/freistellen/' . str_replace('/', '__', $name));
}
function sign(string $rel, int $exp): string { global $SECRET; return hash_hmac('sha256', $rel . '|' . $exp, $SECRET); }
function servePhoto(): void {
  $rel = (string)($_GET['p'] ?? ''); $exp = (int)($_GET['e'] ?? 0); $sig = (string)($_GET['s'] ?? '');
  if ($exp < time() || !hash_equals(sign($rel, $exp), $sig)) { http_response_code(403); exit; }
  $p = photoPath($rel);
  if (!is_file($p)) { http_response_code(404); exit; }
  header('Content-Type: image/jpeg');
  header('Content-Length: ' . filesize($p));
  header('Cache-Control: private, max-age=3000');
  readfile($p); exit;
}

// ---------- Kartons ----------
function sortBoxes(array &$boxes): void {
  usort($boxes, function ($a, $b) {
    if (is_numeric($a['number']) && is_numeric($b['number']) && (float)$a['number'] !== (float)$b['number']) return (float)$a['number'] <=> (float)$b['number'];
    return strnatcasecmp($a['number'], $b['number']);
  });
}
function summary(array $b, array $items): array {
  $own = array_values(array_filter($items, fn($i) => $i['boxId'] === $b['id']));
  $cover = null; foreach ($own as $i) if ($i['photos']) { $cover = $i['photos'][0]; break; }
  return $b + ['itemCount' => count($own), 'cover' => $cover, 'preview' => array_values(array_filter(array_map(fn($i) => $i['name'], array_slice($own, 0, 4))))];
}
function numberTaken(array $boxes, string $n, ?string $except = null): bool {
  foreach ($boxes as $b) if ($b['id'] !== $except && mb_strtolower($b['number']) === mb_strtolower($n)) return true;
  return false;
}
function findIdx(array $list, string $key, string $val): int { foreach ($list as $i => $x) if ($x[$key] === $val) return $i; return -1; }

// ---------- Router ----------
$r = '/' . trim((string)($_GET['r'] ?? ''), '/');
$m = $_SERVER['REQUEST_METHOD'];
$parts = array_map('rawurldecode', array_values(array_filter(explode('/', $r), 'strlen')));

if ($r === '/photo') servePhoto();
if ($r === '/login' && $m === 'POST') login(body());
if ($r === '/redeem' && $m === 'POST') redeem(body());
if ($r === '/logout' && $m === 'POST') logout();
if ($r === '/ping') out(['ok' => true]);

// Alexa-Skill: eigene Prüfung über Amazons Unterschrift statt Familien-Anmeldung (siehe alexa_lib.php)
if ($r === '/alexa' && $m === 'POST') { require __DIR__ . '/alexa_lib.php'; alexaHandle(file_get_contents('php://input')); }

$EMAIL = auth();
dailyBackup();

// Signierte Foto-Links (1 Stunde)
if ($r === '/sign' && $m === 'POST') {
  $exp = time() + 3600; $res = [];
  foreach ((array)(body()['paths'] ?? []) as $p) {
    $p = (string)$p;
    $ok = preg_match('#^[a-zA-Z0-9_-]+(/[a-zA-Z0-9_-]+)*(_t)?\.jpg$#', $p) && is_file($DATA . '/photos/' . $p);
    // v = Änderungszeit, damit ein freigestelltes oder zurückgeholtes Foto nicht aus dem Browser-Speicher kommt
    $res[] = ['path' => $p, 'url' => $ok ? 'api.php?r=/photo&p=' . rawurlencode($p) . '&e=' . $exp . '&s=' . sign($p, $exp) . '&v=' . filemtime($DATA . '/photos/' . $p) : ''];
  }
  out($res);
}

// --- Benachrichtigungen (Erinnerung ans MHD, neue Sachen auf der Einkaufsliste) ---
// Einstellungen je Gerät in push_subs.json: prefs.mhd / prefs.shop (fehlt = an)
function pushToOthers(string $kind, array $payload): void {
  global $DATA, $CFG, $EMAIL;
  $file = $DATA . '/push_subs.json';
  $subs = array_filter(readFileJson($file, []), fn($x) => ($x['email'] ?? '') !== $EMAIL && (($x['prefs'][$kind] ?? true) !== false));
  if (!$subs) return;
  require_once __DIR__ . '/push_lib.php';
  $r = sendPush(array_values($subs), $payload, $CFG);
  if ($r['gone']) withFile($file, function (&$s, &$ch) use ($r) { foreach ($r['gone'] as $ep) unset($s[hash('sha256', $ep)]); $ch = true; }, []);
}
// Neue Artikel auf der Einkaufsliste: kurz hintereinander Hinzugefügtes landet in EINER Nachricht, die sich aktualisiert
function notifyShop(array $names): void {
  global $DATA, $EMAIL;
  if (!$names) return;
  $all = withFile($DATA . '/shop_push.json', function (&$q, &$ch) use ($names, $EMAIL) {
    $e = $q[$EMAIL] ?? null;
    if (!$e || $e['last'] < time() - 15 * 60) $e = ['names' => [], 'last' => 0];
    foreach ($names as $n) if (!in_array($n, $e['names'], true)) $e['names'][] = $n;
    $e['last'] = time(); $q[$EMAIL] = $e; $ch = true; return $e['names'];
  }, []);
  $who = preg_match('/@/', $EMAIL) ? explode('@', $EMAIL)[0] : $EMAIL;
  $who = mb_convert_case($who, MB_CASE_TITLE);
  $shown = array_slice($all, 0, 5);
  $body = implode(', ', $shown) . (count($all) > 5 ? ' und ' . (count($all) - 5) . ' weitere' : '');
  pushToOthers('shop', ['title' => "$who hat auf die Einkaufsliste gesetzt", 'body' => $body, 'url' => '#/einkauf',
    'tag' => 'einkauf-' . md5($EMAIL), 'renotify' => true]);
}
if (($parts[0] ?? '') === 'push') {
  $file = $DATA . '/push_subs.json';
  if (($parts[1] ?? '') === 'key' && $m === 'GET') out(['key' => $CFG['vapid_public'] ?? '']);
  if (($parts[1] ?? '') === 'subscribe' && $m === 'POST') {
    $sub = body()['subscription'] ?? null;
    $ep = is_array($sub) ? (string)($sub['endpoint'] ?? '') : '';
    if (!preg_match('#^https://[a-z0-9.-]+/#i', $ep) || empty($sub['keys']['p256dh']) || empty($sub['keys']['auth'])) fail('Ungültige Anmeldung für Benachrichtigungen.');
    withFile($file, function (&$s, &$ch) use ($sub, $ep, $EMAIL) {
      $old = $s[hash('sha256', $ep)]['prefs'] ?? [];
      $s[hash('sha256', $ep)] = ['email' => $EMAIL, 'sub' => ['endpoint' => $ep, 'keys' => ['p256dh' => (string)$sub['keys']['p256dh'], 'auth' => (string)$sub['keys']['auth']]], 'created' => time(), 'prefs' => $old];
      $ch = true;
    }, []);
    out(['ok' => true]);
  }
  if (($parts[1] ?? '') === 'prefs' && $m === 'POST') {
    $b = body(); $key = hash('sha256', (string)($b['endpoint'] ?? ''));
    $res = withFile($file, function (&$s, &$ch) use ($b, $key) {
      if (!isset($s[$key])) return null;
      foreach (['mhd', 'shop'] as $k) if (array_key_exists($k, $b)) { $s[$key]['prefs'][$k] = (bool)$b[$k]; $ch = true; }
      return ['mhd' => $s[$key]['prefs']['mhd'] ?? true, 'shop' => $s[$key]['prefs']['shop'] ?? true];
    }, []);
    out($res ?? ['subscribed' => false]);
  }
  if (($parts[1] ?? '') === 'unsubscribe' && $m === 'POST') {
    $ep = (string)(body()['endpoint'] ?? '');
    withFile($file, function (&$s, &$ch) use ($ep) { unset($s[hash('sha256', $ep)]); $ch = true; }, []);
    out(['ok' => true]);
  }
  if (($parts[1] ?? '') === 'test' && $m === 'POST') {
    $ep = (string)(body()['endpoint'] ?? '');
    $subs = readFileJson($file, []);
    $s = $subs[hash('sha256', $ep)] ?? null;
    if (!$s) fail('Dieses Gerät ist nicht für Benachrichtigungen angemeldet.');
    require_once __DIR__ . '/push_lib.php';
    $r = sendPush([$s], ['title' => 'Inventar', 'body' => 'So sehen die Benachrichtigungen aus. Alles eingerichtet.', 'url' => '#/einkauf'], $CFG);
    out(['ok' => $r['sent'] > 0, 'sent' => $r['sent']]);
  }
}

// --- Essensvorlieben pro Person („Frank isst keinen Fisch“) – für die Kochvorschläge in App und Alexa ---
function foodName(string $email): string { return mb_convert_case(explode('@', $email)[0], MB_CASE_TITLE); }
// alle Familienmitglieder mit ihren Vorlieben: [email => ['name', 'mag' => [], 'magNicht' => []]]
function foodPrefsAll(array $d): array {
  $r = [];
  foreach (array_keys(users()) as $e) {
    $p = $d['food_prefs'][$e] ?? [];
    $r[$e] = ['email' => $e, 'name' => foodName($e), 'mag' => array_values($p['mag'] ?? []), 'magNicht' => array_values($p['magNicht'] ?? [])];
  }
  return $r;
}
// Vorlieben ändern: $add/$remove je Liste ('mag' | 'magNicht'); ein Eintrag steht nie in beiden Listen
function foodPrefsChange(string $email, string $list, array $add, array $remove = []): array {
  return db(function (&$d, &$ch) use ($email, $list, $add, $remove) {
    $p = $d['food_prefs'][$email] ?? ['mag' => [], 'magNicht' => []];
    $other = $list === 'mag' ? 'magNicht' : 'mag';
    $k = fn($s) => mb_strtolower(trim($s));
    foreach ($add as $x) {
      $x = str((string)$x, 60); if ($x === '') continue;
      $p[$other] = array_values(array_filter($p[$other] ?? [], fn($y) => $k($y) !== $k($x)));
      if (!in_array($k($x), array_map($k, $p[$list] ?? []), true)) $p[$list][] = $x;
    }
    foreach ($remove as $x) $p[$list] = array_values(array_filter($p[$list] ?? [], fn($y) => $k($y) !== $k((string)$x)));
    $p['mag'] = array_slice($p['mag'] ?? [], 0, 40); $p['magNicht'] = array_slice($p['magNicht'] ?? [], 0, 40);
    $d['food_prefs'][$email] = $p; $ch = true;
    return $p;
  });
}
// Text für die KI: wer was nicht isst / gern mag; $wer = wer gerade fragt (dessen Abneigungen sind strikt)
function foodPrefsPrompt(array $d, string $wer = ''): string {
  $lines = [];
  foreach (foodPrefsAll($d) as $e => $p) {
    if (!$p['mag'] && !$p['magNicht']) continue;
    $s = '- ' . $p['name'] . ($e === $wer ? ' (fragt gerade)' : '') . ':';
    if ($p['magNicht']) $s .= ' isst NICHT: ' . implode(', ', $p['magNicht']) . '.';
    if ($p['mag']) $s .= ' mag gern: ' . implode(', ', $p['mag']) . '.';
    $lines[] = $s;
  }
  if (!$lines) return '';
  return "\n\nVorlieben der Familie:\n" . implode("\n", $lines)
    . "\nSchlage keine Gerichte mit Zutaten vor, die jemand nicht isst – auch nicht als Beilage oder Soße. "
    . 'Lieblingssachen gern einplanen.' . ($wer !== '' ? ' Die Wünsche der Person, die gerade fragt, sind am wichtigsten.' : '');
}
// Alexa-Stimmen: wer an der Stimme erkannt wird (Kennungen bleiben auf dem Server), Lösen nur hier in der App
if (($parts[0] ?? '') === 'alexa-voices') {
  $file = $DATA . '/alexa_personen.json';
  if ($m === 'GET' && count($parts) === 1) {
    $p = readFileJson($file, []); $r = [];
    foreach (array_keys(users()) as $e) {
      $seit = null; foreach ($p as $x) if (($x['email'] ?? '') === $e) $seit = $x['seit'] ?? null;
      $r[] = ['email' => $e, 'name' => foodName($e), 'seit' => $seit];
    }
    out($r);
  }
  if ($m === 'DELETE' && count($parts) === 2) {
    $e = (string)$parts[1];
    withFile($file, function (&$p, &$ch) use ($e) { foreach ($p as $id => $x) if (($x['email'] ?? '') === $e) { unset($p[$id]); $ch = true; } }, []);
    out(['ok' => true]);
  }
  fail('Nicht gefunden.', 404);
}
// Was Alexa verstanden hat, aber nicht im Katalog steht: ansehen, einem Artikel zuordnen (wird zum Alias) oder verwerfen
if (($parts[0] ?? '') === 'alexa-unbekannt') {
  require_once __DIR__ . '/alexa_lib.php';
  $file = $DATA . '/alexa_unbekannt.json';
  if ($m === 'GET' && count($parts) === 1) {
    $r = []; foreach (readFileJson($file, []) as $k => $x) if (alexaCatalogItem((string)$x['name']) === null && !isset(alexaCatalog()['eigen'][alexaKey((string)$x['name'])])) $r[] = ['key' => (string)$k] + $x;   // inzwischen im Katalog: ausblenden
    out($r);
  }
  if ($m === 'POST' && ($parts[1] ?? '') === 'zuordnen') {
    $b = body(); $k = str($b['key'] ?? '', 80); $ziel = str($b['artikel'] ?? '', 80);
    $cat = alexaCatalog(); $canon = $cat['lower'][mb_strtolower($ziel)] ?? null;
    if ($canon === null) fail('Diesen Artikel gibt es im Katalog nicht.');
    $u = readFileJson($file, []); $heard = (string)($u[$k]['name'] ?? ''); if ($heard === '') fail('Nicht gefunden.', 404);
    withFile($DATA . '/alias_eigene.json', function (&$a, &$ch) use ($heard, $canon) { $a[$heard] = $canon; $ch = true; }, []);
    withFile($file, function (&$u, &$ch) use ($k) { unset($u[$k]); $ch = true; }, []);
    db(function (&$d, &$ch) use ($heard, $canon, $cat) {   // schon auf der Liste: auf den richtigen Namen umstellen
      foreach ($d['shopping'] ?? [] as $i => $s) if (mb_strtolower($s['name']) === mb_strtolower($heard)) {
        $d['shopping'][$i]['name'] = $canon; $d['shopping'][$i]['cat'] = $cat['catOf'][$canon] ?? ''; $ch = true;
        foreach ($d['shopping'] as $j => $o) if ($j !== $i && mb_strtolower($o['name']) === mb_strtolower($canon)) { array_splice($d['shopping'], $i, 1); break; }
        break;
      }
    });
    out(['ok' => true, 'artikel' => $canon]);
  }
  if ($m === 'DELETE' && count($parts) === 2) {
    $k = (string)$parts[1];
    withFile($file, function (&$u, &$ch) use ($k) { unset($u[$k]); $ch = true; }, []);
    out(['ok' => true]);
  }
  fail('Nicht gefunden.', 404);
}
if (($parts[0] ?? '') === 'food-prefs') {
  if ($m === 'GET' && count($parts) === 1) out(array_values(foodPrefsAll(dbRead())));
  // PUT /food-prefs/<email> {mag:[], magNicht:[]} – ganze Listen ersetzen (die Familie darf auch für Kinder eintragen)
  if ($m === 'PUT' && count($parts) === 2) {
    $e = (string)$parts[1]; if (!isset(users()[$e])) fail('Diese Person gibt es nicht.', 404);
    $b = body(); $clean = fn($v) => array_values(array_unique(array_filter(array_map(fn($x) => str((string)$x, 60), is_array($v) ? $v : []), 'strlen')));
    $mag = array_slice($clean($b['mag'] ?? []), 0, 40); $nicht = array_slice($clean($b['magNicht'] ?? []), 0, 40);
    $mag = array_values(array_filter($mag, fn($x) => !in_array(mb_strtolower($x), array_map('mb_strtolower', $nicht), true)));
    db(function (&$d, &$ch) use ($e, $mag, $nicht) { $d['food_prefs'][$e] = ['mag' => $mag, 'magNicht' => $nicht]; $ch = true; });
    out(foodPrefsAll(dbRead())[$e]);
  }
  fail('Nicht gefunden.', 404);
}

// --- Kartons ---
if (($parts[0] ?? '') === 'boxes' && count($parts) === 1) {
  if ($m === 'GET') { $d = dbRead(); sortBoxes($d['boxes']); out(array_map(fn($b) => summary($b, $d['items']), $d['boxes'])); }
  if ($m === 'POST') {
    $b = body(); $number = str($b['number'] ?? '', 20) ?: fail('Bitte eine Kartonnummer angeben.');
    $box = db(function (&$d, &$ch) use ($b, $number) {
      if (numberTaken($d['boxes'], $number)) fail("Karton $number gibt es schon.", 409);
      $box = ['id' => uuid(), 'number' => $number, 'title' => str($b['title'] ?? '', 120), 'location' => str($b['location'] ?? '', 120), 'note' => str($b['note'] ?? '', 2000), 'createdAt' => now()];
      $d['boxes'][] = $box; $ch = true; return $box;
    });
    out(summary($box, []), 201);
  }
}
if (($parts[0] ?? '') === 'boxes' && count($parts) === 2) {
  $id = $parts[1];
  if ($m === 'GET') {
    $d = dbRead(); $i = findIdx($d['boxes'], 'id', $id); if ($i < 0) fail('Karton nicht gefunden. Vielleicht hat ihn jemand gelöscht.', 404);
    $items = array_values(array_filter($d['items'], fn($x) => $x['boxId'] === $id));
    usort($items, fn($a, $b) => strcmp($a['createdAt'], $b['createdAt']));
    out(summary($d['boxes'][$i], $d['items']) + ['items' => $items]);
  }
  if ($m === 'PUT') {
    $b = body();
    $res = db(function (&$d, &$ch) use ($b, $id) {
      $i = findIdx($d['boxes'], 'id', $id); if ($i < 0) fail('Karton nicht gefunden.', 404);
      if (array_key_exists('number', $b)) {
        $n = str($b['number'], 20) ?: fail('Bitte eine Kartonnummer angeben.');
        if (numberTaken($d['boxes'], $n, $id)) fail("Karton $n gibt es schon.", 409);
        $d['boxes'][$i]['number'] = $n;
      }
      foreach (['title', 'location'] as $k) if (array_key_exists($k, $b)) $d['boxes'][$i][$k] = str($b[$k], 120);
      if (array_key_exists('note', $b)) $d['boxes'][$i]['note'] = str($b['note'], 2000);
      $ch = true; return summary($d['boxes'][$i], $d['items']);
    });
    out($res);
  }
  if ($m === 'DELETE') {
    $photos = db(function (&$d, &$ch) use ($id) {
      $ph = [];
      foreach ($d['items'] as $x) if ($x['boxId'] === $id) $ph = array_merge($ph, $x['photos']);
      $d['items'] = array_values(array_filter($d['items'], fn($x) => $x['boxId'] !== $id));
      $d['boxes'] = array_values(array_filter($d['boxes'], fn($x) => $x['id'] !== $id));
      $ch = true; return $ph;
    });
    deletePhotos($photos); out(['ok' => true]);
  }
}
// --- Gegenstände ---
if (($parts[0] ?? '') === 'items' && count($parts) === 1 && $m === 'POST') {
  $b = body();
  $item = db(function (&$d, &$ch) use ($b) {
    if (findIdx($d['boxes'], 'id', (string)($b['boxId'] ?? '')) < 0) fail('Karton nicht gefunden.');
    $item = ['id' => uuid(), 'boxId' => $b['boxId'], 'name' => str($b['name'] ?? '', 200), 'note' => str($b['note'] ?? '', 2000), 'qty' => qty($b['qty'] ?? 1), 'photos' => [], 'createdAt' => now()];
    $d['items'][] = $item; $ch = true; return $item;
  });
  out($item, 201);
}
if (($parts[0] ?? '') === 'items' && count($parts) >= 2) {
  $id = $parts[1];
  if (count($parts) === 2 && $m === 'GET') {
    $d = dbRead(); $i = findIdx($d['items'], 'id', $id); if ($i < 0) fail('Gegenstand nicht gefunden. Vielleicht hat ihn jemand gelöscht.', 404);
    $bi = findIdx($d['boxes'], 'id', $d['items'][$i]['boxId']);
    out($d['items'][$i] + ['box' => $bi >= 0 ? $d['boxes'][$bi] : null]);
  }
  if (count($parts) === 2 && $m === 'PUT') {
    $b = body();
    out(db(function (&$d, &$ch) use ($b, $id) {
      $i = findIdx($d['items'], 'id', $id); if ($i < 0) fail('Gegenstand nicht gefunden.', 404);
      if (array_key_exists('name', $b)) $d['items'][$i]['name'] = str($b['name'], 200);
      if (array_key_exists('note', $b)) $d['items'][$i]['note'] = str($b['note'], 2000);
      if (array_key_exists('qty', $b)) $d['items'][$i]['qty'] = qty($b['qty']);
      if (array_key_exists('boxId', $b)) { if (findIdx($d['boxes'], 'id', (string)$b['boxId']) < 0) fail('Karton nicht gefunden.'); $d['items'][$i]['boxId'] = $b['boxId']; }
      $ch = true; return $d['items'][$i];
    }));
  }
  if (count($parts) === 2 && $m === 'DELETE') {
    $photos = db(function (&$d, &$ch) use ($id) {
      $i = findIdx($d['items'], 'id', $id); if ($i < 0) fail('Gegenstand nicht gefunden.', 404);
      $ph = $d['items'][$i]['photos']; array_splice($d['items'], $i, 1); $ch = true; return $ph;
    });
    deletePhotos($photos); out(['ok' => true]);
  }
  if (($parts[2] ?? '') === 'photos' && count($parts) === 3 && $m === 'POST') {
    if (!preg_match('/^[a-f0-9-]{36}$/', $id)) fail('Ungültig.');
    if (findIdx(dbRead()['items'], 'id', $id) < 0) fail('Gegenstand nicht gefunden.', 404);
    $name = $id . '/' . uuid();
    saveUpload('full', $name . '.jpg'); saveUpload('thumb', $name . '_t.jpg');
    out(db(function (&$d, &$ch) use ($id, $name) {
      $i = findIdx($d['items'], 'id', $id); if ($i < 0) { deletePhotos([$name]); fail('Gegenstand nicht gefunden.', 404); }
      $d['items'][$i]['photos'][] = $name; $ch = true; queueCutout($name); return $d['items'][$i];
    }));
  }
  // Freistellen rückgängig: Originalfoto zurückholen
  if (($parts[2] ?? '') === 'restore' && count($parts) === 3 && $m === 'POST') {
    $name = (string)(body()['photo'] ?? '');
    $item = dbRead()['items'][findIdx(dbRead()['items'], 'id', $id)] ?? null;
    if (!$item || !in_array($name, $item['photos'], true)) fail('Foto nicht gefunden.', 404);
    $orig = $DATA . '/photos_original/' . $name;
    if (!is_file($orig . '.jpg')) fail('Dieses Foto ist schon das Original.', 404);
    @unlink($DATA . '/freistellen/' . str_replace('/', '__', $name));
    foreach (['.jpg', '_t.jpg'] as $suf) if (is_file($orig . $suf)) {
      $dest = photoPath($name . $suf);
      copy($orig . $suf, $dest . '.neu'); rename($dest . '.neu', $dest);
    }
    out($item);
  }
  if (($parts[2] ?? '') === 'photos' && count($parts) >= 4 && $m === 'DELETE') {
    $name = implode('/', array_slice($parts, 3));
    $item = db(function (&$d, &$ch) use ($id, $name) {
      $i = findIdx($d['items'], 'id', $id); if ($i < 0) fail('Gegenstand nicht gefunden.', 404);
      if (!in_array($name, $d['items'][$i]['photos'], true)) fail('Foto nicht gefunden.', 404);
      $d['items'][$i]['photos'] = array_values(array_filter($d['items'][$i]['photos'], fn($p) => $p !== $name));
      $ch = true; return $d['items'][$i];
    });
    deletePhotos([$name]); out($item);
  }
}
// --- Suche ---
if ($r === '/search' && $m === 'GET') {
  $q = mb_strtolower(trim((string)($_GET['q'] ?? '')));
  if ($q === '') out(['items' => [], 'boxes' => []]);
  $words = preg_split('/\s+/', $q);
  $hit = function (string $t) use ($words) { $t = mb_strtolower($t); foreach ($words as $w) if (!str_contains($t, $w)) return false; return true; };
  $d = dbRead(); $byId = []; foreach ($d['boxes'] as $b) $byId[$b['id']] = $b;
  $items = []; foreach ($d['items'] as $i) if ($hit($i['name'] . ' ' . $i['note'])) $items[] = $i + ['box' => $byId[$i['boxId']] ?? null];
  $boxes = array_values(array_filter($d['boxes'], fn($b) => $hit("{$b['number']} {$b['title']} {$b['location']} {$b['note']}")));
  sortBoxes($boxes);
  out(['items' => array_slice($items, 0, 200), 'boxes' => array_map(fn($b) => summary($b, $d['items']), $boxes)]);
}

// --- Vorrat ---
// "Was kann ich kochen?": Bestand an Claude schicken, über denselben n8n-Workflow wie die Taktik-App
// (n8n hält den Anthropic-Schlüssel; wir senden den Webhook-Schlüssel aus n8n_key_file mit).
function cookIdeas(array $b): void {
  global $CFG, $DATA;
  $keyFile = $CFG['n8n_key_file'] ?? '';
  $key = $keyFile ? trim((string)@file_get_contents($keyFile)) : '';
  if ($key === '') fail('Die Koch-Vorschläge sind auf dem Server noch nicht eingerichtet.', 503);
  // Grenze gegen versehentliches Dauerdrücken: 20 Anfragen pro Stunde für die ganze Familie
  withFile($DATA . '/kochen_log.json', function (&$log, &$ch) {
    $log = array_values(array_filter($log, fn($t) => $t > time() - 3600));
    if (count($log) >= 20) fail('Für diese Stunde sind genug Vorschläge abgefragt. Bitte später noch einmal.', 429);
    $log[] = time(); $ch = true;
  }, []);

  $d = dbRead();
  $names = []; foreach ($d['pantry_products'] as $p) $names[$p['ean']] = trim(($p['name'] ?? '') . (!empty($p['quantity']) ? ' (' . $p['quantity'] . ')' : ''));
  $today = new DateTimeImmutable('today', new DateTimeZone('Europe/Berlin'));
  $lines = [];
  $only = isset($b['eans']) && is_array($b['eans']) && $b['eans'] ? array_flip(array_map('strval', $b['eans'])) : null;   // nur ausgewählte Artikel
  foreach ($d['pantry_items'] as $lot) {
    if ($only !== null && !isset($only[$lot['ean']])) continue;
    $n = $names[$lot['ean']] ?? ''; if ($n === '') continue;
    $mhd = '';
    if (!empty($lot['bestBefore'])) {
      $days = (int)$today->diff(new DateTimeImmutable($lot['bestBefore']))->format('%r%a');
      $mhd = $days < 0 ? ', MHD seit ' . -$days . ' Tagen abgelaufen' : ($days <= 3 ? ', MHD in ' . $days . ' Tagen – BALD VERBRAUCHEN' : ', MHD in ' . $days . ' Tagen');
    }
    $open = !empty($lot['openedAt']) ? ', GEÖFFNET seit ' . (int)(new DateTimeImmutable($lot['openedAt']))->diff($today)->days . ' Tagen – BALD VERBRAUCHEN' : '';
    $lines[] = "- [{$lot['ean']}] $n, {$lot['qty']}×" . (($lot['location'] ?? '') !== '' ? ", {$lot['location']}" : '') . $mhd . $open;
  }
  if (!$lines) fail('Im Vorrat ist noch nichts eingelagert.');
  $people = max(1, min(12, (int)($b['personen'] ?? 3)));
  $wish = [];
  if (!empty($b['schnell'])) $wish[] = 'höchstens 30 Minuten Zubereitung';
  if (!empty($b['vegetarisch'])) $wish[] = 'nur vegetarisch';
  $extra = str($b['wunsch'] ?? '', 200);

  $system = 'Du bist ein erfahrener Hobbykoch und hilfst einer Familie in Deutschland, aus ihrem Vorrat zu kochen. '
    . 'Schlage 4 alltagstaugliche Gerichte vor, die möglichst viel aus dem Bestand verwenden. Zutaten mit "BALD VERBRAUCHEN" bevorzugt einplanen. '
    . 'Abgelaufene Zutaten nur mit dem Hinweis verwenden, sie vorher zu prüfen. Salz, Pfeffer, Öl, Zucker, Mehl und Wasser gelten als vorhanden. '
    . 'Alles andere, was nicht im Bestand ist, unter "fehlt" aufführen (höchstens 3 Dinge pro Gericht). '
    . 'Antworte NUR mit kompaktem JSON ohne Markdown, genau in dieser Form: '
    . '{"gerichte":[{"titel":"...","dauer_min":25,"vegetarisch":true,"zutaten":["Menge + Zutat aus dem Bestand"],"bald_ablaufend":["Name der bald ablaufenden Zutat, die verwendet wird"],"fehlt":["..."],"schritte":["kurzer Schritt"],"verbrauch":[{"code":"Code in eckigen Klammern","packungen":1}]}],"tipp":"ein Satz"}. '
    . '"verbrauch" nennt je verwendetem Bestandsartikel, wie viele Packungen danach ganz aufgebraucht sind (angebrochene Packung = 0, mehr als die Hälfte verbraucht = 1). '
    . 'Höchstens 6 Schritte pro Gericht, Mengen für die angegebene Personenzahl.';
  $user = "Unser Bestand (Name, Anzahl Packungen, Ort, Mindesthaltbarkeit):\n" . implode("\n", $lines)
    . "\n\nWir sind $people " . ($people === 1 ? 'Person' : 'Personen') . '.'
    . ($wish ? ' Bitte: ' . implode(', ', $wish) . '.' : '')
    . ($extra !== '' ? " Wunsch: $extra" : '')
    . foodPrefsPrompt($d, $GLOBALS['EMAIL'] ?? '');

  set_time_limit(150);
  $ch = curl_init('https://n8n.miami17.de/webhook/taktik-ai');
  curl_setopt_array($ch, [
    CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_TIMEOUT => 120, CURLOPT_CONNECTTIMEOUT => 10,
    CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Taktik-Key: ' . $key],
    CURLOPT_POSTFIELDS => json_encode(['type' => 'training', 'max_tokens' => 4000, 'system' => $system,
      'messages' => [['role' => 'user', 'content' => $user]]], JSON_UNESCAPED_UNICODE),
  ]);
  $raw = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
  $res = is_string($raw) ? json_decode($raw, true) : null;
  if (!is_array($res) || $code >= 400) fail('Die KI ist gerade nicht erreichbar. Bitte gleich noch einmal versuchen.', 502);
  if (($res['stop_reason'] ?? '') === 'refusal') fail('Dazu gab es keine Antwort. Bitte anders formulieren.', 502);
  $text = ''; foreach ($res['content'] ?? [] as $c) if (($c['type'] ?? '') === 'text') $text .= $c['text'];
  $i = strpos($text, '{'); $j = strrpos($text, '}');
  $data = ($i !== false && $j > $i) ? json_decode(substr($text, $i, $j - $i + 1), true) : null;
  if (!is_array($data) || empty($data['gerichte']) || !is_array($data['gerichte'])) fail('Die Antwort der KI war unvollständig. Bitte noch einmal versuchen.', 502);
  $list = fn($v, $max) => array_slice(array_values(array_filter(array_map(fn($x) => is_scalar($x) ? str((string)$x, 300) : '', is_array($v) ? $v : []), 'strlen')), 0, $max);
  // Verbrauch nur für Artikel, die wirklich im Vorrat sind, und höchstens so viele Packungen wie vorhanden
  $use = function ($v) use ($d, $names) {
    $r = [];
    foreach (is_array($v) ? $v : [] as $x) {
      $ean = is_array($x) ? trim((string)($x['code'] ?? ''), '[] ') : ''; if (!isset($names[$ean]) || isset($r[$ean])) continue;
      $stock = stockOf($d, $ean); if ($stock < 1) continue;
      $r[$ean] = ['ean' => $ean, 'name' => $names[$ean], 'n' => max(0, min($stock, (int)($x['packungen'] ?? 0))), 'stock' => $stock];
    }
    return array_values($r);
  };
  $out = [];
  foreach (array_slice($data['gerichte'], 0, 6) as $g) {
    if (!is_array($g) || empty($g['titel'])) continue;
    $out[] = ['titel' => str((string)$g['titel'], 120), 'dauer' => max(0, min(600, (int)($g['dauer_min'] ?? 0))),
      'vegetarisch' => !empty($g['vegetarisch']), 'zutaten' => $list($g['zutaten'] ?? [], 20),
      'baldAblaufend' => $list($g['bald_ablaufend'] ?? [], 10), 'fehlt' => $list($g['fehlt'] ?? [], 6), 'schritte' => $list($g['schritte'] ?? [], 10),
      'verbrauch' => $use($g['verbrauch'] ?? [])];
  }
  if (!$out) fail('Die Antwort der KI war unvollständig. Bitte noch einmal versuchen.', 502);
  out(['gerichte' => $out, 'tipp' => str((string)($data['tipp'] ?? ''), 300)]);
}
function lotSort(array &$lots): void { usort($lots, fn($a, $b) => (empty($b['openedAt']) <=> empty($a['openedAt'])) * -1 ?: strcmp($a['bestBefore'] ?? '9999-12-31', $b['bestBefore'] ?? '9999-12-31') ?: strcmp($a['createdAt'], $b['createdAt'])); }
// n Packungen eines Postens abspalten (für Umlagern/Öffnen einzelner Packungen). Gibt den Index des abgespaltenen Postens zurück.
function splitLot(array &$d, int $i, int $n): int {
  $lot = $d['pantry_items'][$i];
  if ($n >= $lot['qty']) return $i;
  $d['pantry_items'][$i]['qty'] -= $n;
  $d['pantry_items'][] = ['id' => uuid(), 'qty' => $n] + $lot;
  return count($d['pantry_items']) - 1;
}
// Gleichartige Posten zusammenlegen (gleiches Produkt, MHD, Ort, ungeöffnet), damit nach dem Umlagern keine Splitter bleiben
function mergeLot(array &$d, int $i): string {
  $a = $d['pantry_items'][$i];
  if (!empty($a['openedAt']) || !empty($a['rest'])) return $a['id'];
  foreach ($d['pantry_items'] as $k => $b)
    if ($k !== $i && $b['ean'] === $a['ean'] && ($b['bestBefore'] ?? null) === ($a['bestBefore'] ?? null) && ($b['location'] ?? '') === ($a['location'] ?? '') && empty($b['openedAt'])) {
      $d['pantry_items'][$k]['qty'] += $a['qty']; array_splice($d['pantry_items'], $i, 1); return $b['id'];
    }
  return $a['id'];
}
function stockOf(array $d, string $ean): int { $n = 0; foreach ($d['pantry_items'] as $x) if ($x['ean'] === $ean) $n += $x['qty']; return $n; }
// Verbrauchsprotokoll für die Monatsbilanz: kind = used (verbraucht) oder wasted (weggeworfen)
function logUse(array &$d, string $ean, int $qty, string $kind): void {
  global $EMAIL;
  if ($qty < 1) return;
  $d['pantry_log'][] = ['ean' => $ean, 'qty' => $qty, 'kind' => $kind === 'wasted' ? 'wasted' : 'used', 'at' => now(), 'by' => $EMAIL];
  if (count($d['pantry_log']) > 5000) $d['pantry_log'] = array_slice($d['pantry_log'], -5000);
}
// n Packungen ausbuchen, älteste zuerst (FEFO). Gibt die zuletzt berührte Packung zurück (qty = Rest dieser Packung).
function takeFefo(array &$d, string $ean, int $n, string $kind, ?string $id = null): ?array {
  $last = null; $taken = 0;
  while ($taken < $n) {
    $cands = array_values(array_filter($d['pantry_items'], fn($x) => $id ? $x['id'] === $id : $x['ean'] === $ean));
    if (!$cands) break;
    lotSort($cands); $lot = $cands[0];
    $i = findIdx($d['pantry_items'], 'id', $lot['id']);
    if ($lot['qty'] > 1) { $d['pantry_items'][$i]['qty']--; $lot['qty']--; }
    else { array_splice($d['pantry_items'], $i, 1); $lot['qty'] = 0; }
    $last = $lot; $taken++; $ean = $lot['ean'];
  }
  if ($taken) { logUse($d, $ean, $taken, $kind); checkMin($d, $ean); }
  return $last;
}
// Mindestbestand unterschritten -> auf die Einkaufsliste (falls noch nicht drauf)
function checkMin(array &$d, string $ean): void {
  $i = findIdx($d['pantry_products'], 'ean', $ean); if ($i < 0) return;
  $p = $d['pantry_products'][$i]; $min = (int)($p['minQty'] ?? 0);
  if ($min < 1 || stockOf($d, $ean) >= $min) return;
  foreach ($d['shopping'] ?? [] as $x) if (($x['ean'] ?? '') === $ean || mb_strtolower($x['name']) === mb_strtolower($p['name'])) return;
  shopAdd($d, $p['name'], 'Vorrat unter ' . $min, $ean, '', true);
}

// Typische Haltbarkeit in Tagen für frische Ware, wenn beim Einlagern kein MHD eingegeben wird (null = unbekannt, dann kein Vorschlag)
function mhdSchaetzung(string $name, string $cat, string $loc): ?int {
  $n = mb_strtolower($name);
  if ($cat === 'Tiefkühl' || $loc === 'Gefriertruhe') return 180;
  if (preg_match('/eier/u', $n)) return 21;
  if (preg_match('/butter|margarine|hartkäse|parmesan|gouda|edamer|emmentaler|käse/u', $n)) return 21;
  if (preg_match('/joghurt|quark|sahne|pudding|frischkäse|skyr|schmand|creme fraiche|mozzarella/u', $n)) return 10;
  if (preg_match('/wurst|schinken|salami|aufschnitt/u', $n)) return 7;
  if ($cat === 'Milch & Käse') return 7;
  if ($cat === 'Fleisch & Fisch') return 3;
  if ($cat === 'Brot & Gebäck') return 4;
  if ($cat === 'Obst & Gemüse') {
    if (preg_match('/kartoffel|zwiebel|knoblauch|äpfel|apfel|möhre|karotte|kürbis|kohl/u', $n)) return 21;
    if (preg_match('/beere|salat|pilz|champignon|spinat|kräuter/u', $n)) return 3;
    return 7;
  }
  return null;
}
// Eingangs-Eintrag $k einlagern: vorhandenes Produkt wiederverwenden (gleicher Code oder Name), sonst anlegen. Ohne Ort später an der Packung wählen.
function inboxStore(array &$d, int $k, string $loc, ?string $bestBefore = null): array {
  $x = $d['pantry_inbox'][$k];
  $pi = -1;
  foreach ($d['pantry_products'] as $i => $p)
    if ((($x['ean'] ?? '') !== '' && $p['ean'] === $x['ean']) || mb_strtolower($p['name']) === mb_strtolower($x['name'])) { $pi = $i; break; }
  if ($pi < 0) {
    $d['pantry_products'][] = ['ean' => 'ohne-' . substr(uuid(), 0, 8), 'name' => $x['name'], 'brand' => '', 'quantity' => '', 'imageUrl' => '', 'photo' => '', 'createdAt' => now()];
    $pi = count($d['pantry_products']) - 1;
  }
  $ean = $d['pantry_products'][$pi]['ean'];
  $lot = ['id' => uuid(), 'ean' => $ean, 'bestBefore' => $bestBefore, 'qty' => max(1, (int)$x['qty']), 'location' => $loc, 'createdAt' => now()];
  if ($bestBefore === null) {
    require_once __DIR__ . '/alexa_lib.php';
    $cat = (string)($x['cat'] ?? '') ?: (alexaCatalogItem((string)$x['name'])[1] ?? '');
    $tage = mhdSchaetzung((string)$x['name'], $cat, $loc);
    if ($tage !== null) { $lot['bestBefore'] = date('Y-m-d', strtotime("+$tage days")); $lot['mhdGeschaetzt'] = true; }
  }
  $d['pantry_items'][] = $lot;
  array_splice($d['pantry_inbox'], $k, 1);
  return ['lot' => $lot, 'product' => $d['pantry_products'][$pi]];
}
// ---------- Einkaufsliste ----------
function shopAdd(array &$d, string $name, string $spec, string $ean, string $cat, bool $auto = false): void {
  global $EMAIL;
  $d['shopping'] = $d['shopping'] ?? [];
  foreach ($d['shopping'] as $k => $x) if (mb_strtolower($x['name']) === mb_strtolower($name)) {
    if ($spec !== '') {                                   // schon drauf: Angabe dazuschreiben („Erdbeere“ + „Waldfrucht“)
      $parts = array_values(array_filter(array_map('trim', explode(',', (string)($x['spec'] ?? ''))), 'strlen'));
      foreach (array_map('trim', explode(',', $spec)) as $p) if ($p !== '' && !in_array(mb_strtolower($p), array_map('mb_strtolower', $parts), true)) $parts[] = $p;
      $d['shopping'][$k]['spec'] = mb_substr(implode(', ', $parts), 0, 80);
    }
    return;
  }
  if (count($d['shopping']) >= 300) fail('Die Einkaufsliste ist voll.');
  $d['shopping'][] = ['id' => uuid(), 'name' => $name, 'spec' => $spec, 'ean' => $ean, 'cat' => $cat, 'auto' => $auto, 'by' => $EMAIL, 'at' => now()];
}
// Zählt, wie oft ein Artikel gekauft wurde (höchstens einmal pro Tag); daraus entstehen die Stammartikel-Vorschläge
function histCount(array &$d, string $name, string $cat): void {
  $k = shopKey($name); if ($k === '') return;
  $h = $d['shop_hist'][$k] ?? ['name' => $name, 'cat' => $cat, 'n' => 0, 'last' => ''];
  $heute = substr(now(), 0, 10);
  if (substr((string)$h['last'], 0, 10) !== $heute) $h['n'] = (int)$h['n'] + 1;
  $h['last'] = $heute; $h['name'] = $name; if ($cat !== '') $h['cat'] = $cat;
  $d['shop_hist'][$k] = $h;
  if (count($d['shop_hist']) > 400) { uasort($d['shop_hist'], fn($a, $b) => strcmp($b['last'], $a['last'])); $d['shop_hist'] = array_slice($d['shop_hist'], 0, 300, true); }
}
function shopDone(array &$d, int $i): void {          // gekauft: von der Liste, vorne in "Zuletzt gekauft", in den Vorrat-Eingang
  global $EMAIL;
  $x = $d['shopping'][$i]; array_splice($d['shopping'], $i, 1);
  histCount($d, $x['name'], (string)($x['cat'] ?? ''));
  $d['pantry_inbox'] = $d['pantry_inbox'] ?? [];
  array_unshift($d['pantry_inbox'], ['id' => uuid(), 'name' => $x['name'], 'qty' => (int)($x['qty'] ?? 1), 'spec' => $x['spec'] ?? '',
    'ean' => $x['ean'] ?? '', 'cat' => $x['cat'] ?? '', 'addedAt' => $x['at'] ?? null, 'boughtAt' => now(), 'boughtBy' => $EMAIL,
    'shop' => $x]);                                        // ursprünglicher Listeneintrag, für „Rückgängig“
  $d['pantry_inbox'] = array_slice($d['pantry_inbox'], 0, 100);
  $recent = array_values(array_filter($d['shopping_recent'] ?? [], fn($r) => mb_strtolower($r['name']) !== mb_strtolower($x['name'])));
  array_unshift($recent, ['name' => $x['name'], 'cat' => $x['cat'], 'ean' => $x['ean']]);
  $d['shopping_recent'] = array_slice($recent, 0, 40);
}
// Was ihr oft kauft (mindestens 3 Einkäufe, zuletzt in den letzten 90 Tagen): Vorschläge für „Meistens dabei“
function shopStamm(array $d): array {
  $out = [];
  foreach ($d['shop_hist'] ?? [] as $h) if ((int)$h['n'] >= 3 && strtotime((string)$h['last']) > time() - 90 * 86400) $out[] = ['name' => $h['name'], 'cat' => $h['cat'] ?? '', 'n' => (int)$h['n']];
  usort($out, fn($a, $b) => $b['n'] <=> $a['n']);
  return array_slice($out, 0, 14);
}
function shopState(array $d): array {
  $l = $d['laden'] ?? null;
  return ['items' => $d['shopping'] ?? [], 'recent' => $d['shopping_recent'] ?? [], 'images' => (object)($d['shop_images'] ?? []), 'stamm' => shopStamm($d),
    'laden' => ($l && strtotime((string)$l['at']) > time() - 3 * 3600) ? ['by' => $l['by'], 'at' => $l['at']] : null];
}
// Bild-Schlüssel eines Artikels: kleingeschrieben, ohne Akzente ("Äpfel" -> "apfel")
function shopKey(string $name): string {
  $k = mb_strtolower(trim($name));
  $k = strtr($k, ['ä' => 'a', 'ö' => 'o', 'ü' => 'u', 'ß' => 'ss', 'é' => 'e', 'è' => 'e', 'ê' => 'e', 'à' => 'a', 'â' => 'a', 'î' => 'i', 'ô' => 'o', 'û' => 'u', 'ç' => 'c']);
  return trim(preg_replace('/[^a-z0-9]+/', '-', $k), '-');
}
if (($parts[0] ?? '') === 'shop') {
  $p1 = $parts[1] ?? ''; $p2 = $parts[2] ?? '';
  if ($p1 === '' && $m === 'GET') {
    $d = dbRead();
    out(shopState($d) + ['products' => array_map(fn($p) => ['name' => $p['name'], 'ean' => $p['ean'], 'photo' => $p['photo'] ?? '', 'imageUrl' => $p['imageUrl'] ?? ''], $d['pantry_products'])]);
  }
  // Eigenes Foto für einen Artikel (gilt danach für alle, die ihn auf die Liste setzen); wird im Hintergrund freigestellt
  if ($p1 === 'bild' && $m === 'POST') {
    $b = isset($_POST['json']) ? (json_decode($_POST['json'], true) ?: []) : [];
    $key = shopKey(str($b['name'] ?? '', 80)); if ($key === '') fail('Bitte einen Artikel angeben.');
    $name = 'shop/' . uuid();
    saveUpload('full', $name . '.jpg'); saveUpload('thumb', $name . '_t.jpg');
    $old = null;
    $res = db(function (&$d, &$ch) use ($key, $name, &$old) {
      $old = $d['shop_images'][$key] ?? null; $d['shop_images'][$key] = $name; $ch = true; return shopState($d);
    });
    if ($old) deletePhotos([$old]);
    queueCutout($name);
    out($res);
  }
  // „Ich bin gerade im Laden“: die anderen sehen es auf der Einkaufsliste (läuft nach 3 Stunden von selbst ab)
  if ($p1 === 'laden' && $m === 'POST') {
    $an = !empty(body()['aktiv']);
    out(db(function (&$d, &$ch) use ($an) {
      global $EMAIL;
      if ($an) $d['laden'] = ['by' => $EMAIL, 'at' => now()];
      elseif (($d['laden']['by'] ?? '') === $EMAIL) unset($d['laden']);
      $ch = true; return shopState($d);
    }));
  }
  if ($p1 === '' && $m === 'POST') {
    $b = body();
    $list = isset($b['items']) && is_array($b['items']) ? array_slice($b['items'], 0, 30) : [$b];
    $added = []; $getippt = [];
    $state = db(function (&$d, &$ch) use ($list, &$added, &$getippt) {
      foreach ($list as $x) {
        if (!is_array($x)) continue;
        $name = str($x['name'] ?? '', 80); if ($name === '') continue;
        $before = count($d['shopping'] ?? []);
        shopAdd($d, $name, str($x['spec'] ?? '', 80), str($x['ean'] ?? '', 64), str($x['cat'] ?? '', 40));
        if (count($d['shopping']) > $before) {
          $added[] = $name;
          if (str($x['ean'] ?? '', 64) === '') $getippt[] = ['name' => $name, 'cat' => str($x['cat'] ?? '', 40)];   // gescannte Packungen zählen nicht
        }
      }
      $ch = true; return shopState($d);
    });
    outThen($state, function () use ($added, $getippt) {
      try {
        require_once __DIR__ . '/alexa_lib.php';
        alexaUnbekannt(array_values(array_filter($getippt, fn($x) => alexaCatalogItem($x['name']) === null)), 'app');
      } catch (Throwable $e) { error_log('Nicht im Katalog: ' . $e->getMessage()); }
      notifyShop($added);
    });
  }
  if ($p1 !== '') out(db(function (&$d, &$ch) use ($p1, $p2, $m) {
    $d['shopping'] = $d['shopping'] ?? [];
    // „Zuletzt gekauft“ aufräumen: einzelne (oder alle) entfernen, „Rückgängig“ legt sie wieder hinein
    if ($p1 === 'recent' && $m === 'POST' && in_array($p2, ['remove', 'restore'], true)) {
      $b = body(); $low = fn($s) => mb_strtolower(trim((string)$s));
      $recent = $d['shopping_recent'] ?? [];
      if ($p2 === 'remove') {
        $names = !empty($b['all']) ? array_map(fn($r) => $r['name'], $recent) : array_map($low, (array)($b['names'] ?? []));
        $names = array_map($low, $names);
        $recent = array_values(array_filter($recent, fn($r) => !in_array($low($r['name']), $names, true)));
      } else {                                              // vorherigen Stand zurück, Neueres von inzwischen bleibt erhalten
        $old = array_values(array_filter((array)($b['recent'] ?? []), fn($r) => is_array($r) && str($r['name'] ?? '', 80) !== ''));
        $old = array_map(fn($r) => ['name' => str($r['name'], 80), 'cat' => str($r['cat'] ?? '', 40), 'ean' => str($r['ean'] ?? '', 64)], $old);
        $have = array_map(fn($r) => $low($r['name']), $old);
        $recent = array_merge($old, array_values(array_filter($recent, fn($r) => !in_array($low($r['name']), $have, true))));
      }
      $d['shopping_recent'] = array_slice($recent, 0, 40); $ch = true;
      return shopState($d);
    }
    if ($p1 === 'undo' && $m === 'POST') {                 // „Rückgängig“ nach dem Abhaken: zurück auf die Liste, raus aus „noch verräumen“
      $iid = (string)(body()['inbox'] ?? '');
      $k = findIdx($d['pantry_inbox'] ?? [], 'id', $iid);
      if ($k >= 0) {
        $x = $d['pantry_inbox'][$k]['shop'] ?? null; array_splice($d['pantry_inbox'], $k, 1);
        if ($x && findIdx($d['shopping'], 'id', $x['id']) < 0) $d['shopping'][] = $x;
        $d['shopping_recent'] = array_values(array_filter($d['shopping_recent'] ?? [], fn($r) => !$x || mb_strtolower($r['name']) !== mb_strtolower($x['name'])));
        $ch = true;
      }
      return shopState($d);
    }
    $i = findIdx($d['shopping'], 'id', $p1); if ($i < 0) return shopState($d);   // schon erledigt (anderes Handy)
    if ($p2 === 'done' && $m === 'POST') { shopDone($d, $i); $ch = true; return shopState($d) + ['inbox' => $d['pantry_inbox'][0]['id']]; }
    elseif ($p2 === '' && $m === 'PUT') {
      $b = body();
      if (isset($b['spec'])) $d['shopping'][$i]['spec'] = str($b['spec'], 80);
      if (!empty($b['name'])) $d['shopping'][$i]['name'] = str($b['name'], 80);
      if (array_key_exists('qty', $b)) $d['shopping'][$i]['qty'] = max(1, min(99, (int)$b['qty']));
      if (array_key_exists('flag', $b)) $d['shopping'][$i]['flag'] = in_array($b['flag'], ['dringend', 'angebot', 'ohne-eile'], true) ? $b['flag'] : '';
    }
    elseif ($p2 === '' && $m === 'DELETE') array_splice($d['shopping'], $i, 1);
    else fail('Unbekannt.', 404);
    $ch = true; return shopState($d);
  }));
}
if (($parts[0] ?? '') === 'pantry') {
  $p1 = $parts[1] ?? ''; $p2 = $parts[2] ?? '';
  if ($p1 === 'kochen' && $m === 'POST') cookIdeas(body());
  // Gekocht: verwendete Packungen ausbuchen
  if ($p1 === 'cooked' && $m === 'POST') {
    $list = (array)(body()['items'] ?? []);
    out(db(function (&$d, &$ch) use ($list) {
      $n = 0;
      foreach (array_slice($list, 0, 30) as $x) {
        if (!is_array($x)) continue;
        $ean = (string)($x['ean'] ?? ''); $k = max(0, min(50, (int)($x['n'] ?? 0)));
        if ($ean === '' || $k < 1) continue;
        $before = stockOf($d, $ean); takeFefo($d, $ean, $k, 'used'); $n += $before - stockOf($d, $ean);
      }
      $ch = true; return ['taken' => $n];
    }));
  }
  // Umlagern: n Packungen (oder alle) an einen anderen Ort
  if ($p1 === 'move' && $m === 'POST') {
    $b = body();
    out(db(function (&$d, &$ch) use ($b) {
      $i = findIdx($d['pantry_items'], 'id', (string)($b['id'] ?? '')); if ($i < 0) fail('Packung nicht gefunden.', 404);
      $loc = in_array($b['location'] ?? '', LOCATIONS, true) ? $b['location'] : fail('Unbekannter Ort.');
      $n = max(1, (int)($b['qty'] ?? $d['pantry_items'][$i]['qty']));
      $j = splitLot($d, $i, $n); $d['pantry_items'][$j]['location'] = $loc;
      $id = mergeLot($d, $j);
      $ch = true; return ['id' => $id];
    }));
  }
  // Geöffnet: Datum setzen (bei mehreren Packungen wird eine abgespalten) oder zurücknehmen (date = null)
  if ($p1 === 'open' && $m === 'POST') {
    $b = body();
    out(db(function (&$d, &$ch) use ($b) {
      $i = findIdx($d['pantry_items'], 'id', (string)($b['id'] ?? '')); if ($i < 0) fail('Packung nicht gefunden.', 404);
      $date = isoDate($b['date'] ?? null);
      if ($date === null) { unset($d['pantry_items'][$i]['openedAt']); $id = mergeLot($d, $i); }
      else { $j = empty($d['pantry_items'][$i]['openedAt']) ? splitLot($d, $i, 1) : $i; $d['pantry_items'][$j]['openedAt'] = $date; $id = $d['pantry_items'][$j]['id']; }
      $ch = true; return ['id' => $id];
    }));
  }
  // Ganzen Posten herausnehmen: verbraucht oder weggeworfen
  if ($p1 === 'remove' && $m === 'POST') {
    $b = body();
    out(db(function (&$d, &$ch) use ($b) {
      $i = findIdx($d['pantry_items'], 'id', (string)($b['id'] ?? '')); if ($i < 0) fail('Posten nicht gefunden.', 404);
      $lot = $d['pantry_items'][$i]; array_splice($d['pantry_items'], $i, 1);
      if (($b['kind'] ?? '') !== 'undo') { logUse($d, $lot['ean'], $lot['qty'], (string)($b['kind'] ?? 'used')); checkMin($d, $lot['ean']); }   // undo = versehentlich eingelagert
      $ch = true; return ['ok' => true];
    }));
  }
  // Produktfoto: Original zurückholen oder (erneut) freistellen
  if ($p1 === 'products' && $p2 !== '' && ($parts[3] ?? '') === 'photo' && $m === 'POST') {
    $d = dbRead(); $i = findIdx($d['pantry_products'], 'ean', $p2);
    $name = $i >= 0 ? (string)($d['pantry_products'][$i]['photo'] ?? '') : '';
    if ($name === '') fail('Dieses Produkt hat kein eigenes Foto.', 404);
    $orig = $DATA . '/photos_original/' . $name;
    if ((body()['action'] ?? '') === 'original') {
      if (!is_file($orig . '.jpg')) fail('Dieses Foto ist schon das Original.', 404);
      @unlink($DATA . '/freistellen/' . str_replace('/', '__', $name));
      foreach (['.jpg', '_t.jpg'] as $suf) if (is_file($orig . $suf)) { $dest = photoPath($name . $suf); copy($orig . $suf, $dest . '.neu'); rename($dest . '.neu', $dest); }
      out(['ok' => true, 'state' => 'original']);
    }
    queueCutout($name);                                     // der Freisteller nimmt das gesicherte Original als Vorlage
    out(['ok' => true, 'state' => 'queued']);
  }
  // Mindestbestand eines Produkts
  if ($p1 === 'products' && $p2 !== '' && ($parts[3] ?? '') === 'min' && $m === 'PUT') {
    $min = max(0, min(99, (int)(body()['minQty'] ?? 0)));
    out(db(function (&$d, &$ch) use ($p2, $min) {
      $i = findIdx($d['pantry_products'], 'ean', $p2); if ($i < 0) fail('Artikel nicht gefunden.', 404);
      $d['pantry_products'][$i]['minQty'] = $min; checkMin($d, $p2);
      $ch = true; return $d['pantry_products'][$i];
    }));
  }
  // Ausgaben aus den gespeicherten Kassenbons: je Monat Summe, Geschäfte und teuerste Artikel (letzte 6 Monate)
  if ($p1 === 'ausgaben' && $m === 'GET') {
    $d = dbRead(); $months = [];
    for ($k = 0; $k < 6; $k++) { $key = date('Y-m', strtotime("first day of -$k month")); $months[$key] = ['month' => $key, 'summe' => 0.0, 'bons' => 0, 'laeden' => [], 'artikel' => []]; }
    foreach ($d['receipts'] ?? [] as $r) {
      $key = substr((string)$r['datum'], 0, 7); if (!isset($months[$key])) continue;
      $sum = is_numeric($r['summe'] ?? null) ? (float)$r['summe'] : array_sum(array_map(fn($a) => (float)($a['preis'] ?? 0), $r['artikel'] ?? []));
      $months[$key]['summe'] += $sum; $months[$key]['bons']++;
      $ln = trim((string)($r['laden'] ?? '')) ?: 'Unbekannt';
      $months[$key]['laeden'][$ln] = ($months[$key]['laeden'][$ln] ?? 0) + $sum;
      foreach ($r['artikel'] ?? [] as $a) if (is_numeric($a['preis'] ?? null)) $months[$key]['artikel'][$a['name']] = ($months[$key]['artikel'][$a['name']] ?? 0) + (float)$a['preis'];
    }
    foreach ($months as $key => $mo) {
      arsort($mo['laeden']); arsort($mo['artikel']);
      $months[$key]['summe'] = round($mo['summe'], 2);
      $months[$key]['laeden'] = array_map(fn($n, $v) => ['name' => $n, 'summe' => round($v, 2)], array_keys($mo['laeden']), array_values($mo['laeden']));
      $months[$key]['artikel'] = array_slice(array_map(fn($n, $v) => ['name' => $n, 'summe' => round($v, 2)], array_keys($mo['artikel']), array_values($mo['artikel'])), 0, 5);
    }
    out(array_values($months));
  }
  // Monatsbilanz: verbraucht / weggeworfen (letzte 6 Monate)
  if ($p1 === 'bilanz' && $m === 'GET') {
    $d = dbRead(); $names = array_column($d['pantry_products'], 'name', 'ean');
    $months = [];
    for ($k = 0; $k < 6; $k++) { $key = date('Y-m', strtotime("first day of -$k month")); $months[$key] = ['month' => $key, 'used' => 0, 'wasted' => 0, 'wastedItems' => []]; }
    foreach ($d['pantry_log'] ?? [] as $e) {
      $key = substr($e['at'], 0, 7); if (!isset($months[$key])) continue;
      $months[$key][$e['kind']] += $e['qty'];
      if ($e['kind'] === 'wasted') { $nm = $names[$e['ean']] ?? 'Unbekannt'; $months[$key]['wastedItems'][$nm] = ($months[$key]['wastedItems'][$nm] ?? 0) + $e['qty']; }
    }
    foreach ($months as $key => $mo) {
      arsort($mo['wastedItems']);
      $months[$key]['wastedItems'] = array_map(fn($k, $v) => ['name' => $k, 'qty' => $v], array_keys($mo['wastedItems']), array_values($mo['wastedItems']));
    }
    out(array_values($months));
  }
  if ($p1 === '' && $m === 'GET') { $d = dbRead(); $lots = $d['pantry_items']; lotSort($lots); out(['products' => $d['pantry_products'], 'items' => $lots, 'inbox' => $d['pantry_inbox'] ?? []]); }
  // Kassenbon: Foto -> KI liest die Artikel aus (über denselben n8n-Weg wie die Kochvorschläge). Das Foto wird nicht gespeichert.
  if ($p1 === 'receipt' && $p2 === '' && $m === 'POST') {
    $f = $_FILES['full'] ?? null;
    if (!$f || $f['error'] !== UPLOAD_ERR_OK || $f['size'] > 8 * 1024 * 1024) fail('Foto fehlt oder ist zu groß.');
    $img = file_get_contents($f['tmp_name']);
    $isPdf = substr($img, 0, 5) === '%PDF-';                   // digitaler Bon (E-Mail-Anhang, Kassen-App)
    if (!$isPdf && substr($img, 0, 3) !== "\xFF\xD8\xFF") fail('Nur Fotos (JPEG) oder PDF-Dateien.');
    $key = ($kf = $CFG['n8n_key_file'] ?? '') ? trim((string)@file_get_contents($kf)) : '';
    if ($key === '') fail('Das Auslesen ist auf dem Server noch nicht eingerichtet.', 503);
    withFile($DATA . '/bon_log.json', function (&$log, &$ch) {          // Grenze gegen Versehen: 30 Bons pro Stunde
      $log = array_values(array_filter($log, fn($t) => $t > time() - 3600));
      if (count($log) >= 30) fail('Für diese Stunde sind genug Bons ausgelesen. Bitte später noch einmal.', 429);
      $log[] = time(); $ch = true;
    }, []);
    $d = dbRead();
    $liste = array_map(fn($s) => $s['name'], $d['shopping'] ?? []);
    $system = 'Du liest Kassenbons deutscher Supermärkte, Discounter und Drogerien für die Vorratsliste einer Familie. '
      . 'Antworte NUR mit kompaktem JSON ohne Markdown: {"laden":"Name des Geschäfts","datum":"JJJJ-MM-TT oder null","summe":12.34,'
      . '"artikel":[{"text":"Zeile wie auf dem Bon","name":"verständlicher deutscher Artikelname","menge":1,"preis":1.29}]}. '
      . 'Regeln: "name" so, wie man es auf eine Einkaufsliste schreibt (z. B. „Milch“ statt „H-MILCH 3,5% 1L“, „Bananen“ statt „BANANEN LOSE“); '
      . 'die Marke nur dazuschreiben, wenn sie das Produkt ausmacht (z. B. „Nutella“, „Haribo Goldbären“). Abkürzungen auflösen. '
      . 'Weglassen: Pfand und Leergut, Rabatte und Coupons, Tragetaschen, Zwischensummen, Summe, Zahlungs-, Steuer- und Bonuszeilen. '
      . 'Mehrfachzeilen wie „2 x 0,99“ ergeben menge 2 und preis als Gesamtpreis. Gewogene Ware hat menge 1. Gleiche Artikel zusammenfassen. '
      . '"preis" ist der Gesamtpreis der Zeile in Euro. Unleserliche Zeilen weglassen statt raten.'
      . ($liste ? ' Entspricht ein Artikel einem Eintrag unserer Einkaufsliste, verwende als "name" genau diesen Eintrag. Einkaufsliste: ' . implode(', ', array_slice($liste, 0, 80)) . '.' : '');
    set_time_limit(150);
    $ch = curl_init('https://n8n.miami17.de/webhook/taktik-ai');
    curl_setopt_array($ch, [
      CURLOPT_RETURNTRANSFER => true, CURLOPT_POST => true, CURLOPT_TIMEOUT => 120, CURLOPT_CONNECTTIMEOUT => 10,
      CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'X-Taktik-Key: ' . $key],
      CURLOPT_POSTFIELDS => json_encode(['type' => 'training', 'max_tokens' => 4000, 'system' => $system, 'messages' => [['role' => 'user', 'content' => [
        ['type' => $isPdf ? 'document' : 'image', 'source' => ['type' => 'base64', 'media_type' => $isPdf ? 'application/pdf' : 'image/jpeg', 'data' => base64_encode($img)]],
        ['type' => 'text', 'text' => 'Lies diesen Kassenbon aus.']]]]], JSON_UNESCAPED_UNICODE),
    ]);
    $raw = curl_exec($ch); $code = curl_getinfo($ch, CURLINFO_HTTP_CODE); curl_close($ch);
    $res = is_string($raw) ? json_decode($raw, true) : null;
    if (!is_array($res) || $code >= 400) fail('Die KI ist gerade nicht erreichbar. Bitte gleich noch einmal versuchen.', 502);
    $text = ''; foreach ($res['content'] ?? [] as $c) if (($c['type'] ?? '') === 'text') $text .= $c['text'];
    $i = strpos($text, '{'); $j = strrpos($text, '}');
    $bon = ($i !== false && $j > $i) ? json_decode(substr($text, $i, $j - $i + 1), true) : null;
    if (!is_array($bon) || empty($bon['artikel']) || !is_array($bon['artikel'])) fail($isPdf ? 'In dieser Datei war kein Kassenbon zu erkennen.' : 'Auf dem Foto war kein Kassenbon zu erkennen. Bitte gerade, ganz und gut beleuchtet fotografieren.', 422);
    // zur Einkaufsliste passend? (gleicher Name, oder derselbe Katalogartikel: „Vollmilch“ hakt „Milch“ ab)
    require_once __DIR__ . '/alexa_lib.php';
    $k = fn($s) => alexaKey((string)$s); $kat = fn($s) => alexaCatalogItem((string)$s)[0] ?? '';
    $out = []; $vergeben = [];
    foreach (array_slice($bon['artikel'], 0, 150) as $a) {
      if (!is_array($a)) continue;
      $name = str((string)($a['name'] ?? ''), 80); if ($name === '') continue;
      $match = null;
      foreach ($d['shopping'] ?? [] as $s) {
        if (isset($vergeben[$s['id']])) continue;
        if ($k($s['name']) === $k($name) || ($kat($s['name']) !== '' && $kat($s['name']) === $kat($name))) { $match = $s; break; }
      }
      if ($match) $vergeben[$match['id']] = true;
      $out[] = ['name' => $name, 'text' => str((string)($a['text'] ?? ''), 80), 'menge' => max(1, min(99, (int)($a['menge'] ?? 1))),
        'preis' => is_numeric($a['preis'] ?? null) ? round((float)$a['preis'], 2) : null, 'shopId' => $match['id'] ?? null, 'shopName' => $match['name'] ?? null];
    }
    $datum = is_string($bon['datum'] ?? null) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $bon['datum']) ? $bon['datum'] : null;
    out(['laden' => str((string)($bon['laden'] ?? ''), 80), 'datum' => $datum, 'summe' => is_numeric($bon['summe'] ?? null) ? round((float)$bon['summe'], 2) : null, 'artikel' => $out]);
  }
  // Kassenbon übernehmen: Listeneinträge abhaken, alles in „Noch verräumen“, Bon (ohne Foto) für die Ausgaben merken
  if ($p1 === 'receipt' && $p2 === 'apply' && $m === 'POST') {
    $b = body();
    require_once __DIR__ . '/alexa_lib.php';                // Katalog-Zuordnung für die Kategorie
    out(db(function (&$d, &$ch) use ($b) {
      global $EMAIL;
      $done = 0; $neu = 0; $posten = [];
      foreach (array_slice((array)($b['artikel'] ?? []), 0, 150) as $a) {
        if (!is_array($a)) continue;
        $name = str((string)($a['name'] ?? ''), 80); if ($name === '') continue;
        $menge = max(1, min(99, (int)($a['menge'] ?? 1)));
        $preis = is_numeric($a['preis'] ?? null) ? round((float)$a['preis'], 2) : null;
        $posten[] = ['name' => $name, 'menge' => $menge, 'preis' => $preis];
        $i = !empty($a['shopId']) ? findIdx($d['shopping'] ?? [], 'id', (string)$a['shopId']) : -1;
        if ($i < 0) foreach ($d['shopping'] ?? [] as $k => $s) if (mb_strtolower($s['name']) === mb_strtolower($name)) { $i = $k; break; }
        if ($i >= 0) {                                       // stand auf der Liste: abhaken (wandert selbst in den Eingang)
          $d['shopping'][$i]['qty'] = $menge; shopDone($d, $i); $done++;
          continue;
        }
        $cat = alexaCatalogItem($name)[1] ?? '';
        array_unshift($d['pantry_inbox'], ['id' => uuid(), 'name' => $name, 'qty' => $menge, 'spec' => '', 'ean' => '', 'cat' => $cat,
          'addedAt' => null, 'boughtAt' => now(), 'boughtBy' => $EMAIL]);
        $recent = array_values(array_filter($d['shopping_recent'] ?? [], fn($r) => mb_strtolower($r['name']) !== mb_strtolower($name)));
        array_unshift($recent, ['name' => $name, 'cat' => $cat, 'ean' => '']); $d['shopping_recent'] = array_slice($recent, 0, 40);
        histCount($d, $name, $cat); $neu++;
      }
      $d['pantry_inbox'] = array_slice($d['pantry_inbox'] ?? [], 0, 150);
      $datum = is_string($b['datum'] ?? null) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $b['datum']) ? $b['datum'] : substr(now(), 0, 10);
      $d['receipts'][] = ['id' => uuid(), 'laden' => str((string)($b['laden'] ?? ''), 80), 'datum' => $datum,
        'summe' => is_numeric($b['summe'] ?? null) ? round((float)$b['summe'], 2) : null, 'artikel' => $posten, 'by' => $EMAIL, 'at' => now()];
      $d['receipts'] = array_slice($d['receipts'], -500);
      $ch = true; return ['abgehakt' => $done, 'neu' => $neu];
    }));
  }
  // Im Laden: Packung beim Einlegen in den Korb scannen (oder Namen eintippen). Steht der Artikel auf der Einkaufsliste, wird er
  // abgehakt, sonst kommt er trotzdem in „Noch verräumen“. Zuhause fehlt dann nur noch der Ort. Gleiche Packung nochmal = Menge +1.
  if ($p1 === 'cart' && $p2 === '' && $m === 'POST') {
    $b = body();
    require_once __DIR__ . '/alexa_lib.php';
    out(db(function (&$d, &$ch) use ($b) {
      global $EMAIL;
      $ean = str((string)($b['ean'] ?? ''), 64); $prod = null;
      if ($ean !== '') {
        $pi = findIdx($d['pantry_products'], 'ean', $ean); if ($pi < 0) fail('Diese Packung kennt die App noch nicht.', 404);
        $prod = $d['pantry_products'][$pi]; $name = $prod['name'];
      } else $name = str((string)($b['name'] ?? ''), 80) ?: fail('Bitte einen Namen angeben.');
      $d['pantry_inbox'] = $d['pantry_inbox'] ?? [];
      // dieselbe Packung (oder derselbe Name) heute schon im Korb: Menge erhöhen
      foreach ($d['pantry_inbox'] as $k => $x) {
        if (empty($x['cart']) || ($x['boughtBy'] ?? '') !== $EMAIL || strtotime($x['boughtAt'] ?? '') < time() - 6 * 3600) continue;
        if (($ean !== '' && ($x['ean'] ?? '') === $ean) || ($ean === '' && ($x['ean'] ?? '') === '' && mb_strtolower($x['name']) === mb_strtolower($name))) {
          $d['pantry_inbox'][$k]['qty'] = min(99, (int)$x['qty'] + 1); $ch = true;
          return ['entry' => $d['pantry_inbox'][$k], 'liste' => !empty($x['shop']), 'neu' => false];
        }
      }
      $kat = fn($s) => alexaCatalogItem((string)$s)[0] ?? ''; $k = fn($s) => alexaKey((string)$s);
      $cands = array_filter([$name, $prod ? trim(($prod['brand'] ?? '') . ' ' . $name) : '']);
      $i = -1;
      foreach ($d['shopping'] ?? [] as $n => $s) {
        if ($ean !== '' && ($s['ean'] ?? '') === $ean) { $i = $n; break; }
        foreach ($cands as $c) if ($k($s['name']) === $k($c) || ($kat($s['name']) !== '' && $kat($s['name']) === $kat($c))) { $i = $n; break 2; }
      }
      if ($i >= 0) {
        if ($ean !== '') $d['shopping'][$i]['ean'] = $ean;
        shopDone($d, $i); $d['pantry_inbox'][0]['cart'] = true; $d['pantry_inbox'][0]['qty'] = 1;
        $ch = true; return ['entry' => $d['pantry_inbox'][0], 'liste' => true, 'neu' => true];
      }
      $cat = alexaCatalogItem($name)[1] ?? '';
      $e = ['id' => uuid(), 'name' => $name, 'qty' => 1, 'spec' => '', 'ean' => $ean, 'cat' => $cat, 'addedAt' => null, 'boughtAt' => now(), 'boughtBy' => $EMAIL, 'cart' => true];
      array_unshift($d['pantry_inbox'], $e); $d['pantry_inbox'] = array_slice($d['pantry_inbox'], 0, 150);
      $recent = array_values(array_filter($d['shopping_recent'] ?? [], fn($r) => mb_strtolower($r['name']) !== mb_strtolower($name)));
      array_unshift($recent, ['name' => $name, 'cat' => $cat, 'ean' => $ean]); $d['shopping_recent'] = array_slice($recent, 0, 40);
      histCount($d, $name, $cat);
      $ch = true; return ['entry' => $e, 'liste' => false, 'neu' => true];
    }));
  }
  // Korb-Eintrag zurücknehmen: Menge −1, bei 1 ganz raus (stand er auf der Liste, kommt er dorthin zurück)
  if ($p1 === 'cart' && $p2 !== '' && $m === 'DELETE') out(db(function (&$d, &$ch) use ($p2) {
    $k = findIdx($d['pantry_inbox'] ?? [], 'id', $p2); if ($k < 0) return ['ok' => true, 'rest' => 0];
    if ((int)$d['pantry_inbox'][$k]['qty'] > 1) { $d['pantry_inbox'][$k]['qty']--; $ch = true; return ['ok' => true, 'rest' => $d['pantry_inbox'][$k]['qty']]; }
    $x = $d['pantry_inbox'][$k]['shop'] ?? null; array_splice($d['pantry_inbox'], $k, 1);
    if ($x && findIdx($d['shopping'], 'id', $x['id']) < 0) $d['shopping'][] = $x;
    $ch = true; return ['ok' => true, 'rest' => 0];
  }));
  // Anzahl im Korb direkt setzen (1 bis 99); weniger als 1 geht nicht, dafür gibt es „Entfernen“
  if ($p1 === 'cart' && $p2 !== '' && $m === 'PUT') {
    $b = body(); $n = max(1, min(99, (int)($b['qty'] ?? 1)));
    out(db(function (&$d, &$ch) use ($p2, $n) {
      $k = findIdx($d['pantry_inbox'] ?? [], 'id', $p2); if ($k < 0) fail('Nicht mehr im Korb.', 404);
      $d['pantry_inbox'][$k]['qty'] = $n; $ch = true; return ['ok' => true, 'qty' => $n];
    }));
  }
  // Gekauftes mit einem Tipp einlagern (ohne Scannen; das MHD wird geschätzt und kann später am Posten genau eingetragen werden)
  if ($p1 === 'inbox' && $p2 !== '' && ($parts[3] ?? '') === 'store' && $m === 'POST') {
    $b = body();
    out(db(function (&$d, &$ch) use ($p2, $b) {
      $k = findIdx($d['pantry_inbox'] ?? [], 'id', $p2); if ($k < 0) fail('Schon verräumt.', 404);
      $ch = true; return inboxStore($d, $k, in_array($b['location'] ?? '', LOCATIONS, true) ? $b['location'] : '');
    }));
  }
  // „Rückgängig“: Eingangs-Eintrag zurückholen (nach „Einlagern“ oder „Kommt nicht in den Vorrat“), ggf. die eben angelegte Packung wieder entfernen
  if ($p1 === 'inbox' && $p2 === 'restore' && $m === 'POST') {
    $b = body(); $e = $b['entry'] ?? null;
    if (!is_array($e) || empty($e['id']) || empty($e['name'])) fail('Nichts zum Zurückholen.');
    out(db(function (&$d, &$ch) use ($b, $e) {
      if (!empty($b['lot'])) {
        $i = findIdx($d['pantry_items'], 'id', (string)$b['lot']);
        if ($i >= 0) { $q = (int)($b['qty'] ?? $d['pantry_items'][$i]['qty']);
          if ($d['pantry_items'][$i]['qty'] > $q) $d['pantry_items'][$i]['qty'] -= $q; else array_splice($d['pantry_items'], $i, 1); }
      }
      if (findIdx($d['pantry_inbox'] ?? [], 'id', (string)$e['id']) < 0) {
        $keep = array_intersect_key($e, array_flip(['id', 'name', 'qty', 'spec', 'ean', 'cat', 'addedAt', 'boughtAt', 'boughtBy', 'shop']));
        $keep['name'] = str((string)$keep['name'], 80); $keep['qty'] = max(1, min(99, (int)($keep['qty'] ?? 1)));
        array_unshift($d['pantry_inbox'], $keep);
      }
      $ch = true; return ['inbox' => $d['pantry_inbox']];
    }));
  }
  // „Rückgängig“ nach „−1“ / „Weg“: Packung zurück und den Eintrag im Verbrauchsprotokoll entfernen
  if ($p1 === 'untake' && $m === 'POST') {
    $l = body()['lot'] ?? null;
    if (!is_array($l) || empty($l['id']) || empty($l['ean'])) fail('Nichts zum Zurückholen.');
    out(db(function (&$d, &$ch) use ($l) {
      $i = findIdx($d['pantry_items'], 'id', (string)$l['id']);
      if ($i >= 0) $d['pantry_items'][$i]['qty']++;
      else $d['pantry_items'][] = ['id' => (string)$l['id'], 'ean' => (string)$l['ean'], 'bestBefore' => isoDate($l['bestBefore'] ?? null), 'qty' => 1,
        'location' => in_array($l['location'] ?? '', LOCATIONS, true) ? $l['location'] : '', 'createdAt' => (string)($l['createdAt'] ?? now())];
      for ($k = count($d['pantry_log'] ?? []) - 1; $k >= 0; $k--)
        if ($d['pantry_log'][$k]['ean'] === $l['ean']) { if ($d['pantry_log'][$k]['qty'] > 1) $d['pantry_log'][$k]['qty']--; else array_splice($d['pantry_log'], $k, 1); break; }
      $ch = true; return ['ok' => true];
    }));
  }
  // Gekauftes, das (noch) nicht eingelagert wird
  if ($p1 === 'inbox' && $p2 !== '' && $m === 'DELETE') out(db(function (&$d, &$ch) use ($p2) {
    $d['pantry_inbox'] = array_values(array_filter($d['pantry_inbox'] ?? [], fn($x) => $x['id'] !== $p2)); $ch = true; return ['ok' => true];
  }));
  if ($p1 === 'products' && $p2 !== '' && $m === 'GET') {
    $ean = rawurldecode($p2); $d = dbRead();
    $i = findIdx($d['pantry_products'], 'ean', $ean); if ($i < 0) out(null);
    $lots = array_values(array_filter($d['pantry_items'], fn($x) => $x['ean'] === $ean)); lotSort($lots);
    out($d['pantry_products'][$i] + ['items' => $lots]);
  }
  // Packungsfoto von Open Food Facts auf den eigenen Server holen und freistellen lassen (läuft nach der Antwort)
  function fetchProductPhoto(string $ean, string $url): void {
    global $DATA;
    if (!preg_match('#^https://images\.openfoodfacts\.org/#', $url)) return;
    $ch = curl_init($url);
    curl_setopt_array($ch, [CURLOPT_RETURNTRANSFER => true, CURLOPT_TIMEOUT => 15, CURLOPT_CONNECTTIMEOUT => 5, CURLOPT_USERAGENT => 'Inventar-Familienapp/1.0',
      CURLOPT_FOLLOWLOCATION => true, CURLOPT_MAXFILESIZE => 10 * 1024 * 1024]);
    $bytes = curl_exec($ch); curl_close($ch);
    if (!is_string($bytes) || strlen($bytes) < 1000 || substr($bytes, 0, 3) !== "\xFF\xD8\xFF") return;   // nur JPEG
    $name = 'pantry/' . $ean . '/' . uuid();
    $dest = photoPath($name . '.jpg'); @mkdir(dirname($dest), 0750, true);
    file_put_contents($dest, $bytes); file_put_contents(photoPath($name . '_t.jpg'), $bytes);   // Vorschau entsteht beim Freistellen
    $used = db(function (&$d, &$ch) use ($ean, $name) {
      $i = findIdx($d['pantry_products'], 'ean', $ean);
      if ($i < 0 || !empty($d['pantry_products'][$i]['photo'])) return false;        // inzwischen eigenes Foto: das gilt
      $d['pantry_products'][$i]['photo'] = $name; $ch = true; return true;
    });
    if ($used) queueCutout($name); else deletePhotos([$name]);
  }
  if ($p1 === 'products' && $p2 === '' && $m === 'POST') {
    $b = isset($_POST['json']) ? (json_decode($_POST['json'], true) ?: []) : body();
    $ean = str($b['ean'] ?? '', 64) ?: 'ohne-' . substr(uuid(), 0, 8);
    if (!preg_match('/^[\w-]{1,64}$/', $ean)) fail('Ungültiger Code.');
    $name = str($b['name'] ?? '', 200) ?: fail('Bitte einen Namen angeben.');
    $photo = null;
    if (isset($_FILES['full'])) { $photo = 'pantry/' . $ean . '/' . uuid(); saveUpload('full', $photo . '.jpg'); saveUpload('thumb', $photo . '_t.jpg'); }
    $img = isset($b['imageUrl']) && preg_match('#^https://#', (string)$b['imageUrl']) ? mb_substr($b['imageUrl'], 0, 500) : null;
    $row = db(function (&$d, &$ch) use ($ean, $name, $b, $photo, $img) {
      $i = findIdx($d['pantry_products'], 'ean', $ean);
      $row = $i >= 0 ? $d['pantry_products'][$i] : ['ean' => $ean, 'imageUrl' => '', 'photo' => '', 'createdAt' => now()];
      $row['name'] = $name; $row['brand'] = str($b['brand'] ?? '', 120); $row['quantity'] = str($b['quantity'] ?? '', 60);
      if (array_key_exists('imageUrl', $b)) $row['imageUrl'] = $img ?? '';
      if ($photo) $row['photo'] = $photo;
      if ($i >= 0) $d['pantry_products'][$i] = $row; else $d['pantry_products'][] = $row;
      $ch = true; return $row;
    });
    if ($photo) queueCutout($photo);                                          // eigenes Foto: freistellen
    if (!$photo && empty($row['photo']) && !empty($row['imageUrl'])) outThen($row, fn() => fetchProductPhoto($ean, $row['imageUrl']));
    out($row);
  }
  if ($p1 === 'items' && $p2 === '' && $m === 'POST') {
    $b = body();
    out(db(function (&$d, &$ch) use ($b) {
      if (findIdx($d['pantry_products'], 'ean', (string)($b['ean'] ?? '')) < 0) fail('Artikel nicht gefunden.');
      $lot = ['id' => uuid(), 'ean' => $b['ean'], 'bestBefore' => isoDate($b['bestBefore'] ?? null), 'qty' => qty($b['qty'] ?? 1),
        'location' => in_array($b['location'] ?? '', LOCATIONS, true) ? $b['location'] : '', 'createdAt' => now()];
      $d['pantry_items'][] = $lot;
      if (!empty($b['inbox'])) $d['pantry_inbox'] = array_values(array_filter($d['pantry_inbox'] ?? [], fn($x) => $x['id'] !== $b['inbox']));
      // gekauft und eingelagert: passenden Eintrag auf der Einkaufsliste abhaken (wenn der Mindestbestand wieder erreicht ist)
      $pi = findIdx($d['pantry_products'], 'ean', $lot['ean']); $pname = mb_strtolower($d['pantry_products'][$pi]['name']);
      foreach ($d['shopping'] ?? [] as $si => $x) if (($x['ean'] ?? '') === $lot['ean'] || mb_strtolower($x['name']) === $pname) {
        if (stockOf($d, $lot['ean']) >= (int)($d['pantry_products'][$pi]['minQty'] ?? 0)) shopDone($d, $si);
        break;
      }
      $ch = true; return $lot;
    }), 201);
  }
  if ($p1 === 'items' && $p2 !== '') {
    $b = $m === 'PUT' ? body() : [];
    if ($m === 'PUT') out(db(function (&$d, &$ch) use ($b, $p2) {
      $i = findIdx($d['pantry_items'], 'id', $p2); if ($i < 0) fail('Posten nicht gefunden.', 404);
      if (array_key_exists('bestBefore', $b)) { $nd = isoDate($b['bestBefore']); if ($nd !== ($d['pantry_items'][$i]['bestBefore'] ?? null)) unset($d['pantry_items'][$i]['mhdGeschaetzt']); $d['pantry_items'][$i]['bestBefore'] = $nd; }
      if (array_key_exists('qty', $b)) $d['pantry_items'][$i]['qty'] = qty($b['qty']);
      if (in_array($b['location'] ?? '', LOCATIONS, true)) $d['pantry_items'][$i]['location'] = $b['location'];
      $ch = true; return $d['pantry_items'][$i];
    }));
    if ($m === 'DELETE') out(db(function (&$d, &$ch) use ($p2) {
      $i = findIdx($d['pantry_items'], 'id', $p2);
      if ($i >= 0) { $lot = $d['pantry_items'][$i]; array_splice($d['pantry_items'], $i, 1); logUse($d, $lot['ean'], $lot['qty'], 'used'); checkMin($d, $lot['ean']); }
      $ch = true; return ['ok' => true];
    }));
  }
  if ($p1 === 'take' && $m === 'POST') {
    $b = body();
    out(db(function (&$d, &$ch) use ($b) {
      $lot = takeFefo($d, (string)($b['ean'] ?? ''), 1, (string)($b['kind'] ?? 'used'), !empty($b['id']) ? (string)$b['id'] : null);
      if (!$lot) fail('Davon ist nichts mehr im Vorrat.');
      $ch = true; return $lot;
    }));
  }
}

fail('Unbekannte Anfrage.', 404);
