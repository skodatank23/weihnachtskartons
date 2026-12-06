# Alexa-Skill „Inventar“ – bebilderte Anleitung

> **Stand 29.11.2026: Der Skill ist fertig eingerichtet und läuft.**
> Skill-ID `amzn1.ask.skill.b290d9ce-8cf4-4f0f-b1b8-607acaed883b`, auf dem Server eingetragen.
> Diese Anleitung brauchst du nur, falls der Skill einmal neu angelegt werden muss
> (z. B. mit einem anderen Amazon-Konto). Die roten Rahmen zeigen, wo du klicken musst.

So spricht man mit dem Skill:
- „Alexa, sag Inventar, setz Milch und zwei Packungen Eier auf die Liste.“
- „Alexa, frag Inventar, was auf der Liste steht.“
- „Alexa, sag Inventar, nimm Brot von der Liste.“
- „Alexa, öffne Inventar“ → „Milch und Butter“.
- „Alexa, frag Inventar, ob wir noch Milch haben.“ → Menge, Platz, geöffnet, Haltbarkeit
- „Alexa, frag Inventar, was im Kühlschrank ist.“ / „… was in der Vorratskammer ist.“ / „… was wir im Vorrat haben.“

Alle Sätze stehen unten unter **Was Alexa versteht**.

Der Skill bleibt privat im **Entwicklungsmodus**. Er läuft nur auf den Echo-Geräten eures Amazon-Kontos
und ist für niemanden sonst auffindbar. Amazon muss ihn nicht freigeben.

---

## 1. Anmelden und „Skill erstellen“
Öffne **https://developer.amazon.com/alexa/console/ask**. Melde dich mit **demselben Amazon-Konto** an, mit dem euer Echo eingerichtet ist.
Klicke dann auf **Skill erstellen**.

![Skill erstellen](bilder/01-skill-erstellen.jpg)

## 2. Name und Sprache
1. **Skill name:** `Inventar`
2. **Primary locale:** `German`
3. **Next**

![Name und Sprache](bilder/02-name-sprache.jpg)

## 3. Art und Modell
1. **Choose a type of experience:** `Other`
2. **Choose a model:** `Custom`

![Art und Modell](bilder/03-art-modell.jpg)

## 4. Hosting
Scrolle etwas nach unten.
1. **Hosting services:** `Provision your own`, denn der Skill läuft auf eurem eigenen Server.
2. **Next**

![Hosting](bilder/04-hosting.jpg)

## 5. Vorlage
1. **Start from Scratch**
2. **Next**

![Vorlage](bilder/05-vorlage.jpg)

## 6. Prüfen und anlegen
Die Übersicht sollte zeigen: *Inventar · German · Other · Custom · Provision your own*.
Klicke auf **Create Skill**. Das Anlegen dauert einige Sekunden.
Ein Hinweisfenster „Build skills faster…“ kannst du einfach mit **Close** schließen.

![Prüfen](bilder/06-pruefen.jpg)

## 7. Sprachmodell einfügen
1. Links: **Interaction Model** → **JSON Editor**
2. Ziehe die Datei `alexa\sprachmodell-de.json` aus diesem Ordner in das Feld **„Drag and drop a .json file“**.

![JSON-Editor](bilder/07-json-editor.jpg)

## 8. Speichern
1. Klicke oben auf **Save**.
2. Unten rechts erscheint **„Skill Saved Successfully“**.

![Gespeichert](bilder/08-gespeichert.jpg)

## 9. Skill bauen
Klicke oben rechts auf **Build skill** und im Fenster auf **Build**.
Nach etwa einer Minute erscheint unten rechts **„Build was successful for skill Inventar“**.

![Bauen](bilder/09-bauen.jpg)

## 10. Skill-ID ablesen
Links: **Endpoint**. Oben steht **Your Skill ID** (beginnt mit `amzn1.ask.skill.`).
Klicke auf **Copy to Clipboard** und schick mir die ID. Ich trage sie auf dem Server ein.
Erst danach nimmt der Server Anfragen von genau diesem Skill an. Die ID ist kein Geheimnis.

