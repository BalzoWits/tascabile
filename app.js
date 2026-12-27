{
const VERSION = '27.12.9';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };

/* ---------- archivio locale (IndexedDB, con ripiego in memoria) ---------- */
/* roms: i dati del gioco. meta: tutto il resto (nome, immagine, ultima partita), così per disegnare la libreria
   o aggiornare un'anteprima non si leggono né riscrivono giochi da centinaia di MB. */
const mem = { roms: new Map(), meta: new Map(), saves: new Map(), states: new Map() };
const cardOf = ({ data, ...m }) => ({ ...m, size: data?.size ?? data?.length ?? m.size });
const dbp = new Promise(ok => {
  try {
    const r = indexedDB.open('tascabile', 2);
    r.onupgradeneeded = e => {
      const d = r.result;
      if (e.oldVersion < 1) ['roms', 'saves', 'states'].forEach(s => d.createObjectStore(s));
      const meta = d.createObjectStore('meta');       // dalla versione 1: si copiano le schede, i giochi restano dove sono
      if (e.oldVersion) r.transaction.objectStore('roms').openCursor().onsuccess = c => { const q = c.target.result; if (q) { meta.put(cardOf(q.value), q.key); q.continue(); } };
    };
    r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); location.reload(); }; ok(r.result); };
    r.onerror = () => ok(null);
    r.onblocked = () => { $('msg').textContent = 'Chiudi le altre schede di Tascabile per completare l’aggiornamento.'; };
  } catch { ok(null); }
});
async function tx(store, mode, fn) {
  const db = await dbp;
  return new Promise((ok, no) => {
    const t = db.transaction(store, mode), q = fn(t.objectStore(store));
    t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error);
  });
}
const get = async (s, k) => await dbp ? tx(s, 'readonly', o => o.get(k)) : mem[s].get(k);
const put = async (s, k, v) => await dbp ? tx(s, 'readwrite', o => o.put(v, k)) : mem[s].set(k, v);
const del = async (s, k) => await dbp ? tx(s, 'readwrite', o => o.delete(k)) : mem[s].delete(k);
const keysOf = async s => await dbp ? tx(s, 'readonly', o => o.getAllKeys()) : [...mem[s].keys()];
const all = async s => await dbp ? tx(s, 'readonly', o => o.getAll()) : [...mem[s].values()];

const putRom = async r => { await put('roms', r.id, { data: r.data }); await put('meta', r.id, cardOf(r)); };
const romData = async id => { const d = (await get('roms', id))?.data; if (!d) throw new Error('gioco non trovato in questo browser'); return d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d; };

/* ---------- preferenze ---------- */
const KEYS = { up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', a: 'KeyX', b: 'KeyZ', x: 'KeyD', y: 'KeyC', l: 'KeyA', r: 'KeyS',
  start: 'Enter', select: 'Backspace', ff: 'Space', rew: 'KeyR', pause: 'KeyP', save: 'Digit1', load: 'Digit2' };
const LABEL = { up: 'Su', down: 'Giù', left: 'Sinistra', right: 'Destra', a: 'A', b: 'B', x: 'X (solo DS)', y: 'Y (solo DS)', l: 'L', r: 'R', start: 'Start', select: 'Select',
  ff: 'Veloce (tieni)', rew: 'Riavvolgi', pause: 'Pausa', save: 'Salva stato', load: 'Carica stato' };
const prefs = { keys: { ...KEYS }, vol: 70, shell: 'viola', gbpal: 'Grayscale', cc: 'OFF', grid: false, fast: 3, cloudRoms: false, last: '', owner: '', ownerName: '', base: {}, dead: [] };
try { const p = JSON.parse(localStorage.getItem('tascabile') || '{}'); Object.assign(prefs, p, { keys: { ...KEYS, ...p.keys } }); } catch {}
const keep = () => { try { localStorage.setItem('tascabile', JSON.stringify(prefs)); } catch {} };

/* ---------- stato ---------- */
const isDs = () => rom?.ext === 'nds';
let game = null, rom = null, paused = false, busy = false, savedHash = '', msgTimer, waiting = null;
const say = (t, stay) => { $('msg').textContent = t; clearTimeout(msgTimer); if (!stay) msgTimer = setTimeout(() => { $('msg').textContent = ''; }, 3500); };
const fail = e => { console.error(e); say(e?.name === 'QuotaExceededError' ? 'Spazio del browser esaurito: elimina qualche gioco.' : 'Qualcosa non ha funzionato: ' + (e?.message || e), true); };

function hash(u8) { const h = [0xdeadbeef, 0x41c6ce57]; mix(h, u8); return seal(h, u8.length); }     // cyrb53
async function hashBlob(f) {              // stesso risultato, ma a pezzi: un gioco DS non sta comodo in memoria
  const h = [0xdeadbeef, 0x41c6ce57], n = 4 << 20;
  for (let i = 0; i < f.size; i += n) mix(h, new Uint8Array(await f.slice(i, i + n).arrayBuffer()));
  return seal(h, f.size);
}
function mix(h, u8) { let [a, b] = h; for (let i = 0; i < u8.length; i++) { a = Math.imul(a ^ u8[i], 2654435761); b = Math.imul(b ^ u8[i], 1597334677); } h[0] = a; h[1] = b; }
function seal([a, b], len) {
  a = Math.imul(a ^ a >>> 16, 2246822507) ^ Math.imul(b ^ b >>> 13, 3266489909);
  b = Math.imul(b ^ b >>> 16, 2246822507) ^ Math.imul(a ^ a >>> 13, 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36) + '-' + len.toString(36);
}
function ask(text, yes, no = 'Annulla') {
  const d = $('ask'); d.querySelector('p').textContent = text; d.querySelector('.main').textContent = yes; d.querySelector('[value=no]').textContent = no;
  d.returnValue = ''; d.showModal();
  return new Promise(ok => { d.onclose = () => ok(d.returnValue === 'ok'); });
}
$('ask').querySelectorAll('button').forEach(b => { b.onclick = () => $('ask').close(b.value); });

