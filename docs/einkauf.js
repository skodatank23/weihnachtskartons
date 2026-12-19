'use strict';
// Einkaufsliste: Kacheln antippen. Oben, was gebraucht wird; Tippen = gekauft. Unten „Zuletzt gekauft“ zum schnellen Wieder-Hinzufügen.
// Gemeinsam für die ganze Familie; die Liste holt sich alle paar Sekunden den neuesten Stand.

// Katalog, Markennamen/Synonyme und vorhandene Katalogbilder kommen aus katalog.js (erzeugt von tools/katalog.py).
const SHOP_CATS = [...Object.keys(SHOP_KATALOG), 'Sonstiges'];
const SHOP_ITEMS = Object.entries(SHOP_KATALOG).flatMap(([cat, names]) => names.map(name => ({ name, cat })));
const SHOP_BY_NAME = new Map(SHOP_ITEMS.map(x => [x.name.toLowerCase(), x]));
// Vergleich ohne Groß/Klein, Akzente, Leerzeichen und Bindestriche: „RedBull“ = „Red Bull“ = „red-bull“
const compact = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').replace(/[^a-z0-9]/g, '');
const SHOP_ALIAS = new Map();     // bei gleicher Schreibweise ohne Leerzeichen gewinnt die erste („Red Bull“ vor „RedBull“)
for (const [a, t] of Object.entries(SHOP_ALIASE)) if (!SHOP_ALIAS.has(compact(a))) SHOP_ALIAS.set(compact(a), { name: a, target: SHOP_BY_NAME.get(t.toLowerCase()) });
// Markennamen/Synonyme als Wortfolgen („red bull“ -> ['red', 'bull']), für die Suche in längeren Namen
const wordsOf = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss').split(/[^a-z0-9]+/).filter(Boolean);
const SHOP_ALIAS_WORDS = Object.entries(SHOP_ALIASE).map(([a, t]) => ({ words: wordsOf(a), len: compact(a).length, target: SHOP_BY_NAME.get(t.toLowerCase()) }))
  .filter(x => x.target && x.len >= 3);
const hasWords = (ws, part) => ws.some((_, i) => part.every((p, j) => ws[i + j] === p));
// Katalogartikel zu einem Namen: genauer Treffer, Markenname/Synonym, sonst der längste Treffer im Namen:
// ein Katalogname, der darin steckt („Vollmilch“ -> Milch), oder ein Markenname als ganzes Wort („Haribo Colorado“ -> Gummibärchen)
const CATALOG_CACHE = new Map();   // über 9000 Marken: Ergebnis pro Name merken
function catalogItem(name) {
  const key = String(name);
  if (CATALOG_CACHE.has(key)) return CATALOG_CACHE.get(key);
  const r = catalogItemUncached(key);
  if (CATALOG_CACHE.size > 2000) CATALOG_CACHE.clear();
  CATALOG_CACHE.set(key, r); return r;
}
function catalogItemUncached(name) {
  const n = String(name).toLowerCase();
  const exact = SHOP_BY_NAME.get(n); if (exact) return exact;
  const al = SHOP_ALIAS.get(compact(name)); if (al) return al.target;
  let best = null, bestLen = 0;
  for (const x of SHOP_ITEMS) { const k = x.name.toLowerCase(); if (k.length >= 4 && n.includes(k) && k.length > bestLen) { best = x; bestLen = k.length; } }
  const ws = wordsOf(name);
  for (const a of SHOP_ALIAS_WORDS) if (a.len >= bestLen && hasWords(ws, a.words)) { best = a.target; bestLen = a.len; }
  return best;
}
const catOf = name => catalogItem(name)?.cat || '';
// Bild-Schlüssel wie auf dem Server ("Äpfel" -> "apfel")
const shopKey = n => String(n).trim().toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ß/g, 'ss')
  .normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

