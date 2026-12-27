/* Uso offline. Prima la rete, così gli aggiornamenti arrivano subito; il core (4,6 MB) prima dalla cache.
   Se cambi i file in core/, cambia anche il numero di versione. */
const V = 'tascabile-1';
const FILES = ['./', 'style.css', 'config.js', 'sync.js', 'emu.js', 'app.js', 'app.webmanifest', 'icons/192.png', 'demo/lucciole.png', 'demo/lucciole.gba', 'core/mgba_libretro.js', 'core/mgba_libretro.wasm'];
addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES)).then(() => skipWaiting())));
addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('tascabile-') && x !== V).map(x => caches.delete(x)))).then(() => clients.claim())));
addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const net = async () => { const r = await fetch(e.request, { cache: 'no-cache' }); if (r.ok) { const c = r.clone(); e.waitUntil(caches.open(V).then(x => x.put(e.request, c))); } return r; };
  e.respondWith(u.pathname.includes('/core/') ? caches.match(e.request).then(r => r || net()) : net().catch(async () => (await caches.match(e.request, { ignoreSearch: true })) || Response.error()));
});