/* ---------- ROM: lettura file e zip ---------- */
const isRom = n => /\.(gba|gbc|gb|nds)$/i.test(n);
async function unzip(f) {                 // legge solo l'indice e i giochi che servono
  const part = async (a, b) => new Uint8Array(await f.slice(a, b).arrayBuffer()), view = u => new DataView(u.buffer), out = [];
  const tail = await part(Math.max(0, f.size - 65558), f.size), tv = view(tail);
  let e = tail.length - 22; while (e >= 0 && tv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('zip danneggiato');
  const at0 = tv.getUint32(e + 16, true), dir = await part(at0, at0 + tv.getUint32(e + 12, true)), v = view(dir);
  let p = 0;
  for (let n = tv.getUint16(e + 10, true); n--;) {
    const method = v.getUint16(p + 10, true), size = v.getUint32(p + 20, true), nl = v.getUint16(p + 28, true), at = v.getUint32(p + 42, true);
    const name = new TextDecoder().decode(dir.subarray(p + 46, p + 46 + nl)).split('/').pop();
    if (isRom(name) && !name.startsWith('._')) {
      const h = view(await part(at, at + 30)), s = at + 30 + h.getUint16(26, true) + h.getUint16(28, true), raw = f.slice(s, s + size);
      if (method !== 0 && method !== 8) throw new Error('zip con compressione non supportata');
      out.push([name, method ? await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : raw]);
    }
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
  }
  return out;
}
async function addFiles(files) {
  let last = null;
  for (const f of files) {
    try {
      if (f.size > 2e7) say(`Aggiungo “${f.name}”…`, true);
      const found = /\.zip$/i.test(f.name) ? await unzip(f) : isRom(f.name) ? [[f.name, f]] : [];
      if (!found.length) { say(`“${f.name}” non contiene giochi .gb, .gbc, .gba o .nds.`, true); continue; }
      for (const [name, file] of found) {
        const ext = name.split('.').pop().toLowerCase();
        if (ext === 'nds' && new DataView(await file.slice(0, 512).arrayBuffer()).getUint32(0x84, true) !== 0x4000) throw new Error('non sembra un gioco Nintendo DS');
        const id = await hashBlob(file), old = await get('meta', id);
        last = old || { id, name: name.replace(/\.\w+$/, ''), ext, size: file.size, played: Date.now(), t: Date.now() };
        // i giochi grandi restano file su disco (Blob), senza passare dalla memoria
        if (!old) { await putRom({ ...last, data: file.size > 4e7 ? file.slice(0, file.size) : new Uint8Array(await file.arrayBuffer()) }); prefs.dead = prefs.dead.filter(x => x !== id); touchCloud(); }
      }
    } catch (e) { fail(e?.name === 'QuotaExceededError' ? e : new Error(`${f.name}: ${e.message}`)); }
  }
  await shelf();
  navigator.storage?.persist?.().catch(() => {});   // chiede al browser di non cancellare i giochi
  if (last) { $('lib').close(); await boot(last); }
}

/* ---------- accensione ---------- */
async function boot(r, stateSlot) {
  if (busy) return; busy = true;
  try {
    if (game) await leave();
    say('Preparo la console…', true);
    await Emu.preload(r.ext, n => say(`Preparo la console: ${(n / 1048576).toFixed(1)} di ${(Emu.bytes(r.ext) / 1048576).toFixed(1)} MB`, true));
    $('lcd').querySelector('canvas')?.remove();
    $('poster').hidden = $('off').hidden = true;
    const canvas = el('canvas', { id: 'canvas', tabIndex: -1 });
    $('lcd').prepend(canvas);
    rom = r; fit();
    await freshen();                          // prende i salvataggi più recenti dal Drive
    const save = (await get('saves', r.id))?.data;
    if (r.ext === 'nds') say('Leggo il gioco…', true);
    game = await Emu.Game.start({ rom: r.data || await romData(r.id), ext: r.ext, save, canvas, volume: prefs.vol / 100,
      options: r.ext === 'nds' ? { melonds_touch_mode: 'Touch', melonds_boot_directly: 'enabled', melonds_language: 'Italian', melonds_screen_layout: dsLayout } : { mgba_sgb_borders: 'OFF', mgba_gb_colors: prefs.gbpal, mgba_color_correction: prefs.cc } });
    savedHash = save ? hash(save) : '';
    setPaused(false); base = 1; boost = false; applySpeed(); ui(true);
    $('now').textContent = r.name;
    r.played = Date.now();
    if (!r.demo) await put('meta', r.id, cardOf(r));
    say(`${r.name} è in funzione.`);
    if (phone) fill(true);
    canvas.focus({ preventScroll: true });
    prefs.last = r.id; keep(); wake();
    if (stateSlot !== undefined) {
      for (let i = 0; i < 100 && game.f.frames() < 10; i++) await new Promise(ok => setTimeout(ok, 30));   // il core accetta stati solo dopo i primi fotogrammi
      await loadState(stateSlot);
    }
  } catch (e) {
    game?.stop(); game = null; rom = null; ui(false);
    $('lcd').querySelector('canvas')?.remove(); $('poster').src = 'demo/lucciole.png'; $('poster').hidden = $('off').hidden = false; $('now').textContent = 'Spenta';
    fill(false); fit(); fail(e);
  } finally { busy = false; }
  shelf(); slots();
}
// Riprende dallo stato automatico, a meno che esista un salvataggio più recente (es. fatto su un altro dispositivo).
async function resume(r) {
  await freshen();
  const st = await get('states', r.id + ':0'), sv = await get('saves', r.id);
  const slot = st && !(sv?.t > st.t) ? 0 : undefined;
  if (r.demo) return demo(slot);
  const full = await get('meta', r.id); if (full) await boot(full, slot);
}
async function demo(slot) {
  try {
    const res = await fetch('demo/lucciole.gba'); if (!res.ok) throw new Error('demo non raggiungibile');
    const data = new Uint8Array(await res.arrayBuffer());
    await boot({ id: 'demo-lucciole', name: 'Lucciole', ext: 'gba', data, demo: true }, slot);
  } catch (e) { fail(e); }
}
async function leave() {
  if (isDs() && game && !paused) await new Promise(ok => setTimeout(ok, 700));   // melonDS scrive il salvataggio con un attimo di ritardo
  await persist();
  if (game) { await saveState(0, true); game.stop(); game = null; }
}
async function persist() {                // salvataggio della cartuccia (SRAM, EEPROM, flash)
  if (!game || !rom) return;
  const id = rom.id, d = game.getSave(); if (!d || !d.length) return;
  const h = hash(d);
  if (h !== savedHash) { savedHash = h; await put('saves', id, { data: d, t: Date.now() }); touchCloud(); }
}
setInterval(() => { if (!paused && !busy) persist().catch(fail); }, 4000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { release(); if (game && !busy) { Promise.all([persist(), saveState(0, true)]).then(() => cloudSync()).catch(() => {}); } }
});
addEventListener('pagehide', () => { persist().catch(() => {}); });

