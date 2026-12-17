// Vorrat: Kassenbon einlesen und Einkauf im Laden
// Teil des Vorrats (vorrat.js): wird danach geladen und nutzt dessen Hilfsfunktionen.

// ---------- Kassenbon einlesen: Foto -> KI liest die Artikel -> prüfen -> „Noch verräumen“ ----------
async function viewReceipt(query) {
  document.title = 'Kassenbon';
  const euro = n => n == null ? '' : n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' });
  let bon = null;                       // { laden, datum, summe, artikel: [{name, text, menge, preis, shopId, shopName, an}] }
  app.innerHTML = `<a class="back" href="#/vorrat">Vorrat</a>
    <div class="page-head"><div><h1 class="page-title">Kassenbon einlesen</h1>
      <p class="sub">Fotografiere den ganzen Bon, gerade und gut beleuchtet. Die Artikel landen danach in „Noch verräumen“, und was auf der Einkaufsliste stand, wird abgehakt.</p></div></div>
    <div id="bon-pick" class="bon-pick"><label class="btn btn-primary file-btn">Bon fotografieren<input type="file" accept="image/*" capture="environment" id="bon-file"></label>
      <label class="btn file-btn">Digitalen Bon wählen<input type="file" accept="application/pdf,image/*" id="bon-digital"></label>
      <p class="field-hint">Lange Bons in zwei Teilen fotografieren – das zweite Foto kommt dann einfach dazu. Digitale Bons (PDF oder Screenshot aus der Kassen-App) gehen auch. Der Bon wird nicht gespeichert.</p></div>
    <div id="bon-step" aria-live="polite"></div>`;
  const step = app.querySelector('#bon-step'), pick = app.querySelector('#bon-pick');

  async function read(file) {
    pick.hidden = true;
    step.insertAdjacentHTML('beforeend', `<div class="progress" role="status" id="bon-wait">Bon wird gelesen … das dauert meist 10 bis 30 Sekunden.</div>`);
    try {
      const pdf = file.type === 'application/pdf' || /.pdf$/i.test(file.name || '');
      if (pdf && file.size > 8 * 1024 * 1024) throw new Error('Das PDF ist zu groß (mehr als 8 MB).');
      const r = await api('/pantry/receipt', { blob: pdf ? file : await shrink(file, 2000) });
      if (!bon) bon = { laden: r.laden, datum: r.datum, summe: r.summe, artikel: [] };
      else { bon.laden = bon.laden || r.laden; bon.datum = bon.datum || r.datum; bon.summe = r.summe ?? bon.summe; }
      const vergeben = new Set(bon.artikel.map(a => a.shopId).filter(Boolean));
      r.artikel.forEach(a => { if (a.shopId && vergeben.has(a.shopId)) { a.shopId = null; a.shopName = null; } bon.artikel.push({ ...a, an: true }); });
      render();
    } catch (err) {
      step.querySelector('#bon-wait')?.remove(); pick.hidden = false;
      toast(err.message, true);
      if (bon) render();
    }
  }
  function render() {
    const n = bon.artikel.filter(a => a.an).length, liste = bon.artikel.filter(a => a.an && a.shopId).length;
    const kopf = [bon.laden, bon.datum ? fmtDate(bon.datum) : '', bon.summe != null ? euro(bon.summe) : ''].filter(Boolean).map(esc).join(' · ');
    step.innerHTML = `<form class="bon-form" id="bon-form" novalidate>
      ${kopf ? `<p class="bon-head">${kopf}</p>` : ''}
      <p class="field-hint">Haken weg bei allem, was nicht in den Vorrat soll. Namen und Mengen kannst du ändern.</p>
      <ul class="bon-list">${bon.artikel.map((a, i) => `<li class="bon-row${a.an ? '' : ' off'}">
        <input type="checkbox" data-i="${i}" data-f="an" aria-label="${esc(a.name)} übernehmen"${a.an ? ' checked' : ''}>
        <span class="bon-main"><input type="text" data-i="${i}" data-f="name" value="${esc(a.name)}" maxlength="80" aria-label="Name">
          <span class="bon-meta">${a.shopName ? `<span class="bon-tag">auf der Liste</span>${a.text ? ' · ' : ''}` : ''}${a.text ? esc(a.text) : ''}</span></span>
        <input type="number" data-i="${i}" data-f="menge" value="${a.menge}" min="1" max="99" inputmode="numeric" aria-label="Menge" class="bon-qty">
        <span class="bon-price">${euro(a.preis)}</span></li>`).join('')}</ul>
      <div class="actions"><button class="btn btn-primary" type="submit"${n ? '' : ' disabled'}>${n} ${n === 1 ? 'Artikel' : 'Artikel'} übernehmen</button>
        <label class="btn file-btn">Weiteres Foto oder PDF<input type="file" accept="application/pdf,image/*" id="bon-more"></label></div>
      ${liste ? `<p class="field-hint">${liste} davon ${liste === 1 ? 'steht' : 'stehen'} auf der Einkaufsliste und ${liste === 1 ? 'wird' : 'werden'} abgehakt.</p>` : ''}
    </form>`;
  }
  // Geteilt aus einer anderen App (Android „Teilen“): die Datei liegt kurz im Zwischenspeicher des Service Workers
  if (new URLSearchParams(query || '').get('geteilt')) {
    history.replaceState(null, '', '#/vorrat/bon');
    (async () => {
      try {
        const c = await caches.open('inventar-share'), r = await c.match('bon');
        if (!r) throw new Error('Es ist kein Bon angekommen. Wähle ihn bitte unten aus.');
        await c.delete('bon');
        if (Date.now() - Number(r.headers.get('X-Zeit') || 0) > 30 * 60 * 1000) throw new Error('Der geteilte Bon ist zu alt. Wähle ihn bitte unten aus.');
        read(new File([await r.blob()], decodeURIComponent(r.headers.get('X-Name') || 'bon'), { type: r.headers.get('Content-Type') || '' }));
      } catch (err) { toast(err.message, true); }
    })();
  }
  for (const id of ['#bon-file', '#bon-digital']) app.querySelector(id).addEventListener('change', e => { const f = e.target.files[0]; e.target.value = ''; if (f) read(f); });
  step.addEventListener('change', e => {
    if (e.target.id === 'bon-more') { const f = e.target.files[0]; e.target.value = ''; if (f) read(f); return; }
    const i = e.target.dataset.i; if (i == null) return;
    const a = bon.artikel[+i], f = e.target.dataset.f;
    if (f === 'an') { a.an = e.target.checked; render(); }
    else if (f === 'menge') a.menge = Math.max(1, Math.min(99, parseInt(e.target.value, 10) || 1));
    else if (f === 'name') a.name = e.target.value.trim() || a.name;
  });
  step.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]'); btn.disabled = true;
    const artikel = bon.artikel.filter(a => a.an && a.name).map(({ name, menge, preis, shopId }) => ({ name, menge, preis, shopId }));
    try {
      const r = await api('/pantry/receipt/apply', { method: 'POST', json: { laden: bon.laden, datum: bon.datum, summe: bon.summe, artikel } });
      toast(`${r.abgehakt + r.neu} Artikel in „Noch verräumen“${r.abgehakt ? `, ${r.abgehakt} auf der Einkaufsliste abgehakt` : ''}`);
      location.hash = '#/vorrat';
    } catch (err) { btn.disabled = false; toast(err.message, true); }
  });
}

