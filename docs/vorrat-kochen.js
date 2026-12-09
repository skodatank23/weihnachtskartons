// Vorrat: Kochen, Monatsbilanz, Ausgaben
// Teil des Vorrats (vorrat.js): wird danach geladen und nutzt dessen Hilfsfunktionen.

// ---------- Was kann ich kochen? ----------
// Der Server schickt den Bestand an Claude (über den n8n-Workflow wie bei der Taktik-App) und liefert Gerichte zurück.
async function viewCook() {
  document.title = 'Was kann ich kochen?';
  const saved = JSON.parse(localStorage.getItem('cook-prefs') || '{}');
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Was kann ich kochen?</h1>
      <p class="sub">Vorschläge aus allem, was in Vorratskammer, Kühlschrank und Gefriertruhe liegt. Was bald abläuft, kommt zuerst dran.</p></div></div>
    <form class="form cook-form" id="cook-form">
      <div class="form-row">
        <label class="field" ><span>Personen</span><input type="number" name="personen" min="1" max="12" inputmode="numeric" value="${saved.personen || 3}"></label>
        <label class="check"><input type="checkbox" name="schnell"${saved.schnell ? ' checked' : ''}> Schnell (bis 30 Min.)</label>
        <label class="check"><input type="checkbox" name="vegetarisch"${saved.vegetarisch ? ' checked' : ''}> Vegetarisch</label>
      </div>
      <label class="field"><span>Worauf habt ihr Lust? (optional)</span><input type="text" name="wunsch" maxlength="200" placeholder="z. B. etwas Warmes, Pasta, für die Brotdose"></label>
      <div class="actions"><button class="btn btn-primary" type="submit">Vorschläge holen</button></div>
    </form>
    <section class="cook-stock" id="cook-stock">${skeletonList(2)}</section>
    <div id="cook-out" aria-live="polite"></div>`;
  const form = app.querySelector('#cook-form'), outEl = app.querySelector('#cook-out');
  // Alles, was da ist: je Produkt zusammengefasst, bald Ablaufendes zuerst. Antippen = für die Vorschläge ab-/anwählen.
  const stockEl = app.querySelector('#cook-stock');
  const { products, items } = await api('/pantry');
  const byEan = Object.fromEntries(products.map(p => [p.ean, p]));
  const stock = Object.values(items.reduce((acc, it) => {
    const p = byEan[it.ean]; if (!p) return acc;
    const a = acc[it.ean] ??= { ean: it.ean, p, qty: 0, mhd: null };
    a.qty += it.qty; if (it.bestBefore && (!a.mhd || it.bestBefore < a.mhd)) a.mhd = it.bestBefore;
    return acc;
  }, {})).sort((a, b) => (a.mhd || '9999') .localeCompare(b.mhd || '9999') || a.p.name.localeCompare(b.p.name, 'de'));
  const off = new Set();
  const renderStock = () => {
    if (!stock.length) { stockEl.innerHTML = `<div class="state"><h2>Der Vorrat ist leer</h2><p>Erst einlagern, dann kommen hier die Vorschläge.</p></div>`; form.querySelector('[type=submit]').disabled = true; return; }
    const n = stock.length - off.size;
    stockEl.innerHTML = `<h2 class="section-title">Das habt ihr da <span class="lot-meta">${n} von ${stock.length} ausgewählt. Antippen zum Abwählen.</span></h2>
      <ul class="stock-grid">${stock.map(s => { const st = status(s.mhd); return `<li><button class="stock-item${off.has(s.ean) ? ' off' : ''}" type="button" data-ean="${esc(s.ean)}" aria-pressed="${!off.has(s.ean)}">
        <span class="lot-img">${productImg(s.p) || ersatzBild(s.p.name)}</span>
        <span class="stock-info"><span class="lot-name">${s.qty > 1 ? s.qty + '× ' : ''}${esc(s.p.name)}</span>${s.mhd ? `<span class="badge ${st.cls}">${st.text}</span>` : ''}</span>
      </button></li>`; }).join('')}</ul>`;
    form.querySelector('[type=submit]').disabled = n === 0;
  };
  renderStock();
  stockEl.addEventListener('click', e => {
    const b = e.target.closest('[data-ean]'); if (!b) return;
    off.has(b.dataset.ean) ? off.delete(b.dataset.ean) : off.add(b.dataset.ean); renderStock();
  });
  let dishes = [];
  // Gekocht: verwendete Packungen bestätigen und ausbuchen. Fehlendes: auf die gemeinsame Einkaufsliste.
  outEl.addEventListener('click', async e => {
    const c = e.target.closest('[data-cooked]'), sh = e.target.closest('[data-shop]'), go = e.target.closest('[data-book]'), st = e.target.closest('[data-step]');
    if (c) {
      const gi = +c.dataset.cooked, g = dishes[gi], box = outEl.querySelector('#confirm-' + gi);
      if (!box.hidden) { box.hidden = true; return; }
      box.hidden = false;
      box.innerHTML = g.verbrauch.length ? `<p>Welche Packungen sind jetzt aufgebraucht? Angebrochenes bleibt im Vorrat.</p>
        <ul class="step-list">${g.verbrauch.map(v => `<li data-ean="${esc(v.ean)}" data-max="${v.stock}"><span>${esc(v.name)}</span>
          <span class="stepper"><button class="btn btn-quiet" type="button" data-step="-1" aria-label="Eine weniger">−</button><output>${v.n}</output><button class="btn btn-quiet" type="button" data-step="1" aria-label="Eine mehr">+</button></span>
          <span class="lot-meta">von ${v.stock}</span></li>`).join('')}</ul>
        <div class="actions"><button class="btn btn-primary" type="button" data-book="${gi}">Aus dem Vorrat ausbuchen</button></div>`
        : '<p>Für dieses Gericht wird keine ganze Packung aufgebraucht. Im Vorrat ändert sich nichts.</p>';
    } else if (st) {
      const li = st.closest('li'), out = li.querySelector('output');
      out.textContent = Math.max(0, Math.min(+li.dataset.max, +out.textContent + +st.dataset.step));
    } else if (go) {
      const box = outEl.querySelector('#confirm-' + go.dataset.book);
      const items = [...box.querySelectorAll('li[data-ean]')].map(li => ({ ean: li.dataset.ean, n: +li.querySelector('output').textContent })).filter(x => x.n > 0);
      go.disabled = true;
      try {
        const r = await api('/pantry/cooked', { method: 'POST', json: { items } });
        box.innerHTML = `<p>${r.taken ? `${r.taken} ${r.taken === 1 ? 'Packung' : 'Packungen'} ausgebucht. Guten Appetit!` : 'Nichts ausgebucht. Guten Appetit!'}</p>`;
      } catch (err) { toast(err.message, true); go.disabled = false; }
    } else if (sh) {
      const g = dishes[+sh.dataset.shop]; sh.disabled = true;
      try {
        await api('/shop', { method: 'POST', json: { items: g.fehlt.map(name => ({ name, spec: `für ${g.titel}`.slice(0, 80) })) } });
        sh.textContent = 'Steht auf der Einkaufsliste'; toast(`${g.fehlt.length} ${g.fehlt.length === 1 ? 'Sache' : 'Sachen'} auf der Einkaufsliste`);
      } catch (err) { toast(err.message, true); sh.disabled = false; }
    }
  });
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const f = new FormData(form);
    const prefs = { personen: +f.get('personen') || 3, schnell: f.has('schnell'), vegetarisch: f.has('vegetarisch') };
    localStorage.setItem('cook-prefs', JSON.stringify(prefs));
    const btn = form.querySelector('button'); btn.disabled = true; btn.textContent = 'Claude überlegt …';
    outEl.innerHTML = skeletonList(3);
    try {
      const eans = off.size ? stock.filter(s => !off.has(s.ean)).map(s => s.ean) : undefined;
      const r = await api('/pantry/kochen', { method: 'POST', json: { ...prefs, wunsch: f.get('wunsch') || '', eans } });
      dishes = r.gerichte;
      outEl.innerHTML = `<ul class="cook-list">${r.gerichte.map((g, gi) => `<li class="cook">
          <h2>${esc(g.titel)}</h2>
          <p class="lot-meta">${g.dauer ? `ca. ${g.dauer} Min.` : ''}${g.vegetarisch ? `${g.dauer ? ' · ' : ''}vegetarisch` : ''}</p>
          ${g.baldAblaufend.length ? `<p><span class="badge soon">Verbraucht bald Ablaufendes: ${g.baldAblaufend.map(esc).join(', ')}</span></p>` : ''}
          <div class="cook-cols"><div><h3>Aus dem Vorrat</h3><ul>${g.zutaten.map(z => `<li>${esc(z)}</li>`).join('')}</ul></div>
          <div><h3>Fehlt noch</h3>${g.fehlt.length ? `<ul>${g.fehlt.map(z => `<li>${esc(z)}</li>`).join('')}</ul>` : '<p class="lot-meta">Nichts, alles da.</p>'}</div></div>
          <details><summary>So geht’s</summary><ol>${g.schritte.map(s => `<li>${esc(s)}</li>`).join('')}</ol></details>
          <div class="actions cook-actions">
            <button class="btn btn-primary" type="button" data-cooked="${gi}">Gekocht!</button>
            ${g.fehlt.length ? `<button class="btn" type="button" data-shop="${gi}">Fehlendes auf die Einkaufsliste</button>` : ''}
          </div>
          <div class="cook-confirm" id="confirm-${gi}" hidden></div>
        </li>`).join('')}</ul>
        ${r.tipp ? `<p class="sub">${esc(r.tipp)}</p>` : ''}
        <p class="field-hint">Vorschläge einer KI. Bei abgelaufenen Lebensmitteln vorher anschauen und riechen.</p>`;
    } catch (err) {
      outEl.innerHTML = `<div class="state"><h2>Gerade keine Vorschläge</h2><p>${esc(err.message)}</p></div>`;
    } finally { btn.disabled = false; btn.textContent = 'Neue Vorschläge holen'; }
  });
}

// ---------- Monatsbilanz ----------
async function viewBalance() {
  document.title = 'Monatsbilanz';
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Monatsbilanz</h1>
      <p class="sub">Was aus dem Vorrat verbraucht und was weggeworfen wurde, gezählt in Packungen.</p></div></div>
    <div id="bal">${skeletonList(3)}</div>`;
  const months = await api('/pantry/bilanz');
  const el = app.querySelector('#bal');
  if (!months.some(m => m.used || m.wasted)) {
    el.innerHTML = `<div class="state"><h2>Noch keine Zahlen</h2><p>Sobald ihr Packungen entnehmt, kocht oder wegwerft, erscheint hier die Bilanz für jeden Monat.</p></div>`;
    return;
  }
  const name = k => new Date(k + '-01T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  el.innerHTML = `<ul class="bal-list">${months.map(m => {
    const total = m.used + m.wasted, share = total ? Math.round(m.wasted / total * 100) : 0;
    return `<li class="bal">
      <div class="bal-head"><h2>${name(m.month)}</h2><span class="lot-meta">${total ? `${share} % weggeworfen` : 'nichts erfasst'}</span></div>
      ${total ? `<div class="bal-bar" role="img" aria-label="${m.used} verbraucht, ${m.wasted} weggeworfen"><span class="bal-used" style="flex-grow:${m.used}"></span><span class="bal-wasted" style="flex-grow:${m.wasted}"></span></div>
      <p class="bal-nums"><span><b>${m.used}</b> verbraucht</span><span><b>${m.wasted}</b> weggeworfen</span></p>
      ${m.wastedItems.length ? `<p class="lot-meta">Weggeworfen: ${m.wastedItems.slice(0, 6).map(w => `${esc(w.name)}${w.qty > 1 ? ` (${w.qty}×)` : ''}`).join(', ')}</p>` : ''}` : ''}
    </li>`;
  }).join('')}</ul>`;
}

// ---------- Ausgaben (aus den gespeicherten Kassenbons) ----------
async function viewSpending() {
  document.title = 'Ausgaben';
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Ausgaben</h1>
      <p class="sub">Was auf den Kassenbons stand, die ihr übernommen habt. Das Foto vom Bon wird nicht gespeichert.</p></div>
      <div class="actions"><a class="btn btn-sm" href="#/vorrat/bon">Bon scannen</a></div></div>
    <div id="spend">${skeletonList(3)}</div>`;
  const months = await api('/pantry/ausgaben');
  const el = app.querySelector('#spend');
  if (!months.some(m => m.bons)) {
    el.innerHTML = `<div class="state"><h2>Noch keine Bons</h2><p>Fotografiert nach dem Einkauf den Kassenbon. Danach seht ihr hier, wie viel ihr pro Monat ausgebt und wo.</p><a class="btn btn-primary" href="#/vorrat/bon">Bon scannen</a></div>`;
    return;
  }
  const eur = n => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  const name = k => new Date(k + '-01T12:00:00').toLocaleDateString('de-DE', { month: 'long', year: 'numeric' });
  const max = Math.max(...months.map(m => m.summe), 1);
  el.innerHTML = `<ul class="bal-list">${months.map(m => `<li class="bal">
    <div class="bal-head"><h2>${name(m.month)}</h2><span class="lot-meta">${m.bons ? `${m.bons} ${m.bons === 1 ? 'Einkauf' : 'Einkäufe'}` : 'kein Bon'}</span></div>
    ${m.bons ? `<div class="bal-bar" role="img" aria-label="${eur(m.summe)}"><span class="bal-used" style="flex-grow:${m.summe}"></span><span style="flex-grow:${Math.max(0, max - m.summe)}"></span></div>
    <p class="bal-nums"><span><b>${eur(m.summe)}</b> ausgegeben</span><span>Ø ${eur(m.summe / m.bons)} pro Einkauf</span></p>
    ${m.laeden.length ? `<p class="lot-meta">Geschäfte: ${m.laeden.slice(0, 4).map(l => `${esc(l.name)} ${eur(l.summe)}`).join(' · ')}</p>` : ''}
    ${m.artikel.length ? `<p class="lot-meta">Teuerste Posten: ${m.artikel.map(a => `${esc(a.name)} ${eur(a.summe)}`).join(' · ')}</p>` : ''}` : ''}
  </li>`).join('')}</ul>`;
}
