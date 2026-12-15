// Network first: reopening a game online receives published changes, without reloading active play.
const VERSION = '2026.12.10.31';
const ROOT = new URL('./', self.location.href);
const PREFIX = `modu-kids:${ROOT.pathname}:`;
const CACHE = PREFIX + VERSION;
const GAME_PAGES = [
  './xmas-tree/xmas-tree.html', './yogijogi/yogijogi.html',
  './language-playground/language-playground.html', './denis/summer.html', './pihen/sea.html'
].map(path => new URL(path, ROOT).href);
const CORE = [
  './index.html', './assets/fonts.css', './assets/home.css', './assets/shared.css', './assets/app.js', './assets/data.js', './assets/updates.js', './assets/parent.js',
  './manifest.webmanifest', './manifest.en.webmanifest', './assets/icon.svg', './assets/icon-192.png', './assets/icon-512.png',
  './xmas-tree/manifest.webmanifest',
  './xmas-tree/icon-192.png', './xmas-tree/icon-512.png',
  './denis/index.html', './denis/summer.css', './denis/summer.js',
  './pihen/index.html', './pihen/sea.css', './pihen/sea.js'
  // 쑥쑥 마을 is still being made locally: it is not saved for offline play until it is released.
].map(path => new URL(path, ROOT).href).concat(GAME_PAGES);
const KNOWN = new Set(CORE);
// The font pieces listed in assets/fonts.css. They never change under the same name, so they are served from the cache first.
const FONTS = new URL('assets/fonts/', ROOT).href;
async function fontFiles(cache) {
  const css = await (await cache.match(new URL('assets/fonts.css', ROOT).href))?.text() || '';
  return [...new Set([...css.matchAll(/url\(\.\/fonts\/([^)'"]+\.woff2)\)/g)].map(m => FONTS + m[1]))];
}
const GAMES = new Set(GAME_PAGES);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(async cache => {
    await cache.addAll(CORE.map(url => new Request(url, { cache: 'reload' })));
    // Reuse font pieces an older version already saved; download only the ones still missing.
    const missing = [];
    for (const url of await fontFiles(cache)) {
      const old = await caches.match(url);
      if (old) await cache.put(url, old); else missing.push(new Request(url));
    }
    await cache.addAll(missing);
  }).then(() => { if (!self.registration.active) return self.skipWaiting(); }));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(PREFIX) && key !== CACHE).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
function cacheKey(request) {
  const url = new URL(request.url);
  if (url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) return null;
  if (url.pathname === ROOT.pathname) url.pathname += 'index.html';
  url.search = ''; url.hash = '';
  return KNOWN.has(url.href) || (url.href.startsWith(FONTS) && url.pathname.endsWith('.woff2')) ? url.href : null;
}
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const key = cacheKey(event.request);
  if (!key) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (key.startsWith(FONTS)) {
      const saved = await cache.match(key);
      if (saved) return saved;
    }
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
        url.search = '';
        url.hash = '';
        return GAMES.has(url.href);
      });
      const accepted = type === 'APPLY_UPDATE' && !playing;
      event.ports[0]?.postMessage({ playing, accepted, version: VERSION });
      if (accepted) await self.skipWaiting();
    })());
    return;
  }
  if (type !== 'OFFLINE_STATUS') return;
  event.waitUntil(caches.open(CACHE).then(async cache => {
    const saved = await Promise.all([...CORE, ...await fontFiles(cache)].map(url => cache.match(url)));
    event.ports[0]?.postMessage({ ready: saved.every(Boolean), version: VERSION });
  }));
});
