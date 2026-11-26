# Weihnachtskartons + Vorrat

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

## Auf dem Server

```
/var/www/kartons/             <- Inhalt von docs/ + api.php + user.php
/var/www/kartons-config.php   <- data_dir und secret
/var/www/kartons-data/        <- db.json, users.json, sessions.json, photos/, backups/ (täglich, 30 Tage)
```

Familienmitglied anlegen: `php /var/www/kartons/user.php add name@example.de` (fragt nach dem Passwort).

## Lokal testen

`php -S localhost:8091 -t web` mit einem Ordner `web/` (Inhalt von docs/ + api.php + user.php)
und einer `kartons-config.php` daneben.
