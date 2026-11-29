# Ergänzt alexa/sprachmodell-de.json um die Vorrats-Fragen (StockCheckIntent, StockListIntent, Ja-Antwort).
# Mehrfach ausführbar: vorhandene Einträge werden ersetzt.
import json, pathlib

F = pathlib.Path(__file__).resolve().parent.parent / 'alexa' / 'sprachmodell-de.json'
m = json.loads(F.read_text(encoding='utf-8'))
lm = m['interactionModel']['languageModel']

ORT = {'name': 'ORT', 'values': [
    {'id': 'vorrat', 'name': {'value': 'Vorrat', 'synonyms': ['Vorräten']}},
    {'id': 'kammer', 'name': {'value': 'Vorratskammer', 'synonyms': ['Speisekammer', 'Kammer', 'Vorratsraum', 'Regal']}},
    {'id': 'kuehl', 'name': {'value': 'Kühlschrank', 'synonyms': ['Kühler', 'Kühlfach']}},
    {'id': 'gefrier', 'name': {'value': 'Gefriertruhe', 'synonyms': ['Gefrierschrank', 'Tiefkühltruhe', 'Tiefkühler', 'Truhe', 'Gefrierfach', 'Eisfach']}},
]}

check = [
    'haben wir {artikel}', 'haben wir noch {artikel}', 'haben wir {artikel} da', 'haben wir noch {artikel} da',
    'haben wir {artikel} im vorrat', 'haben wir noch {artikel} im vorrat', 'haben wir {artikel} zu hause', 'haben wir noch {artikel} zu hause',
    'ist {artikel} da', 'ist noch {artikel} da', 'sind {artikel} da', 'sind noch {artikel} da',
    'gibt es noch {artikel}', 'gibts noch {artikel}', 'ist noch {artikel} im vorrat', 'sind noch {artikel} im vorrat',
    'wie viel {artikel} haben wir', 'wie viel {artikel} haben wir noch', 'wie viele {artikel} haben wir', 'wie viele {artikel} haben wir noch',
    'wieviel {artikel} haben wir noch', 'wieviele {artikel} haben wir noch',
    'ob wir {artikel} haben', 'ob wir noch {artikel} haben', 'ob wir {artikel} da haben', 'ob wir noch {artikel} da haben',
    'ob noch {artikel} da ist', 'ob noch {artikel} da sind', 'ob {artikel} da ist', 'ob {artikel} im vorrat ist',
    'schau nach {artikel}', 'schau ob wir noch {artikel} haben', 'such {artikel}', 'suche {artikel}', 'wo ist {artikel}', 'wo sind {artikel}',
    'haben wir {artikel} im {ort}', 'haben wir noch {artikel} im {ort}', 'haben wir {artikel} in der {ort}', 'haben wir noch {artikel} in der {ort}',
    'ist noch {artikel} im {ort}', 'ist noch {artikel} in der {ort}', 'sind noch {artikel} im {ort}', 'sind noch {artikel} in der {ort}',
    'ob wir noch {artikel} im {ort} haben', 'ob wir noch {artikel} in der {ort} haben', 'ob noch {artikel} im {ort} ist', 'ob noch {artikel} in der {ort} ist',
]
liste = [
    'was haben wir im vorrat', 'was haben wir noch im vorrat', 'was ist im vorrat', 'was ist noch im vorrat',
    'was haben wir da', 'was haben wir noch da', 'was haben wir zu hause', 'was ist alles da', 'was ist noch da', 'was haben wir alles',
    'was ist in den vorräten', 'lies den vorrat vor', 'lies mir den vorrat vor', 'was liegt im vorrat',
    'was ist im {ort}', 'was ist noch im {ort}', 'was ist in der {ort}', 'was ist noch in der {ort}',
    'was haben wir im {ort}', 'was haben wir noch im {ort}', 'was haben wir in der {ort}', 'was haben wir noch in der {ort}',
    'was liegt im {ort}', 'was liegt in der {ort}', 'was steht im {ort}', 'was steht in der {ort}',
    'was ist alles im {ort}', 'was ist alles in der {ort}', 'was vorhanden ist', 'was noch vorhanden ist',
    'was im vorrat ist', 'was noch im vorrat ist', 'was im {ort} ist', 'was noch im {ort} ist', 'was in der {ort} ist', 'was noch in der {ort} ist',
    'was in der {ort} vorhanden ist', 'was noch in der {ort} vorhanden ist', 'was im {ort} vorhanden ist', 'was noch im {ort} vorhanden ist',
]
new = [
    {'name': 'StockCheckIntent', 'slots': [{'name': 'artikel', 'type': 'ARTIKEL'}, {'name': 'ort', 'type': 'ORT'}], 'samples': check},
    {'name': 'StockListIntent', 'slots': [{'name': 'ort', 'type': 'ORT'}], 'samples': liste},
    {'name': 'AMAZON.YesIntent', 'samples': []},
]
# Oberbegriffe aus server/alexa_lib.php (ALEXA_OBERBEGRIFFE) als Slot-Werte, damit Alexa „Süßigkeiten“, „Gemüse“ usw. sicher erkennt
import re
php = (F.parent.parent / 'server' / 'alexa_lib.php').read_text(encoding='utf-8')
ober = [k for grp in re.findall(r"^  '([^']+)' =>", php, re.M) for k in grp.split('|')]
art = next(t for t in lm['types'] if t['name'] == 'ARTIKEL')
have = {v['name']['value'].lower() for v in art['values']}
for k in ober:
    if k not in have:
        art['values'].append({'name': {'value': k[0].upper() + k[1:]}}); have.add(k)

names = {i['name'] for i in new}
lm['intents'] = [i for i in lm['intents'] if i['name'] not in names] + new
lm['types'] = [t for t in lm['types'] if t['name'] != 'ORT'] + [ORT]

# Überschneidungen mit der Einkaufsliste vermeiden: kein Satz darf in zwei Intents vorkommen
seen = {}
for i in lm['intents']:
    for s in i.get('samples', []):
        assert s not in seen, f'doppelt: {s} in {seen[s]} und {i["name"]}'
        seen[s] = i['name']
F.write_text(json.dumps(m, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print('Intents:', [i['name'] for i in lm['intents']])
