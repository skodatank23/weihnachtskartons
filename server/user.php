<?php
// Familienmitglieder verwalten – nur auf dem Server in der Konsole ausführen, nie über den Browser.
//   php user.php add  name@example.de      (fragt nach dem Passwort)
//   php user.php del  name@example.de
//   php user.php list
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$CFG = require (getenv('KARTONS_CONFIG') ?: dirname(__DIR__) . '/kartons-config.php');
$file = rtrim($CFG['data_dir'], '/\\') . '/users.json';
@mkdir(dirname($file), 0750, true);
$users = is_file($file) ? (json_decode(file_get_contents($file), true) ?: []) : [];
[$cmd, $email] = [$argv[1] ?? '', strtolower(trim($argv[2] ?? ''))];

function askPassword(string $prompt): string {
  fwrite(STDOUT, $prompt);
  if (DIRECTORY_SEPARATOR === '/') system('stty -echo');
  $pw = trim((string)fgets(STDIN));
  if (DIRECTORY_SEPARATOR === '/') system('stty echo');
  fwrite(STDOUT, PHP_EOL);
  return $pw;
}

if ($cmd === 'add' && filter_var($email, FILTER_VALIDATE_EMAIL)) {
  $pw = getenv('KARTONS_PW') ?: askPassword("Passwort für $email: ");
  if (strlen($pw) < 8) exit("Das Passwort braucht mindestens 8 Zeichen.\n");
  if (!getenv('KARTONS_PW') && askPassword('Nochmal zur Kontrolle: ') !== $pw) exit("Die Passwörter stimmen nicht überein.\n");
  $users[$email] = ['hash' => password_hash($pw, PASSWORD_DEFAULT), 'created' => date('c')];
  file_put_contents($file, json_encode($users, JSON_PRETTY_PRINT));
  @chmod($file, 0640);
  exit("$email kann sich jetzt anmelden.\n");
}
if ($cmd === 'del' && isset($users[$email])) {
  unset($users[$email]);
  file_put_contents($file, json_encode($users, JSON_PRETTY_PRINT));
  exit("$email entfernt.\n");
}
if ($cmd === 'list') { foreach ($users as $e => $u) echo "$e\n"; exit; }
exit("Benutzung: php user.php add|del|list [e-mail]\n");
