const CACHE_NAME = 'calisthenics-offline-v1';

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const manifestResponse = await fetch('/asset-manifest.json');
    if (!manifestResponse.ok) throw new Error('The offline app manifest could not be loaded.');
    const manifest = await manifestResponse.json();
    const cache = await caches.open(CACHE_NAME);
    const assets = [
      '/',
      '/index.html',
      ...(manifest.entrypoints || []),
      ...Object.values(manifest.files || {}),
    ]
      .filter((asset) => typeof asset === 'string' && !asset.endsWith('.map'))
      .map((asset) => new URL(asset, self.location.origin).pathname);
    await cache.addAll([...new Set(assets)]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const cacheNames = await caches.keys();
    await Promise.all(cacheNames
      .filter((name) => name.startsWith('calisthenics-offline-') && name !== CACHE_NAME)
      .map((name) => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (request.mode === 'navigate') {
      return (await cache.match('/index.html')) || fetch(request);
    }

    const cached = await cache.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  })());
});
