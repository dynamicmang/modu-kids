// Network first: reopening a game online receives published changes, without reloading active play.
const VERSION = '2026.12.04.1';
const ROOT = new URL('./', self.location.href);
const PREFIX = `modu-kids:${ROOT.pathname}:`;
const CACHE = PREFIX + VERSION;
const CORE = [
  './index.html', './assets/home.css', './assets/shared.css', './assets/app.js', './assets/data.js', './assets/updates.js', './assets/parent.js',
  './manifest.webmanifest', './assets/icon.svg', './assets/icon-192.png', './assets/icon-512.png',
  './xmas-tree/xmas-tree.html', './xmas-tree/manifest.webmanifest',
  './xmas-tree/icon-192.png', './xmas-tree/icon-512.png',
  './yogijogi/yogijogi.html', './language-playground/language-playground.html'
].map(path => new URL(path, ROOT).href);
const KNOWN = new Set(CORE);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(CORE.map(url => new Request(url, { cache: 'reload' })))).then(() => { if (!self.registration.active) return self.skipWaiting(); }));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
function cacheKey(request) {
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return null;
  if (url.pathname === ROOT.pathname) url.pathname += 'index.html';
  url.search = ''; url.hash = '';
  return KNOWN.has(url.href) ? url.href : null;
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const key = cacheKey(event.request);
  if (!key) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const response = await fetch(new Request(event.request, { cache: 'no-cache' }));
      if (response.ok) {
        await cache.put(key, response.clone()).catch(() => {});
        return response;
      }
      // A temporary hosting error should not hide a previously saved game.
      if (response.status >= 500) return (await cache.match(key)) || response;
      return response;
    } catch {
      return (await cache.match(key)) || Response.error();
    }
  })());
});
self.addEventListener('message', event => {
  const type = event.data?.type;
  if (type === 'CHECK_PLAYING' || type === 'APPLY_UPDATE') {
    event.waitUntil((async () => {
      const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const playing = clients.some(client => {
        const url = new URL(client.url);
        return url.origin === ROOT.origin && CORE.some(path => /\/(?:xmas-tree|yogijogi|language-playground)\/[^/]+\.html$/.test(path) && new URL(path).pathname === url.pathname);
      });
      const accepted = type === 'APPLY_UPDATE' && !playing;
      event.ports[0]?.postMessage({ playing, accepted, version: VERSION });
      if (accepted) await self.skipWaiting();
    })());
    return;
  }
  if (type !== 'OFFLINE_STATUS') return;
  event.waitUntil(caches.open(CACHE).then(async cache => {
    const saved = await Promise.all(CORE.map(url => cache.match(url)));
    event.ports[0]?.postMessage({ ready: saved.every(Boolean), version: VERSION });
  }));
});
