// Legacy tree-only worker: the root worker now manages all three games.
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => {
  event.waitUntil(caches.delete('banjjak-tree-v1').then(() => self.registration.unregister()));
});