function ui(on) {
  for (const i of ['pause', 'rew', 'ff', 'save', 'load', 'reset', 'full', 'exp', 'imp']) $(i).disabled = !on;
  $('unit').classList.toggle('live', on);
  if (isDs()) $('rew').disabled = true;         // gli stati DS sono troppo grandi per riavvolgere
}
// In pausa l'ultimo fotogramma resta come immagine: copre il canvas e fa da anteprima agli stati.
let still = null;
async function halt() {
  if (!game || paused) return;
  const g = game, p = await g.shot(); if (game !== g || paused) return;
  setPaused(true); still = p;
  if (p) { $('poster').src = URL.createObjectURL(p); $('poster').alt = 'Ultimo fotogramma'; $('poster').hidden = false; }
}
function setPaused(p) {
  if (!p && still) { URL.revokeObjectURL($('poster').src); still = null; }
  if (!p && game) { $('poster').hidden = true; if (paused) applySpeed(); }
  paused = p; game?.pause(p); hush(!p && !!game); $('pause').textContent = p ? 'Riprendi' : 'Pausa'; $('unit').classList.toggle('live', !p && !!game); if (game && rom) $('now').textContent = rom.name + (p ? ' (in pausa)' : ''); }
let base = 1, boost = false;                // velocità scelta; accelerazione temporanea (tasto tenuto premuto)
const num = v => String(v).replace('.', ',');
function applySpeed() {
  const v = boost ? prefs.fast : base, off = v === 1;
  game?.speed(v);
  $('ff').textContent = 'Velocità ' + num(v) + '×'; $('ff').classList.toggle('on', !off); $('qff').classList.toggle('on', !off);
  $('qff').querySelector('svg').style.display = off ? '' : 'none';
  const t = $('qff').querySelector('b'); t.hidden = off; t.textContent = num(v) + '×';
}
function fast(on) { boost = on; applySpeed(); }
function chooseSpeed(v) { base = v; if (v > 1) { prefs.fast = v; keep(); } applySpeed(); }
function rewind(on) { if (!game || isDs()) return; game.rewind(on); $('rew').classList.toggle('on', on); $('qrew').classList.toggle('on', on); }

