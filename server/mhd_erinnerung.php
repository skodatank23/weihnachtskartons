<?php
// Tägliche Erinnerung ans Mindesthaltbarkeitsdatum. Läuft per Cron (nur Konsole), z. B. täglich 9 Uhr.
// Erinnert an Packungen, die heute, morgen oder in 3 Tagen ablaufen – an jedes angemeldete Gerät der Familie.
//   php mhd_erinnerung.php            senden
//   php mhd_erinnerung.php --probe    nur anzeigen, was gesendet würde
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
$CFG = require (getenv('KARTONS_CONFIG') ?: dirname(__DIR__) . '/kartons-config.php');
$DATA = rtrim($CFG['data_dir'], '/\\');
require __DIR__ . '/push_lib.php';
date_default_timezone_set('Europe/Berlin');
$probe = in_array('--probe', $argv, true);
// Cron läuft stündlich (der Server rechnet in UTC); gesendet wird nur um 9 Uhr deutscher Zeit
if (!$probe && !in_array('--jetzt', $argv, true) && date('G') !== '9') exit;

$db = json_decode(@file_get_contents($DATA . '/db.json'), true) ?: [];
$names = [];
foreach ($db['pantry_products'] ?? [] as $p) $names[$p['ean']] = $p['name'];
$today = new DateTimeImmutable('today');
$due = [];                                   // Tage => [Namen]
foreach ($db['pantry_items'] ?? [] as $lot) {
  if (empty($lot['bestBefore'])) continue;
  $days = (int)$today->diff(new DateTimeImmutable($lot['bestBefore']))->format('%r%a');
  if (in_array($days, [0, 1, 3], true)) $due[$days][] = ($names[$lot['ean']] ?? 'Unbekannt') . ($lot['qty'] > 1 ? " ({$lot['qty']}×)" : '') . (($lot['location'] ?? '') !== '' && $lot['location'] !== 'Vorratskammer' ? ', ' . $lot['location'] : '');
}
if (!$due) { echo date('Y-m-d H:i'), " nichts fällig\n"; exit; }

ksort($due);
$label = [0 => 'heute', 1 => 'morgen', 3 => 'in 3 Tagen'];
$lines = []; $count = 0;
foreach ($due as $d => $list) { $lines[] = ucfirst($label[$d]) . ': ' . implode(', ', $list); $count += count($list); }
$payload = [
  'title' => $count === 1 ? '1 Packung läuft bald ab' : "$count Packungen laufen bald ab",
  'body' => implode("\n", $lines),
  'url' => '#/vorrat',
  'tag' => 'mhd-' . $today->format('Y-m-d'),
];
if ($probe) { echo json_encode($payload, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), "\n"; exit; }

$file = $DATA . '/push_subs.json';
$subs = array_filter(json_decode(@file_get_contents($file), true) ?: [], fn($x) => ($x['prefs']['mhd'] ?? true) !== false);   // wer MHD-Erinnerungen ausgeschaltet hat
if (!$subs) { echo date('Y-m-d H:i'), " fällig: $count, aber kein Gerät angemeldet\n"; exit; }
$r = sendPush(array_values($subs), $payload, $CFG);
if ($r['gone']) {                            // abgemeldete Geräte entfernen
  $h = fopen($file, 'c+'); flock($h, LOCK_EX);
  $s = json_decode(stream_get_contents($h), true) ?: [];
  foreach ($r['gone'] as $ep) unset($s[hash('sha256', $ep)]);
  ftruncate($h, 0); rewind($h); fwrite($h, json_encode($s)); fflush($h); flock($h, LOCK_UN); fclose($h);
}
echo date('Y-m-d H:i'), " fällig: $count, gesendet an {$r['sent']} Gerät(e), entfernt: ", count($r['gone']), "\n";