![Skill-ID](bilder/10-skill-id.jpg)

## 11. Adresse des Servers eintragen
Auf derselben Seite etwas nach unten scrollen.
1. **HTTPS** auswählen
2. **Default Region:** `https://inventar.miami17.de/alexa`
3. Darunter: **„My development endpoint has a certificate from a trusted certificate authority“**
4. Oben rechts **Save**

![Endpunkt](bilder/11-endpunkt.jpg)

## 12. Testen einschalten
Oben auf den Reiter **Test** klicken. Stelle das Feld **„Test is disabled for this skill“** von *Off* auf **Development**.

![Test einschalten](bilder/12-test-einschalten.jpg)

## 13. Ausprobieren
1. Tippe links in das Feld zum Beispiel: `frag inventar was auf der liste steht`
2. Alexa antwortet mit dem Inhalt eurer Einkaufsliste, z. B. „Die Einkaufsliste ist leer.“

![Test-Ergebnis](bilder/13-test-ergebnis.jpg)

Fertig. Ab jetzt funktioniert es auf allen Echo-Geräten eures Kontos.

---

## Was Alexa versteht
„Inventar“ muss immer vorne stehen. Ein Satz wie „Alexa, füge Milch im Inventar hinzu“ landet auf Amazons eigener Liste.

**Am schnellsten: im Gespräch**
- „Alexa, Inventar.“ → „Was brauchst du?“ → „Käse.“ → „Okay, ich habe Käse auf die Einkaufsliste gesetzt. Noch etwas?“ → „Milch.“ → … → „Nein.“
- „Alexa, Inventar Käse“ in *einem* Atemzug geht nicht: Alexa hält das für ihre eigene Liste namens „Inventar“. Kurz nach „Inventar“ warten, bis Alexa fragt.

**Auf die Einkaufsliste**
- „Alexa, sag Inventar, Brot.“ · „… setz Milch und zwei Packungen Eier auf die Liste.“ · „… füge Milch hinzu.“ · „… wir brauchen Milch.“ · „… Milch ist alle.“
- Mehrere auf einmal: „Alexa, sag Inventar, setz Milch, Eier, zwei Packungen Butter und Bananen auf die Liste.“ Auch ohne „und“ und Komma („Milch Eier Butter“) trennt die App, sobald jedes Wort ein bekannter Artikel ist. Eine Zahl dazwischen („Milch zwei Eier drei Butter“) beginnt immer einen neuen Artikel. Ein unbekanntes Wort ohne Trennung („Quarkspeise Eier“) bleibt zur Sicherheit ein Artikel.

**Von der Liste nehmen**
- „Alexa, sag Inventar, nimm Brot von der Liste.“ · „… streich Brot.“ · „… lösch Brot.“ · „… Brot brauchen wir nicht mehr.“

**Liste vorlesen**
- „Alexa, frag Inventar, was auf der Liste steht.“ · „… was wir einkaufen müssen.“

**Ist etwas im Vorrat?**
- „Alexa, frag Inventar, haben wir Nudeln?“ · „… ob wir noch Milch haben.“ · „… wie viele Eier haben wir?“ · „… ist noch Butter im Kühlschrank?“
- Kurze Antwort: „Ja, in der Vorratskammer.“ Bei mehreren Stück: „Ja, 2 Stück in der Vorratskammer und 1 im Kühlschrank.“
  Alexa sagt zusätzlich nur, wenn etwas schon offen ist oder in den nächsten 3 Tagen abläuft.
- Fehlt der Artikel: „Nein. Soll ich Nudeln im Inventar auf die Einkaufsliste setzen?“ Antworte mit **ja** oder **nein**.
- Oberbegriffe gehen auch: „Haben wir Nudeln?“ findet Spaghetti, Penne usw. („Ja, Spaghetti, 3 Stück in der Vorratskammer.“).
  Marken werden über den Katalog eingeordnet: „Haben wir Süßigkeiten?“ findet „Haribo Colorado“ (Gummibärchen) und „Milka“ (Schokolade).
  Ebenso Käse, Wurst, Fleisch, Fisch, Reis, Brot, Süßigkeiten, Knabberzeug, Getränke, Saft, Obst, Gemüse, Gewürze, Soßen, Kaffee, Tee, Putzmittel und mehr.
  Die Liste steht in `server/alexa_lib.php` unter `ALEXA_OBERBEGRIFFE`. Neue Begriffe dort eintragen und danach
  `tools/alexa_vorrat_saetze.py` ausführen, damit Alexa sie auch im Sprachmodell kennt.
