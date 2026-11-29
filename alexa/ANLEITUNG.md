# Alexa-Skill „Inventar“ einrichten (einmalig, ca. 15 Minuten)

Danach geht zum Beispiel:
- „Alexa, sag Inventar, setz Milch und zwei Packungen Eier auf die Liste.“
- „Alexa, frag Inventar, was auf der Liste steht.“
- „Alexa, sag Inventar, nimm Brot von der Liste.“
- „Alexa, öffne Inventar“ → „Milch und Butter“.

Der Skill bleibt privat im **Entwicklungsmodus**: Er läuft nur auf den Echo-Geräten eures Amazon-Kontos,
niemand sonst kann ihn finden. Eine Freigabe durch Amazon ist nicht nötig.

> Die Entwicklerseite von Amazon ist größtenteils englisch. Die Begriffe stehen unten so, wie du sie dort siehst.

## 1. Anmelden
1. Öffne **https://developer.amazon.com/alexa/console/ask**
2. Melde dich mit **demselben Amazon-Konto** an, mit dem euer Echo eingerichtet ist.
   (Beim ersten Mal fragt Amazon nach ein paar Angaben für das Entwicklerkonto; kostenlos.)

## 2. Skill anlegen
1. **Create Skill**
2. **Skill name:** `Inventar` · **Primary locale:** `German (DE)` → **Next**
3. **Experience:** *Other* · **Model:** `Custom` · **Hosting services:** `Provision your own` → **Next**
4. **Templates:** `Start from Scratch` → **Next** → **Create Skill** (dauert kurz)

## 3. Sprachmodell einfügen
1. Links: **Interaction Model** → **JSON Editor**
2. Die Datei `alexa\sprachmodell-de.json` (aus diesem Ordner) in das Feld ziehen
   – oder öffnen, alles markieren, kopieren und den Inhalt im Editor komplett ersetzen.
3. Oben **Save** und danach **Build skill** (dauert 1–2 Minuten).
   - Meldet Amazon, dass ein Aufrufname aus einem Wort nicht erlaubt ist: links unter **Invocations → Skill Invocation Name**
     `unser inventar` eintragen. Dann sagst du „Alexa, sag unser Inventar, …“.

## 4. Adresse eures Servers eintragen
1. Links: **Endpoint** → **HTTPS** auswählen
2. **Default Region:** `https://inventar.miami17.de/alexa`
3. Darunter beim Zertifikat: **„My development endpoint has a certificate from a trusted certificate authority“**
4. Oben **Save**

## 5. Skill-ID an mich schicken
Oben links unter dem Skill-Namen bzw. auf der Seite **Endpoint** steht die **Skill ID**, sie beginnt mit `amzn1.ask.skill.`
Kopiere sie und schick sie mir. Ich trage sie auf dem Server ein – erst dann nimmt er Anfragen von genau diesem Skill an.
(Die Skill-ID ist kein Geheimnis, sie darf in den Chat.)

## 6. Einschalten
1. Oben auf den Reiter **Test**
2. Den Schalter **„Skill testing is enabled in:“** auf **Development** stellen
3. Ausprobieren: ins Feld tippen oder sprechen: `sag inventar setz milch auf die liste`

Danach funktioniert es auf allen Echo-Geräten eures Kontos.

## Gut zu wissen
- Auf der Liste steht als Absender **Alexa**; die anderen bekommen wie gewohnt eine Push-Nachricht.
- Mengen: „zwei Packungen Eier“, „drei Tempo“ → 2× Eier, 3× Tempo.
- Unbekannte Dinge („Grillanzünder“) landen ebenfalls auf der Liste.
- Protokoll auf dem Server: `/var/www/inventar-data/alexa.log` (nur Befehl und Artikel, keine Sprachaufnahmen).
