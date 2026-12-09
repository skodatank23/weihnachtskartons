# Design: Inventar

Familien-App (Frank, Annett, Lillien) für Einkaufsliste, Vorrat und Kartons. Gebaut für das Handy, oft einhändig im Laden oder in der Küche. Alle Texte auf Deutsch, Anrede „du“.

## Leitidee

Ein gedrucktes Haushaltsbuch: warmes Papier, dunkle Tinte, eine einzige Akzentfarbe, Linien statt Schatten. Ruhig und lesbar. Nichts blinkt, nichts ist verspielt. Die Farben und Abstände stehen in `docs/tokens.css` und werden nur dort geändert.

## Farben

Alle in OKLCH, Helligkeit und Dunkelmodus folgen dem Gerät (oder der Wahl in den Einstellungen).

| Rolle | Variable | Hell |
|---|---|---|
| Papier (Hintergrund) | `--color-paper`, `-2`, `-3` | warmes Cremeweiß, zwei dunklere Stufen für Flächen |
| Tinte (Text) | `--color-ink`, `-2` | fast Schwarz mit Braunstich |
| Gedämpft | `--color-muted` | Nebentexte, Metazeilen |
| Linie | `--color-rule`, `--color-rule-ink` | feine helle Linie / kräftige Tintenlinie |
| Akzent | `--color-accent`, `-2` | tiefes Indigoblau, nur für den Hauptknopf, Fokus und aktive Reiter |
| Fehler / Erfolg | `--color-error`, `--color-success` | nur für Meldungen, nie als Schmuck |

Regel: Eine Fläche trägt höchstens einen Akzent. Status (abgelaufen, bald fällig) wird immer mit Text beschriftet, nie nur über die Farbe.

## Schrift

- Überschriften: Libre Caslon Display (Serife), Gewicht 400, leicht enge Laufweite.
- Fließtext und Bedienelemente: Hanken Grotesk.
- Zahlen in Tabellen und Mengen: `tabular-nums`; DM Mono nur für Codes (Strichcodes).
- Größen in `--text-xs` bis `--text-3xl` (Skala 1,2). Auf dem Handy bleibt der Fließtext bei 1 rem.
- Gruppenüberschriften in Listen (Gänge, Lagerorte) stehen fett in der Textschrift, nicht in der Serife.

## Form und Abstand

- Ecken eckig (`--radius-card: 0`), keine Schatten. Gliederung über Linien: 1 px hell zwischen Zeilen, 2 px Tinte oder Akzent für Abschnittsköpfe.
- Abstände aus der Skala `--space-3xs` bis `--space-4xl` (2 bis 144 px). Innerhalb von Listenzeilen `--space-xs` bis `--space-sm`.
- Bedienelemente mindestens `--control-h` hoch (Fingerfläche), Texteingaben mit sichtbarem Rahmen.
- Maximale Textbreite 65 Zeichen, Überschriften brechen ausgewogen (`text-wrap: balance`).

## Bausteine

- **Knöpfe** (`.btn`): Rahmen und Papierfläche; `.btn-primary` gefüllt mit Akzent (höchstens einer pro Ansicht); `.btn-quiet` ohne Rahmen für Nebenwege; `.btn-danger` nur mit Fehlerfarbe im Rahmen.
- **Listenzeile**: Bild links (quadratisch, 2,75 rem), Name, eine graue Metazeile, rechts die eine Hauptaktion. Weitere Aktionen hinter „…“ oder einem Aufklappen.
- **Bilder**: Produktfoto, sonst Katalogbild, sonst ein Platzhalter mit Anfangsbuchstaben (`.ph-initial`). Nie ein leeres Kästchen.
- **Abzeichen** (`.badge`): kurzer Text zum Zustand (Ablaufdatum, geöffnet), immer beschriftet.
- **Meldungen** (Toast): unten über der Tabliste, kurz, Fehler in Fehlerfarbe.
- **Navigation**: drei Reiter unten (Einkauf, Vorrat, Kartons), oben Suche und Einstellungen.
- **Gruppen** (`.inbox-group`, `.shop-cat`): Überschrift mit Zähler, darunter die Zeilen; große Mengen als Sammelaktion pro Gruppe.

## Bewegung

Nur kurze Rückmeldung (`--dur-micro` 120 ms bis `--dur-short` 220 ms, `--ease-out`). Keine Seitenanimationen. Bei „Bewegung reduzieren“ wird alles auf nahezu 0 gesetzt.

## Barrierefreiheit

- Kontrast mindestens AA in Hell und Dunkel; geprüft bei 375 und 320 px Breite.
- Alle Knöpfe und Eingaben haben sichtbaren Fokus (2 px Akzent, 2 px Abstand) und beschriftete Namen.
- Listen mit Zustandswechsel (`aria-live="polite"`) melden Änderungen.

## Dos und Don'ts

- Neue Farben, Abstände und Größen zuerst als Variable in `tokens.css` anlegen.
- Kein Schatten, kein Verlauf als Schmuck, keine zweite Akzentfarbe.
- Neue Funktionen nach dem Muster Listenzeile + eine Hauptaktion bauen, nicht als eigene Kartenoptik.
- Nach jeder Änderung an `docs/` die Cache-Version in `sw.js` erhöhen (macht `tools/deploy.ps1` automatisch).
