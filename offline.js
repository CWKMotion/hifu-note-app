const cacheName = 'hifu-offline-v10';
const assets = ['index.html', 'head.js', 'app.webmanifest', 'icon.png', 'female-photo.jpg', 'shots.xlsx'].map(path => new URL(path, self.registration.scope).href);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets.map(url => new Request(url, {cache: "reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', event => {
  const address = event.request.mode === 'navigate' ? assets[0] : event.request.url;
  if (event.request.method === 'GET' && assets.includes(address)) {
    event.respondWith(caches.open(cacheName).then(async cache =>
      (await cache.match(address)) || fetch(event.request)));
  }
});
