# Weihnachtskartons

Kleine App fürs Handy: Welche Weihnachtssachen stecken in welchem nummerierten Karton?
Kartons anlegen, Fotos der Gegenstände hinzufügen, benennen und durchsuchen – gemeinsam für die ganze Familie.

**Datenschutz:** Hier liegt nur das Programm. Kartons und Fotos liegen in einer eigenen Supabase-Datenbank,
die nur angemeldete Familienmitglieder lesen können (Zeilen- und Speicherregeln in `supabase-setup.sql`).
Der Schlüssel in `docs/config.js` ist der öffentliche "anon"-Schlüssel; ohne Familien-Login gibt er nichts heraus.

## Aufbau

- `docs/` – die App (über GitHub Pages ausgeliefert)
  - `config.js` – Adresse und öffentlicher Schlüssel der Datenbank
  - `store.js` – Anmeldung, Datenbank, Fotos, Sicherung, Übernahme alter Handy-Daten
  - `app.js` – Oberfläche Kartons, Anmeldung, Einstellungen
  - `vorrat.js` – Bereich Vorrat: EAN-Scan, MHD, Entnehmen (älteste Packung zuerst)
  - `sw.js` – App-Dateien offline zwischenspeichern. **Bei jeder Änderung `VERSION` hochzählen.**
- `supabase-setup.sql` – einmal im Supabase-SQL-Editor ausführen
- `.github/workflows/keep-alive.yml` – hält das kostenlose Supabase-Projekt wach
- `server.js` / `start.bat` – nur zum Ausprobieren am PC (`http://localhost:8080`)
