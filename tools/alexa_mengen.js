// Erzeugt im Alexa-Sprachmodell die Sätze mit Mengen und Einheiten für AddItemsIntent.
// Ohne eigene Felder wirft Alexa Zahlen weg: „setz zwei Eier auf die Liste“ kam bisher nur als „Eier“ an.
// Neu: Felder menge (AMAZON.NUMBER) und einheit (EINHEIT, z. B. Gramm, Liter, Packung), dazu bis zu drei Artikel mit eigener Menge.
// Aufruf:  node tools/alexa_mengen.js     (mehrfach ausführbar; danach Modell in der Alexa-Konsole hochladen und „Build skill“)
const fs = require('fs');
const path = require('path');
const modelFile = path.resolve(__dirname, '..', 'alexa', 'sprachmodell-de.json');
const raw = fs.readFileSync(modelFile, 'utf8');
const crlf = raw.includes('\r\n');
const model = JSON.parse(raw);
const lm = model.interactionModel.languageModel;
const add = lm.intents.find(i => i.name === 'AddItemsIntent');

// --- Slot-Typ EINHEIT ---
const einheiten = {
  'Gramm': ['g', 'gr'], 'Kilo': ['Kilogramm', 'kg'], 'Pfund': [], 'Liter': ['l'], 'Milliliter': ['ml'],
  'Packung': ['Packungen', 'Pack', 'Packs'], 'Paket': ['Pakete'], 'Flasche': ['Flaschen'], 'Dose': ['Dosen'], 'Stück': ['Stücke', 'Stk'],
  'Beutel': [], 'Tüte': ['Tüten'], 'Kiste': ['Kisten'], 'Kasten': ['Kästen'], 'Glas': ['Gläser'], 'Becher': [], 'Rolle': ['Rollen'],
  'Tafel': ['Tafeln'], 'Bund': ['Bunde'], 'Kopf': ['Köpfe'], 'Netz': ['Netze'], 'Schale': ['Schalen'], 'Tube': ['Tuben'], 'Riegel': [],
  'Sack': ['Säcke'], 'Karton': ['Kartons'], 'Stange': ['Stangen'], 'Dutzend': [], 'Scheiben': ['Scheibe'],
  'halbes Kilo': ['ein halbes Kilo', 'halbes Pfund', 'ein halbes Pfund'], 'halber Liter': ['ein halber Liter'], 'viertel Liter': ['ein viertel Liter'],
  'dreiviertel Liter': ['drei viertel Liter'], 'viertel Kilo': ['ein viertel Kilo'], 'anderthalb Kilo': ['eineinhalb Kilo'],
  'anderthalb Liter': ['eineinhalb Liter'], 'zweieinhalb Kilo': [], 'zweieinhalb Liter': [], 'halbes Dutzend': ['ein halbes Dutzend'],
};
lm.types = lm.types.filter(t => t.name !== 'EINHEIT');
lm.types.push({ name: 'EINHEIT', values: Object.entries(einheiten).map(([n, syn]) => ({ name: { value: n, ...(syn.length ? { synonyms: syn } : {}) } })) });

// --- Slots ---
const slot = (name, type) => ({ name, type });
add.slots = [slot('artikel', 'ARTIKEL'), slot('menge', 'AMAZON.NUMBER'), slot('einheit', 'EINHEIT'),
  slot('artikel_b', 'ARTIKEL'), slot('menge_b', 'AMAZON.NUMBER'), slot('einheit_b', 'EINHEIT'),
  slot('artikel_c', 'ARTIKEL'), slot('menge_c', 'AMAZON.NUMBER'), slot('einheit_c', 'EINHEIT')];

