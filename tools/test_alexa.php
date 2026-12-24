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
  // Mengen und Einheiten: Stückzahl wird zur Anzahl, Gewicht und Liter kommen als Angabe hinter den Artikel
  '2 liter milch'                          => ['1 Milch (2 l)'],
  'zwei liter milch'                       => ['1 Milch (2 l)'],
  '500 gramm hackfleisch'                  => ['1 Hackfleisch (500 g)'],
  '500g nudeln'                            => ['1 Nudeln (500 g)'],
  'ein halbes kilo butter'                 => ['1 Butter (500 g)'],
  'ein viertel liter sahne'                => ['1 Sahne (250 ml)'],
  'drei viertel liter milch'               => ['1 Milch (750 ml)'],
  'eineinhalb liter milch'                 => ['1 Milch (1,5 l)'],
  '1,5 liter wasser'                       => ['1 Wasser (1,5 l)'],
  'anderthalb kilo kartoffeln'             => ['1 Kartoffeln (1,5 kg)'],
  'zweihundertfünfzig gramm butter'        => ['1 Butter (250 g)'],
  'ein pfund kaffee'                       => ['1 Kaffee (500 g)'],
  'ein dutzend eier'                       => ['12 Eier'],
  'fünfundzwanzig eier'                    => ['25 Eier'],
  'zehn stück brötchen'                    => ['10 Brötchen'],
  '3 x milch'                              => ['3 Milch'],
  'zehn scheiben käse'                     => ['1 Käse (10 Scheiben)'],
  'eine halbe gurke'                       => ['1 Gurke (1/2)'],
  'ein kilo äpfel, zwei kilo kartoffeln'   => ['1 Äpfel (1 kg)', '1 Kartoffeln (2 kg)'],
  'milch zwei liter wasser und 500 gramm mehl' => ['1 Milch', '1 Wasser (2 l)', '1 Mehl (500 g)'],
  'fünf hundert gramm hack'                => ['1 Hack (500 g)'],
  'anni wasser'                            => ['1 Mineralwasser Still - Quelle Löningen'],   // Familien-Wörter
  'hase wasser und lilli wasser'           => ['1 Mineralwasser Still - Quelle Löningen', '1 Saskia Mineralwasser Medium'],
  'zwei lilli wasser'                      => ['2 Saskia Mineralwasser Medium'],
  '0,5kg butter'                           => ['1 Butter (500 g)'],   // so liefert Alexa „ein halbes Kilo“
  '1,5l milch'                             => ['1 Milch (1,5 l)'],
  'waldfruchtmarmelade'                    => ['1 Marmelade (Waldfrucht)'],
  'erdbeerkonfitüre'                       => ['1 Marmelade (Erdbeere)'],
  'banane'                                 => ['1 Bananen'],
  'eine banane und zwei zwiebel'           => ['1 Bananen', '2 Zwiebeln'],
  'ein ei'                                 => ['1 Eier'],
  'erdbeere'                               => ['1 Erdbeeren'],
  'erdbeermarmelade und erdbeerjoghurt'    => ['1 Marmelade (Erdbeere)', '1 Joghurt (Erdbeere)'],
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
