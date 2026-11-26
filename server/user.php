<?php
// Familienmitglieder verwalten – nur auf dem Server in der Konsole ausführen, nie über den Browser.
//   php user.php link Frank              Anmelde-Link erzeugen (einmal gültig, 7 Tage). Legt die Person an, falls neu.
//   php user.php add  name@example.de    Zugang mit Passwort (fragt nach dem Passwort)
//   php user.php del  Frank              Person entfernen (meldet alle ihre Geräte ab)
//   php user.php list
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$CFG = require (getenv('KARTONS_CONFIG') ?: dirname(__DIR__) . '/kartons-config.php');
$DATA = rtrim($CFG['data_dir'], '/\\');
$BASE = rtrim($CFG['base_url'] ?? getenv('KARTONS_URL') ?: 'https://inventar.miami17.de', '/');
@mkdir($DATA, 0750, true);
$usersFile = $DATA . '/users.json';
$users = is_file($usersFile) ? (json_decode(file_get_contents($usersFile), true) ?: []) : [];
[$cmd, $who] = [$argv[1] ?? '', trim($argv[2] ?? '')];
$key = mb_strtolower($who);
$saveUsers = function () use (&$users, $usersFile) { file_put_contents($usersFile, json_encode($users, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE)); @chmod($usersFile, 0640); };

function askPassword(string $prompt): string {
  fwrite(STDOUT, $prompt);
  if (DIRECTORY_SEPARATOR === '/') system('stty -echo');
  $pw = trim((string)fgets(STDIN));
  if (DIRECTORY_SEPARATOR === '/') system('stty echo');
  fwrite(STDOUT, PHP_EOL);
  return $pw;
}

if ($cmd === 'link' && preg_match('/^[\p{L}\p{N} ._@+-]{1,80}$/u', $who)) {
  if (!isset($users[$key])) { $users[$key] = ['hash' => null, 'created' => date('c')]; $saveUsers(); }
  $code = bin2hex(random_bytes(32));
  $file = $DATA . '/invites.json';
  $h = fopen($file, 'c+'); flock($h, LOCK_EX);
  $inv = json_decode(stream_get_contents($h) ?: '[]', true) ?: [];
  $inv = array_filter($inv, fn($x) => $x['until'] > time());
  $inv[hash('sha256', $code)] = ['email' => $key, 'until' => time() + 7 * 86400];
  ftruncate($h, 0); rewind($h); fwrite($h, json_encode($inv)); fflush($h); flock($h, LOCK_UN); fclose($h);
  @chmod($file, 0640);
  echo "Anmelde-Link für $who (einmal gültig, 7 Tage):\n\n  $BASE/#/einladung/$code\n\n";
  echo "Auf dem Handy öffnen, danach ist das Gerät dauerhaft angemeldet.\n";
  exit;
}
if ($cmd === 'add' && filter_var($key, FILTER_VALIDATE_EMAIL)) {
  $pw = getenv('KARTONS_PW') ?: askPassword("Passwort für $who: ");
  if (strlen($pw) < 8) exit("Das Passwort braucht mindestens 8 Zeichen.\n");
  if (!getenv('KARTONS_PW') && askPassword('Nochmal zur Kontrolle: ') !== $pw) exit("Die Passwörter stimmen nicht überein.\n");
  $users[$key] = ['hash' => password_hash($pw, PASSWORD_DEFAULT), 'created' => date('c')];
  $saveUsers();
  exit("$who kann sich jetzt anmelden.\n");
}
if ($cmd === 'del' && isset($users[$key])) {
  unset($users[$key]); $saveUsers();
  exit("$who entfernt. Alle Geräte dieser Person sind abgemeldet.\n");
}
if ($cmd === 'list') { foreach ($users as $e => $u) echo $e, empty($u['hash']) ? '  (nur Anmelde-Link)' : '  (mit Passwort)', "\n"; exit; }
exit("Benutzung: php user.php link <Name> | add <E-Mail> | del <Name> | list\n");