/* ---------- stati ---------- */
const SLOT = ['Automatico', 'Stato 1', 'Stato 2', 'Stato 3'];
let slot = 1;
async function saveState(n, quiet) {
  if (!game || !rom) return;
  const key = rom.id + ':' + n, r = rom, data = game.getState();
  const pic = paused ? still : document.hidden ? null : await game.shot();
  await put('states', key, { data, pic: pic || (await get('states', key))?.pic, t: Date.now() });
  if (pic && !r.demo) { r.pic = pic; await put('meta', r.id, cardOf(r)); }
  touchCloud();
  if (!quiet) { say(`${SLOT[n]} salvato.`); slot = n || slot; }
  slots(); shelf();
}
async function loadState(n) {
  if (!game || !rom) return;
  const s = await get('states', rom.id + ':' + n);
  if (!s) return say(`${SLOT[n]} è vuoto.`);
  if (paused) setPaused(false);
  game.setState(s.data); if (n) slot = n; say(`${SLOT[n]} caricato.`);
}
const urls = { shelf: [], slots: [] };
const fresh = k => { urls[k].forEach(URL.revokeObjectURL); urls[k] = []; };
function pic(k, blob, text, ds) {             // ds: l'immagine ha due schermi, si mostra quello sopra
  const d = el('span', { className: 'pic' }); d.style.display = 'grid';
  if (blob) { const u = URL.createObjectURL(blob); urls[k].push(u); d.style.backgroundImage = `url(${u})`; d.style.backgroundPosition = ds ? '0 0' : ''; } else d.textContent = text;
  return d;
}
async function slots() {
  const id = rom?.id, list = await Promise.all(SLOT.map((_, n) => id ? get('states', id + ':' + n) : null));
  if (id !== rom?.id) return;
  fresh('slots');
  $('slots').replaceChildren(...list.map((s, n) => {
    const row = el('div', { className: 'row' });
    if (n) row.append(el('button', { textContent: 'Salva', disabled: !game, ariaLabel: 'Salva in ' + SLOT[n], onclick: () => saveState(n).catch(fail) }));
    row.append(el('button', { textContent: 'Carica', disabled: !s || !game, ariaLabel: 'Carica ' + SLOT[n], onclick: () => loadState(n).catch(fail) }));
    return el('div', { className: 'slot' }, pic('slots', s?.pic, s ? 'Senza immagine' : 'Vuoto', isDs()), el('b', { textContent: SLOT[n] }),
      el('small', { textContent: s ? new Date(s.t).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' }) : 'Nessuno stato' }), row);
  }));
}
const DEMO = { id: 'demo-lucciole', name: 'Lucciole', ext: 'gba', demo: true };
let next = DEMO;
const SYS = { gba: 'Game Boy Advance', gbc: 'Game Boy Color', gb: 'Game Boy', nds: 'Nintendo DS' };
async function shelf() {
  const list = (await all('meta')).sort((a, b) => b.played - a.played);
  fresh('shelf');
  const autos = new Set((await keysOf('states')).filter(k => k.endsWith(':0')).map(k => k.slice(0, -2)));
  const items = [...list, DEMO], pick = f => () => { $('lib').close(); f(); };
  const card = r => {
    const p = pic('shelf', r.pic, r.ext === 'nds' ? 'DS' : r.ext.toUpperCase(), r.ext === 'nds'), here = rom?.id === r.id && !!game;
    if (r.demo) { p.textContent = ''; p.style.backgroundImage = 'url(demo/lucciole.png)'; }
    const c = el('div', { className: 'cart' }, el('button', { onclick: pick(() => r.demo ? demo() : boot(r)), ariaLabel: 'Gioca a ' + r.name }, p, el('strong', { textContent: r.name })),
      el('small', { textContent: SYS[r.ext] + (r.size > 2e7 ? ', ' + Math.round(r.size / 1048576) + ' MB' : '') + (here ? ', in gioco' : '') }));
    if (autos.has(r.id) && !here) c.append(el('button', { className: 'go', textContent: 'Continua', ariaLabel: 'Continua ' + r.name, onclick: pick(() => resume(r).catch(fail)) }));
    if (!r.demo && !here) c.append(el('br'), el('button', { className: 'del', textContent: 'Elimina', ariaLabel: 'Elimina ' + r.name, onclick: () => remove(r).catch(fail) }));
    return c;
  };
  for (const box of ['shelf', 'libshelf']) $(box).replaceChildren(...items.map(card));
  // schermo spento: propone l'ultima partita
  next = items.find(r => r.id === prefs.last) || items[0];
  $('power').textContent = (autos.has(next.id) ? 'Continua ' : 'Gioca a ') + next.name;
  $('mine2').hidden = !list.length; $('hint').hidden = !!list.length;
  if (!game) $('poster').src = next.pic ? urls.shelf[urls.shelf.push(URL.createObjectURL(next.pic)) - 1] : 'demo/lucciole.png';
}
async function remove(r) {
  if (rom?.id === r.id && game) return say('Prima avvia un altro gioco, poi elimina questo.');
  if (!await ask(`Eliminare “${r.name}” con i suoi salvataggi e stati? Non si può annullare.`, 'Elimina')) return;
  await del('roms', r.id); await del('meta', r.id); await del('saves', r.id);
  for (let n = 0; n < 4; n++) await del('states', r.id + ':' + n);
  for (const k of Object.keys(prefs.base)) if (k.includes(r.id)) delete prefs.base[k];
  if (prefs.owner) { prefs.dead.push(r.id); touchCloud(); } keep();
  shelf();
}

/* ---------- salvataggi .sav ---------- */
let downloads = null;
const hosted = self !== top || location.hostname.includes('claude');   // anteprima incorporata: niente Google né service worker
if (hosted) window.claude?.use?.('downloads').then(d => { downloads = d; });
$('exp').onclick = async () => {
  try {
    const d = game.getSave(); if (!d) return say('Questo gioco non ha ancora salvato nulla.');
    const filename = rom.name + '.sav', data = new Blob([d], { type: 'application/octet-stream' });
    if (downloads) await downloads.save({ filename, data });
    else if (hosted) say('In questa vista non si possono scaricare file.');
    else { const a = el('a', { href: URL.createObjectURL(data), download: filename }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9e3); }
  } catch (e) { say('File non esportato: ' + (e?.message || 'richiesta rifiutata')); }
};
$('imp').onclick = () => $('savfile').click();
$('savfile').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f || !game || busy) return;
  if (!await ask(`Sostituire il salvataggio di “${rom.name}” con “${f.name}”? Il gioco si riavvia.`, 'Sostituisci')) return;
  try {
    const r = rom; let d = new Uint8Array(await f.arrayBuffer());
    if (new TextDecoder('latin1').decode(d.subarray(-16)) === '|-DESMUME SAVE-|') d = d.slice(0, -122);   // .dsv di DeSmuME: salvataggio più una coda
    game.stop(); game = null;                 // senza persist: il vecchio salvataggio va rimpiazzato
    await put('saves', r.id, { data: d, t: Date.now() }); await boot(r); say('Salvataggio importato.');
  } catch (x) { fail(x); }
};

/* ---------- Google Drive ---------- */
const clientId = window.TASCABILE?.googleClientId;
let syncing = null, dirty = null;
function cloudUi(text) {
  const known = !!prefs.owner;
  $('gin').hidden = hosted || (Cloud.on && known);
  $('gin').querySelector('span').firstChild.data = known ? 'Riconnetti' : 'Accedi';
  $('cloud').hidden = hosted || !known;
  $('cwho').textContent = prefs.ownerName; $('croms').checked = prefs.cloudRoms; $('csync').disabled = !Cloud.on;
  $('where').textContent = hosted ? 'In questa anteprima restano nel browser. L’accesso con Google funziona sul sito pubblicato.'
    : known ? 'Salvataggi e stati sono in questo browser e nella cartella riservata all’app del tuo Google Drive.'
    : 'Restano in questo browser, su questo dispositivo. Accedi con Google per ritrovare i salvataggi ovunque.';
  if (text !== undefined) $('cstat').textContent = text;
  else if (known && !Cloud.on) $('cstat').textContent = 'Accesso scaduto: si salva solo in questo browser finché non ti riconnetti.';
}
const touchCloud = () => { if (prefs.owner && !dirty) dirty = setTimeout(() => cloudSync(), 15e3); };
const split = n => { const i = n.indexOf('/'); return [n.slice(0, i), n.slice(i + 1)]; };
function cloudSync() {
  if (hosted || !Cloud.on || !prefs.owner) { clearTimeout(dirty); dirty = null; return Promise.resolve(); }
  return syncing ??= runSync().finally(() => { syncing = null; });
}
async function runSync() {
  clearTimeout(dirty); dirty = null; cloudUi('Sincronizzo…');
  try {
    if (prefs.dead.length) { const dead = [...prefs.dead]; await Cloud.forget(n => dead.includes(split(n)[1].split(':')[0])); prefs.dead = prefs.dead.filter(x => !dead.includes(x)); keep(); }
    const local = new Map();
    for (const s of prefs.cloudRoms ? ['saves', 'states', 'roms'] : ['saves', 'states'])
      for (const k of await keysOf(s)) local.set(s + '/' + k, (await get(s === 'roms' ? 'meta' : s, k))?.t || 0);
    const title = async id => id === 'demo-lucciole' ? 'Lucciole' : (await get('meta', id))?.name || 'un gioco';
    const when = t => new Date(t).toLocaleString('it-IT', { dateStyle: 'short', timeStyle: 'short' });
    const wait = await Cloud.sync({
      local, base: prefs.base, saveBase: keep,
      read: async n => {
        const [s, k] = split(n); if (s !== 'roms') return get(s, k);
        const m = await get('meta', k), d = (await get(s, k))?.data; if (!m || !d) return;
        cloudUi(`Copio “${m.name}” sul Drive (${Math.max(1, Math.round(m.size / 1048576))} MB)…`); return { ...m, data: d };
      },
      write: async (n, rec) => { const [s, k] = split(n); if (s === 'roms') await putRom({ ...rec, id: k }); else await put(s, k, { ...rec, data: rec.data instanceof Blob ? new Uint8Array(await rec.data.arrayBuffer()) : rec.data }); },
      want: n => prefs.cloudRoms || !n.startsWith('roms/'),
      // la partita accesa non si sostituisce mentre si gioca: si decide alla prossima accensione
      locked: n => !!game && !!rom && split(n)[1].split(':')[0] === rom.id,
      choose: async (n, l, r) => {
        const [s, k] = split(n), [id, sl] = k.split(':');
        if (s === 'roms' || sl === '0') return l > r;
        return ask(`${await title(id)}: ${s === 'saves' ? 'il salvataggio' : SLOT[sl]} è cambiato sia qui (${when(l)}) sia sul Drive (${when(r)}). Quale vuoi tenere? L’altro viene sostituito.`, 'Questo dispositivo', 'Google Drive');
      },
    });
    cloudUi(wait ? 'Sul Drive c’è una versione diversa di questa partita: sceglierai quale tenere alla prossima accensione.'
      : 'Sincronizzato alle ' + new Date().toLocaleTimeString('it-IT', { timeStyle: 'short' }) + '.');
    shelf(); slots();
  } catch (e) {
    if (e instanceof Cloud.Expired) cloudUi();
    else { console.error(e); cloudUi('Non sincronizzato, riprovo tra poco: ' + e.message); touchCloud(); }
  }
}
// prima di accendere un gioco: aspetta il Drive, ma non oltre 8 secondi (salvo una scelta aperta)
async function freshen() {
  if (!Cloud.on || !prefs.owner) return;
  say('Controllo i salvataggi sul Drive…', true);
  const s = (async () => { if (syncing) await syncing; await cloudSync(); })(); await Promise.race([s, new Promise(r => setTimeout(r, 8e3))]);
  while ($('ask').open) await new Promise(r => setTimeout(r, 200));
}
$('gin').onclick = async () => {
  if (!clientId) return say('L’accesso con Google va prima configurato: inserisci l’ID client in config.js (vedi README).', true);
  try {
    await Cloud.login(prefs.email);
    const u = await Cloud.who();
    if (prefs.owner && prefs.owner !== u.permissionId || !prefs.owner && prefs.lastOwner && prefs.lastOwner !== u.permissionId) {
      if (!await ask('In questo browser ci sono dati di un altro account Google. Unirli a quelli di ' + u.displayName + '?', 'Unisci')) { Cloud.logout(); return cloudUi(); }
      prefs.base = {}; prefs.dead = [];
    }
    prefs.owner = prefs.lastOwner = u.permissionId; prefs.ownerName = u.displayName; prefs.email = u.emailAddress || ''; keep(); await cloudSync();
  } catch (e) { say('Accesso non riuscito: ' + e.message + '.', true); cloudUi(); }
};
$('cout').onclick = async () => { await cloudSync(); Cloud.logout(); prefs.owner = prefs.ownerName = prefs.email = ''; keep(); cloudUi(''); say('Sei uscito. I dati restano anche in questo browser.'); };
$('csync').onclick = () => persist().then(cloudSync).catch(fail);
$('croms').onchange = e => { prefs.cloudRoms = e.target.checked; keep(); cloudSync(); };
addEventListener('online', () => cloudSync());

/* ---------- ingressi: tocco, tastiera, gamepad ---------- */
const src = { touch: new Set(), key: new Set(), pad: new Set() };
let down = new Set();
function sync() {
  const now = new Set([...src.touch, ...src.key, ...src.pad]);
  if (!isDs()) { now.delete('x'); now.delete('y'); }
  for (const b of Emu.BTN) if (now.has(b) !== down.has(b)) game?.press(b, now.has(b));
  down = now;
  document.querySelectorAll('[data-b]').forEach(e => e.classList.toggle('on', now.has(e.dataset.b)));
  const x = now.has('right') - now.has('left'), y = now.has('down') - now.has('up');
  $('pad').style.transform = x || y ? `perspective(400px) rotateY(${x * 12}deg) rotateX(${-y * 12}deg)` : '';
}
function release() { for (const s of Object.values(src)) s.clear(); ptr.clear(); sync(); rewind(false); }

const ptr = new Map();
function hitTest(e) {
  const p = $('pad').getBoundingClientRect(), dx = e.clientX - (p.x + p.width / 2), dy = e.clientY - (p.y + p.height / 2), d = Math.hypot(dx, dy);
  const b = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-b]');
  // appoggiando il dito su un tasto vicino alla croce vince il tasto
  if (ptr.get(e.pointerId)?.pad || !b && d < p.width * .6) {
    const out = []; out.pad = true;
    if (d > p.width * .09) { const a = Math.atan2(dy, dx) / Math.PI * 8; // 16 settori
      if (Math.abs(a) < 3) out.push('right'); if (Math.abs(a) > 5) out.push('left');
      if (a > 1 && a < 7) out.push('down'); if (a < -1 && a > -7) out.push('up'); }
    return out;
  }
  return b ? [b.dataset.b] : [];
}
const touch = () => { src.touch = new Set([...ptr.values()].flat()); sync(); };
$('unit').addEventListener('pointerdown', e => {
  if (!e.target.closest('#pad,[data-b]') || e.button) return;
  e.preventDefault(); e.target.releasePointerCapture?.(e.pointerId);
  ptr.set(e.pointerId, hitTest(e)); touch(); wake();
  if (game) navigator.vibrate?.(8);
});
addEventListener('pointermove', e => { if (ptr.has(e.pointerId)) { ptr.set(e.pointerId, hitTest(e)); touch(); } });
for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => { if (ptr.delete(e.pointerId)) touch(); });
$('unit').addEventListener('contextmenu', e => e.preventDefault());
/* iPhone: tocchi ripetuti o lunghi aprono "Seleziona, Copia…". Bloccare touchstart lo impedisce;
   i comandi usano gli eventi pointer, che arrivano lo stesso. */