- Ist er gekauft, aber noch nicht verräumt, oder steht er schon auf der Liste, sagt Alexa auch das.

**Was ist da?**
- „Alexa, frag Inventar, was wir im Vorrat haben.“ Alexa nennt dann alles, sortiert nach Vorratskammer, Kühlschrank und Gefriertruhe.
- „Alexa, frag Inventar, was im Kühlschrank ist.“ · „… was in der Vorratskammer ist.“ · „… was in der Gefriertruhe ist.“

![Vorrat fragen](bilder/14-vorrat-fragen.jpg)

**Was essen wir?**
- „Alexa, frag Inventar, ich weiß nicht, was ich essen soll.“ · „… was soll ich kochen?“ · „… was gibt es heute zu essen?“ · „… ich habe Hunger.“
- Alexa schaut auf die Uhrzeit (Frühstück, Mittagessen, Snack zum Kaffee, Abendessen, Spätsnack) und in den ganzen Vorrat,
  bevorzugt bald Ablaufendes und Geöffnetes und schlägt ein Gericht vor („Es ist 18 Uhr 10, Zeit fürs Abendessen. Mein Vorschlag: …“).
- Fehlt etwas: „Dafür braucht ihr noch Parmesan. Soll ich das auf die Einkaufsliste setzen?“ – **ja** setzt es auf die Liste, **nein** bringt die nächste Idee.
- „Noch eine Idee“ oder „was anderes“ bringt den nächsten Vorschlag (bis zu drei). Ausführliche Rezepte gibt es in der App unter „Was kann ich kochen?“.
- Gemeinsame Grenze mit der App: 20 Vorschläge pro Stunde.

## Gekauftes verräumen
Nach dem Einkauf (die Sachen stehen in der App unter „Noch verräumen“):

- „Alexa, sag Inventar, was muss ich verräumen?“ → Alexa liest vor, was noch fehlt, und fragt: „Soll ich alles an den üblichen Platz räumen?“ Mit „ja“ landet Milch im Kühlschrank, Tiefkühlsachen in der Gefriertruhe, der Rest in der Vorratskammer.
- „Milch in den Kühlschrank“ oder „Eier in die Vorratskammer“ → genau dieser Artikel an genau diesen Ort. Auch mehrere: „Milch und Joghurt in den Kühlschrank“.
- „Ich habe Milch gekauft“ → Alexa fragt „Wohin kommt Milch?“, du antwortest „Kühlschrank“.
- „Räum alles ein“ → alles an den üblichen Platz.
- Das MHD schätzt die App nach üblicher Haltbarkeit (Milch 7 Tage, Brot 4 Tage, Tiefkühl 6 Monate). Das echte MHD kannst du in der App an der Packung nachtragen.

**Einmalig nötig:** Damit Alexa diese Sätze kennt, die Datei `alexa/sprachmodell-de.json` neu laden: im Alexa-Entwicklerportal unter **Build → Interaction Model → JSON Editor** den Inhalt ersetzen, **Save** und **Build Skill**.

## Mindestbestand und Ablauf
- „Ich will immer zwei Milch haben“ oder „wir wollen immer 6 Eier da haben“ stellt den Mindestbestand ein. Fällt der Vorrat darunter, kommt der Artikel von selbst auf die Einkaufsliste. Alexa sagt gleich dazu, wie viele gerade da sind.
- „Kein Mindestbestand für Milch“ schaltet ihn wieder aus.
- „Was läuft bald ab?“ nennt, was schon abgelaufen ist und was in den nächsten 4 Tagen abläuft.

