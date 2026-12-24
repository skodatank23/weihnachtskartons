'use strict';
// Inventar – Oberfläche. Routen: #/  #/karton/neu  #/karton/ID  #/karton/ID/bearbeiten  #/ding/ID  #/suche?q=

const app = document.getElementById('app');
const qInput = document.getElementById('q');
const toastEl = document.getElementById('toast');

// ---------- helpers ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Bilder werden als <img data-photo="name" data-size="thumb|full"> geschrieben und danach aus dem Handyspeicher gefüllt.
const photoAttr = (name, size = 'thumb') => `data-photo="${esc(name)}" data-size="${size}"`;
async function hydratePhotos(root) {
  for (const img of root.querySelectorAll('img[data-photo]:not([src])')) {
    Store.photoURL(img.dataset.photo, img.dataset.size).then(u => { if (u) img.src = u; });
  }
}
new MutationObserver(() => hydratePhotos(app)).observe(app, { childList: true, subtree: true });

async function api(path, opts = {}) {
  try { return await Store.api(path, opts); }
  catch (err) { if (err.auth) { location.hash = '#/anmelden'; } throw err; }
}
// Namen aus Anmelde-Links sind klein gespeichert ("frank"): für die Anzeige groß schreiben
const displayName = s => /@/.test(s || '') ? s : String(s || '').replace(/(^|[\s-])(\p{L})/gu,(m, a, b) => a + b.toUpperCase());
const fmtMB = b => b == null ? 'unbekannt' : (b / 1048576 >= 1000 ? (b / 1073741824).toFixed(1).replace('.', ',') + ' GB' : Math.max(0.1, b / 1048576).toFixed(1).replace('.', ',') + ' MB');

let toastTimer;
// Meldung unten. Mit undo (Funktion) erscheint ein „Rückgängig“-Knopf und die Meldung bleibt 7 Sekunden stehen.
function toast(msg, isError = false, undo = null) {
  toastEl.textContent = msg;
  toastEl.className = 'toast' + (isError ? ' error' : '') + (undo ? ' has-action' : '');
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'toast-action'; b.textContent = 'Rückgängig';
    b.addEventListener('click', async () => {
      b.disabled = true; clearTimeout(toastTimer); toastEl.hidden = true;
      try { await undo(); toast('Rückgängig gemacht'); } catch (err) { toast(err.message, true); }
    }, { once: true });
    toastEl.append(' ', b);
  }
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, isError ? 5000 : undo ? 7000 : 2500);
}

function errorState(err, retry = true) {
  return `<div class="state error" role="alert"><h2>Das hat nicht geklappt</h2><p>${esc(err.message)}</p>
    ${retry ? '<button class="btn" type="button" data-action="reload">Nochmal versuchen</button>' : ''}</div>`;
}
const skeletonList = n => `<div aria-busy="true" aria-label="Lädt">${'<div class="skeleton skeleton-row"></div>'.repeat(n)}</div>`;

// Fotos auf dem Handy verkleinern (max. 1600 px, JPEG), damit das Hochladen schnell geht.
async function shrink(file, max = 1600) {
  let src;
  try { src = await createImageBitmap(file, { imageOrientation: 'from-image' }); }
  catch {
    src = await new Promise((resolve, reject) => {
      const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error(`${file.name} ist kein lesbares Bild.`));
      img.src = URL.createObjectURL(file);
    });
  }
  const w = src.width, h = src.height, scale = Math.min(1, max / Math.max(w, h));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
  canvas.getContext('2d').drawImage(src, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) => canvas.toBlob(b => b ? resolve(b) : reject(new Error('Bild konnte nicht umgewandelt werden.')), 'image/jpeg', 0.85));
}

function itemCard(it, showBox = false) {
  const photo = it.photos[0];
  return `<li><a class="item-card" href="#/ding/${it.id}">
    <div class="photo">${photo ? `<img ${photoAttr(photo)} alt="">` : '<span class="none">Kein Foto</span>'}
      ${it.photos.length > 1 ? `<span class="count">${it.photos.length} Fotos</span>` : ''}</div>
    <span class="name${it.name ? '' : ' missing'}">${it.name ? esc(it.name) : 'Noch ohne Namen'}${it.qty > 1 ? ` (${it.qty}×)` : ''}</span>
    ${showBox && it.box ? `<span class="where">Karton ${esc(it.box.number)}${it.box.title ? `, ${esc(it.box.title)}` : ''}</span>` : ''}
  </a></li>`;
}

// ---------- screens ----------
async function viewHome() {
  document.title = 'Inventar';
  app.innerHTML = `<div class="page-head"><div><h1 class="page-title">Alle Kartons</h1><p class="sub" id="count">&nbsp;</p></div>
    <a class="btn btn-primary" href="#/karton/neu">Neuer Karton</a></div>${skeletonList(4)}`;
  const boxes = await api('/boxes');
  const items = boxes.reduce((s, b) => s + b.itemCount, 0);
  app.querySelector('[aria-busy]').outerHTML = boxes.length ? `<ul class="box-list">${boxes.map(b => `
    <li class="box-row"><a class="box-link" href="#/karton/${b.id}">
      <span class="box-no" aria-label="Karton ${esc(b.number)}">${esc(b.number)}</span>
      <span class="info"><span class="title">${b.title ? esc(b.title) : `Karton ${esc(b.number)}`}</span>
        <span class="preview">${b.itemCount ? `${b.itemCount} ${b.itemCount === 1 ? 'Gegenstand' : 'Gegenstände'}${b.preview.length ? `: ${esc(b.preview.join(', '))}` : ''}` : 'Noch leer'}</span>
        ${b.location ? `<span class="preview">Steht: ${esc(b.location)}</span>` : ''}</span>
      <span class="thumb">${b.cover ? `<img ${photoAttr(b.cover)} alt="">` : ''}</span>
    </a></li>`).join('')}</ul>`
    : `<div class="state"><h2>Noch kein Karton eingetragen</h2><p>Leg deinen ersten Karton mit seiner Nummer an. Danach fotografierst du, was drin ist, oder wählst die Fotos aus der Galerie.</p>
       <a class="btn btn-primary" href="#/karton/neu">Ersten Karton anlegen</a></div>`;
  app.querySelector('#count').textContent = boxes.length ? `${boxes.length} ${boxes.length === 1 ? 'Karton' : 'Kartons'}, ${items} ${items === 1 ? 'Gegenstand' : 'Gegenstände'}` : '';
  const local = localStorage.getItem('kartons-migrated') ? null : await Store.localData().catch(() => null);
  if (local) {
    app.insertAdjacentHTML('afterbegin', `<div class="backup-note due" style="margin: 0 0 var(--space-lg)">
      <p>Auf diesem Handy liegen noch ${local.boxes.length} ${local.boxes.length === 1 ? 'Karton' : 'Kartons'} mit ${local.photoCount} ${local.photoCount === 1 ? 'Foto' : 'Fotos'} aus der ersten Fassung. Übertrag sie, damit die ganze Familie sie sieht.</p>
      <a class="btn btn-primary" href="#/einstellungen">Jetzt übertragen</a></div>`);
  }
  app.insertAdjacentHTML('beforeend', `<div class="backup-note">
    <p>Angemeldet als ${esc(displayName(Store.email()))}</p>
    <a class="btn btn-quiet" href="#/einstellungen">Einstellungen</a></div>`);
}

