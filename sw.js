/** Service Worker：预缓存全部静态资源，离线可用。PRECACHE 由 tools/check-static.mjs --fix 生成 */

const VERSION = 'v1.3.0';
const CACHE = `studyquest-${VERSION}`;
const PRECACHE = [
    "./app/core/bank.js",
    "./app/core/chart.js",
    "./app/core/exam.js",
    "./app/core/grade.js",
    "./app/core/mathgen.js",
    "./app/core/session.js",
    "./app/core/sound.js",
    "./app/core/srs.js",
    "./app/core/stars.js",
    "./app/core/stats.js",
    "./app/core/text.js",
    "./app/data/chinese-g1t1.json",
    "./app/data/chinese-g1t2.json",
    "./app/data/chinese-g2t1.json",
    "./app/data/chinese-g2t2.json",
    "./app/data/chinese-g3t1.json",
    "./app/data/chinese-g3t2.json",
    "./app/data/chinese-g4t1.json",
    "./app/data/chinese-g4t2.json",
    "./app/data/chinese-g5t1.json",
    "./app/data/chinese-g5t2.json",
    "./app/data/chinese-g6t1.json",
    "./app/data/chinese-g6t2.json",
    "./app/data/english-gz-g3t1.json",
    "./app/data/english-gz-g3t2.json",
    "./app/data/english-gz-g4t1.json",
    "./app/data/english-gz-g4t2.json",
    "./app/data/english-gz-g5t1.json",
    "./app/data/english-gz-g5t2.json",
    "./app/data/english-gz-g6t1.json",
    "./app/data/english-gz-g6t2.json",
    "./app/data/english-pep-g3t1.json",
    "./app/data/english-pep-g3t2.json",
    "./app/data/english-pep-g4t1.json",
    "./app/data/english-pep-g4t2.json",
    "./app/data/english-pep-g5t1.json",
    "./app/data/english-pep-g5t2.json",
    "./app/data/english-pep-g6t1.json",
    "./app/data/english-pep-g6t2.json",
    "./app/data/index.json",
    "./app/data/math-g1t1.json",
    "./app/data/math-g1t2.json",
    "./app/data/math-g2t1.json",
    "./app/data/math-g2t2.json",
    "./app/data/math-g3t1.json",
    "./app/data/math-g3t2.json",
    "./app/data/math-g4t1.json",
    "./app/data/math-g4t2.json",
    "./app/data/math-g5t1.json",
    "./app/data/math-g5t2.json",
    "./app/data/math-g6t1.json",
    "./app/data/math-g6t2.json",
    "./app/main.js",
    "./app/router.js",
    "./app/store.js",
    "./app/styles/base.css",
    "./app/styles/tokens.css",
    "./app/styles/views.css",
    "./app/ui.js",
    "./app/version.js",
    "./app/views/home.js",
    "./app/views/me.js",
    "./app/views/parts.js",
    "./app/views/quiz.js",
    "./app/views/result.js",
    "./app/views/review.js",
    "./app/views/stats.js",
    "./app/views/subject.js",
    "./assets/icon-180.png",
    "./assets/icon-192.png",
    "./assets/icon-512.png",
    "./assets/icon-maskable-512.png",
    "./assets/icon.svg",
    "./index.html",
    "./manifest.webmanifest",
    "./package.json"
  ];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      try {
        const fresh = await fetch(request);
        cache.put(request, fresh.clone());
        return fresh;
      } catch {
        return (await cache.match(request)) || (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    try {
      const fresh = await fetch(request);
      if (fresh.ok) cache.put(request, fresh.clone());
      return fresh;
    } catch {
      return Response.error();
    }
  })());
});
