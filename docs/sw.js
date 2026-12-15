// Generated tiered precache Service Worker (offshore48-v2-a19c10690f0e)
const CACHE_PREFIX = 'offshore48-v2-';
const CACHE_NAME = CACHE_PREFIX + 'a19c10690f0e';
const CORE_URLS = ["./","./assets/App-DZaCizBD.js","./assets/App-T2VDWQul.css","./assets/bay-screen-BFnDp2Gq.webp","./assets/headline-CAojyMGN.woff2","./assets/index-BLPCX1W9.css","./assets/index-CRWV2_y3.js","./assets/maplibre-Dj2n75st.js","./index.html","./media/fonts.css","./media/fonts/ibm-plex-mono-400.woff2","./media/fonts/ibm-plex-mono-500.woff2","./media/fonts/newsreader-normal.woff2","./media/fonts/noto-sans-sc-sub.woff2"];
const HD_URLS = ["./assets/art-fenjiezhou-BEBA2UJs.webp","./assets/art-lian-lagoon-B8IIwV-f.webp","./assets/art-nanwan-cableway-DclAyCbK.webp","./assets/art-xincun-rafts-D6f7oR6y.webp","./assets/binhe-night-market-2-H35Qk7Lz.webp","./assets/binhe-night-market-3-R2XITgx6.webp","./assets/daidai-south-CNxrZoLi.webp","./assets/daidai-sunrise-Dzj3TYg7.webp","./assets/fjz-1-BmPdDqVM.webp","./assets/fjz-2-CSfkl7k4.webp","./assets/lingshui-railway-2024-DkxfuYyQ.webp","./assets/monkey-island-1-DRH9i0pz.webp","./assets/monkey-island-2-Bf9APjGh.webp","./assets/monkey-island-3-B0OU9_2Z.webp","./assets/nasa-lagoons-Df6HMu1g.webp","./assets/suanfen-1-BWA3l3qM.webp","./assets/suanfen-2-BjvSpbk_.webp","./assets/xincun-rafts-1-Dqd5MCw-.webp","./assets/xincun-rafts-2-BE7QrTOK.webp","./assets/xincun-rafts-close-2013-0SYvRFgM.webp","./media/art/art-fenjiezhou.webp","./media/art/art-lian-lagoon.webp","./media/art/art-nanwan-cableway.webp","./media/art/art-xincun-rafts.webp","./media/basemaps/sat-core.webp","./media/basemaps/sat-fjz.webp","./media/basemaps/sat-hub.webp","./media/basemaps/sat-lingshui.webp","./media/basemaps/sat-qingshui.webp","./media/basemaps/sat-town.webp","./media/basemaps/topo-core.webp","./media/basemaps/topo-lingshui.webp","./media/photos/binhe-night-market-1.webp","./media/photos/binhe-night-market-2.webp","./media/photos/binhe-night-market-3.webp","./media/photos/daidai-south.webp","./media/photos/daidai-sunrise.webp","./media/photos/fjz-1.webp","./media/photos/fjz-2.webp","./media/photos/lingshui-railway-2024.webp","./media/photos/monkey-island-1.webp","./media/photos/monkey-island-2.webp","./media/photos/monkey-island-3.webp","./media/photos/nasa-lagoons.webp","./media/photos/suanfen-1.webp","./media/photos/suanfen-2.webp","./media/photos/xincun-rafts-1.webp","./media/photos/xincun-rafts-2.webp","./media/photos/xincun-rafts-close-2013.webp"];

async function populate(cache, urls) {
  const pending = urls.slice();
  const missing = [];
  async function worker() {
    while (pending.length) {
      const u = pending.shift();
      try {
        if (await cache.match(u)) continue;
        // Vite asset names already contain their content hash.
        const res = await fetch(u, { cache: u.startsWith('./assets/') ? 'force-cache' : 'no-cache', priority: 'low' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        await cache.put(u, res);
      } catch { missing.push(u); }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  return missing;
}

async function fill(cache, urls) {
  let missing = await populate(cache, urls);
  if (missing.length) missing = await populate(cache, missing);
  return missing.length === 0;
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (!await fill(cache, CORE_URLS)) throw new Error('Incomplete offline app shell');
    await self.skipWaiting();
  })());
});

let warming;
async function warmMedia() {
  if (warming) return warming;
  warming = (async () => {
    const cache = await caches.open(CACHE_NAME);
    if (!await fill(cache, HD_URLS)) return;
    const clients = await self.clients.matchAll({ includeUncontrolled: true });
    for (const client of clients) client.postMessage({ type: 'OFFLINE_READY', cache: CACHE_NAME });
  })().finally(() => { warming = undefined; });
  return warming;
}

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', (event) => {
  if (event.data?.type === 'WARM_MEDIA') event.waitUntil(warmMedia());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(self.registration.scope)) return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        const response = await fetch(req, { cache: 'no-cache' }).catch(() => null);
        if (response && response.status < 500) return response;
        const cache = await caches.open(CACHE_NAME);
        return (await cache.match('./index.html')) || response || new Response('Offline', { status: 503 });
      })()
    );
    return;
  }

  event.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) return hit;
      return fetch(req)
        .then((res) => {
          if (res.ok) {
            const clone = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(req, clone));
          }
          return res;
        })
        .catch(() => new Response('Offline', { status: 503, statusText: 'Offline' }));
    })
  );
});
