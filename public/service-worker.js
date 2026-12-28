const CACHE_PREFIX = 'calisthenics-offline-';
let currentCacheName = '';

const getBuildCacheName = async () => {
  const response = await fetch('/asset-manifest.json', { cache: 'no-store' });
  if (!response.ok) throw new Error('The offline app manifest could not be loaded.');
  const manifest = await response.json();
  const entrypoint = (manifest.entrypoints || []).find((asset) => asset.endsWith('.js')) || 'current';
  return `${CACHE_PREFIX}${encodeURIComponent(entrypoint)}`;
};

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const manifestResponse = await fetch('/asset-manifest.json');
    if (!manifestResponse.ok) throw new Error('The offline app manifest could not be loaded.');
    const manifest = await manifestResponse.json();
    const entrypoint = (manifest.entrypoints || []).find((asset) => asset.endsWith('.js')) || 'current';
    currentCacheName = `${CACHE_PREFIX}${encodeURIComponent(entrypoint)}`;
    const cache = await caches.open(currentCacheName);
    const assets = [
      '/',
      '/index.html',
      ...(manifest.entrypoints || []),
      ...Object.values(manifest.files || {}),
    ]
      .filter((asset) => typeof asset === 'string' && !asset.endsWith('.map'))
      .filter((asset) => !asset.endsWith('/service-worker.js'))
      .map((asset) => new URL(asset, self.location.origin).pathname);
    await cache.addAll([...new Set(assets)]);
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      currentCacheName = await getBuildCacheName();
    } catch (error) {
      console.error('Unable to identify the installed app cache.', error);
    }
    const cacheNames = await caches.keys();
    if (currentCacheName) {
      await Promise.all(cacheNames
        .filter((name) => name.startsWith(CACHE_PREFIX) && name !== currentCacheName)
        .map((name) => caches.delete(name)));
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith((async () => {
    if (request.mode === 'navigate') {
      try {
        const response = await fetch(request);
        if (response.ok && currentCacheName) {
          const cache = await caches.open(currentCacheName);
          await cache.put('/index.html', response.clone());
        }
        if (response.ok) return response;
        return (await caches.match('/index.html')) || response;
      } catch (error) {
        const cachedIndex = await caches.match('/index.html');
        if (cachedIndex) return cachedIndex;
        throw error;
      }
    }

    const cached = await caches.match(request);
    if (cached) return cached;

    const response = await fetch(request);
    if (response.ok && currentCacheName) {
      const cache = await caches.open(currentCacheName);
      await cache.put(request, response.clone());
    }
    return response;
  })());
});
