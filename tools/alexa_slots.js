// Gleicht die Artikelliste im Alexa-Sprachmodell (Slot-Typ ARTIKEL) mit dem Katalog ab.
// Alexa erkennt als Artikel nur Wörter, die im Sprachmodell stehen; alles andere rät sie gern als falsche Absicht
// (z. B. „Butterkäse“ -> Kochfrage). Darum kommen alle Katalognamen und Alias-Wörter aus docs/katalog.js hinein.
// Aufruf:  node tools/alexa_slots.js            (abgleichen)
//          node tools/alexa_slots.js --pruefen  (nur prüfen: Code 1, wenn Wörter im Sprachmodell fehlen)
// Aufruf:  node tools/alexa_slots.js     (danach das Sprachmodell in der Alexa-Konsole hochladen und „Build skill“)
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');
const modelFile = path.join(root, 'alexa', 'sprachmodell-de.json');

const raw = fs.readFileSync(modelFile, 'utf8');
const crlf = raw.includes('\r\n');
const model = JSON.parse(raw);
const typ = model.interactionModel.languageModel.types.find(t => t.name === 'ARTIKEL');

const js = fs.readFileSync(path.join(root, 'docs', 'katalog.js'), 'utf8');
const lesen = name => JSON.parse(js.match(new RegExp('const ' + name + ' = (\\{.*?\\});\\n', 's'))[1]);
const kat = lesen('SHOP_KATALOG'), ali = lesen('SHOP_ALIASE');

// Zusammengesetzte Sortennamen („Waldfruchtmarmelade“): der Server zerlegt sie in Artikel + Sorte,
// Alexa versteht sie aber nur, wenn das ganze Wort im Sprachmodell steht.
const KOMPOSITA = {
  marmelade: 'Erdbeer Himbeer Kirsch Aprikosen Waldfrucht Pflaumen Orangen Johannisbeer Heidelbeer Brombeer Mehrfrucht Quitten Hagebutten Pfirsich Stachelbeer',
  konfitüre: 'Erdbeer Himbeer Kirsch Aprikosen Waldfrucht Pflaumen Johannisbeer Heidelbeer Brombeer Pfirsich',
  joghurt: 'Natur Erdbeer Kirsch Pfirsich Heidelbeer Himbeer Waldfrucht Vanille Stracciatella Bananen Mango Frucht',
  pudding: 'Vanille Schoko Karamell Grieß Sahne',
  tee: 'Pfefferminz Kamillen Fenchel Früchte Schwarz Grün Ingwer Rooibos Salbei',
  saft: 'Apfel Orangen Multivitamin Trauben Kirsch Ananas Mango Maracuja Grapefruit Birnen Pfirsich Rhabarber Johannisbeer Karotten Tomaten',
};
const komposita = Object.entries(KOMPOSITA).flatMap(([art, sorten]) => sorten.split(' ').map(s => s + art));

const vorhanden = new Set();
for (const v of typ.values) {
  vorhanden.add(v.name.value.toLowerCase());
  for (const s of v.name.synonyms || []) vorhanden.add(s.toLowerCase());
}
// Alexa mag keine Klammern, reine Zahlen oder Sonderzeichen in Slot-Werten
const ok = s => /^\p{L}[\p{L}\p{N} '&.\-]*$/u.test(s) && s.length <= 60;
const pruefen = process.argv.includes('--pruefen');
let neu = 0;
for (const n of [...Object.values(kat).flat(), ...Object.keys(ali), ...Object.keys(lesen("SHOP_ERSATZ")), ...komposita]) {
  const k = n.toLowerCase();
  if (vorhanden.has(k) || !ok(n)) continue;
  typ.values.push({ name: { value: n } });
  vorhanden.add(k); neu++;
}

if (pruefen) {
  console.log(neu ? `Sprachmodell veraltet: ${neu} Katalogwörter fehlen. Bitte "node tools/alexa_slots.js" ausführen und das Modell in der Alexa-Konsole hochladen.` : 'Sprachmodell ist auf dem Stand des Katalogs.');
  process.exit(neu ? 1 : 0);
}
// Ein Wert pro Zeile, damit die Datei lesbar und klein bleibt
let text = JSON.stringify(model, null, 1);
text = text.replace(/\{\n\s*"name": \{\n\s*"value": ("(?:[^"\\]|\\.)*")(?:,\n\s*"synonyms": (\[[^\]]*\]))?\n\s*\}\n\s*\}/g,
  (_, v, syn) => `{"name": {"value": ${v}${syn ? ', "synonyms": ' + syn.replace(/\s*\n\s*/g, '') : ''}}}`);
text += '\n';
fs.writeFileSync(modelFile, crlf ? text.replace(/\n/g, '\r\n') : text);
JSON.parse(fs.readFileSync(modelFile, 'utf8'));   // muss weiter gültig sein
console.log(`${neu} neue Wörter, jetzt ${typ.values.length} Werte, Datei ${(fs.statSync(modelFile).size / 1024).toFixed(0)} KB`);