$('unit').addEventListener('touchstart', e => {
  const control = e.target.closest('#pad,[data-b]');
  if (!control && !(document.body.classList.contains('fill') && !e.target.closest('button'))) return;
  if (e.cancelable) e.preventDefault();
  const s = getSelection(); if (s?.rangeCount && !s.isCollapsed) s.removeAllRanges();
}, { passive: false });
document.addEventListener('selectstart', e => {
  const t = e.target.nodeType === 1 ? e.target : e.target.parentElement;
  if ((document.body.classList.contains('fill') || t?.closest('#unit')) && !t?.closest('input,textarea')) e.preventDefault();
});
/* melonDS guarda solo il primo dito, anche se è sulla croce: al canvas si passano solo le dita che lo toccano. */
for (const t of ['touchstart', 'touchmove', 'touchend', 'touchcancel']) $('lcd').addEventListener(t, e => {
  if (!e.isTrusted || !isDs() || e.target.id !== 'canvas' || e.touches.length === e.targetTouches.length) return;
  e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault();
  const mine = [...e.targetTouches];
  e.target.dispatchEvent(new TouchEvent(t, { touches: mine, targetTouches: mine, changedTouches: [...e.changedTouches].filter(x => x.target === e.target), bubbles: false, cancelable: true }));
}, { capture: true, passive: false });
// iPhone sblocca l'audio solo quando il dito si solleva (touchend/click), non quando si appoggia.
// Lo stato può essere anche "interrupted", dopo una chiamata o il blocco schermo.
function wake() { if (game && !paused) hush(true); const a = game?.audio; if (a && a.state !== 'running' && a.state !== 'closed') a.resume().catch(() => {}); }
for (const t of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(t, wake, { capture: true, passive: true });
/* Modalità silenziosa: iOS zittisce l'audio web, ma non i lettori multimediali. Una traccia muta
   in riproduzione fa passare tutta la pagina alla categoria "lettore". Solo su iPhone e iPad. */
const ios = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let mute = null;
function hush(on) {
  if (!ios) return;
  if (!mute) {
    if (!on) return;
    const n = 8000, v = new DataView(new ArrayBuffer(44 + n)), t = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt()));
    t(0, 'RIFF'); v.setUint32(4, 36 + n, true); t(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); t(36, 'data'); v.setUint32(40, n, true);
    for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
    mute = el('audio', { id: 'hush', loop: true, preload: 'auto', src: URL.createObjectURL(new Blob([v], { type: 'audio/wav' })) });
    mute.setAttribute('playsinline', ''); mute.setAttribute('x-webkit-airplay', 'deny'); mute.disableRemotePlayback = true;
    document.body.append(mute);
  }
  if (on && mute.paused) mute.play().catch(() => {}); else if (!on) mute.pause();
}
document.addEventListener('visibilitychange', () => hush(!document.hidden && !!game && !paused));
// "playback": si sente anche con l'iPhone in modalità silenziosa (Safari 17 e successivi)
try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}

