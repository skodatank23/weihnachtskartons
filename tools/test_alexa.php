<?php
// Prüft die Auswertung gesprochener Sätze (alexaParse), ohne Server und ohne Amazon.
// Aufruf:  php tools/test_alexa.php        -> Ende mit Code 1, wenn ein Satz anders erkannt wird als erwartet.
// Neuer Fehler von Alexa? Satz und erwartetes Ergebnis unten in $FAELLE eintragen.
declare(strict_types=1);

$DATA = sys_get_temp_dir() . '/inventar-test-' . getmypid();
@mkdir($DATA);
function readFileJson(string $file, $default) { $raw = @file_get_contents($file); $d = $raw ? json_decode($raw, true) : null; return is_array($d) ? $d : $default; }
function now(): string { return gmdate('Y-m-d\TH:i:s.v\Z'); }
require dirname(__DIR__) . '/server/alexa_lib.php';

// Satz => erwartete Artikel „Menge Name“ (Sorte in Klammern, wenn erkannt)
$FAELLE = [
  'milch'                                  => ['1 Milch'],
  'milch und brot'                         => ['1 Milch', '1 Brot'],
  'milch eier butter'                      => ['1 Milch', '1 Eier', '1 Butter'],
  'milch zwei eier drei butter'            => ['1 Milch', '2 Eier', '3 Butter'],
  'zwei packungen eier sowie brot'         => ['2 Eier', '1 Brot'],
  'cini minis churros'                     => ['1 Cini Minis Churros'],
  'zimties'                                => ['1 Zimties'],
  'cinnamon toast crunch'                  => ['1 Cinnamon Toast Crunch'],
  'bitte noch milch'                       => ['1 Milch'],
  'orangensaft'                            => ['1 Orangensaft'],
  'was'                                    => [],
  'etwas'                                  => [],
];

$fehler = 0;
foreach ($FAELLE as $satz => $soll) {
  $ist = array_map(fn($x) => $x['qty'] . ' ' . $x['name'] . (($x['spec'] ?? '') !== '' ? ' (' . $x['spec'] . ')' : ''), alexaParse($satz));
  if ($ist === $soll) { echo "ok     $satz\n"; continue; }
  $fehler++;
  echo "FEHLER $satz\n       erwartet: " . implode(' | ', $soll) . "\n       erkannt:  " . implode(' | ', $ist) . "\n";
}
echo $fehler ? "\n$fehler von " . count($FAELLE) . " Sätzen falsch.\n" : "\nAlle " . count($FAELLE) . " Sätze stimmen.\n";
exit($fehler ? 1 : 0);
