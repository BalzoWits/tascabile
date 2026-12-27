/* Cloud: accesso con Google e copia dei dati nella cartella riservata all'app
   del Google Drive dell'utente (ambito drive.appdata: il resto del Drive non è visibile).
   Ogni voce è un file "archivio/chiave" con la data in appProperties.t. */
const Cloud = (() => {
  const SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
  const API = 'https://www.googleapis.com/drive/v3/', UP = 'https://www.googleapis.com/upload/drive/v3/';
  let token = null, client = null;
  try { const s = JSON.parse(sessionStorage.getItem('tascabile-g') || 'null'); if (s?.exp > Date.now() + 60e3) token = s; } catch {}
  const remember = t => { token = t; try { t ? sessionStorage.setItem('tascabile-g', JSON.stringify(t)) : sessionStorage.removeItem('tascabile-g'); } catch {} };

  class Expired extends Error {}
  async function call(url, o = {}) {
    if (!token || token.exp < Date.now()) { remember(null); throw new Expired('Accesso Google scaduto'); }
    const r = await fetch(url, { ...o, headers: { ...o.headers, Authorization: 'Bearer ' + token.v } });
    if (r.status === 401) { remember(null); throw new Expired('Accesso Google scaduto'); }
    if (!r.ok) throw new Error('Google Drive ha risposto ' + r.status);
    return r;
  }

  // Carica prima la libreria: il popup deve aprirsi subito al clic.
  let lib;
  const prepare = id => lib ??= new Promise((ok, no) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client';
    s.onload = () => { client = google.accounts.oauth2.initTokenClient({ client_id: id, scope: SCOPE, callback() {} }); ok(); };
    s.onerror = () => { lib = null; no(new Error('Google non raggiungibile')); };
    document.head.append(s);
  });
  const login = () => new Promise((ok, no) => {
    if (!client) return no(new Error('Google non è ancora pronto, riprova'));
    client.callback = r => {
      if (r.error || !google.accounts.oauth2.hasGrantedAllScopes(r, SCOPE)) return no(new Error('permesso non concesso'));
      remember({ v: r.access_token, exp: Date.now() + (r.expires_in - 60) * 1000 }); ok();
    };
    client.error_callback = e => no(new Error(e.type === 'popup_failed_to_open' ? 'il browser ha bloccato la finestra di Google' : 'accesso annullato'));
    client.requestAccessToken({ prompt: '' });
  });
  const logout = () => remember(null);
  const who = async () => (await (await call(API + 'about?fields=user(displayName,permissionId)')).json()).user;

  /* formato: [lunghezza testata u32][testata JSON][immagine][dati], tutto in gzip */
  const pipe = (b, s) => new Response(b.stream().pipeThrough(s)).arrayBuffer();
  async function pack(rec) {
    const { data, pic, ...meta } = rec, h = new TextEncoder().encode(JSON.stringify({ ...meta, pic: pic?.size || 0 }));
    return new Blob([await pipe(new Blob([new Uint32Array([h.length]), h, ...(pic ? [pic] : []), data]), new CompressionStream('gzip'))]);
  }
  async function unpack(blob) {
    const b = await pipe(blob, new DecompressionStream('gzip')), n = new DataView(b).getUint32(0, true);
    const { pic, ...meta } = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))), at = 4 + n;
    return { ...meta, data: new Uint8Array(b.slice(at + pic)), ...(pic ? { pic: new Blob([b.slice(at, at + pic)], { type: 'image/png' }) } : {}) };
  }

  // La cartella è comune a tutte le app dello stesso progetto Google: si toccano solo i file con questo prefisso.
  const PRE = 'tascabile/';
  async function list() {
    const map = new Map(); let page = '';
    do {
      const j = await (await call(`${API}files?spaces=appDataFolder&pageSize=1000&fields=nextPageToken,files(id,name,appProperties)${page && '&pageToken=' + encodeURIComponent(page)}`)).json();
      for (const f of j.files) {
        if (!f.name.startsWith(PRE)) continue;
        const n = f.name.slice(PRE.length), t = +f.appProperties?.t || 0, o = map.get(n); if (!o || t > o.t) map.set(n, { id: f.id, t });
      }
      page = j.nextPageToken || '';
    } while (page);
    return map;
  }
  async function push(name, rec, id) {
    const body = await pack(rec), meta = { appProperties: { t: String(rec.t) }, ...(id ? {} : { name: PRE + name, parents: ['appDataFolder'] }) };
    const r = await call(`${UP}files${id ? '/' + id : ''}?uploadType=resumable`, { method: id ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(meta) });
    await call(r.headers.get('Location'), { method: 'PUT', body });
  }
  const pull = async id => unpack(await (await call(`${API}files/${id}?alt=media`)).blob());
  const erase = id => call(`${API}files/${id}`, { method: 'DELETE' });

  /* Confronta le date locali e remote con quelle dell'ultima sincronizzazione (base).
     Cambiato da un solo lato: si copia. Da entrambi: decide choose(). Mai cancellazioni implicite. */
  async function sync({ local, base, read, write, choose, locked, saveBase, want = () => true }) {
    const remote = await list(); let deferred = 0;
    for (const name of new Set([...local.keys(), ...remote.keys()])) {
      if (!want(name)) continue;
      const l = local.get(name) || 0, r = remote.get(name), rt = r?.t || 0, b = base[name] || 0;
      if (l === rt) { base[name] = l; continue; }
      let up = !rt || (l && rt === b) ;
      if (!up && l && l !== b) {                       // conflitto
        if (locked(name)) { deferred++; continue; }
        up = await choose(name, l, rt);
      }
      if (up) { const rec = await read(name); if (!rec) continue; await push(name, rec, r?.id); base[name] = rec.t; }
      else { if (locked(name)) { deferred++; continue; } const rec = await pull(r.id); await write(name, { ...rec, t: rt }); base[name] = rt; }
      saveBase();
    }
    saveBase();
    return deferred;
  }
  async function forget(test) { for (const [name, f] of await list()) if (test(name)) await erase(f.id); }
  return { prepare, login, logout, who, sync, forget, Expired, get on() { return !!token && token.exp > Date.now(); } };
})();
