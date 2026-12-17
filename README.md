# Inventar (Kartons + Vorrat)

Familien-App fürs Handy:
- **Kartons:** Welche Weihnachtssachen stecken in welchem nummerierten Karton? Fotos, Namen, Suche.
- **Vorrat:** Packungen per Strichcode einlagern, Mindesthaltbarkeitsdatum im Blick, älteste zuerst entnehmen.

Läuft auf dem eigenen Server (Nginx + PHP), wie die Taktik-App. Keine fremden Dienste außer der
Produktsuche bei Open Food Facts (dorthin geht nur die Strichcode-Nummer).

## Aufbau

- `docs/` – die App (statische Dateien)
  - `store.js` – Anmeldung, Verbindung zum Server, Sicherung, Übernahme alter Handy-Daten
  - `app.js` – Kartons, Anmeldung, Einstellungen · `vorrat.js` (+ `vorrat-kochen.js`, `vorrat-scan.js`, `vorrat-bon.js`) – Vorrat mit Scanner
  - `sw.js` – App-Dateien offline zwischenspeichern. **Bei jeder Änderung `VERSION` hochzählen.**
- `server/api.php` – der Server-Teil, liegt im Web-Ordner neben `index.html`
- `server/user.php` – Familienmitglieder anlegen (nur in der Konsole)
- `server/kartons-config.example.php` – Vorlage; als `kartons-config.php` eine Ebene über den Web-Ordner

## Auf dem Server (eingerichtet am 27.11.2026)

Adresse: **https://inventar.miami17.de**

```
/var/www/inventar/               <- Inhalt von docs/ + api.php + user.php (root:www-data, 640)
/var/www/inventar-config.php     <- data_dir und secret (wird per fastcgi_param KARTONS_CONFIG übergeben)
/var/www/inventar-data/          <- db.json, users.json, sessions.json, photos/, backups/ (täglich, 30 Tage)
/etc/nginx/sites-available/inventar  (+ Link in sites-enabled; HTTPS per certbot)
```

Familienmitglied anlegen (fragt nach dem Passwort):
`ssh -t root@<server> "sudo -u www-data env KARTONS_CONFIG=/var/www/inventar-config.php php /var/www/inventar/user.php add name@example.de"`

Neue Fassung hochladen: Inhalt von `docs/` sowie `server/api.php` und `server/user.php` nach `/var/www/inventar/`
kopieren, danach `chown -R root:www-data /var/www/inventar` und `chmod 640` auf die Dateien. Vorher `VERSION` in `sw.js` hochzählen.

## Lokal testen

`php -S localhost:8091 -t web` mit einem Ordner `web/` (Inhalt von docs/ + api.php + user.php)
und einer `kartons-config.php` daneben.

## Erinnerungen und Sicherung

- **MHD-Erinnerung:** `server/mhd_erinnerung.php` läuft per `/etc/cron.d/inventar-mhd` stündlich und sendet nur um 9 Uhr
  deutscher Zeit (heute, morgen, in 3 Tagen fällig). Bibliothek `minishlink/web-push` in `/var/www/inventar-lib`,
  VAPID-Schlüssel in `inventar-config.php`. Protokoll: `/var/www/inventar-data/mhd.log`. Probelauf: `--probe`.
- **Sicherung auf den PC:** `tools/sicherung.ps1` (Kopie in `E:\Inventar-Sicherung`), geplante Aufgabe
  „Inventar-Sicherung“, sonntags 10 Uhr, behält 8 Stände. Protokoll: `E:\Inventar-Sicherung\sicherung.log`.
- **Freistellen neuer Fotos:** `api.php` legt pro hochgeladenem Foto eine Datei in `inventar-data/freistellen/` an;
  `inventar-freisteller.path` startet dann `inventar-freisteller.service` (`server/systemd/`), das
  `/opt/inventar-freisteller/freisteller.py` (Python-venv mit rembg, Modell ISNet in `/var/lib/inventar-rembg`) ausführt.
  Begrenzt auf 1,5 GB RAM; ca. 6 s je Foto. BiRefNet (besser, für den Altbestand am PC benutzt) passt nicht in den Server-Speicher.
  Protokoll: `inventar-data/freisteller.log`. In der App holt „Original zurückholen“ das unbearbeitete Foto zurück.
- **„Was kann ich kochen?“ (Vorrat):** `api.php` (`/pantry/kochen`) schickt den Bestand an denselben n8n-Workflow wie die
  Taktik-App (`https://n8n.miami17.de/webhook/taktik-ai`, Header `X-Taktik-Key`). Der Webhook-Schlüssel liegt in
  `/var/www/inventar-n8n-key.txt` (Kopie von `/var/www/taktik/private/n8n_key.txt`, Pfad in `inventar-config.php` als `n8n_key_file`).
  Den Anthropic-Schlüssel und das Modell (seit 27.11.2026 Claude Haiku 5.5, Nachdenken aus; Knoten „Build Payload“ im n8n-Workflow „Taktik AI Proxy“, Sicherung vorher: /root/n8n-taktik-ai-backup-20261127.json) legt n8n fest. Grenze: 20 Abfragen pro Stunde (`kochen_log.json`).
