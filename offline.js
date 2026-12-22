// Install one complete release before handing it to an existing installation.
const release = 'rigid-13';
const cacheName = 'hifu-offline-' + release;
const scope = self.registration.scope;
const resources = ['index.html', 'head.js', 'female-surface.js', 'app.webmanifest', 'icon.png', 'female-clay.jpg', 'shots.xlsx'];
const addresses = resources.map(path => new URL(path, scope).href);

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await Promise.all(addresses.map(async address => {
      const url = new URL(address);
      url.searchParams.set('build', release);
      const response = await fetch(url, {cache: 'no-store'});
      if (!response.ok) throw new Error('Incomplete release');
      await cache.put(address, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
    const pages = await self.clients.matchAll({type:'window'});
    // Only refresh the explicitly opened update link, never interrupt another tab's drawing.
    for (const page of pages) {
      const url = new URL(page.url);
      if (url.href.startsWith(scope) && url.searchParams.get('update') === release) {
        url.searchParams.delete('update');
        url.searchParams.set('build', release);
        void page.navigate(url.href).catch(() => {});
      }
    }
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const path = url.origin + url.pathname;
  const address = path === scope ? addresses[0] : path;
  if (!addresses.includes(address)) return;
  // An older page can still ask for its own script during handover.
  const requestedBuild = url.searchParams.get('build');
  if (requestedBuild && requestedBuild !== release) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    return await cache.match(address) || fetch(event.request);
  })());
});
