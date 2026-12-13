// Generated precache Service Worker (offshore48-v2-9b2519a220)
const CACHE_PREFIX = 'offshore48-v2-';
const CACHE_NAME = CACHE_PREFIX + '9b2519a220';
const PRECACHE_URLS = ["./","./assets/index-Bx4f_Uqk.js","./assets/index-Dx66QLhZ.css","./assets/maplibre-Dj2n75st.js","./index.html","./media/basemaps/sat-core.webp","./media/basemaps/sat-fjz.webp","./media/basemaps/sat-hub.webp","./media/basemaps/sat-lingshui.webp","./media/basemaps/sat-qingshui.webp","./media/basemaps/sat-town.webp","./media/basemaps/topo-core.webp","./media/basemaps/topo-lingshui.webp","./media/fonts.css","./media/fonts/ibm-plex-mono-400.woff2","./media/fonts/ibm-plex-mono-500.woff2","./media/fonts/newsreader-normal.woff2","./media/fonts/noto-sans-sc-sub.woff2","./media/photos/binhe-night-market-1.webp","./media/photos/binhe-night-market-2.webp","./media/photos/binhe-night-market-3.webp","./media/photos/daidai-south.webp","./media/photos/daidai-sunrise.webp","./media/photos/fjz-1.webp","./media/photos/fjz-2.webp","./media/photos/lingshui-railway-2024.webp","./media/photos/monkey-island-1.webp","./media/photos/monkey-island-2.webp","./media/photos/monkey-island-3.webp","./media/photos/nasa-lagoons.webp","./media/photos/suanfen-1.webp","./media/photos/suanfen-2.webp","./media/photos/xincun-rafts-1.webp","./media/photos/xincun-rafts-2.webp","./media/photos/xincun-rafts-close-2013.webp"];

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
      .then(() => self.clients.matchAll({ includeUncontrolled: true }))
      .then((clients) => clients.forEach((c) => c.postMessage({ type: 'OFFLINE_READY', cache: CACHE_NAME })))
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-cache' }).catch(() => caches.match('./index.html', { ignoreSearch: true }))
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, clone));
        }
        return res;
      });
    })
  );
});
