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
kochen = [
    'ich weiß nicht was ich essen soll', 'ich weiß nicht was ich kochen soll', 'ich weiss nicht was ich essen soll', 'ich weiss nicht was ich kochen soll',
    'wir wissen nicht was wir essen sollen', 'wir wissen nicht was wir kochen sollen', 'was soll ich essen', 'was soll ich kochen', 'was sollen wir essen',
    'was sollen wir kochen', 'was soll ich heute kochen', 'was soll ich heute essen', 'was kann ich kochen', 'was können wir kochen', 'was kann ich essen',
    'was können wir essen', 'was koche ich heute', 'was kochen wir heute', 'was essen wir heute', 'was gibt es heute zu essen', 'was gibt es zu essen',
    'was gibts zu essen', 'was gibt es zum essen', 'was gibt es zum mittagessen', 'was gibt es zum abendessen', 'was gibt es zum frühstück',
    'was essen wir zu mittag', 'was essen wir zu abend', 'was machen wir zum essen', 'was machen wir zum abendessen', 'was machen wir zum mittagessen',
    'was mache ich zum essen', 'was koche ich', 'was esse ich', 'hast du eine idee was ich kochen kann', 'hast du eine idee was wir essen können',
    'hast du eine idee zum essen', 'hast du eine idee fürs essen', 'hast du einen kochvorschlag', 'hast du einen essensvorschlag',
    'schlag mir was zum essen vor', 'schlag mir ein essen vor', 'schlag mir ein gericht vor', 'schlag was zum kochen vor', 'gib mir einen kochvorschlag',
    'gib mir eine idee zum kochen', 'gib mir eine essensidee', 'essensvorschlag', 'kochvorschlag', 'kochidee', 'essensidee', 'rezeptidee',
    'ich habe hunger', 'ich hab hunger', 'wir haben hunger', 'mir fällt nichts zum kochen ein', 'mir fällt nichts zum essen ein',
    'was kann man aus dem vorrat kochen', 'was kann ich aus dem vorrat kochen', 'was kann ich mit dem vorrat kochen',
]
mehr = [
    'noch eine idee', 'noch eine', 'noch ein vorschlag', 'noch einen vorschlag', 'eine andere idee', 'andere idee', 'was anderes', 'etwas anderes',
    'was noch', 'nächste idee', 'nächster vorschlag', 'weiter', 'gib mir noch eine idee', 'hast du noch eine idee', 'hast du noch was', 'lieber was anderes',
    'das mag ich nicht', 'darauf habe ich keine lust', 'keine lust', 'was gibt es noch',
]
new = [
    {'name': 'StockCheckIntent', 'slots': [{'name': 'artikel', 'type': 'ARTIKEL'}, {'name': 'ort', 'type': 'ORT'}], 'samples': check},
    {'name': 'StockListIntent', 'slots': [{'name': 'ort', 'type': 'ORT'}], 'samples': liste},
    {'name': 'AMAZON.YesIntent', 'samples': []},
    {'name': 'CookIntent', 'slots': [], 'samples': kochen},
    {'name': 'MoreIdeaIntent', 'slots': [], 'samples': mehr},
    {'name': 'IAmIntent', 'slots': [{'name': 'name', 'type': 'PERSON'}], 'samples': [
        'ich bin {name}', 'hier ist {name}', 'hier spricht {name}', 'mein name ist {name}', 'ich heiße {name}', 'ich heisse {name}',
        'das ist {name}', 'ich bin die {name}', 'ich bin der {name}', 'merk dir dass ich {name} bin', 'merke dir ich bin {name}', '{name} hier']},
    {'name': 'WhoAmIIntent', 'slots': [], 'samples': ['wer bin ich', 'weißt du wer ich bin', 'weisst du wer ich bin', 'kennst du mich', 'erkennst du mich', 'wer spricht']},
    {'name': 'PrefNoIntent', 'slots': [{'name': 'essen', 'type': 'ARTIKEL'}, {'name': 'name', 'type': 'PERSON'}], 'samples': [
        'ich esse kein {essen}', 'ich esse keine {essen}', 'ich esse keinen {essen}', 'ich esse {essen} nicht', 'ich mag kein {essen}', 'ich mag keine {essen}',
        'ich mag keinen {essen}', 'ich mag {essen} nicht', 'ich hasse {essen}', 'ich vertrage kein {essen}', 'ich vertrage keine {essen}', 'ich vertrage keinen {essen}',
        'ich vertrage {essen} nicht', 'ich bin allergisch gegen {essen}', 'ich darf kein {essen}', 'ich darf keine {essen}', 'ich darf keinen {essen}',
        'ich will kein {essen}', 'ich will keine {essen}', 'ich will keinen {essen}', 'merk dir dass ich kein {essen} esse', 'merk dir dass ich keine {essen} esse',
        'merk dir dass ich keinen {essen} esse', 'merk dir ich esse keinen {essen}', 'merk dir ich mag kein {essen}', 'merk dir ich mag keinen {essen}',
        '{name} isst kein {essen}', '{name} isst keine {essen}', '{name} isst keinen {essen}', '{name} isst {essen} nicht', '{name} mag kein {essen}',
        '{name} mag keine {essen}', '{name} mag keinen {essen}', '{name} mag {essen} nicht', '{name} hasst {essen}', '{name} verträgt kein {essen}',
        '{name} verträgt keine {essen}', '{name} verträgt keinen {essen}', '{name} ist allergisch gegen {essen}', 'merk dir dass {name} keinen {essen} isst',
        'merk dir dass {name} kein {essen} isst', 'merk dir dass {name} keine {essen} isst']},
    {'name': 'PrefYesIntent', 'slots': [{'name': 'essen', 'type': 'ARTIKEL'}, {'name': 'name', 'type': 'PERSON'}], 'samples': [
        'ich mag {essen}', 'ich mag gern {essen}', 'ich mag gerne {essen}', 'ich esse gern {essen}', 'ich esse gerne {essen}', 'ich liebe {essen}',
        'ich esse am liebsten {essen}', 'mein lieblingsessen ist {essen}', 'merk dir dass ich gern {essen} esse', 'merk dir ich mag {essen}',
        '{name} mag {essen}', '{name} mag gern {essen}', '{name} mag gerne {essen}', '{name} isst gern {essen}', '{name} isst gerne {essen}', '{name} liebt {essen}',
        '{name} isst am liebsten {essen}', 'das lieblingsessen von {name} ist {essen}', 'merk dir dass {name} gern {essen} isst']},
    {'name': 'PrefUndoIntent', 'slots': [{'name': 'essen', 'type': 'ARTIKEL'}, {'name': 'name', 'type': 'PERSON'}], 'samples': [
        'ich esse doch {essen}', 'ich esse wieder {essen}', 'ich mag doch {essen}', 'ich mag jetzt {essen}', 'ich esse jetzt {essen}',
        '{name} isst doch {essen}', '{name} isst wieder {essen}', '{name} mag doch {essen}', '{name} isst jetzt {essen}',
        'streich {essen} von meiner liste', 'vergiss dass ich keinen {essen} esse', 'vergiss dass ich kein {essen} esse', 'vergiss dass ich keine {essen} esse']},
    {'name': 'PrefListIntent', 'slots': [{'name': 'name', 'type': 'PERSON'}], 'samples': [
        'was mag ich nicht', 'was esse ich nicht', 'was mag ich', 'was esse ich gern', 'was weißt du über mich', 'was weisst du über mich',
        'was weißt du was ich mag', 'was mag {name} nicht', 'was isst {name} nicht', 'was mag {name}', 'was isst {name} gern', 'was weißt du über {name}']},
    {'name': 'ForgetMeIntent', 'slots': [], 'samples': ['vergiss wer ich bin', 'vergiss mich', 'vergiss meine stimme', 'lösch meine stimme']},
]
# Namen der Familie mit Schreibvarianten, wie Alexa sie verstehen könnte
PERSON = {'name': 'PERSON', 'values': [
    {'id': 'frank', 'name': {'value': 'Frank', 'synonyms': ['Papa', 'Franky', 'Franki']}},
    {'id': 'annett', 'name': {'value': 'Annett', 'synonyms': ['Anett', 'Annette', 'Anette', 'Mama', 'Annet']}},
    {'id': 'lillien', 'name': {'value': 'Lillien', 'synonyms': ['Lilien', 'Lillian', 'Lilian', 'Lili', 'Lilli', 'Lilly', 'Lily']}},
]}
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
lm['types'] = [t for t in lm['types'] if t['name'] not in ('ORT', 'PERSON')] + [ORT, PERSON]

# Überschneidungen mit der Einkaufsliste vermeiden: kein Satz darf in zwei Intents vorkommen
seen = {}
for i in lm['intents']:
    for s in i.get('samples', []):
        assert s not in seen, f'doppelt: {s} in {seen[s]} und {i["name"]}'
        seen[s] = i['name']
F.write_text(json.dumps(m, ensure_ascii=False, indent=1) + '\n', encoding='utf-8')
print('Intents:', [i['name'] for i in lm['intents']])
