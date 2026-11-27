'use strict';
// Einkaufsliste: Kacheln antippen. Oben, was gebraucht wird; Tippen = gekauft. Unten „Zuletzt gekauft“ zum schnellen Wieder-Hinzufügen.
// Gemeinsam für die ganze Familie; die Liste holt sich alle paar Sekunden den neuesten Stand.

const SHOP_CATALOG = {
  'Obst & Gemüse': 'Äpfel Bananen Birnen Orangen Mandarinen Zitronen Limetten Weintrauben Erdbeeren Heidelbeeren Kiwis Ananas Avocado Tomaten Gurke Paprika Zucchini Aubergine Karotten Kartoffeln Süßkartoffeln Zwiebeln Rote_Zwiebeln Knoblauch Ingwer Lauch Brokkoli Blumenkohl Kohlrabi Spinat Feldsalat Eisbergsalat Rucola Champignons Frühlingszwiebeln Radieschen Mais Petersilie Schnittlauch Basilikum',
  'Brot & Gebäck': 'Brot Toastbrot Vollkornbrot Brötchen Laugenbrezeln Baguette Knäckebrot Croissants Wraps Zwieback',
  'Milch & Käse': 'Milch Käse Hafermilch Butter Margarine Sahne Schmand Saure_Sahne Crème_fraîche Joghurt Naturjoghurt Quark Frischkäse Mozzarella Feta Gouda Emmentaler Parmesan Reibekäse Käseaufschnitt Eier Pudding Milchreis',
  'Fleisch & Fisch': 'Fleisch Wurst Aufschnitt Hackfleisch Hähnchenbrust Hähnchenschenkel Putenbrust Schnitzel Bratwurst Wiener_Würstchen Salami Schinken Kochschinken Speck Leberwurst Lachs Thunfisch Fischstäbchen Garnelen',
  'Nudeln, Reis & Konserven': 'Spaghetti Penne Fusilli Lasagneplatten Spätzle Reis Basmatireis Couscous Linsen Kichererbsen Kidneybohnen Mais_(Dose) Passierte_Tomaten Gehackte_Tomaten Tomatenmark Kokosmilch Brühe Ravioli',
  'Backen & Gewürze': 'Mehl Zucker Puderzucker Backpulver Hefe Vanillezucker Speisestärke Salz Pfeffer Paprikapulver Curry Oregano Zimt Öl Olivenöl Essig Senf Ketchup Mayonnaise Sojasoße Honig',
  'Frühstück': 'Müsli Haferflocken Cornflakes Marmelade Nutella Erdnussbutter Kaffee Kaffeebohnen Tee Kakao',
  'Süßes & Knabbern': 'Schokolade Kekse Gummibärchen Chips Salzstangen Nüsse Popcorn Eis Kuchen',
  'Getränke': 'Wasser Sprudel Apfelsaft Orangensaft Apfelschorle Cola Limonade Bier Wein Sekt',
  'Tiefkühl': 'Pizza Pommes TK-Gemüse TK-Spinat Erbsen Kroketten Fischfilet Eiswürfel',
  'Haushalt': 'Spülmittel Spülmaschinentabs Waschmittel Weichspüler Küchenrolle Toilettenpapier Taschentücher Müllbeutel Alufolie Frischhaltefolie Backpapier Gefrierbeutel Schwämme Batterien Kerzen',
  'Drogerie': 'Zahnpasta Zahnbürste Duschgel Shampoo Spülung Deo Seife Handcreme Sonnencreme Rasierer Wattepads Pflaster',
};
const SHOP_CATS = [...Object.keys(SHOP_CATALOG), 'Sonstiges'];
const SHOP_ITEMS = Object.entries(SHOP_CATALOG).flatMap(([cat, s]) => s.split(' ').map(n => ({ name: n.replace(/_/g, ' '), cat })));
// Kategorie: genauer Treffer im Katalog, sonst der längste Katalogname, der im Namen steckt („Vollmilch“ -> Milch & Käse)
function catOf(name) {
  const n = String(name).toLowerCase();
  const exact = SHOP_ITEMS.find(x => x.name.toLowerCase() === n); if (exact) return exact.cat;
  let best = null; for (const x of SHOP_ITEMS) { const k = x.name.toLowerCase(); if (k.length >= 4 && n.includes(k) && (!best || k.length > best.name.length)) best = x; }
  return best?.cat || '';
}
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ß/g, 'ss');