async function viewLogin() {
  document.title = 'Anmelden';
  if (!Store.configured) {
    app.innerHTML = `<div class="state error"><h2>Noch nicht eingerichtet</h2><p>In der Datei config.js fehlen die Adresse und der Schlüssel der Datenbank.</p></div>`;
    return;
  }
  app.innerHTML = `<div class="page-head"><div><h1 class="page-title">Anmelden</h1>
      <p class="sub">Nur für unsere Familie. Am einfachsten mit deinem persönlichen Anmelde-Link, dann brauchst du kein Passwort.</p></div></div>
    <form class="form" id="login" novalidate>
      <label class="field"><span>E-Mail-Adresse</span><input type="email" name="email" autocomplete="username" required inputmode="email"></label>
      <label class="field"><span>Passwort</span><input type="password" name="password" autocomplete="current-password" required></label>
      <p class="field-hint" id="login-error" role="alert" hidden></p>
      <div class="actions"><button class="btn btn-primary" type="submit">Anmelden</button></div>
    </form>`;
  const form = app.querySelector('#login');
  form.elements.email.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const err = form.querySelector('#login-error'), btn = form.querySelector('[type=submit]');
    const { email, password } = Object.fromEntries(new FormData(form));
    if (!email.trim() || !password) { err.hidden = false; err.textContent = 'Bitte E-Mail-Adresse und Passwort eingeben.'; return; }
    btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try {
      await Store.signIn(email, password); toast('Angemeldet');
      if (location.hash === '#/' || location.hash === '') { history.replaceState(null, '', '#/'); route(); } else location.hash = '#/';
    }
    catch (ex) { err.hidden = false; err.textContent = ex.message; btn.disabled = false; btn.removeAttribute('aria-busy'); }
  });
}

// ---------- Was wir essen: pro Person „isst nicht“ / „mag gern“ (für die Kochvorschläge in App und Alexa) ----------
const ICON_X = '<svg class="chip-x" viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" fill="none"/></svg>';
async function setupFoodPrefs(el) {
  let people;
  try { people = await Store.api('/food-prefs'); }
  catch (err) { el.innerHTML = `<p class="sub">Konnte nicht geladen werden: ${esc(err.message)}</p>`; return; }
  const me = Store.email();
  people.sort((a, b) => (b.email === me) - (a.email === me) || a.name.localeCompare(b.name, 'de'));
  const row = (p, list, label) => `<div class="food-row"><span class="food-label">${label}</span>
    ${p[list].length ? `<ul class="chips">${p[list].map(v => `<li><button class="chip chip-remove" type="button" data-list="${list}" data-v="${esc(v)}" aria-label="${esc(v)} entfernen">${esc(v)}${ICON_X}</button></li>`).join('')}</ul>`
      : '<span class="field-hint">Noch nichts eingetragen</span>'}</div>`;
  const render = () => {
    el.innerHTML = people.map(p => `<section class="food-person" data-email="${esc(p.email)}">
      <h3 class="food-name">${esc(p.name)}${p.email === me ? ' <span class="sub">(du)</span>' : ''}</h3>
      ${row(p, 'magNicht', 'Isst nicht')}${row(p, 'mag', 'Mag gern')}
      <form class="food-add"><input type="text" maxlength="60" placeholder="z. B. Spinat" aria-label="Lebensmittel für ${esc(p.name)}" autocomplete="off">
        <button class="btn" type="submit" value="magNicht">Isst nicht</button><button class="btn" type="submit" value="mag">Mag gern</button></form>
    </section>`).join('');
  };
  const save = async (p, next) => {
    const before = { mag: p.mag, magNicht: p.magNicht };
    Object.assign(p, next); render();                                   // sofort anzeigen, bei Fehler zurück
    try { Object.assign(p, await Store.api('/food-prefs/' + encodeURIComponent(p.email), { method: 'PUT', json: { mag: p.mag, magNicht: p.magNicht } })); render(); }
    catch (err) { Object.assign(p, before); render(); toast(err.message, true); }
  };
  render();
  el.addEventListener('click', e => {
    const b = e.target.closest('.chip-remove'); if (!b) return;
    const p = people.find(x => x.email === b.closest('.food-person').dataset.email);
    const list = b.dataset.list, v = b.dataset.v;
    save(p, { [list]: p[list].filter(x => x !== v) });
    toast(`${v} entfernt`, false, () => save(p, { [list]: [...p[list], v] }));
  });
  el.addEventListener('submit', e => {
    e.preventDefault();
    const form = e.target, input = form.querySelector('input'), list = e.submitter?.value || 'magNicht';
    const items = input.value.split(/,|\bund\b/).map(s => s.trim()).filter(Boolean); if (!items.length) { input.focus(); return; }
    const p = people.find(x => x.email === form.closest('.food-person').dataset.email);
    const other = list === 'mag' ? 'magNicht' : 'mag', low = s => s.toLowerCase();
    const add = items.map(s => s.charAt(0).toUpperCase() + s.slice(1)).filter(s => !p[list].some(x => low(x) === low(s)));
    save(p, { [list]: [...p[list], ...add], [other]: p[other].filter(x => !items.some(s => low(s) === low(x))) });
    const name = p.email; requestAnimationFrame(() => el.querySelector(`.food-person[data-email="${CSS.escape(name)}"] input`)?.focus());
  });
}