const typing = e => e.target.closest?.('input,select,textarea,dialog');
addEventListener('keydown', e => {
  if (waiting) {
    e.preventDefault(); e.stopPropagation();
    if (e.code !== 'Escape' && e.code) {
      const other = Object.keys(prefs.keys).find(k => prefs.keys[k] === e.code);
      if (other) prefs.keys[other] = prefs.keys[waiting];
      prefs.keys[waiting] = e.code; keep();
    }
    waiting = null; return drawKeys();
  }
  if (!game || e.ctrlKey || e.metaKey || e.altKey || typing(e)) return;
  // Invio e spazio su un pulsante messo a fuoco con Tab restano al pulsante
  if ((e.code === 'Enter' || e.code === 'Space') && e.target.matches?.('button:focus-visible,a')) return;
  const b = Object.keys(prefs.keys).find(k => prefs.keys[k] === e.code); if (!b) return;
  e.preventDefault(); if (e.repeat) return; wake();
  if (Emu.BTN.includes(b)) { src.key.add(b); sync(); }
  else if (b === 'ff') fast(true); else if (b === 'rew') rewind(true);
  else if (b === 'pause') paused ? setPaused(false) : halt();
  else if (b === 'save') saveState(slot).catch(fail); else if (b === 'load') loadState(slot).catch(fail);
}, true);
addEventListener('keyup', e => {
  const b = Object.keys(prefs.keys).find(k => prefs.keys[k] === e.code); if (!b) return;
  if (src.key.delete(b)) sync(); if (!game) return;
  if (b === 'ff' && boost) fast(false); if (b === 'rew') rewind(false);
}, true);
addEventListener('blur', release);

const GP = { 0: 'b', 1: 'a', 2: 'y', 3: 'x', 4: 'l', 5: 'r', 8: 'select', 9: 'start', 12: 'up', 13: 'down', 14: 'left', 15: 'right' };
let gpFast = false, gpRew = false;
function pollPads() {
  let pads = []; try { pads = [...navigator.getGamepads()].filter(Boolean); } catch {}
  if (pads.length || src.pad.size) {
    const s = new Set(); let f = false, w = false;
    for (const p of pads) {
      p.buttons.forEach((b, i) => { if (b.pressed && GP[i]) s.add(isDs() ? GP[i] : { x: 'a', y: 'b' }[GP[i]] || GP[i]); });
      f ||= !!p.buttons[7]?.pressed; w ||= !!p.buttons[6]?.pressed;
      const [x = 0, y = 0] = p.axes; if (x < -.45) s.add('left'); if (x > .45) s.add('right'); if (y < -.45) s.add('up'); if (y > .45) s.add('down');
    }
    if ([...s].join() !== [...src.pad].join()) { src.pad = s; sync(); }
    if (f !== gpFast) fast(gpFast = f); if (w !== gpRew) rewind(gpRew = w);
  }
  requestAnimationFrame(pollPads);
}
requestAnimationFrame(pollPads);
const gpNote = () => { let n = 0; try { n = [...navigator.getGamepads()].filter(Boolean).length; } catch {}
  $('gp').textContent = n ? 'Gamepad collegato: i grilletti posteriori riavvolgono e accelerano.' : 'I gamepad funzionano appena li colleghi e premi un pulsante.'; };
addEventListener('gamepadconnected', gpNote); addEventListener('gamepaddisconnected', gpNote);

