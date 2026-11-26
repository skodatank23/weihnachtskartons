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