// ---------- Alexa erkennt: welche Person mit einer Stimme verknüpft ist, Lösen ----------
async function setupVoices(el) {
  let list;
  try { list = await Store.api('/alexa-voices'); }
  catch (err) { el.innerHTML = `<li class="sub">Konnte nicht geladen werden: ${esc(err.message)}</li>`; return; }
  const render = () => {
    el.innerHTML = list.map(v => `<li class="voice-row"><span class="voice-name">${esc(v.name)}</span>
      <span class="voice-state">${v.seit ? `Verknüpft seit ${esc(new Date(v.seit).toLocaleDateString('de-DE'))}` : 'Noch nicht verknüpft'}</span>
      ${v.seit ? `<button class="btn btn-quiet" type="button" data-email="${esc(v.email)}">Lösen</button>` : '<span></span>'}</li>`).join('');
  };
  render();
  el.addEventListener('click', async e => {
    const b = e.target.closest('button[data-email]'); if (!b) return;
    const v = list.find(x => x.email === b.dataset.email);
    if (!confirm(`Die Stimme von ${v.name} lösen? Danach muss ${v.name} am Echo einmal „Alexa, sag Inventar, ich bin ${v.name}“ sagen.`)) return;
    b.disabled = true;
    try { await Store.api('/alexa-voices/' + encodeURIComponent(v.email), { method: 'DELETE' }); v.seit = null; render(); toast(`Stimme von ${v.name} gelöst`); }
    catch (err) { b.disabled = false; toast(err.message, true); }
  });
}

// ---------- Nicht im Katalog (gesagt oder getippt): Wörter dem richtigen Katalogartikel zuordnen ----------
async function setupUnbekannt(box) {
  let list;
  try { list = await Store.api('/alexa-unbekannt'); } catch { return; }
  const ul = box.querySelector('ul');
  const render = () => {
    box.hidden = !list.length;
    ul.innerHTML = list.map(x => `<li class="unbekannt-row" data-key="${esc(x.key)}">
      <div><span class="voice-name">${esc(x.name)}</span> <span class="voice-state">${x.via === 'app' ? 'getippt' : 'gesagt'}, ${x.anzahl > 1 ? x.anzahl + ' mal, ' : ''}zuletzt ${esc(new Date(x.zuletzt).toLocaleDateString('de-DE'))}</span></div>
      <div class="unbekannt-acts"><input type="text" list="katalog-namen" placeholder="Artikel wählen …" aria-label="Artikel für ${esc(x.name)}" autocomplete="off">
        <button class="btn" type="button" data-zuordnen>Zuordnen</button><button class="btn btn-quiet" type="button" data-weg>Lassen</button></div></li>`).join('');
  };
  if (!document.getElementById('katalog-namen')) {
    const dl = document.createElement('datalist'); dl.id = 'katalog-namen';
    dl.innerHTML = SHOP_ITEMS.map(i => `<option value="${esc(i.name)}">`).join(''); document.body.append(dl);
  }
  render();
  ul.addEventListener('click', async e => {
    const b = e.target.closest('button'); const row = b && b.closest('.unbekannt-row'); if (!row) return;
    const key = row.dataset.key, x = list.find(v => v.key === key);
    try {
      if (b.hasAttribute('data-weg')) { await Store.api('/alexa-unbekannt/' + encodeURIComponent(key), { method: 'DELETE' }); toast('Okay, bleibt so'); }
      else {
        const wahl = row.querySelector('input').value.trim(); if (!wahl) return toast('Erst einen Artikel wählen.', true);
        const r = await Store.api('/alexa-unbekannt/zuordnen', { method: 'POST', json: { key, artikel: wahl } });
        toast(`${x.name} heißt jetzt ${r.artikel}`);
      }
      list = list.filter(v => v.key !== key); render();
    } catch (err) { toast(err.message, true); }
  });
}