// Schnellwahl im Detailfeld: erst artikelgenau, sonst nach Kategorie. Mengen stehen vorne.
const SHOP_DETAIL_CAT = {
  'Obst & Gemüse': ['500 g', '1 kg', '2 kg', 'Bio', 'lose', 'reif', 'regional'],
  'Brot & Gebäck': ['geschnitten', 'Vollkorn', 'Körner', 'Dinkel', 'Roggen', 'Bio', 'glutenfrei'],
  'Milch & Käse': ['Bio', 'laktosefrei', 'fettarm', 'vegan', 'groß', 'klein'],
  'Fleisch & Fisch': ['250 g', '500 g', '1 kg', 'Familienpackung', 'Bio', 'frisch', 'TK', 'vom Metzger'],
  'Nudeln, Reis & Konserven': ['500 g', '1 kg', 'Vollkorn', 'Bio', 'glutenfrei', 'Dose', 'Glas'],
  'Backen & Gewürze': ['klein', 'groß', 'Nachfüllpack', 'Bio'],
  'Frühstück': ['Bio', 'zuckerfrei', 'groß', 'Familienpackung'],
  'Süßes & Knabbern': ['Familienpackung', 'Zartbitter', 'Vollmilch', 'zuckerfrei', 'vegan'],
  'Getränke': ['6er-Pack', 'Kasten', '0,5 l', '1 l', '1,5 l', 'Glas', 'PET', 'Zero', 'zuckerfrei', 'light'],
  'Tiefkühl': ['Familienpackung', 'Bio', 'vegetarisch'],
  'Haushalt': ['Vorratspack', 'Nachfüllpack', 'groß', 'sensitiv'],
  'Drogerie': ['Nachfüllpack', 'Reisegröße', 'sensitiv', 'für Kinder'],
  'Baby': ['Größe 3', 'Größe 4', 'Größe 5', 'ab 6 Monaten', 'Bio'],
  'Tier': ['6er-Pack', 'Katze', 'Hund', 'Nassfutter', 'Trockenfutter', 'Senior', 'Junior'],
  'Sonstiges': ['groß', 'klein'],
};
const SHOP_DETAIL_ITEM = {
  'Brot': ['geschnitten', '500 g', '1 kg', 'Bio', 'glutenfrei'],          // Sorten (Bauern, Misch, Vollkorn …) kommen aus SHOP_SORTEN
  'Brötchen': ['Weizen', 'Körner', 'Dinkel', 'Laugen', 'Vollkorn', 'zum Aufbacken'],
  'Milch': ['1 l', '2 l', '6 l', '3,5 %', '1,5 %', 'frisch', 'H-Milch', 'laktosefrei', 'Bio'],
  'Eier': ['6er', '10er', '12er', '30er', 'Freiland', 'Bodenhaltung', 'Bio', 'Größe M', 'Größe L'],
  'Käse': ['am Stück', 'Scheiben', 'gerieben', 'mild', 'würzig', 'Gouda', 'Emmentaler', 'Bergkäse'],
  'Butter': ['gesalzen', 'Süßrahm', 'Streichzart', 'Bio'],
  'Joghurt': ['500 g', '1 kg', 'Natur', 'Frucht', 'griechisch', 'laktosefrei', 'Bio'],
  'Sahne': ['Schlagsahne', 'Kochsahne', 'laktosefrei'],
  'Hackfleisch': ['250 g', '500 g', '1 kg', 'gemischt', 'Rind', 'Schwein', 'Geflügel', 'Bio'],
  'Hähnchenbrust': ['250 g', '500 g', '1 kg', 'Filet', 'Bio', 'frisch', 'TK'],
  'Wasser': ['1 Kasten', '2 Kästen', '6er-Pack', 'still', 'medium', 'spritzig', 'Glas', 'PET'],
  'Sprudel': ['1 Kasten', '2 Kästen', '6er-Pack', 'medium', 'spritzig', 'Glas', 'PET'],
  'Bier': ['6er-Pack', 'Kasten', 'Pils', 'Helles', 'Weizen', 'alkoholfrei', 'Radler'],
  'Cola': ['1 l', '1,5 l', '6er-Pack', 'Kasten', 'Dose'],
  'Energydrink': ['Dose', '4er-Pack'],
  'Limonade': ['1 l', '1,5 l', '6er-Pack', 'Kasten', 'Dose'],
  'Müllbeutel': ['20 l', '35 l', '60 l', '120 l', 'mit Zugband', 'reißfest'],
  'Kaffee': ['gemahlen', 'Bohnen', 'entkoffeiniert', 'Espresso', '250 g', '500 g', '1 kg'],
  'Toilettenpapier': ['8 Rollen', '16 Rollen', '24 Rollen', '3-lagig', '4-lagig', 'Recycling'],
  'Küchenrolle': ['2 Rollen', '4 Rollen', '8 Rollen'],
  'Waschmittel': ['Pulver', 'flüssig', 'Color', 'Vollwaschmittel', 'Feinwaschmittel', 'Pods', 'sensitiv'],
  'Spülmaschinentabs': ['30 Stück', '60 Stück', '100 Stück', 'All-in-One', 'Öko'],
  'Kartoffeln': ['1 kg', '2,5 kg', '5 kg', 'festkochend', 'mehligkochend', 'Drillinge', 'Bio'],
  'Äpfel': ['1 kg', '2 kg', 'süß', 'säuerlich', 'Bio', 'regional'],
  'Bananen': ['1 Staude', 'reif', 'noch grün', 'Bio'],
  'Tomaten': ['500 g', '1 kg', 'Rispe', 'Cherry', 'Fleischtomaten', 'Bio'],
  'Nudeln': ['500 g', '1 kg', 'Spaghetti', 'Penne', 'Fusilli', 'Vollkorn'],
  'Pizza': ['Margherita', 'Salami', 'Thunfisch', 'Spinat', 'vegetarisch'],
  'Windeln': ['Größe 2', 'Größe 3', 'Größe 4', 'Größe 5', 'Größe 6', 'Vorratspack', 'Pants'],
};
// „heute“, „gestern“, Wochentag (diese Woche) oder Datum
function shortDate(iso) {
  if (!iso) return '';
  const d = new Date(iso), t = new Date(); t.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const diff = Math.round((t - day) / 864e5);
  if (diff <= 0) return 'heute';
  if (diff === 1) return 'gestern';
  if (diff < 7) return d.toLocaleDateString('de-DE', { weekday: 'short' }).replace('.', '');
  return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + '.';
}
const longDate = iso => iso ? new Date(iso).toLocaleString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).replace(',', ',') : '';
const SHOP_FLAGS = [['dringend', 'Dringend'], ['angebot', 'Im Angebot'], ['ohne-eile', 'Ohne Eile']];
function detailChips(name, cat) {
  const c = catalogItem(name);
  const base = SHOP_DETAIL_ITEM[name] || (c && SHOP_DETAIL_ITEM[c.name]) || SHOP_DETAIL_CAT[cat || c?.cat] || SHOP_DETAIL_CAT['Sonstiges'];
  const sorten = (typeof SHOP_SORTEN !== 'undefined' && (SHOP_SORTEN[name] || (c && SHOP_SORTEN[c.name]))) || [];
  return [...sorten, ...base.filter(b => !sorten.includes(b))];
}
// „Waldfruchtmarmelade“, „Waldfrucht-Marmelade“, „Marmelade Waldfrucht“ -> { name: 'Marmelade', sorte: 'Waldfrucht' }.
// Nur für Artikel mit Sortenliste (SHOP_SORTEN in katalog.js); eigene Katalogartikel wie „Naturjoghurt“ bleiben, wie sie sind.
// „gefrorene Erdbeeren“, „Spinat tiefgekühlt“, „TK Pommes“ -> Tiefkühl-Artikel (wie alexaTiefkuehl() in alexa_lib.php)
function splitTiefkuehl(low) {
  const mark = '(?:gefroren(?:e[nsrm]?)?|tiefgefroren(?:e[nsrm]?)?|tiefgekühlt(?:e[nsrm]?)?|tiefkühl|tk|eingefroren(?:e[nsrm]?)?)';
  const m = (/^tk[a-zäöü]/.test(low) ? null : low.match(new RegExp('^' + mark + '[\\s-]*(.+)$'))) || low.match(new RegExp('^(.+?)[\\s-]+' + mark + '$'));
  if (!m) return null;
  const base = m[1].trim(); if (base.length < 3) return null;
  const title = s => s.charAt(0).toUpperCase() + s.slice(1);
  const misch = ['beeren', 'waldbeeren', 'beerenmischung', 'obst', 'früchte'];
  const norm = { erdbeere: 'erdbeeren', himbeere: 'himbeeren', heidelbeere: 'heidelbeeren' };
  if (['erdbeeren', 'erdbeere', 'himbeeren', 'himbeere', 'heidelbeeren', 'heidelbeere', 'blaubeeren', 'brombeeren', 'johannisbeeren', 'kirschen', 'mango', 'mangos', 'mangostücke', ...misch].includes(base))
    return { name: 'TK-Beeren', sorte: base === 'waldbeeren' ? 'Waldbeeren' : misch.includes(base) ? '' : title(norm[base] || base) };
  if (/^(?:spinat|blattspinat|rahmspinat)$/.test(base)) return { name: 'TK-Spinat', sorte: '' };
  if (/^(?:gemüse|gemüsemischung|suppengemüse|brokkoli|blumenkohl|bohnen|karotten|möhren|mais|paprika)$/.test(base))
    return { name: 'TK-Gemüse', sorte: /^gemüse/.test(base) ? '' : title(base) };
  if (/^(?:kräuter|petersilie|schnittlauch|dill|basilikum)$/.test(base)) return { name: 'TK-Kräuter', sorte: base === 'kräuter' ? '' : title(base) };
  const c = catalogItem(base);
  if (c && c.cat === 'Tiefkühl') return { name: c.name, sorte: '' };
  return { name: 'TK-' + title(base), sorte: '' };
}
function splitSorte(text) {
  const t = String(text).trim(), low = t.toLowerCase();
  const tk = splitTiefkuehl(low); if (tk) return tk;
  if (typeof SHOP_SORTEN === 'undefined') return null;
  const own = SHOP_BY_NAME.get(low);
  for (const [item, sorten] of Object.entries(SHOP_SORTEN)) {
    const il = item.toLowerCase();
    if (low === il || (own && own.name !== item)) continue;
    const al = SHOP_ALIAS.get(compact(t)); if (al && al.target && al.target.name !== item) continue;
    let rest = null;
    const namen = [il, ...((typeof SHOP_SORTEN_NAMEN !== 'undefined' && SHOP_SORTEN_NAMEN[item]) || []).map(n => n.toLowerCase())];
    for (const nl of namen) {
      if (low.endsWith(nl) && low.length > nl.length) { rest = low.slice(0, -nl.length).replace(/[\s-]+$/, ''); break; }
      const m = low.match(new RegExp('^' + nl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '[\\s,-]+(?:mit\\s+|aus\\s+|sorte\\s+)?(.+)$')); if (m) { rest = m[1]; break; }
    }
    if (!rest || rest.length < 3) continue;
    const stem = s => s.toLowerCase().replace(/(en|e|n|s)$/, '');
    const r = stem(rest);
    const hit = sorten.find(s => { const st = stem(s); return r === st || (r.length >= 4 && (st.startsWith(r) || r.startsWith(st))); });
    return { name: item, sorte: hit || rest.charAt(0).toUpperCase() + rest.slice(1) };
  }
  // Marke + „Zero“ („Fanta Zero“, „Coca-Cola Zero“, „Zero Sprite“) -> Artikel der Marke mit Sorte Zero
  const z = low.match(/^(.+?)[\s-]+zero$/) || low.match(/^zero[\s-]+(.+)$/);
  if (z) { const c = catalogItem(z[1]); if (c && (SHOP_SORTEN[c.name] || []).includes('Zero')) return { name: c.name, sorte: 'Zero' }; }
  return null;
}
// Sorte zu vorhandenen Angaben hinzufügen („Erdbeere“ + „Waldfrucht“ -> „Erdbeere, Waldfrucht“)
const addSpec = (spec, sorte) => {
  const parts = (spec || '').split(',').map(s => s.trim()).filter(Boolean);
  return parts.some(p => p.toLowerCase() === sorte.toLowerCase()) ? parts.join(', ') : [...parts, sorte].join(', ').slice(0, 80);
};