/* ---------- barra ---------- */
$('pause').onclick = () => { if (!paused) return halt(); setPaused(false); if (phone) fill(true); };
$('rew').onpointerdown = e => { if (!e.button) rewind(true); };
for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $('rew').addEventListener(t, () => rewind(false));
$('rew').onkeydown = e => { if (/Enter|Space/.test(e.code)) rewind(true); };
$('rew').onkeyup = $('rew').onblur = () => rewind(false);
$('save').onclick = () => saveState(slot).catch(fail);
$('load').onclick = () => loadState(slot).catch(fail);
$('reset').onclick = async () => { if (await ask('Riavviare il gioco? I progressi non salvati si perdono.', 'Riavvia')) { setPaused(false); game?.restart(); } };
/* Console a tutto schermo: automatica sui telefoni, a richiesta altrove. */
const phone = matchMedia('(pointer:coarse)').matches;
const filled = () => document.body.classList.contains('fill');
function fill(on) {
  if (on === filled()) return;
  document.body.classList.toggle('fill', on);
  if (on) { $('sheetbar').append($('bar')); if (!hosted) history.pushState({ gioco: 1 }, ''); }   // il tasto Indietro esce dal gioco, non dal sito
  else { $('sheet').close(); $('stage').insertBefore($('bar'), $('msg')); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); scrollTo(0, 0); }
  release(); fit();
}
function exitGame() {
  if (!filled()) return;
  if (!hosted && history.state?.gioco) return history.back();   // il resto lo fa popstate
  fill(false);
  halt().then(persist).then(() => saveState(0, true)).then(() => cloudSync()).catch(fail);
}
addEventListener('popstate', () => { if (filled()) { fill(false); halt().then(persist).then(() => saveState(0, true)).then(() => cloudSync()).catch(fail); } });
$('full').onclick = async () => {
  try { if (document.fullscreenElement) await document.exitFullscreen(); else await document.documentElement.requestFullscreen({ navigationUI: 'hide' }); } catch {}
  if (!phone) fill(!filled()); else $('sheet').close();
};
onTap($('menu'), async () => { $('sheet').querySelector('h2').textContent = rom?.name || ''; await halt(); if (!$('sheet').open && filled()) $('sheet').showModal(); });
$('ver').textContent = 'Versione ' + VERSION;
$('sheet').onclose = () => { if (filled() && paused && !busy && !$('ask').open && !$('lib').open) setPaused(false); };
$('sheet').onclick = e => { if (e.target === $('sheet') || e.target.id === 'resume') $('sheet').close(); };
$('quit').onclick = exitGame;
for (const i of ['save', 'load']) $(i).addEventListener('click', () => $('sheet').close());
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !phone && filled()) fill(false); fit(); setTimeout(fit, 250); });
/* Un tocco vale quando il dito si solleva sul pulsante (o poco fuori): iPhone annulla il "click"
   se il dito si sposta anche di poco. Il click resta per tastiera e lettori di schermo. */
function onTap(b, fn) {
  let id = null;
  b.addEventListener('pointerdown', e => { id = e.button || b.disabled ? null : e.pointerId; });
  b.addEventListener('pointercancel', () => { id = null; });
  b.addEventListener('pointerup', e => {
    if (e.pointerId !== id) return; id = null;
    const r = b.getBoundingClientRect(), m = 14;
    if (e.clientX > r.left - m && e.clientX < r.right + m && e.clientY > r.top - m && e.clientY < r.bottom + m) { b.tapped = performance.now(); fn(); }
  });
  b.addEventListener('click', () => { if (performance.now() - (b.tapped || -1e4) > 600) fn(); });
}
/* Velocità: un tocco apre la scelta, tenendo premuto si accelera finché non si lascia. */
const SPEEDS = [.25, .5, .75, 1, 1.5, 2, 3, 4];
let speedBtn = null;
function closeSpeed() { $('speed').hidden = true; speedBtn?.setAttribute('aria-expanded', 'false'); speedBtn = null; }
function openSpeed(btn) {
  if (speedBtn) return closeSpeed();
  speedBtn = btn; btn.setAttribute('aria-expanded', 'true');
  $('speed').querySelector('div').replaceChildren(...SPEEDS.map(v => { const o = el('button', { textContent: num(v) + '×', ariaPressed: String(v === base) }); onTap(o, () => { chooseSpeed(v); closeSpeed(); }); return o; }));
  const box = $('speed'), r = btn.getBoundingClientRect(); box.hidden = false;
  const w = box.offsetWidth, h = box.offsetHeight, below = r.bottom + 8 + h <= innerHeight;
  box.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2)) + 'px';
  box.style.top = Math.max(8, below ? r.bottom + 8 : r.top - h - 8) + 'px';
}
addEventListener('pointerdown', e => { if (speedBtn && !e.target.closest('#speed,#ff,#qff')) closeSpeed(); }, true);
for (const t of ['resize', 'scroll']) addEventListener(t, () => { if (!filled()) closeSpeed(); }, { passive: true });   // a tutto schermo iPhone li genera da solo
addEventListener('orientationchange', closeSpeed);
addEventListener('keydown', e => { if (e.code === 'Escape') closeSpeed(); });
for (const i of ['ff', 'qff']) {
  const b = $(i); let timer = 0, held = false;
  b.onpointerdown = e => { if (e.button || b.disabled) return; held = false; timer = setTimeout(() => { held = true; closeSpeed(); fast(true); }, 350); };
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, () => { clearTimeout(timer); if (boost && held) fast(false); });
  onTap(b, () => { if (held) { held = false; return; } openSpeed(b); });
}
$('qrew').onpointerdown = e => { e.preventDefault(); rewind(true); };
for (const t of ['pointerup', 'pointerleave', 'pointercancel']) $('qrew').addEventListener(t, () => rewind(false));
document.addEventListener('touchmove', e => { if (filled() && !e.target.closest('dialog,#speed')) e.preventDefault(); }, { passive: false });
document.addEventListener('dblclick', e => { if (filled()) e.preventDefault(); });

// lo schermo resta acceso mentre si gioca
let lock = null;
async function awake() { try { if (game && !paused && !document.hidden) lock ??= await navigator.wakeLock?.request('screen'); else { lock?.release(); lock = null; } lock?.addEventListener('release', () => { lock = null; }); } catch {} }
setInterval(awake, 5000);

