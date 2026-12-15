import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

function isCorePrecacheAsset(rel: string): boolean {
  // Keep the interactive vector map usable even if an HD tile or photo times out.
  return rel === './index.html' || rel.startsWith('./media/fonts') ||
    (rel.startsWith('./assets/') && (/\.(js|css|woff2)$/.test(rel) || rel.includes('/bay-screen-')));
}

function pwaPrecachePlugin(): Plugin {
  return {
    name: 'offshore48-pwa-precache',
    apply: 'build',
    // Discover the two map modules with the page, instead of waiting for
    // the entry chunk to download, parse, and execute the dynamic import.
    transformIndexHtml(html, ctx) {
      const chunks = Object.values(ctx.bundle ?? {});
      return {
        html,
        tags: chunks.flatMap(chunk => {
          if (chunk.type !== 'chunk' || !['App', 'maplibre'].includes(chunk.name)) return [];
          return [{
            tag: 'link', attrs: { rel: 'modulepreload', crossorigin: '', href: './' + chunk.fileName },
          }];
        }),
      };
    },
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(outDir)) return;
      const files: string[] = [];
      let totalBytes = 0;
      let coreBytes = 0;
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else {
            const rel = './' + path.relative(outDir, full).replace(/\\/g, '/');
            if (rel !== './sw.js' && !rel.endsWith('.map')) {
              files.push(rel);
              const sz = fs.statSync(full).size;
              totalBytes += sz;
              if (isCorePrecacheAsset(rel)) coreBytes += sz;
            }
          }
        }
      };
      walk(outDir);
      files.sort();

      // Deterministic SHA-256 content hash (independent of file mtime so unchanged assets never churn caches)
      const digest = crypto.createHash('sha256');
      for (const f of files) {
        const buf = fs.readFileSync(path.join(outDir, f.slice(2)));
        const fileSha = crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);
        digest.update(`${f}:${fileSha}|`);
      }
      const hash = digest.digest('hex').slice(0, 12);

      const coreUrls = ['./', ...files.filter(isCorePrecacheAsset)];
      const hdUrls = files.filter((f) => !isCorePrecacheAsset(f));

      const swCode = `// Generated tiered precache Service Worker (offshore48-v2-${hash})
const CACHE_PREFIX = 'offshore48-v2-';
const CACHE_NAME = CACHE_PREFIX + '${hash}';
const CORE_URLS = ${JSON.stringify(coreUrls)};
const HD_URLS = ${JSON.stringify(hdUrls)};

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
`;
      fs.writeFileSync(path.join(outDir, 'sw.js'), swCode);
      const coreMib = (coreBytes / (1024 * 1024)).toFixed(2);
      const totalMib = (totalBytes / (1024 * 1024)).toFixed(2);
      console.log(
        `[OK] PWA tiered Service Worker generated (core=${coreUrls.length} files / ${coreMib} MiB, bg-hd=${hdUrls.length} files, total=${totalMib} MiB, content-hash=${hash})`
      );
    },
  };
}

export default defineConfig({
  base: './',
  publicDir: 'public',
  plugins: [preact(), pwaPrecachePlugin()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'es2022',
    sourcemap: true,
    assetsInlineLimit: 4096,
    chunkSizeWarningLimit: 1200,
    rollupOptions: {
      output: {
        manualChunks: {
          maplibre: ['maplibre-gl'],
        },
      },
    },
  },
  test: {
    environment: 'node',
  },
});