- **Einkaufsliste** (`einkauf.js`, Reiter „Einkauf“): Kacheln, gemeinsam für die Familie (die Ansicht fragt alle 8 s nach).
  Daten in `db.json` unter `shopping` und `shopping_recent`. Katalog der Vorschläge steht in `einkauf.js`.
- **Push bei neuen Artikeln:** Wer etwas auf die Einkaufsliste setzt, löst eine Benachrichtigung an alle anderen Geräte aus
  (`notifyShop()` in `api.php`, nach der Antwort per `fastcgi_finish_request`). Mehrere Artikel innerhalb von 15 Minuten
  werden zu einer Nachricht zusammengefasst (`shop_push.json`). Je Gerät abschaltbar: `prefs.shop` / `prefs.mhd` in `push_subs.json`.
- **Gekauft → Vorrat:** Abgehakte Artikel der Einkaufsliste landen in `pantry_inbox` („Noch verräumen“ oben im Vorrat).
  „Einlagern“ öffnet `#/vorrat/neu?verraeumen=<id>` mit vorausgefüllter Menge; beim Speichern wird der Eintrag erledigt.
- **Mindestbestand** je Produkt (`minQty`): fällt der Vorrat darunter, landet das Produkt automatisch auf der Einkaufsliste;
  beim Einlagern wird es wieder abgehakt.
- **Verbrauchsprotokoll** (`pantry_log`, verbraucht/weggeworfen) für die Monatsbilanz unter `#/vorrat/bilanz`.
  „Gekocht!“ bei den Kochvorschlägen bucht die bestätigten Packungen aus (`/pantry/cooked`).
- **Alexa-Skill:** `https://inventar.miami17.de/alexa` (nginx → `api.php?r=/alexa` → `server/alexa_lib.php`). Prüft Amazons
  Zertifikat, Unterschrift (SHA-256), Zeitstempel und `alexa_skill_id` aus `inventar-config.php`. Sprachmodell: `alexa/sprachmodell-de.json`
  (aus dem Katalog erzeugt), Einrichtung: `alexa/ANLEITUNG.md`. Protokoll: `inventar-data/alexa.log`.
  Vorrats-Fragen (StockCheckIntent, StockListIntent, Ja-Rückfrage) ergänzt `tools/alexa_vorrat_saetze.py` im Sprachmodell.
- Originalfotos vor dem Freistellen: `/var/www/inventar-data/photos_original/`.
- **Kassenbon einlesen:** Vorrat → „Kassenbon einlesen“. Das Foto geht über `api.php?r=/pantry/receipt` (n8n → Claude) und wird nicht gespeichert; die KI liefert Laden, Datum, Summe und Artikel (Pfand, Rabatte, Tüten weggelassen, Namen wie auf der Einkaufsliste). `/pantry/receipt/apply` hakt passende Listeneinträge ab, legt den Rest in „Noch verräumen“ und merkt sich den Bon ohne Foto in `receipts` (für eine spätere Ausgaben-Übersicht). Grenze: 30 Bons pro Stunde.


## Im Laden scannen

Auf der Einkaufsliste „Im Laden scannen“: Packungen beim Einlegen in den Korb scannen (oder Namen eintippen). Stand der Artikel auf der Liste, wird er abgehakt; sonst kommt er trotzdem nach „Noch verräumen“. Zuhause im Vorrat nur noch den Ort antippen (Vorschlag nach Art des Artikels).

## Werkzeuge

- `powershell -File tools\deploy.ps1` – prüft Syntax und Alexa-Testsätze, erhöht die Cache-Version in `sw.js` und lädt App und Server-Teil hoch (`-NurPruefen` lädt nichts hoch).
- `php tools\test_alexa.php` – prüft, wie gesprochene Sätze ausgewertet werden. Neuer Alexa-Fehler: Satz und erwartetes Ergebnis in die Liste eintragen.
- `tools\sicherung.ps1` – wöchentliche Sicherung auf den PC (geplante Aufgabe „Inventar-Sicherung“); der Server legt zusätzlich täglich eine Kopie der Datenbank an.
- Einstellungen → „Alexa hat nicht erkannt“: Wörter, die Alexa verstanden hat, aber nicht im Katalog stehen, lassen sich einem Artikel zuordnen (landet in `alias_eigene.json` auf dem Server).
- `DESIGN.md` beschreibt Farben, Schrift, Abstände und Bausteine.
- `node tools\alexa_slots.js` – trägt alle Katalog- und Alias-Wörter in das Alexa-Sprachmodell ein (nötig, weil Alexa Wörter außerhalb der Liste gern als falsche Absicht versteht, z. B. „Butterkäse“ als Kochfrage). Danach Modell hochladen und „Build skill“.
- `node tools\alexa_mengen.js` – erzeugt im Sprachmodell die Sätze mit Mengen und Einheiten sowie „streiche 1 Hase Wasser“ / „ziehe 200 Gramm Mehl ab“ (Vorrat abbuchen) („setz zwei Liter Milch und 500 Gramm Mehl auf die Liste“). Ohne diese Felder wirft Alexa Zahlen weg. Danach Modell hochladen und „Build skill“.