// ---------- Im Laden: beim Einlegen in den Korb scannen ----------
// Jede Packung wandert sofort nach „Noch verräumen“ (und wird auf der Einkaufsliste abgehakt, falls sie dort stand).
// Auch Sachen, die nicht auf der Liste stehen, und Sachen ohne Strichcode (Namen eintippen). Zuhause fehlt nur noch der Ort.
async function viewCart() {
  document.title = 'Im Laden';
  const korb = [];                                    // { id, name, qty, liste, ean }
  app.innerHTML = `<a class="back" href="#/einkauf">Einkauf</a>
    <div class="page-head"><div><h1 class="page-title">Im Laden scannen</h1>
      <p class="sub">Scanne jede Packung, wenn du sie in den Korb legst. Zuhause wählst du nur noch den Ort.</p></div></div>
    <div class="scan-area" id="scan-area">
      <div class="scan-view"><video id="cam" playsinline muted></video><span class="scan-frame" aria-hidden="true"></span>
        <p class="scan-msg" id="scan-msg">Kamera wird gestartet …</p></div>
      <form class="scan-manual" id="manual" novalidate>
        <label class="field"><span>Ohne Strichcode? Name oder Nummer eintippen</span>
          <span class="inline"><input type="text" name="code" autocomplete="off" maxlength="80" enterkeyhint="done" placeholder="z. B. Bananen"><button class="btn" type="submit">Hinzufügen</button></span></label>
      </form>
    </div>
    <div id="cart-new"></div>
    <section class="cart" id="cart" hidden></section>`;
  const video = app.querySelector('#cam'), msg = app.querySelector('#scan-msg'), cartEl = app.querySelector('#cart'), neuEl = app.querySelector('#cart-new');
  let busy = false;
  // Die anderen sehen auf der Einkaufsliste, dass jemand im Laden ist (endet beim Verlassen der Seite, spätestens nach 3 Stunden)
  const imLaden = an => api('/shop/laden', { method: 'POST', json: { aktiv: an } }).catch(() => {});
  imLaden(true);
  window.addEventListener('hashchange', () => imLaden(false), { once: true });
  const render = () => {
    cartEl.hidden = !korb.length;
    const n = korb.reduce((s, x) => s + x.qty, 0);
    cartEl.innerHTML = korb.length ? `<div class="inbox-head"><h2 class="section-title">Im Korb <span class="count">${n}</span></h2></div>
      <ul class="lot-list">${korb.map(x => `<li class="lot inbox-row">
        <span class="lot-img">${x.img || ersatzBild(x.name)}</span>
        <span class="lot-info"><span class="lot-name">${esc(x.name)}</span>
          <span class="lot-meta">${x.liste ? 'von der Einkaufsliste abgehakt' : 'nicht auf der Liste'}</span></span>
        <span class="cart-acts"><span class="qty-step" role="group" aria-label="Anzahl ${esc(x.name)}">
          <button class="btn btn-quiet btn-sm" type="button" data-minus="${esc(x.id)}" aria-label="eins weniger" ${x.qty <= 1 ? 'disabled' : ''}>−</button>
          <input type="number" inputmode="numeric" min="1" max="99" value="${x.qty}" data-qty="${esc(x.id)}" aria-label="Anzahl">
          <button class="btn btn-quiet btn-sm" type="button" data-plus="${esc(x.id)}" aria-label="eins mehr" ${x.qty >= 99 ? 'disabled' : ''}>+</button></span>
        <button class="btn btn-quiet btn-sm" type="button" data-weg="${esc(x.id)}" aria-label="${esc(x.name)} wieder aus dem Korb nehmen">Entfernen</button></span>
      </li>`).join('')}</ul>
      <div class="actions"><a class="btn btn-primary" href="#/vorrat">Fertig, zuhause einlagern</a></div>` : '';
  };
  // Anzahl setzen (Tippen ins Feld oder − / +)
  const setQty = async (x, n) => {
    n = Math.max(1, Math.min(99, Math.round(Number(n)) || 1)); if (n === x.qty) { render(); return; }
    const alt = x.qty; x.qty = n; render();
    try { await api('/pantry/cart/' + encodeURIComponent(x.id), { method: 'PUT', json: { qty: n } }); }
    catch (err) { x.qty = alt; render(); toast(err.message, true); }
  };
  cartEl.addEventListener('change', e => {
    const f = e.target.closest('[data-qty]'); if (!f) return;
    const x = korb.find(k => k.id === f.dataset.qty); if (x) setQty(x, f.value);
  });
  cartEl.addEventListener('click', async e => {
    const pm = e.target.closest('[data-plus],[data-minus]');
    if (pm) { const x = korb.find(k => k.id === (pm.dataset.plus || pm.dataset.minus)); if (x) setQty(x, x.qty + (pm.dataset.plus ? 1 : -1)); return; }
    const b = e.target.closest('[data-weg]'); if (!b) return;
    const x = korb.find(k => k.id === b.dataset.weg); if (!x) return;
    b.disabled = true;
    try {
      // ganz entfernen: so oft zurücknehmen, bis nichts mehr übrig ist (stand es auf der Liste, kommt es dorthin zurück)
      for (let i = x.qty; i > 0; i--) await api('/pantry/cart/' + encodeURIComponent(x.id), { method: 'DELETE' });
      korb.splice(korb.indexOf(x), 1);
      render();
    } catch (err) { toast(err.message, true); b.disabled = false; }
  });
  async function einlegen(body, img) {
    const r = await api('/pantry/cart', { method: 'POST', json: body });
    const e = r.entry, have = korb.find(k => k.id === e.id);
    if (have) { have.qty = e.qty; korb.splice(korb.indexOf(have), 1); korb.unshift(have); }
    else korb.unshift({ id: e.id, name: e.name, qty: e.qty, liste: r.liste, img: img || catalogImg(e.name) });
    render(); toast(`${e.name} im Korb${r.liste ? ' · von der Liste abgehakt' : ''}`);
  }
  // unbekannte Packung: Name abfragen und einmal anlegen, danach erkennt die App den Code wieder
  function frageName(ean) {
    return new Promise(resolve => {
      neuEl.innerHTML = `<form class="store-form" id="neu" novalidate><p class="sub">Diese Packung kennt die App noch nicht. Wie heißt sie?</p>
        <label class="field"><span>Name</span><input type="text" name="name" maxlength="200" required placeholder="z. B. Spaghetti"></label>
        <p class="field-hint" id="neu-err" role="alert" hidden></p>
        <div class="actions"><button class="btn btn-primary" type="submit">In den Korb</button><button class="btn btn-quiet" type="button" id="neu-no">Überspringen</button></div></form>`;
      const f = neuEl.querySelector('#neu'); f.elements.name.focus();
      f.addEventListener('submit', async ev => {
        ev.preventDefault(); const name = f.elements.name.value.trim();
        if (!name) { const er = f.querySelector('#neu-err'); er.hidden = false; er.textContent = 'Bitte einen Namen eintragen.'; return; }
        try { await api('/pantry/products', { method: 'POST', json: { ean, name, brand: '', quantity: '', imageUrl: '' } }); neuEl.innerHTML = ''; resolve(true); }
        catch (err) { toast(err.message, true); }
      });
      f.querySelector('#neu-no').addEventListener('click', () => { neuEl.innerHTML = ''; resolve(false); });
    });
  }
  const handle = async raw => {
    if (busy) return;
    const code = readCode(raw);
    if (!code.ean) return;
    busy = true;
    try {
      let img = '';
      if (/^\d{8,14}$/.test(code.ean)) {
        let p = await api('/pantry/products/' + encodeURIComponent(code.ean));
        if (!p) {
          const found = await Store.lookupProduct(code.ean);
          if (found?.name) p = await api('/pantry/products', { method: 'POST', json: { ean: code.ean, name: found.name, brand: found.brand || '', quantity: found.quantity || '', imageUrl: found.imageUrl || '' } });
          else if (!(await frageName(code.ean))) { busy = false; return; }
        }
        if (p) img = productImg(p);
        await einlegen({ ean: code.ean }, img);
      } else await einlegen({ name: String(raw).trim().slice(0, 80) });
    } catch (err) { toast(err.message, true); }
    setTimeout(() => { busy = false; }, 1200);         // kurze Pause, damit dieselbe Packung nicht doppelt zählt
  };
  Scanner.start(video, handle).then(() => { msg.textContent = 'Strichcode ins Bild halten'; })
    .catch(err => { msg.textContent = err.message; app.querySelector('.scan-view').classList.add('off'); });
  app.querySelector('#manual').addEventListener('submit', e => {
    e.preventDefault(); const f = e.target.elements.code, v = f.value.trim(); if (!v) return;
    f.value = ''; busy = false;
    if (/^\d{8,14}$/.test(v)) handle(v);
    else { busy = true; einlegen({ name: v }).catch(err => toast(err.message, true)).finally(() => { busy = false; }); }
  });
}
