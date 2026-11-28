const CACHE = 'lifesim-v6';
const FILES = [
  './index.html',
  './manifest.webmanifest',
  './world3d.js',
  'https://unpkg.com/three@0.160.0/build/three.module.js',
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
];
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// network-first: always pick up new deploys; cache is the offline fallback
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    // no-cache: revalidate with the server so GitHub Pages' 10-min HTTP cache never serves stale code
    fetch(e.request, { cache: 'no-cache' }).then(r => {
      const copy = r.clone();
      caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {});
      return r;
    }).catch(() => caches.match(e.request, { ignoreSearch: true }))
  );
});