async function viewShop() {
  document.title = 'Einkaufsliste';
  app.innerHTML = `<div id="shop-root"><div class="page-head"><div><h1 class="page-title">Einkaufsliste</h1><p class="sub" id="shop-count">&nbsp;</p></div><div class="actions"><a class="btn btn-sm" href="#/vorrat/laden">Im Laden scannen</a></div></div>
    <p class="shop-live" id="shop-live" role="status" hidden></p>
    <form class="shop-add" id="shop-add" autocomplete="off">
      <label class="visually-hidden" for="shop-q">Was braucht ihr?</label>
      <input id="shop-q" type="search" placeholder="Was braucht ihr? z. B. Milch" enterkeyhint="done" maxlength="80">
    </form>
    <div id="shop-push" class="shop-push" hidden></div>
    <div id="shop-suggest" class="shop-section" hidden></div>
    <fieldset class="segmented shop-art" id="shop-art" hidden><legend class="visually-hidden">Art</legend>
      ${PANTRY_ARTEN.map(([v, t]) => `<label><input type="radio" name="shop-art" value="${v}"><span>${esc(t)}</span></label>`).join('')}
    </fieldset>
    <div class="shop-view-bar" id="shop-view-bar" role="group" aria-label="Ansicht der Liste"><button class="btn btn-sm btn-quiet" type="button" id="shop-sort" aria-pressed="false">Nach Gängen</button><button class="btn btn-sm btn-quiet" type="button" id="shop-view" aria-pressed="false">Als Liste</button></div>
    <div id="shop-list" aria-live="polite">${skeletonList(2)}</div>
    <div id="shop-stamm" class="shop-section"></div>
    <div id="shop-recent" class="shop-section"></div>
    <div class="sheet-backdrop" id="sheet-backdrop" hidden></div>
    <section class="sheet" id="shop-sheet" role="dialog" aria-labelledby="sheet-title" hidden></section></div>`;
  const root = app.querySelector('#shop-root');
  const qEl = app.querySelector('#shop-q'), listEl = app.querySelector('#shop-list'),
    recentEl = app.querySelector('#shop-recent'), stammEl = app.querySelector('#shop-stamm'), liveEl = app.querySelector('#shop-live'), sortBtn = app.querySelector('#shop-sort'), viewBtn = app.querySelector('#shop-view'), sugEl = app.querySelector('#shop-suggest'),
    sheetEl = app.querySelector('#shop-sheet'), backdropEl = app.querySelector('#sheet-backdrop');
  let state = { items: [], recent: [], products: [], images: {}, stamm: [], laden: null }, editing = null, pending = 0;
  let nachGaengen = true; try { nachGaengen = localStorage.getItem('shop-gaenge') !== '0'; } catch { /* ohne Speicher: nach Kategorien */ }
  // Kacheln (mit großen Bildern) oder kompakte Liste (eine Zeile pro Artikel, passt mehr auf den Bildschirm)
  let alsListe = false; try { alsListe = localStorage.getItem('shop-liste') === '1'; } catch { /* ohne Speicher: Kacheln */ }
  // Bild zum Artikel: eigenes Foto der Familie, sonst Foto des gescannten Vorratsprodukts
  function imgFor(x) {
    const own = state.images[shopKey(x.name)];
    if (own) return `<img ${photoAttr(own)} alt="">`;
    const p = state.products.find(p => (x.ean && p.ean === x.ean) || p.name.toLowerCase() === x.name.toLowerCase());
    if (p && (p.photo || p.imageUrl)) return productImg(p);
    // Katalogbild (Produktfotos aus den Gemini-Bögen, liegen auf dem Server unter photos/katalog/)
    const c = catalogItem(x.name);
    return c && SHOP_BILDER.has(shopKey(c.name)) ? `<img ${photoAttr('katalog/' + shopKey(c.name))} alt="">` : '';
  }

  const tile = (x, kind) => `<li><button class="tile ${kind}${imgFor(x) ? ' has-img' : ''}" type="button" data-${kind === 'need' ? 'done' : 'add'}="${esc(kind === 'need' ? x.id : x.name)}"${x.cat ? ` data-cat="${esc(x.cat)}"` : ''}${x.ean ? ` data-ean="${esc(x.ean)}"` : ''}${kind !== 'need' && x.spec ? ` data-spec="${esc(x.spec)}"` : ''}
      aria-label="${kind === 'need' ? `${x.qty || 1} Stück ` : ''}${esc(x.name)}${x.flag === 'dringend' ? ', dringend' : ''}${x.spec ? ', ' + esc(x.spec) : ''}${kind === 'need' ? ': antippen = gekauft, lange drücken = Details' : ': auf die Liste'}">
      ${(img => img ? `<span class="tile-img">${img}</span>` : '')(imgFor(x))}${x.flag ? `<span class="tile-flag flag-${esc(x.flag)}">${esc((SHOP_FLAGS.find(f => f[0] === x.flag) || [])[1] || '')}</span>` : ''}<span class="tile-row"><span class="tile-name">${esc(x.name)}</span>${kind === 'need' ? `<span class="tile-qty" aria-hidden="true">${x.qty || 1}×</span>` : ''}</span>${x.spec ? `<span class="tile-spec">${esc(x.spec)}</span>` : ''}${kind === 'need' && x.at ? `<span class="tile-date">${shortDate(x.at)}</span>` : ''}</button>
</li>`;

  let art = sessionStorage.getItem('shop-art') || '';
  const artEl = app.querySelector('#shop-art');
  artEl.addEventListener('change', e => { art = e.target.value; sessionStorage.setItem('shop-art', art); render(); });
  const artVon = x => NONFOOD_CATS.has(x.cat || catOf(x.name)) ? 'hygiene' : 'essen';

  function render() {
    const n = state.items.length;
    const sicht = art ? state.items.filter(x => artVon(x) === art) : state.items;
    artEl.hidden = !n;
    artEl.querySelector(`input[value="${art}"]`).checked = true;
    app.querySelector('#shop-count').textContent = n ? `${art ? `${sicht.length} von ${n}` : n} Artikel · antippen = gekauft, lange drücken = Details` : '';
    if (!n) listEl.innerHTML = `<div class="state"><h2>Alles da</h2><p>Oben eintippen, was fehlt, oder unten bei „Zuletzt gekauft“ antippen. Was unter den Mindestbestand fällt, kommt von selbst auf die Liste.</p></div>`;
    else if (!sicht.length) listEl.innerHTML = `<div class="state"><h2>Hier ist nichts offen</h2><p>Unter „${esc(PANTRY_ARTEN.find(a => a[0] === art)[1])}“ steht gerade nichts auf der Liste.</p></div>`;
    else {
      // Alle Artikel nebeneinander, ohne Überschriften, nach dem Alphabet (Ä wie A, Groß/Klein egal)
      const abc = new Intl.Collator('de', { sensitivity: 'base', numeric: true });
      const sorted = sicht.slice().sort((a, b) => abc.compare(a.name, b.name));
      if (nachGaengen) {      // in der Reihenfolge, in der man durch den Laden geht (Obst & Gemüse zuerst, Tiefkühl zuletzt)
        const gruppen = new Map(SHOP_CATS.map(c => [c, []]));
        for (const x of sorted) { const c = x.cat || catOf(x.name) || 'Sonstiges'; (gruppen.get(c) || gruppen.get('Sonstiges')).push(x); }
        listEl.innerHTML = [...gruppen].filter(([, l]) => l.length).map(([c, l]) => `<div class="shop-cat-row"><h2 class="shop-cat">${esc(c)}</h2></div><ul class="tiles${alsListe ? ' rows' : ''}">${l.map(x => tile(x, 'need')).join('')}</ul>`).join('');
      } else listEl.innerHTML = `<ul class="tiles${alsListe ? ' rows' : ''}">${sorted.map(x => tile(x, 'need')).join('')}</ul>`;
    }
    app.querySelector('#shop-view-bar').hidden = !n;
    sortBtn.setAttribute('aria-pressed', String(nachGaengen)); sortBtn.textContent = nachGaengen ? 'Alphabetisch' : 'Nach Gängen';
    viewBtn.setAttribute('aria-pressed', String(alsListe)); viewBtn.textContent = alsListe ? 'Als Kacheln' : 'Als Liste';
    // Wer gerade im Laden ist
    const wer = state.laden && String(state.laden.by).toLowerCase() !== String(Store.email() || '').toLowerCase() ? state.laden : null;
    liveEl.hidden = !wer; liveEl.textContent = wer ? `${displayName(wer.by)} ist gerade einkaufen. Was abgehakt wird, siehst du sofort.` : '';
    // Was ihr oft kauft und gerade nicht auf der Liste steht
    const aufListe = new Set(state.items.map(x => x.name.toLowerCase()));
    const stamm = (state.stamm || []).filter(x => !aufListe.has(x.name.toLowerCase()));
    stammEl.innerHTML = stamm.length ? `<div class="shop-cat-row"><h2 class="shop-cat">Meistens dabei</h2>
      <span class="shop-cat-hint">was ihr oft kauft</span><button class="btn btn-quiet btn-sm" type="button" data-stamm-all>Alle auf die Liste</button></div>
      <ul class="tiles">${stamm.map(x => tile(x, 'had').replace('data-add="', 'data-stamm="')).join('')}</ul>` : '';
    const onList = new Set(state.items.map(x => x.name.toLowerCase()));
    const recent = state.recent.filter(r => !onList.has(r.name.toLowerCase())).slice(0, 24);
    recentEl.innerHTML = recent.length ? `<div class="shop-cat-row"><h2 class="shop-cat">Zuletzt gekauft</h2>
      <span class="shop-cat-hint">lange drücken = entfernen</span><button class="btn btn-quiet btn-sm" type="button" data-recent-clear>Leeren</button></div>
      <ul class="tiles">${recent.map(r => tile(r, 'had')).join('')}</ul>` : '';
  }

  function suggest() {
    const q = qEl.value.trim();
    if (!q) { sugEl.hidden = true; sugEl.innerHTML = ''; return; }
    const cq = compact(q), onList = new Set(state.items.map(x => compact(x.name)));
    if (!cq) { sugEl.hidden = true; return; }
    // Zuletzt gekauft, eigene Vorratsprodukte, Katalog und Markennamen (z. B. „Red Bull“ mit dem Energydrink-Bild)
    const pool = [...state.recent, ...state.products.map(p => ({ name: p.name, ean: p.ean, cat: catOf(p.name) })), ...SHOP_ITEMS,
      ...[...SHOP_ALIAS.values()].map(a => ({ name: a.name, cat: a.target?.cat || '' }))];
    const seen = new Set(), hits = [];
    for (const x of pool) {
      const k = compact(x.name); if (!k || seen.has(k) || onList.has(k) || !k.includes(cq)) continue;
      const words = x.name.toLowerCase().split(/[\s-]+/).map(compact);
      seen.add(k); hits.push({ ...x, rank: k.startsWith(cq) ? 0 : words.some(w => w.startsWith(cq)) ? 1 : 2 + k.indexOf(cq) / 100 });
    }
    hits.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length);
    const exact = hits.some(h => compact(h.name) === cq) || onList.has(cq);
    // „Waldfruchtmarmelade“ gleich als „Marmelade · Waldfrucht“ anbieten
    const sp = splitSorte(q);
    const own = sp ? [{ name: sp.name, spec: sp.sorte, cat: catOf(sp.name) }]
      : exact ? [] : [{ name: q.charAt(0).toUpperCase() + q.slice(1), cat: catOf(q) }];
    if (sp) for (let i = hits.length - 1; i >= 0; i--) if (compact(hits[i].name) === cq) hits.splice(i, 1);   // nicht zusätzlich ungeteilt
    sugEl.hidden = false;
    // Beste Treffer zuerst (Eingabetaste nimmt den ersten), das frei Getippte als letzte Kachel
    const list = hits.length ? [...hits.slice(0, own.length ? 11 : 12), ...own] : own;
    sugEl.innerHTML = `<ul class="tiles">${list.map(x => tile(x, 'had')).join('')}</ul>`;
  }


  // ---------- Detailfeld („Details zu …“) ----------
  let sheetName = null, sheetFlag = '', sheetChosen = new Set(), sheetQty = 1, lastFocus = null;
  const pendingDetails = {};      // Details zu Artikeln, die der Server noch nicht bestätigt hat
  function openSheet(name) {
    const x = state.items.find(i => i.name === name); if (!x) return;
    const chips = detailChips(x.name, x.cat);
    const parts = (x.spec || '').split(',').map(t => t.trim()).filter(Boolean);
    sheetName = x.name; editing = x.id; sheetFlag = x.flag || ''; sheetQty = x.qty || 1;
    sheetChosen = new Set(parts.filter(t => chips.includes(t)));
    const note = parts.filter(t => !chips.includes(t)).join(', ');
    const img = imgFor(x);
    lastFocus = document.activeElement;
    sheetEl.innerHTML = `<div class="sheet-grip" aria-hidden="true"></div>
      <div class="sheet-head">${img ? `<span class="sheet-img">${img}</span>` : ''}
        <h2 id="sheet-title">Details zu ${esc(x.name)}</h2>
        <button class="btn btn-quiet sheet-close" type="button" data-sheet="close" aria-label="Schließen">Fertig</button></div>
      <div class="sheet-qty"><span id="qty-label">Stückzahl</span>
        <span class="stepper big" role="group" aria-labelledby="qty-label">
          <button class="btn btn-quiet" type="button" data-qty="-1" aria-label="Eins weniger">−</button>
          <output id="sheet-qty" aria-live="polite">${sheetQty}</output>
          <button class="btn btn-quiet" type="button" data-qty="1" aria-label="Eins mehr">+</button></span></div>
      <div class="chips sheet-chips" role="group" aria-label="Größe und Sorte">${chips.map(c => `<button class="chip" type="button" data-chip="${esc(c)}" aria-pressed="${sheetChosen.has(c)}">${esc(c)}</button>`).join('')}</div>
      <div class="chips sheet-flags" role="group" aria-label="Wichtigkeit">${SHOP_FLAGS.map(([k, l]) => `<button class="chip flag-chip flag-${k}" type="button" data-flag="${k}" aria-pressed="${sheetFlag === k}">${l}</button>`).join('')}</div>
      <label class="field"><span>Eigene Notiz</span><input id="sheet-note" maxlength="80" value="${esc(note)}" placeholder="z. B. die vom Bäcker am Markt"></label>
      <div class="actions">
        <label class="btn file-btn">${state.images[shopKey(x.name)] ? 'Neues Foto' : 'Foto machen'}<input type="file" accept="image/*" capture="environment" data-photo-for="${esc(x.name)}"></label>
        <button class="btn btn-quiet" type="button" data-sheet="remove">Von der Liste nehmen</button>
      </div>
      ${x.auto ? `<p class="field-hint">Automatisch hinzugefügt${x.at ? ` am ${esc(longDate(x.at))}` : ''}, weil der Vorrat unter den Mindestbestand gefallen ist.</p>`
        : x.by ? `<p class="field-hint">Hinzugefügt von ${esc(displayName(x.by))}${x.at ? ` am ${esc(longDate(x.at))} Uhr` : ''}</p>` : ''}
      <div class="sheet-next"><label class="visually-hidden" for="sheet-next">Nächster Artikel</label>
        <input id="sheet-next" type="search" placeholder="Nächster Artikel …" enterkeyhint="done" autocomplete="off"></div>`;
    sheetEl.hidden = backdropEl.hidden = false;
    // eigener Schritt im Verlauf: die Zurück-Taste schließt nur das Detailfenster, statt die Seite zu verlassen
    if (!history.state?.sheet) history.pushState({ ...(history.state || {}), sheet: true }, '', location.href);
    requestAnimationFrame(() => sheetEl.classList.add('open'));
    sheetEl.querySelector('.chip')?.focus({ preventScroll: true });
  }
  function closeSheet(save = true) {
    if (!sheetName) return;
    const x = state.items.find(i => i.name === sheetName);
    if (save && x) {
      const chips = detailChips(x.name, x.cat);
      const note = sheetEl.querySelector('#sheet-note')?.value.trim() || '';
      const spec = [...chips.filter(c => sheetChosen.has(c)), ...(note ? [note] : [])].join(', ').slice(0, 80);
      if (spec !== (x.spec || '') || sheetFlag !== (x.flag || '') || sheetQty !== (x.qty || 1)) {
        state.items = state.items.map(i => i === x ? { ...i, spec, flag: sheetFlag, qty: sheetQty } : i);
        // Die Kennung kommt erst vom Server, wenn der Artikel gerade erst hinzugefügt wurde
        const id = state.items.find(i => i.name === x.name)?.id;
        if (id && !id.startsWith('neu-')) send(() => api(`/shop/${id}`, { method: 'PUT', json: { spec, flag: sheetFlag, qty: sheetQty } }));
        else pendingDetails[x.name] = { spec, flag: sheetFlag, qty: sheetQty };
      }
    }
    sheetName = null; editing = null;
    if (history.state?.sheet) history.back();          // den Verlaufsschritt des Detailfensters wieder abbauen
    sheetEl.classList.remove('open'); backdropEl.hidden = true;
    setTimeout(() => { if (!sheetName) { sheetEl.hidden = true; sheetEl.innerHTML = ''; } }, 200);
    render();
    if (lastFocus && lastFocus.isConnected) lastFocus.focus({ preventScroll: true });
  }
  sheetEl.addEventListener('click', e => {
    const chip = e.target.closest('[data-chip]'), flag = e.target.closest('[data-flag]'), act = e.target.closest('[data-sheet]');
    const q = e.target.closest('[data-qty]');
    if (q) { sheetQty = Math.max(1, Math.min(99, sheetQty + +q.dataset.qty)); sheetEl.querySelector('#sheet-qty').textContent = sheetQty; return; }
    if (chip) { const v = chip.dataset.chip; sheetChosen.has(v) ? sheetChosen.delete(v) : sheetChosen.add(v); chip.setAttribute('aria-pressed', sheetChosen.has(v)); }
    else if (flag) {
      sheetFlag = sheetFlag === flag.dataset.flag ? '' : flag.dataset.flag;
      sheetEl.querySelectorAll('[data-flag]').forEach(b => b.setAttribute('aria-pressed', b.dataset.flag === sheetFlag));
    } else if (act?.dataset.sheet === 'close') closeSheet();
    else if (act?.dataset.sheet === 'remove') {
      const x = state.items.find(i => i.name === sheetName); closeSheet(false);
      if (x) { state.items = state.items.filter(i => i !== x); render(); send(() => api(`/shop/${x.id}`, { method: 'DELETE' })); }
    }
  });
  // „Nächster Artikel …“: Details übernehmen und gleich weitertippen
  sheetEl.addEventListener('input', e => {
    if (e.target.id !== 'sheet-next') return;
    const v = e.target.value; closeSheet();
    qEl.value = v; qEl.focus(); suggest();
  });
  backdropEl.addEventListener('click', () => closeSheet());
  // Zurück-Taste (Android) / Zurück im Browser bei offenem Detailfenster: nur schließen
  window.addEventListener('popstate', function onPop() {
    if (!sheetEl.isConnected) { window.removeEventListener('popstate', onPop); return; }
    if (sheetName) closeSheet();
  });
  document.addEventListener('keydown', function onKey(e) {
    if (!sheetEl.isConnected) { document.removeEventListener('keydown', onKey); return; }
    if (e.key === 'Escape' && sheetName) closeSheet();
  });

  async function send(fn) {
    pending++;
    try { const r = await fn(); pending--; if (!pending) { state = { ...state, ...r }; render(); suggest(); } return r; }
    catch (err) { pending--; toast(err.message, true); refresh(); }
  }
  async function refresh() {
    if (pending || editing || document.hidden) return;
    try { const r = await api('/shop'); if (!pending && !editing) { state = r; render(); } } catch { /* nächster Versuch */ }
  }

  // Langes Drücken (bzw. Rechtsklick / Kontextmenü-Taste): auf der Liste öffnet es die Details (kurzes Tippen = gekauft),
  // unter „Zuletzt gekauft“ entfernt es die Kachel (kurzes Tippen = wieder auf die Liste)
  let pressTimer = null, longPressed = false;
  const pressTarget = e => e.target.closest('#shop-list [data-done], #shop-recent [data-add]');
  const longAction = el => {
    if (el.dataset.done) { const x = state.items.find(i => i.id === el.dataset.done); if (x) openSheet(x.name); }
    else removeRecent([el.dataset.add]);
  };
  root.addEventListener('pointerdown', e => {
    const t = pressTarget(e); if (!t || e.button > 0) return;
    longPressed = false; clearTimeout(pressTimer);
    pressTimer = setTimeout(() => { longPressed = true; if (navigator.vibrate) navigator.vibrate(15); longAction(t); }, 480);
  });
  ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => root.addEventListener(ev, () => clearTimeout(pressTimer)));
  root.addEventListener('pointermove', e => { if (Math.abs(e.movementX) + Math.abs(e.movementY) > 6) clearTimeout(pressTimer); });   // Scrollen ist kein langes Drücken
  root.addEventListener('contextmenu', e => {
    const t = pressTarget(e); if (!t) return;
    e.preventDefault(); clearTimeout(pressTimer);
    if (!longPressed) { longPressed = true; longAction(t); }
  });
  // „Zuletzt gekauft“ aufräumen; „Rückgängig“ holt den vorherigen Stand zurück
  function removeRecent(names, all = false) {
    const before = state.recent.slice(), low = names.map(n => n.toLowerCase());
    state.recent = all ? [] : state.recent.filter(r => !low.includes(r.name.toLowerCase())); render();
    send(() => api('/shop/recent/remove', { method: 'POST', json: all ? { all: true } : { names } }));
    toast(all ? 'Zuletzt gekauft geleert' : `${names[0]} entfernt`, false, () => {
      state.recent = before; render();
      return send(() => api('/shop/recent/restore', { method: 'POST', json: { recent: before } }));
    });
  }
  root.addEventListener('click', async e => {
    if (longPressed && pressTarget(e)) { longPressed = false; e.preventDefault(); return; }   // nach langem Drücken nicht auch noch abhaken/hinzufügen
    if (e.target.closest('[data-recent-clear]')) {
      if (confirm('Alle Artikel unter „Zuletzt gekauft“ entfernen? Auf der Einkaufsliste und im Vorrat ändert sich nichts.')) removeRecent([], true);
      return;
    }
    if (e.target.closest('#shop-sort')) { nachGaengen = !nachGaengen; try { localStorage.setItem('shop-gaenge', nachGaengen ? '1' : '0'); } catch { /* egal */ } render(); return; }
    if (e.target.closest('#shop-view')) { alsListe = !alsListe; try { localStorage.setItem('shop-liste', alsListe ? '1' : '0'); } catch { /* egal */ } render(); return; }
    const st = e.target.closest('[data-stamm]'), stAll = e.target.closest('[data-stamm-all]');
    if (st || stAll) {            // Stammartikel direkt auf die Liste, ohne Detailfenster
      const von = stAll ? (state.stamm || []) : (state.stamm || []).filter(x => x.name === st.dataset.stamm);
      const neu = von.filter(x => !state.items.some(i => i.name.toLowerCase() === x.name.toLowerCase()));
      if (!neu.length) return;
      state.items = [...state.items, ...neu.map(x => ({ id: 'neu-' + x.name, name: x.name, spec: '', cat: x.cat || catOf(x.name), ean: '', at: new Date().toISOString() }))]; render();
      send(() => api('/shop', { method: 'POST', json: { items: neu.map(x => ({ name: x.name, cat: x.cat || catOf(x.name) })) } }));
      toast(neu.length === 1 ? `${neu[0].name} auf der Liste` : `${neu.length} Artikel auf der Liste`);
      return;
    }
    const done = e.target.closest('[data-done]'), add = e.target.closest('[data-add]'), rm = e.target.closest('[data-remove]');
    if (done) {
      const x = state.items.find(i => i.id === done.dataset.done); if (!x) return;
      state.items = state.items.filter(i => i !== x); state.recent = [{ name: x.name, cat: x.cat, ean: x.ean }, ...state.recent]; render();
      const doneReq = send(() => api(`/shop/${x.id}/done`, { method: 'POST' }));
      toast(`${x.name} gekauft`, false, async () => {
        const r = await doneReq; if (!r || !r.inbox) throw new Error('Konnte nicht zurückgeholt werden.');
        await send(() => api('/shop/undo', { method: 'POST', json: { inbox: r.inbox } }));
      });
    } else if (add) {
      let name = add.dataset.add, sorte = add.dataset.spec || '';
      if (typeof SHOP_ERSATZ !== 'undefined') { const e = Object.entries(SHOP_ERSATZ).find(([a]) => compact(a) === compact(name)); if (e) name = e[1]; }   // „Anni Wasser“ -> der Artikel dazu
      if (!sorte) { const sp = splitSorte(name); if (sp) { name = sp.name; sorte = sp.sorte; } }    // „Waldfruchtmarmelade“
      const cat = add.dataset.cat || catOf(name), ean = add.dataset.ean || '';
      const had = state.items.find(i => i.name.toLowerCase() === name.toLowerCase());
      if (had) {                       // schon auf der Liste: Sorte dazuschreiben („Erdbeere, Waldfrucht“), dann Details zeigen
        if (sorte) {
          const spec = addSpec(had.spec, sorte);
          if (spec !== (had.spec || '')) {
            state.items = state.items.map(i => i === had ? { ...i, spec } : i); render();
            if (!had.id.startsWith('neu-')) send(() => api(`/shop/${had.id}`, { method: 'PUT', json: { spec } }));
            else pendingDetails[had.name] = { ...(pendingDetails[had.name] || {}), spec };
          }
          qEl.value = ''; suggest();
        }
        openSheet(had.name); return;
      }
      state.items = [...state.items, { id: 'neu-' + name, name, spec: sorte, cat, ean, at: new Date().toISOString() }]; qEl.value = ''; suggest(); render();
      openSheet(name);
      const sent = send(() => api('/shop', { method: 'POST', json: { name, cat, ean, spec: sorte } }));
      // Wurden die Details schon gewählt, bevor der Server geantwortet hat: jetzt nachreichen
      sent.then(() => {
        const d = pendingDetails[name]; if (!d) return;
        delete pendingDetails[name];
        const id = state.items.find(i => i.name === name)?.id;
        if (id) { state.items = state.items.map(i => i.id === id ? { ...i, ...d } : i); render(); send(() => api(`/shop/${id}`, { method: 'PUT', json: d })); }
      });
    }
  });
  // Eigenes Foto für einen Artikel: gilt danach für die ganze Familie, der Server stellt es im Hintergrund frei
  sheetEl.addEventListener('change', async e => {
    const inp = e.target.closest('[data-photo-for]'); if (!inp || !inp.files[0]) return;
    const name = inp.dataset.photoFor, file = inp.files[0]; inp.value = '';
    closeSheet();
    try {
      toast('Foto wird hochgeladen …');
      const blob = await shrink(file, 1400);
      await send(() => api('/shop/bild', { method: 'POST', blob, json: { name } }));
      toast('Foto gespeichert. Es wird gleich freigestellt.');
      const photo = state.images[shopKey(name)];
      for (const wait of [20000, 60000]) setTimeout(() => { if (listEl.isConnected && photo) { Store.forgetPhoto(photo); render(); } }, wait);
    } catch (err) { toast(err.message, true); }
  });
  qEl.addEventListener('input', suggest);
  app.querySelector('#shop-add').addEventListener('submit', e => {
    e.preventDefault();
    const first = sugEl.querySelector('[data-add]'); if (first) first.click();
  });

  state = await api('/shop'); render();
  offerPush(root.querySelector('#shop-push'));
  // Gemeinsame Liste: im Laden sieht jeder, was die anderen gerade abhaken
  const timer = setInterval(() => { if (!listEl.isConnected) { clearInterval(timer); document.removeEventListener('visibilitychange', onVis); return; } refresh(); }, 8000);
  const onVis = () => { if (!document.hidden && listEl.isConnected) refresh(); };
  document.addEventListener('visibilitychange', onVis);
}

// Einmaliger Hinweis: Benachrichtigungen einschalten, damit man mitbekommt, was die anderen auf die Liste setzen
async function offerPush(el) {
  if (!el || !pushSupported() || Notification.permission === 'denied' || localStorage.getItem('shop-push-hint') === 'nein') return;
  const reg = await navigator.serviceWorker.ready;
  if (await reg.pushManager.getSubscription()) return;
  el.hidden = false;
  el.innerHTML = `<p>Benachrichtigen, wenn jemand etwas auf die Liste setzt?</p>
    <div class="actions"><button class="btn btn-primary" type="button" data-hint="ja">Einschalten</button><button class="btn btn-quiet" type="button" data-hint="nein">Nicht jetzt</button></div>`;
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-hint]'); if (!b) return;
    if (b.dataset.hint === 'nein') { localStorage.setItem('shop-push-hint', 'nein'); el.hidden = true; return; }
    b.disabled = true;
    try { await enablePush(); el.hidden = true; toast('Benachrichtigungen eingeschaltet'); }
    catch (err) { toast(err.message, true); b.disabled = false; }
  });
}