$('vol').value = prefs.vol;
$('vol').oninput = e => { prefs.vol = +e.target.value; keep(); game?.volume(prefs.vol / 100); };
$('file').onchange = e => { const f = [...e.target.files]; e.target.value = ''; addFiles(f).catch(fail); };
$('power').onclick = () => resume({ id: next.id, demo: next.demo }).catch(fail);
document.querySelectorAll('[data-open]').forEach(b => { b.onclick = () => $('file').click(); });
const openLib = () => { $('lib').showModal(); $('sheet').close(); };
$('mine').onclick = $('mine2').onclick = $('mine3').onclick = openLib;
$('libclose').onclick = () => $('lib').close();
$('lib').onclick = e => { if (e.target === $('lib')) $('lib').close(); };
$('lib').onclose = () => { if (filled() && paused && !busy) setPaused(false); };

/* ---------- trascinamento ---------- */
let depth = 0;
addEventListener('dragenter', e => { if (e.dataTransfer?.types.includes('Files')) { depth++; $('drop').hidden = false; } });
addEventListener('dragleave', () => { if (depth && !--depth) $('drop').hidden = true; });
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); depth = 0; $('drop').hidden = true; if (e.dataTransfer.files.length) addFiles([...e.dataTransfer.files]).catch(fail); });

/* ---------- schermo: multipli interi di pixel, quando ci stanno ---------- */
let dsLayout = 'Top/Bottom';
function fit() {
  const ds = isDs(); $('unit').classList.toggle('ds', ds);
  const gb = rom && rom.ext !== 'gba'; let w = ds ? 256 : gb ? 160 : 240, h = ds ? 384 : gb ? 144 : 160; const full = filled();
  const tall = innerWidth <= innerHeight && (full || innerWidth <= 860), low = innerHeight <= 520, dpr = devicePixelRatio || 1, box = $('unit').clientWidth;
  const cs = getComputedStyle($('unit')), pt = parseFloat(cs.paddingTop), pb = parseFloat(cs.paddingBottom);
  if (ds && full && tall) return size(Math.min(innerWidth / 256, (innerHeight - pt - pb - $('pad').offsetHeight - 58) / 384), 256, 384, dpr);
  const aw = full ? (tall ? innerWidth : box - 2 * Math.max(146, innerWidth * .16) - 34) : tall ? box - 52 : box - 2 * Math.max(150, innerWidth * .17);
  const ah = full ? (tall ? innerHeight * .5 - pt : innerHeight - pt - pb - (low ? 0 : 40)) : tall ? Math.max(240, innerHeight * .55) : Math.max(300, innerHeight * .68);
  // in orizzontale gli schermi DS stanno uno sopra l'altro o affiancati: vince la disposizione più grande
  const side = ds && full && Math.min(aw / 512, ah / 192) > Math.min(aw / 256, ah / 384);
  if (side) { w = 512; h = 192; }
  size(Math.min(aw / w, ah / h), w, h, dpr);
}
function size(k, w, h, dpr) {
  const full = filled(), lay = w === 512 ? 'Left/Right' : 'Top/Bottom';
  if (lay !== dsLayout) { dsLayout = lay; if (isDs()) game?.option('melonds_screen_layout', lay); }
  const snap = Math.floor(k * dpr) / dpr; if (snap > k * (full && phone ? .97 : .86)) k = snap;
  $('lcd').style.setProperty('--w', w * k + 'px'); $('lcd').style.setProperty('--h', h * k + 'px'); $('lcd').style.setProperty('--px', k + 'px');
}
new ResizeObserver(() => fit()).observe($('unit')); addEventListener('resize', fit);

/* ---------- aspetto e tasti ---------- */
const NAMES = { Enter: 'Invio', Backspace: 'Cancella', Space: 'Spazio', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', ShiftLeft: 'Maiusc sx', ShiftRight: 'Maiusc dx' };
let layout = null; navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; drawKeys(); }).catch(() => {});
const keyName = c => NAMES[c] || layout?.get(c)?.toUpperCase() || c.replace(/^(Key|Digit)/, '').replace('Numpad', 'Num ');
function drawKeys() {
  $('keys').replaceChildren(...Object.keys(KEYS).map(k => el('button', { id: 'k-' + k, className: waiting === k ? 'wait' : '', onclick: () => { waiting = waiting === k ? null : k; drawKeys(); } },
    LABEL[k], el('kbd', { textContent: waiting === k ? 'Premi…' : keyName(prefs.keys[k]) }))));
}
$('keyreset').onclick = () => { prefs.keys = { ...KEYS }; waiting = null; keep(); drawKeys(); };
function drawShells() {
  $('stage').dataset.shell = $('games').dataset.shell = prefs.shell;
  $('shells').replaceChildren(...['viola', 'lampone', 'turchese', 'grafite', 'bianco'].map(s => {
    const b = el('button', { ariaLabel: 'Scocca ' + s, title: s, ariaPressed: String(s === prefs.shell), onclick: () => { prefs.shell = s; keep(); drawShells(); } }); b.dataset.shell = s; return b; }));
}
for (const [id, k, opt] of [['gbpal', 'gbpal', 'mgba_gb_colors'], ['cc', 'cc', 'mgba_color_correction']]) {
  $(id).value = prefs[k]; $(id).onchange = e => { prefs[k] = e.target.value; keep(); if (!isDs()) game?.option(opt, prefs[k]); };
}
$('lcdgrid').checked = prefs.grid; $('grid').hidden = !prefs.grid;
$('lcdgrid').onchange = e => { prefs.grid = e.target.checked; $('grid').hidden = !prefs.grid; keep(); };

if (!hosted && clientId) Cloud.prepare(clientId).catch(e => cloudUi(e.message));
cloudUi();
if (Cloud.on) {
  // chi era già entrato con una versione precedente non ha ancora l'indirizzo salvato: serve al rinnovo
  if (prefs.owner && !prefs.email && !hosted) Cloud.who().then(u => { if (u.permissionId === prefs.owner) { prefs.email = u.emailAddress || ''; keep(); } }).catch(() => {});
  cloudSync();
} else if (!hosted && clientId && prefs.owner && window.TASCABILE.silentLogin) Cloud.renew(clientId, prefs.email, () => !busy && !game && !document.querySelector('dialog[open]'));
if (!hosted && 'serviceWorker' in navigator && location.protocol === 'https:' || location.hostname === 'localhost' && !hosted) navigator.serviceWorker?.register('sw.js').catch(() => {});
drawKeys(); drawShells(); fit(); shelf().catch(fail); slots().catch(fail);
}
