# Weihnachtskartons

Kleine App fürs Handy: Welche Weihnachtssachen stecken in welchem nummerierten Karton?
Kartons anlegen, Fotos der Gegenstände hinzufügen, benennen und durchsuchen.

**Datenschutz:** Hier liegt nur das Programm. Alle eingetragenen Kartons und Fotos werden
ausschließlich im Speicher des eigenen Handys gesichert (IndexedDB) und nie übertragen.
Wer diese Seite öffnet, bekommt eine leere App.

## Aufbau

- `docs/` – die App selbst (wird über GitHub Pages ausgeliefert)
  - `store.js` – Speicher auf dem Gerät, Sicherung und Wiederherstellung
  - `app.js` – Oberfläche
  - `sw.js` – Offline-Fähigkeit. **Bei jeder Änderung `VERSION` hochzählen**, damit Handys die neue Fassung laden.
- `server.js` / `start.bat` – nur zum Ausprobieren am PC (`http://localhost:8080`)