async function viewShop() {
  document.title = 'Einkaufsliste';
  app.innerHTML = `<div id="shop-root"><div class="page-head"><div><h1 class="page-title">Einkaufsliste</h1><p class="sub" id="shop-count">&nbsp;</p></div></div>
    <form class="shop-add" id="shop-add" autocomplete="off">
      <label class="visually-hidden" for="shop-q">Was braucht ihr?</label>
      <input id="shop-q" type="search" placeholder="Was braucht ihr? z. B. Milch" enterkeyhint="done" maxlength="80">
    </form>
    <div id="shop-suggest" class="shop-section" hidden></div>
    <div id="shop-list" aria-live="polite">${skeletonList(2)}</div>
    <div id="shop-recent" class="shop-section"></div></div>`;
  const root = app.querySelector('#shop-root');
  const qEl = app.querySelector('#shop-q'), listEl = app.querySelector('#shop-list'),
    recentEl = app.querySelector('#shop-recent'), sugEl = app.querySelector('#shop-suggest');
  let state = { items: [], recent: [], products: [] }, editing = null, pending = 0;

  const tile = (x, kind) => `<li><button class="tile ${kind}" type="button" data-${kind === 'need' ? 'done' : 'add'}="${esc(kind === 'need' ? x.id : x.name)}"${x.cat ? ` data-cat="${esc(x.cat)}"` : ''}${x.ean ? ` data-ean="${esc(x.ean)}"` : ''}
      aria-label="${esc(x.name)}${x.spec ? ', ' + esc(x.spec) : ''}${kind === 'need' ? ': gekauft' : ': auf die Liste'}">
      <span class="tile-name">${esc(x.name)}</span>${x.spec ? `<span class="tile-spec">${esc(x.spec)}</span>` : ''}</button>
      ${kind === 'need' ? `<button class="tile-edit" type="button" data-edit="${esc(x.id)}" aria-label="${esc(x.name)} bearbeiten"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/></svg></button>` : ''}</li>`;

  function render() {
    const n = state.items.length;
    app.querySelector('#shop-count').textContent = n ? `${n} ${n === 1 ? 'Artikel' : 'Artikel'} · Antippen, wenn es im Wagen liegt` : '';
    if (!n) listEl.innerHTML = `<div class="state"><h2>Alles da</h2><p>Oben eintippen, was fehlt, oder unten bei „Zuletzt gekauft“ antippen. Was unter den Mindestbestand fällt, kommt von selbst auf die Liste.</p></div>`;
    else {
      const groups = {};
      for (const x of state.items) (groups[x.cat || catOf(x.name) || 'Sonstiges'] ??= []).push(x);
      listEl.innerHTML = SHOP_CATS.filter(c => groups[c]).map(c => `<section class="shop-group"><h2 class="shop-cat">${esc(c)}</h2>
        <ul class="tiles">${groups[c].map(x => editing === x.id ? `<li class="tile-editor"><form data-form="${esc(x.id)}">
            <label class="field"><span>${esc(x.name)}: Menge oder Hinweis</span><input name="spec" maxlength="80" value="${esc(x.spec)}" placeholder="z. B. 2 Liter, die laktosefreie"></label>
            <div class="actions"><button class="btn btn-primary" type="submit">Speichern</button><button class="btn btn-quiet" type="button" data-remove="${esc(x.id)}">Von der Liste nehmen</button></div>
            ${x.auto ? '<p class="field-hint">Automatisch hinzugefügt, weil der Vorrat unter den Mindestbestand gefallen ist.</p>' : x.by ? `<p class="field-hint">Hinzugefügt von ${esc(displayName(x.by))}</p>` : ''}
          </form></li>` : tile(x, 'need')).join('')}</ul></section>`).join('');
      const f = listEl.querySelector('[data-form] input'); if (f) f.focus();
    }
    const onList = new Set(state.items.map(x => x.name.toLowerCase()));
    const recent = state.recent.filter(r => !onList.has(r.name.toLowerCase())).slice(0, 24);
    recentEl.innerHTML = recent.length ? `<h2 class="shop-cat">Zuletzt gekauft</h2><ul class="tiles">${recent.map(r => tile(r, 'had')).join('')}</ul>` : '';
  }

  function suggest() {
    const q = qEl.value.trim();
    if (!q) { sugEl.hidden = true; sugEl.innerHTML = ''; return; }
    const nq = norm(q), onList = new Set(state.items.map(x => x.name.toLowerCase()));
    const pool = [...state.recent, ...state.products.map(p => ({ name: p.name, ean: p.ean, cat: catOf(p.name) })), ...SHOP_ITEMS];
    const seen = new Set(), hits = [];
    for (const x of pool) {
      const k = x.name.toLowerCase(); if (seen.has(k) || onList.has(k)) continue;
      const nn = norm(x.name); if (!nn.includes(nq)) continue;
      seen.add(k); hits.push({ ...x, rank: nn.startsWith(nq) ? 0 : 1 });
    }
    hits.sort((a, b) => a.rank - b.rank || a.name.length - b.name.length);
    const exact = hits.some(h => h.name.toLowerCase() === q.toLowerCase()) || onList.has(q.toLowerCase());
    const own = exact ? [] : [{ name: q.charAt(0).toUpperCase() + q.slice(1), cat: '' }];
    sugEl.hidden = false;
    // Beste Treffer zuerst (Eingabetaste nimmt den ersten), das frei Getippte als letzte Kachel
    const list = hits.length ? [...hits.slice(0, own.length ? 11 : 12), ...own] : own;
    sugEl.innerHTML = `<ul class="tiles">${list.map(x => tile(x, 'had')).join('')}</ul>`;
  }

  async function send(fn) {
    pending++;
    try { const r = await fn(); pending--; if (!pending) { state = { ...state, ...r }; render(); suggest(); } return r; }
    catch (err) { pending--; toast(err.message, true); refresh(); }
  }
  async function refresh() {
    if (pending || editing || document.hidden) return;
    try { const r = await api('/shop'); if (!pending && !editing) { state = r; render(); } } catch { /* nächster Versuch */ }
  }

  root.addEventListener('click', async e => {
    const done = e.target.closest('[data-done]'), add = e.target.closest('[data-add]'), ed = e.target.closest('[data-edit]'), rm = e.target.closest('[data-remove]');
    if (done) {
      const x = state.items.find(i => i.id === done.dataset.done); if (!x) return;
      state.items = state.items.filter(i => i !== x); state.recent = [{ name: x.name, cat: x.cat, ean: x.ean }, ...state.recent]; render();
      toast(`${x.name} gekauft`);
      send(() => api(`/shop/${x.id}/done`, { method: 'POST' }));
    } else if (add) {
      const name = add.dataset.add, cat = add.dataset.cat || catOf(name), ean = add.dataset.ean || '';
      state.items = [...state.items, { id: 'neu-' + name, name, spec: '', cat, ean }]; qEl.value = ''; suggest(); render();
      send(() => api('/shop', { method: 'POST', json: { name, cat, ean } }));
    } else if (ed) { editing = ed.dataset.edit; render(); }
    else if (rm) {
      const id = rm.dataset.remove; editing = null; state.items = state.items.filter(i => i.id !== id); render();
      send(() => api(`/shop/${id}`, { method: 'DELETE' }));
    }
  });
  listEl.addEventListener('submit', e => {
    const f = e.target.closest('[data-form]'); if (!f) return;
    e.preventDefault();
    const id = f.dataset.form, spec = f.elements.spec.value.trim(); editing = null;
    state.items = state.items.map(i => i.id === id ? { ...i, spec } : i); render();
    send(() => api(`/shop/${id}`, { method: 'PUT', json: { spec } }));
  });
  listEl.addEventListener('keydown', e => { if (e.key === 'Escape' && editing) { editing = null; render(); } });
  qEl.addEventListener('input', suggest);
  app.querySelector('#shop-add').addEventListener('submit', e => {
    e.preventDefault();
    const first = sugEl.querySelector('[data-add]'); if (first) first.click();
  });

  state = await api('/shop'); render();
  // Gemeinsame Liste: im Laden sieht jeder, was die anderen gerade abhaken
  const timer = setInterval(() => { if (!listEl.isConnected) { clearInterval(timer); document.removeEventListener('visibilitychange', onVis); return; } refresh(); }, 8000);
  const onVis = () => { if (!document.hidden && listEl.isConnected) refresh(); };
  document.addEventListener('visibilitychange', onVis);
}
