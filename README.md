# Inventar (Kartons + Vorrat)

Familien-App fürs Handy:
- **Kartons:** Welche Weihnachtssachen stecken in welchem nummerierten Karton? Fotos, Namen, Suche.
- **Vorrat:** Packungen per Strichcode einlagern, Mindesthaltbarkeitsdatum im Blick, älteste zuerst entnehmen.

Läuft auf dem eigenen Server (Nginx + PHP), wie die Taktik-App. Keine fremden Dienste außer der
Produktsuche bei Open Food Facts (dorthin geht nur die Strichcode-Nummer).

## Aufbau

- `docs/` – die App (statische Dateien)
  - `store.js` – Anmeldung, Verbindung zum Server, Sicherung, Übernahme alter Handy-Daten
  - `app.js` – Kartons, Anmeldung, Einstellungen · `vorrat.js` – Vorrat mit Scanner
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
- Originalfotos vor dem Freistellen: `/var/www/inventar-data/photos_original/`.