// ---------- Benachrichtigungen (MHD-Erinnerung, Einkaufsliste) ----------
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
// Benachrichtigungen auf diesem Handy einschalten (fragt einmal um Erlaubnis)
async function enablePush() {
  if (await Notification.requestPermission() !== 'granted') throw new Error('Ohne Erlaubnis kann die App keine Benachrichtigungen schicken.');
  const reg = await navigator.serviceWorker.ready;
  const { key } = await api('/push/key');
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) });
  await api('/push/subscribe', { method: 'POST', json: { subscription: sub.toJSON() } });
  return sub;
}
const b64ToBytes = s => { const p = '='.repeat((4 - s.length % 4) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };
async function setupPush() {
  const stateEl = app.querySelector('#push-state'), box = app.querySelector('#push-actions');
  if (!stateEl) return;
  if (!pushSupported()) {
    stateEl.textContent = 'Dieser Browser kann keine Benachrichtigungen empfangen. Öffne die App in Chrome und installiere sie auf dem Startbildschirm.';
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  const render = async () => {
    const sub = await reg.pushManager.getSubscription();
    if (Notification.permission === 'denied') {
      stateEl.textContent = 'Benachrichtigungen sind für diese App im Browser blockiert. In Chrome: Schloss-Symbol neben der Adresse, dann Berechtigungen, dann Benachrichtigungen erlauben.';
      box.innerHTML = ''; return;
    }
    stateEl.textContent = sub ? 'Auf diesem Handy eingeschaltet.' : 'Auf diesem Handy ausgeschaltet.';
    let prefs = { shop: true, mhd: true };
    if (sub) prefs = await api('/push/prefs', { method: 'POST', json: { endpoint: sub.endpoint } }).catch(() => prefs);
    box.innerHTML = sub
      ? `<div class="push-prefs">
          <label class="check"><input type="checkbox" data-pref="shop"${prefs.shop !== false ? ' checked' : ''}> Neues auf der Einkaufsliste</label>
          <label class="check"><input type="checkbox" data-pref="mhd"${prefs.mhd !== false ? ' checked' : ''}> Erinnerung ans Mindesthaltbarkeitsdatum</label>
        </div>
        <button class="btn" type="button" data-push="test">Test-Benachrichtigung</button><button class="btn btn-quiet" type="button" data-push="off">Ausschalten</button>`
      : '<button class="btn btn-primary" type="button" data-push="on">Einschalten</button>';
  };
  box.addEventListener('change', async e => {
    const c = e.target.closest('[data-pref]'); if (!c) return;
    const sub = await reg.pushManager.getSubscription(); if (!sub) return;
    try { await api('/push/prefs', { method: 'POST', json: { endpoint: sub.endpoint, [c.dataset.pref]: c.checked } }); toast('Gespeichert'); }
    catch (err) { toast(err.message, true); c.checked = !c.checked; }
  });
  box.addEventListener('click', async e => {
    const b = e.target.closest('[data-push]'); if (!b) return;
    b.disabled = true; b.setAttribute('aria-busy', 'true');
    try {
      if (b.dataset.push === 'on') {
        await enablePush();
        toast('Benachrichtigungen eingeschaltet');
      } else if (b.dataset.push === 'off') {
        const sub = await reg.pushManager.getSubscription();
        if (sub) { await api('/push/unsubscribe', { method: 'POST', json: { endpoint: sub.endpoint } }).catch(() => {}); await sub.unsubscribe(); }
        toast('Benachrichtigungen ausgeschaltet');
      } else if (b.dataset.push === 'test') {
        const sub = await reg.pushManager.getSubscription();
        const r = await api('/push/test', { method: 'POST', json: { endpoint: sub.endpoint } });
        toast(r.ok ? 'Test gesendet, kommt gleich an' : 'Test konnte nicht zugestellt werden', !r.ok);
      }
    } catch (err) { toast(err.message, true); }
    render();
  });
  render();
}

async function viewSettings() {
  document.title = 'Einstellungen';
  app.innerHTML = skeletonList(2);
  const local = localStorage.getItem('kartons-migrated') ? null : await Store.localData().catch(() => null);
  const last = localStorage.getItem('lastBackup');
  app.innerHTML = `<a class="back" href="#/">Alle Kartons</a>
    <div class="page-head"><div><h1 class="page-title">Einstellungen</h1><p class="sub">Angemeldet als ${esc(displayName(Store.email()))}</p></div>
      <button class="btn" type="button" id="logout">Abmelden</button></div>
    <div class="form">
      <h2 class="section-title" style="margin-top: 0">Darstellung</h2>
      <fieldset class="segmented" id="theme-choice"><legend class="visually-hidden">Hell oder dunkel</legend>
        ${[['auto', 'Automatisch'], ['light', 'Hell'], ['dark', 'Dunkel']].map(([v, l]) =>
          `<label><input type="radio" name="theme" value="${v}"${(localStorage.getItem('theme') || 'auto') === v ? ' checked' : ''}><span>${l}</span></label>`).join('')}
      </fieldset>
      <p class="field-hint">Automatisch folgt der Einstellung des Handys.</p>
      ${local ? `<h2 class="section-title">Daten von diesem Handy übertragen</h2>
        <p>Auf diesem Handy liegen noch <strong>${local.boxes.length} Kartons, ${local.items.length} Gegenstände und ${local.photoCount} Fotos</strong> aus der ersten Fassung der App. Beim Übertragen kommen sie in die gemeinsame Datenbank. Gibt es eine Kartonnummer dort schon, landen die Sachen in diesem Karton.</p>
        <div class="actions"><button class="btn btn-primary" type="button" id="migrate">Jetzt übertragen</button></div>
        <div id="migrate-progress"></div>` : ''}
      <h2 class="section-title">Benachrichtigungen</h2>
      <p>Das Handy meldet sich, wenn jemand anderes aus der Familie etwas auf die Einkaufsliste setzt, und morgens um 9 Uhr, wenn im Vorrat etwas heute, morgen oder in 3 Tagen abläuft. Was davon kommt, legt jeder auf seinem Handy selbst fest.</p>
      <p class="sub" id="push-state">Wird geprüft …</p>
      <div class="actions" id="push-actions"></div>
      <h2 class="section-title">Was wir essen</h2>
      <p>Die Kochvorschläge in der App und bei Alexa lassen weg, was jemand nicht isst, und planen Lieblingssachen gern ein. Bei Alexa geht auch: „Alexa, sag Inventar, ich esse keinen Fisch.“</p>
      <div id="food-prefs" class="food-prefs" aria-live="polite"><p class="sub">Wird geladen …</p></div>
      <h2 class="section-title">Alexa erkennt</h2>
      <p>Wer sich am Echo mit „Alexa, sag Inventar, ich bin …“ gemeldet hat, wird an der Stimme erkannt. Eine Stimme gehört fest zu einer Person; umstellen lässt sich das nur hier.</p>
      <ul id="alexa-voices" class="voice-list" aria-live="polite"><li class="sub">Wird geladen …</li></ul>
      <div id="alexa-unbekannt" hidden>
        <h2 class="section-title">Nicht im Katalog</h2>
        <p>Das wurde bei Alexa gesagt oder in der App getippt, aber im Katalog gibt es nichts dazu. Ordne es dem richtigen Artikel zu, dann klappt es beim nächsten Mal. Oder lass es, wie es ist.</p>
        <ul class="voice-list unbekannt-list" aria-live="polite"></ul>
      </div>
      <h2 class="section-title">Sicherungsdatei</h2>
      <p>Alles liegt online in eurer Familien-Datenbank. Zur Sicherheit kannst du trotzdem ab und zu eine Datei mit allen Kartons und Fotos speichern, z. B. auf dem PC.</p>
      <p class="sub">${last ? `Letzte Sicherung auf diesem Gerät: ${new Date(last).toLocaleString('de-DE')}` : 'Auf diesem Gerät noch keine Sicherung gemacht.'}</p>
      <div class="actions"><button class="btn" type="button" id="export">Sicherungsdatei speichern</button>
        <label class="btn btn-quiet file-btn">Sicherungsdatei einspielen<input type="file" id="import" accept=".kartons,application/octet-stream"></label></div>
      <div id="progress"></div>
    </div>`;

  app.querySelector('#logout').addEventListener('click', async () => { await Store.signOut(); location.hash = '#/anmelden'; });
  setupPush();
  setupFoodPrefs(app.querySelector('#food-prefs'));
  setupVoices(app.querySelector('#alexa-voices'));
  setupUnbekannt(app.querySelector('#alexa-unbekannt'));
  app.querySelector('#theme-choice').addEventListener('change', e => {
    if (e.target.name !== 'theme') return;
    e.target.value === 'auto' ? localStorage.removeItem('theme') : localStorage.setItem('theme', e.target.value);
    if (window.applyTheme) window.applyTheme();
  });

  const runImport = async (source, progEl, label) => {
    const prog = app.querySelector(progEl);
    app.querySelectorAll('button, input').forEach(b => b.disabled = true);
    prog.innerHTML = `<div class="progress" role="status">${label}: wird vorbereitet …</div>`;
    const r = await Store.importData(source, (done, total) => { prog.innerHTML = `<div class="progress" role="status">${label}: ${done} von ${total} Gegenständen</div>`; });
    toast(`Übertragen: ${r.items} Gegenstände, ${r.photos} Fotos`);
    return r;
  };
  const mig = app.querySelector('#migrate');
  if (mig) mig.addEventListener('click', async () => {
    try {
      await runImport(local, '#migrate-progress', 'Übertrage');
      localStorage.setItem('kartons-migrated', new Date().toISOString());
      if (confirm('Fertig übertragen. Die alte Kopie auf diesem Handy jetzt löschen? Die Daten sind ja jetzt online.')) await local.clear();
      location.hash = '#/';
    } catch (err) { toast(err.message, true); viewSettings(); }
  });
  app.querySelector('#import').addEventListener('change', async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    try {
      const source = await Store.readBackupFile(f);
      if (!confirm(`„${f.name}“ mit ${source.boxes.length} Kartons und ${source.items.length} Gegenständen einspielen? Es wird zu dem dazugefügt, was schon da ist.`)) return;
      await runImport(source, '#progress', 'Spiele ein');
      location.hash = '#/';
    } catch (err) { toast(err.message, true); viewSettings(); }
  });
  app.querySelector('#export').addEventListener('click', async e => {
    const btn = e.currentTarget; btn.disabled = true; btn.setAttribute('aria-busy', 'true'); btn.textContent = 'Wird erstellt …';
    try {
      const blob = await Store.exportBackup((n, total) => { btn.textContent = `Lade Fotos: ${n} von ${total}`; });
      const name = `inventar-${new Date().toISOString().slice(0, 10)}.kartons`;
      const file = new File([blob], name, { type: 'application/octet-stream' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: 'Inventar Sicherung' }); }
        catch (err) { if (err.name === 'AbortError') throw new Error('Sicherung abgebrochen.'); else throw err; }
      } else {
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      }
      localStorage.setItem('lastBackup', new Date().toISOString());
      toast(`Sicherung erstellt (${fmtMB(blob.size)})`);
      viewSettings();
    } catch (err) { toast(err.message, true); btn.disabled = false; btn.removeAttribute('aria-busy'); btn.textContent = 'Sicherungsdatei speichern'; }
  });
}