// --- Sätze ---
const basis = add.samples.filter(s => !/\{(menge|einheit)(_[bc])?\}|\{artikel_[bc]\}|\{(menge|einheit|artikel)2\}/.test(s));
const ohne = /\b(kein|keine|mehr|alle)\b/;            // „wir haben kein {artikel} mehr“, „{artikel} ist alle“: keine Mengen
const neu = new Set();
for (const b of basis) {
  if (ohne.test(b)) continue;
  for (const p of ['{menge} {artikel}', '{menge} {einheit} {artikel}', '{einheit} {artikel}']) neu.add(b.replace('{artikel}', p));
}
// zwei Artikel, jeder mit eigener Menge: „setz zwei Eier und 500 Gramm Mehl auf die Liste“
const traeger = ['setz {artikel} auf die liste', 'setze {artikel} auf die liste', 'setz {artikel} auf die einkaufsliste', 'setze {artikel} auf die einkaufsliste',
  'schreib {artikel} auf die liste', 'pack {artikel} auf die liste', 'füg {artikel} hinzu', 'ich brauche {artikel}', 'wir brauchen {artikel}', 'kauf {artikel}',
  '{artikel} auf die liste', '{artikel} auf die einkaufsliste'];
for (const b of traeger) for (const p1 of ['{menge} {artikel}', '{menge} {einheit} {artikel}']) for (const p2 of ['{menge_b} {artikel_b}', '{menge_b} {einheit_b} {artikel_b}'])
  neu.add(b.replace('{artikel}', `${p1} und ${p2}`));
// drei Artikel, jeder mit eigener Menge
for (const b of traeger) for (const p1 of ['{menge} {artikel}', '{menge} {einheit} {artikel}']) for (const p2 of ['{menge_b} {artikel_b}', '{menge_b} {einheit_b} {artikel_b}'])
  for (const p3 of ['{menge_c} {artikel_c}', '{menge_c} {einheit_c} {artikel_c}']) neu.add(b.replace('{artikel}', `${p1} und ${p2} und ${p3}`));
add.samples = [...basis, ...[...neu].filter(s => !basis.includes(s))];

// --- UseItemIntent: Stück oder Gramm/Liter aus dem Vorrat abbuchen („streiche 1 Hase Wasser“, „ziehe 200 Gramm Mehl ab“) ---
const mit = ['{menge} {artikel}', '{menge} {einheit} {artikel}'];
const use = new Set();
for (const m of mit) {
  for (const v of ['streich', 'streiche', 'buch', 'buche', 'verbrauch', 'verbrauche']) use.add(`${v} ${m}`);
  for (const v of ['zieh', 'ziehe', 'buch', 'buche']) use.add(`${v} ${m} ab`);
  use.add(`${m} abziehen`); use.add(`nimm ${m} aus dem vorrat`); use.add(`nimm ${m} aus dem inventar`); use.add(`nimm ${m} raus`);
  for (const v of ['genommen', 'verbraucht', 'benutzt', 'rausgenommen', 'gebraucht']) use.add(`ich habe ${m} ${v}`);
}
for (const v of ['genommen', 'verbraucht', 'rausgenommen', 'aufgebraucht']) use.add(`ich habe {artikel} ${v}`);
use.add('ich habe {artikel} aus dem vorrat genommen');
lm.intents = lm.intents.filter(i => i.name !== 'UseItemIntent');
lm.intents.push({ name: 'UseItemIntent', slots: [slot('artikel', 'ARTIKEL'), slot('menge', 'AMAZON.NUMBER'), slot('einheit', 'EINHEIT')], samples: [...use] });

let text = JSON.stringify(model, null, 1);
text = text.replace(/\{\n\s*"name": \{\n\s*"value": ("(?:[^"\\]|\\.)*")(?:,\n\s*"synonyms": (\[[^\]]*\]))?\n\s*\}\n\s*\}/g,
  (_, v, syn) => `{"name": {"value": ${v}${syn ? ', "synonyms": ' + syn.replace(/\s*\n\s*/g, '') : ''}}}`) + '\n';
fs.writeFileSync(modelFile, crlf ? text.replace(/\n/g, '\r\n') : text);
JSON.parse(fs.readFileSync(modelFile, 'utf8'));
console.log(`UseItemIntent: ${use.size} Sätze`);
console.log(`AddItemsIntent: ${basis.length} Grundsätze + ${add.samples.length - basis.length} mit Mengen; ${Object.keys(einheiten).length} Einheiten`);