## Im Laden: Korb abhaken
Alexa selbst kann keine Bons oder Barcodes scannen, das bleibt in der App. Per Sprache geht aber das Abhaken im Laden:

- „Milch ist im Korb“, „ich habe Milch im Korb“ oder „hak Milch ab“ hakt den Artikel auf der Einkaufsliste ab. Steht er nicht auf der Liste, landet er trotzdem unter „Noch verräumen“.
- Alexa sagt danach, was noch auf der Liste fehlt. Die anderen sehen in der App, dass gerade jemand einkauft.
- „Was fehlt noch?“ liest die Restliste vor.

## Was mag wer? (Essensvorlieben)
Alexa merkt sich pro Person, was sie nicht isst und was sie gern mag. Die Kochvorschläge in der App und bei Alexa
lassen das Abgelehnte weg (auch als Beilage oder Soße) und planen Lieblingssachen gern ein.

- **Über sich selbst** (mit Stimmprofil): „Alexa, sag Inventar, ich esse keinen Fisch und keinen Spinat.“ · „… ich mag Nudeln.“ · „… ich esse doch Spinat.“
- **Für jemand anderen** (geht auch ohne Stimmprofil): „Alexa, sag Inventar, Lillien isst keine Pilze.“ · „… Annett mag Lachs.“
- **Nachfragen:** „Alexa, frag Inventar, was esse ich nicht?“ · „… was isst Frank nicht?“ · „… was mag Annett?“
- **In der App:** Einstellungen → „Was wir essen“. Dort steht alles pro Person und lässt sich antippen zum Entfernen oder neu eintragen.

## Wer spricht? (Stimmprofile)
Alexa kann Frank, Annett und Lillien an der Stimme unterscheiden. Dann steht auf der Einkaufsliste der richtige Name statt „Alexa“,
und die Push-Nachricht geht an alle außer der Person, die etwas hinzugefügt hat – genau wie in der App.

**Einmal pro Person:**
1. In der **Alexa-App**: Mehr → Einstellungen → Ihr Profil → **Stimmprofil** (bzw. „Sprachprofil“) einrichten. Die App lässt einige Sätze vorsprechen.
   Für weitere Personen: Mehr → Einstellungen → **Haushaltsprofil** – oder die Person meldet sich in der Alexa-App auf ihrem eigenen Handy an.
2. Danach am Echo: **„Alexa, sag Inventar, ich bin Annett.“** → „Hallo Annett! Ab jetzt erkenne ich dich an deiner Stimme.“

**Nützliche Sätze:**
- „Alexa, frag Inventar, wer bin ich?“ – zur Kontrolle
- „Alexa, sag Inventar, vergiss wer ich bin.“ – Zuordnung löschen

**Gut zu wissen:**
- Der Skill bekommt von Amazon nur eine anonyme Kennung pro Stimme, keinen Namen und keine Aufnahme. Die Zuordnung Kennung → Anmeldung
  steht auf dem Server in `/var/www/inventar-data/alexa_personen.json`.
- Für Kinder bietet Amazon Stimmprofile teilweise nicht an. Ohne Stimmprofil steht als Absender weiterhin „Alexa“.
- Im Entwickler-Konto ist dafür unter Build → Permissions **Skills Personalization** eingeschaltet (ist erledigt).

## Gut zu wissen
- Auf der Liste steht als Absender **Alexa**. Die anderen bekommen wie gewohnt eine Push-Nachricht.
- Mengen funktionieren auch: „zwei Packungen Eier“, „drei Tempo“ → 2× Eier, 3× Tempo.
- Unbekannte Dinge wie „Grillanzünder“ landen ebenfalls auf der Liste.
- Versteht Alexa „Inventar“ nicht als Aufrufname: links unter **Invocations → Skill Invocation Name**
  `unser inventar` eintragen, speichern und neu bauen. Dann sagst du „Alexa, sag unser Inventar, …“.
- Protokoll auf dem Server: `/var/www/inventar-data/alexa.log`. Es enthält nur Befehl und Artikel, keine Sprachaufnahmen.