async function viewBoxForm(id) {
  const box = id ? await api('/boxes/' + id) : null;
  let suggestion = '';
  if (!box) {
    const boxes = await api('/boxes');
    const nums = boxes.map(b => parseInt(b.number, 10)).filter(n => !isNaN(n));
    suggestion = String(nums.length ? Math.max(...nums) + 1 : 1);
  }
  document.title = box ? `Karton ${box.number} bearbeiten` : 'Neuer Karton';
  app.innerHTML = `<a class="back" href="${box ? `#/karton/${box.id}` : '#/'}">Zurück</a>
    <div class="page-head"><h1 class="page-title">${box ? `Karton ${esc(box.number)} bearbeiten` : 'Neuer Karton'}</h1></div>
    <form class="form" id="box-form" novalidate>
      <div class="form-row">
        <label class="field"><span>Nummer</span><input type="text" name="number" required inputmode="numeric" maxlength="20" value="${esc(box ? box.number : suggestion)}"></label>
        <label class="field"><span>Kurzer Name (optional)</span><input type="text" name="title" maxlength="120" placeholder="z. B. Baumschmuck rot" value="${esc(box?.title)}"></label>
      </div>
      <label class="field"><span>Wo steht der Karton? (optional)</span><input type="text" name="location" maxlength="120" placeholder="z. B. Dachboden, links hinten" value="${esc(box?.location)}"></label>
      <label class="field"><span>Notiz (optional)</span><textarea name="note" maxlength="2000">${esc(box?.note)}</textarea></label>
      <p class="field-hint" id="form-error" role="alert" hidden></p>
      <div class="actions"><button class="btn btn-primary" type="submit">${box ? 'Speichern' : 'Karton anlegen'}</button>
        <a class="btn btn-quiet" href="${box ? `#/karton/${box.id}` : '#/'}">Abbrechen</a></div>
    </form>`;
  const form = app.querySelector('#box-form');
  const numInput = form.elements.number;
  if (!box) numInput.select();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const errEl = form.querySelector('#form-error');
    if (!data.number.trim()) { numInput.setAttribute('aria-invalid', 'true'); errEl.hidden = false; errEl.textContent = 'Bitte eine Kartonnummer angeben.'; numInput.focus(); return; }
    const btn = form.querySelector('[type=submit]'); btn.setAttribute('aria-busy', 'true'); btn.disabled = true;
    try {
      const saved = await api(box ? '/boxes/' + box.id : '/boxes', { method: box ? 'PUT' : 'POST', json: data });
      toast(box ? 'Gespeichert' : `Karton ${saved.number} angelegt`);
      location.hash = '#/karton/' + saved.id;
    } catch (err) {
      numInput.setAttribute('aria-invalid', 'true'); errEl.hidden = false; errEl.textContent = err.message;
      btn.removeAttribute('aria-busy'); btn.disabled = false;
    }
  });
}

async function viewBox(id) {
  app.innerHTML = skeletonList(3);
  const box = await api('/boxes/' + id);
  document.title = `Karton ${box.number}`;
  app.innerHTML = `<a class="back" href="#/">Alle Kartons</a>
    <section class="box-hero">
      <span class="box-no" aria-hidden="true">${esc(box.number)}</span>
      <div class="meta"><span class="label">Karton ${esc(box.number)}</span>
        <h1>${box.title ? esc(box.title) : `Karton ${esc(box.number)}`}</h1>
        ${box.location ? `<span class="sub">Steht: ${esc(box.location)}</span>` : ''}
        <span class="sub">${box.itemCount} ${box.itemCount === 1 ? 'Gegenstand' : 'Gegenstände'}</span></div>
      ${box.note ? `<p class="note" style="grid-column: 1 / -1">${esc(box.note)}</p>` : ''}
    </section>
    <div class="box-toolbar">
      <label class="btn btn-primary file-btn">Fotos aus Galerie<input type="file" accept="image/*" multiple data-upload="gallery"></label>
      <label class="btn file-btn">Foto aufnehmen<input type="file" accept="image/*" capture="environment" data-upload="camera"></label>
      <button class="btn" type="button" data-action="add-text">Ohne Foto eintragen</button>
      <a class="btn btn-quiet" href="#/karton/${box.id}/bearbeiten">Karton bearbeiten</a>
    </div>
    <p class="field-hint">Jedes Foto wird ein eigener Gegenstand. Den Namen kannst du danach eintragen.</p>
    <div id="progress"></div>
    <h2 class="section-title">Inhalt</h2>
    ${box.items.length ? `<ul class="item-grid">${box.items.map(it => itemCard(it)).join('')}</ul>`
      : `<div class="state"><h2>Dieser Karton ist noch leer</h2><p>Fotografiere die Sachen, die drin sind, oder wähle die Fotos aus deiner Galerie.</p></div>`}
    <h2 class="section-title">Karton löschen</h2>
    <p class="field-hint">Löscht den Karton mit allen Gegenständen und Fotos.</p>
    <div class="actions" style="margin-top: var(--space-sm)"><button class="btn btn-danger" type="button" data-action="delete-box">Karton ${esc(box.number)} löschen</button></div>`;

  app.querySelectorAll('[data-upload]').forEach(inp => inp.addEventListener('change', async () => {
    const files = [...inp.files]; inp.value = '';
    if (files.length) await uploadAsItems(box, files);
  }));
  app.querySelector('[data-action=add-text]').addEventListener('click', async () => {
    const name = prompt('Was ist es?');
    if (name === null || !name.trim()) return;
    try { await api('/items', { method: 'POST', json: { boxId: box.id, name } }); toast('Eingetragen'); route(); }
    catch (err) { toast(err.message, true); }
  });
  app.querySelector('[data-action=delete-box]').addEventListener('click', async () => {
    if (!confirm(`Karton ${box.number} mit ${box.itemCount} Gegenständen und allen Fotos wirklich löschen? Das kann nicht rückgängig gemacht werden.`)) return;
    try { await api('/boxes/' + box.id, { method: 'DELETE' }); toast(`Karton ${box.number} gelöscht`); location.hash = '#/'; }
    catch (err) { toast(err.message, true); }
  });
}

async function uploadAsItems(box, files) {
  const prog = app.querySelector('#progress');
  let done = 0, failed = 0;
  const show = () => { prog.innerHTML = `<div class="progress" role="status">Lade hoch: ${done} von ${files.length}${failed ? `, ${failed} fehlgeschlagen` : ''}</div>`; };
  show();
  app.querySelectorAll('[data-upload]').forEach(i => i.disabled = true);
  for (const f of files) {
    try {
      const blob = await shrink(f);
      const item = await api('/items', { method: 'POST', json: { boxId: box.id, name: '' } });
      await api(`/items/${item.id}/photos`, { method: 'POST', blob });
    } catch (err) { failed++; console.error(err); }
    done++; show();
  }
  toast(failed ? `${done - failed} Fotos gespeichert, ${failed} fehlgeschlagen` : `${done} ${done === 1 ? 'Foto' : 'Fotos'} gespeichert`, failed > 0);
  route();
}

async function viewItem(id) {
  app.innerHTML = skeletonList(2);
  const [item, boxes] = await Promise.all([api('/items/' + id), api('/boxes')]);
  document.title = item.name || 'Gegenstand';
  let current = 0;
  app.innerHTML = `<a class="back" href="#/karton/${item.boxId}">Zurück zu Karton ${esc(item.box?.number)}</a>
    <div class="item-layout">
      <div class="gallery">
        <div class="main" id="main-photo"></div>
        <ul class="thumbs" id="thumbs"></ul>
        <div class="actions">
          <label class="btn file-btn">Foto hinzufügen<input type="file" accept="image/*" multiple id="add-photo"></label>
          <button class="btn btn-quiet" type="button" id="restore-photo" hidden>Original zurückholen</button>
          <button class="btn btn-quiet" type="button" id="del-photo" hidden>Dieses Foto entfernen</button>
        </div>
      </div>
      <form class="form" id="item-form" novalidate>
        <label class="field"><span>Was ist es?</span><input type="text" name="name" maxlength="200" placeholder="z. B. Lichterkette 10 m, warmweiß" value="${esc(item.name)}"></label>
        <label class="field" style="max-width: 10rem"><span>Anzahl</span><input type="number" name="qty" min="1" max="9999" inputmode="numeric" value="${item.qty || 1}"></label>
        <label class="field"><span>Notiz (optional)</span><textarea name="note" maxlength="2000" placeholder="z. B. eine Birne defekt">${esc(item.note)}</textarea></label>
        <label class="field"><span>Liegt in Karton</span><select name="boxId">${boxes.map(b => `<option value="${b.id}"${b.id === item.boxId ? ' selected' : ''}>Karton ${esc(b.number)}${b.title ? `, ${esc(b.title)}` : ''}</option>`).join('')}</select></label>
        <div class="actions"><button class="btn btn-primary" type="submit">Speichern</button>
          <button class="btn btn-danger" type="button" id="del-item">Gegenstand löschen</button></div>
      </form>
    </div>`;

  const mainEl = app.querySelector('#main-photo'), thumbsEl = app.querySelector('#thumbs'), delPhoto = app.querySelector('#del-photo'), restorePhoto = app.querySelector('#restore-photo');
  function renderPhotos() {
    current = Math.min(current, Math.max(0, item.photos.length - 1));
    mainEl.innerHTML = item.photos.length ? `<img ${photoAttr(item.photos[current], 'full')} alt="${esc(item.name || 'Foto')}">` : '<div class="none">Noch kein Foto. Füge eins hinzu, dann erkennst du es später sofort.</div>';
    thumbsEl.innerHTML = item.photos.length > 1 ? item.photos.map((p, i) => `<li><button class="pick" type="button" data-i="${i}" aria-label="Foto ${i + 1}" aria-current="${i === current}"><img ${photoAttr(p)} alt=""></button></li>`).join('') : '';
    delPhoto.hidden = restorePhoto.hidden = !item.photos.length;
  }
  renderPhotos();
  thumbsEl.addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b) { current = +b.dataset.i; renderPhotos(); } });

  app.querySelector('#add-photo').addEventListener('change', async e => {
    const files = [...e.target.files]; e.target.value = '';
    for (const f of files) {
      try { const blob = await shrink(f); Object.assign(item, await api(`/items/${item.id}/photos`, { method: 'POST', blob })); current = item.photos.length - 1; renderPhotos(); }
      catch (err) { toast(err.message, true); }
    }
    if (files.length) {
      toast('Foto gespeichert. Es wird gleich freigestellt.');
      // Der Server stellt neue Fotos im Hintergrund frei (wenige Sekunden je Foto); danach neu anzeigen
      const added = item.photos.slice(-files.length);
      for (const wait of [20000, 60000]) setTimeout(() => {
        if (!mainEl.isConnected) return;
        added.forEach(Store.forgetPhoto); renderPhotos();
      }, wait);
    }
  });
  restorePhoto.addEventListener('click', async () => {
    const name = item.photos[current];
    try {
      await api(`/items/${item.id}/restore`, { method: 'POST', json: { photo: name } });
      Store.forgetPhoto(name); renderPhotos(); toast('Originalfoto ist zurück');
    } catch (err) { toast(err.message, true); }
  });
  delPhoto.addEventListener('click', async () => {
    if (!confirm('Dieses Foto entfernen?')) return;
    try { Object.assign(item, await api(`/items/${item.id}/photos/${encodeURIComponent(item.photos[current])}`, { method: 'DELETE' })); renderPhotos(); toast('Foto entfernt'); }
    catch (err) { toast(err.message, true); }
  });

  const form = app.querySelector('#item-form');
  if (!item.name) form.elements.name.focus();
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.setAttribute('aria-busy', 'true');
    try {
      const saved = await api('/items/' + item.id, { method: 'PUT', json: Object.fromEntries(new FormData(form)) });
      const moved = saved.boxId !== item.boxId;
      toast(moved ? `Verschoben in Karton ${boxes.find(b => b.id === saved.boxId)?.number}` : 'Gespeichert');
      location.hash = '#/karton/' + item.boxId;
    } catch (err) { toast(err.message, true); btn.disabled = false; btn.removeAttribute('aria-busy'); }
  });
  app.querySelector('#del-item').addEventListener('click', async () => {
    if (!confirm(`„${item.name || 'Diesen Gegenstand'}“ mit allen Fotos löschen?`)) return;
    try { await api('/items/' + item.id, { method: 'DELETE' }); toast('Gelöscht'); location.hash = '#/karton/' + item.boxId; }
    catch (err) { toast(err.message, true); }
  });
}

async function viewSearch(q) {
  document.title = `Suche: ${q}`;
  if (qInput.value !== q) qInput.value = q;
  app.innerHTML = skeletonList(2);
  const { items, boxes } = await api('/search?q=' + encodeURIComponent(q));
  if (!items.length && !boxes.length) {
    app.innerHTML = `<div class="state"><h2>Nichts gefunden für „${esc(q)}“</h2><p>Probier ein anderes Wort, z. B. nur „Kugel“ statt „rote Kugeln“. Gegenstände ohne Namen findet die Suche nicht, gib ihnen am besten einen.</p>
      <a class="btn" href="#/">Alle Kartons ansehen</a></div>`;
    return;
  }
  // Treffer nach Karton gruppieren, damit man sofort sieht, welchen Karton man holen muss.
  const groups = new Map();
  for (const it of items) { const k = it.boxId; if (!groups.has(k)) groups.set(k, { box: it.box, items: [] }); groups.get(k).items.push(it); }
  app.innerHTML = `<div class="page-head"><div><h1 class="page-title">Suche: „${esc(q)}“</h1>
      <p class="sub">${items.length} ${items.length === 1 ? 'Treffer' : 'Treffer'} in ${groups.size} ${groups.size === 1 ? 'Karton' : 'Kartons'}</p></div></div>
    ${[...groups.values()].map(g => `<section class="result-box">
      <a class="box-link" href="#/karton/${g.box.id}" style="border-top: var(--rule-ink) solid var(--color-rule-ink); margin-bottom: var(--space-sm)">
        <span class="box-no">${esc(g.box.number)}</span>
        <span class="info"><span class="title">${g.box.title ? esc(g.box.title) : `Karton ${esc(g.box.number)}`}</span>${g.box.location ? `<span class="preview">Steht: ${esc(g.box.location)}</span>` : ''}</span><span></span></a>
      <ul class="item-grid">${g.items.map(it => itemCard(it)).join('')}</ul></section>`).join('')}
    ${boxes.length ? `<h2 class="section-title">Passende Kartons</h2><ul class="box-list">${boxes.map(b => `<li class="box-row"><a class="box-link" href="#/karton/${b.id}"><span class="box-no">${esc(b.number)}</span><span class="info"><span class="title">${b.title ? esc(b.title) : `Karton ${esc(b.number)}`}</span>${b.location ? `<span class="preview">Steht: ${esc(b.location)}</span>` : ''}</span><span></span></a></li>`).join('')}</ul>` : ''}`;
}

// ---------- router ----------
async function route() {
  const hash = location.hash.slice(1) || '/';
  const [path, query] = hash.split('?');
  const parts = path.split('/').filter(Boolean);
  if (parts[0] !== 'suche' && document.activeElement !== qInput) qInput.value = '';
  // Anmelde-Link: #/einladung/<code>. Den Code sofort aus der Adresszeile und dem Verlauf entfernen.
  if (parts[0] === 'einladung' && parts[1]) {
    history.replaceState(null, '', '#/');
    app.innerHTML = '<div class="progress" role="status">Anmeldung …</div>';
    try {
      const who = await Store.redeem(parts[1]);
      toast(`Willkommen, ${displayName(who)}. Dieses Handy bleibt angemeldet.`);
    } catch (err) {
      app.innerHTML = `<div class="state error" role="alert"><h2>Anmelde-Link funktioniert nicht</h2><p>${esc(err.message)}</p>
        <p>Tipp: Den Link in Chrome öffnen, nicht direkt in WhatsApp. In WhatsApp den Link lang drücken, „Kopieren“ wählen und in Chrome oben in die Adresszeile einfügen.</p></div>`;
      return;
    }
    return route();
  }
  const loggedIn = Store.configured && Store.signedIn();
  const tab = parts[0] === 'vorrat' ? 'vorrat' : parts[0] === 'einkauf' ? 'einkauf' : 'kartons';
  const inPantry = tab !== 'kartons';
  Scanner.stop();
  document.getElementById('search-form').hidden = !loggedIn || inPantry;
  const tabbar = document.getElementById('tabbar');
  tabbar.hidden = !loggedIn;
  tabbar.querySelectorAll('a').forEach(a => a.toggleAttribute('aria-current', a.dataset.tab === tab));
  if (loggedIn && tab === 'einkauf') {
    try { await viewShop(); } catch (err) { if (err.auth) { location.hash = '#/anmelden'; return; } app.innerHTML = errorState(err); }
    window.scrollTo(0, 0); return;
  }
  if (loggedIn && parts[0] === 'vorrat') {
    try {
      if (parts[1] === 'neu') await viewPantryScan('in', query);
      else if (parts[1] === 'entnehmen') await viewPantryScan('out');
      else if (parts[1] === 'kochen') await viewCook();
      else if (parts[1] === 'bon') await viewReceipt(query);
      else if (parts[1] === 'laden') await viewCart();
      else if (parts[1] === 'bilanz') await viewBalance();
      else if (parts[1] === 'ausgaben') await viewSpending();
      else if (parts[1] === 'posten' && parts[2]) await viewPantryLot(parts[2]);
      else await viewPantry(query);
    } catch (err) { if (err.auth) { location.hash = '#/anmelden'; return; } app.innerHTML = errorState(err); }
    if (parts[1] !== undefined || !query) window.scrollTo(0, 0);
    return;
  }
  try {
    if (!loggedIn || parts[0] === 'anmelden') { if (loggedIn) { location.hash = '#/'; return; } await viewLogin(); }
    else if (parts[0] === 'karton' && parts[1] === 'neu') await viewBoxForm(null);
    else if (parts[0] === 'karton' && parts[2] === 'bearbeiten') await viewBoxForm(parts[1]);
    else if (parts[0] === 'karton' && parts[1]) await viewBox(parts[1]);
    else if (parts[0] === 'ding' && parts[1]) await viewItem(parts[1]);
    else if (parts[0] === 'einstellungen' || parts[0] === 'sicherung') await viewSettings();
    else if (parts[0] === 'suche') {
      const q = new URLSearchParams(query).get('q') || '';
      if (q.trim()) await viewSearch(q.trim()); else { location.hash = '#/'; return; }
    } else { qInput.value = ''; await viewHome(); }
  } catch (err) { if (err.auth) { if (parts[0] !== 'anmelden') location.hash = '#/anmelden'; return; } app.innerHTML = errorState(err); }
  if (parts[0] !== 'suche') window.scrollTo(0, 0);
}

app.addEventListener('click', e => { if (e.target.closest('[data-action=reload]')) route(); });
let searchTimer;
qInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => {
    const q = qInput.value.trim();
    const target = q ? '#/suche?q=' + encodeURIComponent(q) : '#/';
    if (location.hash !== target) history.replaceState(null, '', target), route();
  }, 250);
});
document.getElementById('search-form').addEventListener('submit', e => { e.preventDefault(); qInput.blur(); });
window.addEventListener('hashchange', route);
// Beim Öffnen ohne Ziel (Startbildschirm-Symbol, Adresse ohne #) mit der Einkaufsliste beginnen
if (!location.hash || location.hash === '#') history.replaceState(null, '', '#/einkauf');
route();

// Android hält die App im Hintergrund offen. Wer sie wieder aufruft, landet trotzdem immer auf der Einkaufsliste –
// außer mitten in einer Aufgabe (Scannen, Kassenbon, Karton/Gegenstand bearbeiten, Foto aufnehmen, Tippen).
// Die 1,5 Sekunden fangen nur kurzes Flackern ab (z. B. ein Systemdialog), keine echte Rückkehr.
const ZURUECK_NACH_MS = 1500;
let hiddenAt = 0, pickerOpen = false;
document.addEventListener('click', e => { if (e.target.closest('input[type="file"], label.file-btn')) pickerOpen = true; }, true);
document.addEventListener('change', e => { if (e.target.matches('input[type="file"]')) pickerOpen = false; }, true);
const mittenInAufgabe = () => /^#\/(vorrat\/(neu|entnehmen|bon|laden)|karton\/(neu|[^/]+\/bearbeiten)|ding\/|anmelden)/.test(location.hash)
  || pickerOpen || (document.activeElement && document.activeElement.matches('input:not([type="search"]), textarea'));
// Tipp auf eine Push-Nachricht: genau diese Seite öffnen (nicht zur Einkaufsliste springen)
let pushZiel = 0;
if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', e => {
  if (e.data?.type !== 'open' || typeof e.data.hash !== 'string' || !e.data.hash.startsWith('#/')) return;
  pushZiel = Date.now(); hiddenAt = 0;
  if (location.hash !== e.data.hash) location.hash = e.data.hash;
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  const weg = hiddenAt && Date.now() - hiddenAt > ZURUECK_NACH_MS && Date.now() - pushZiel > 3000;
  hiddenAt = 0;
  if (weg && !mittenInAufgabe() && !location.hash.startsWith('#/einkauf')) location.hash = '#/einkauf';
  pickerOpen = false;
});
