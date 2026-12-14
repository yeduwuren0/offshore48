import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

const CORE_BASEMAPS = new Set([
  './media/basemaps/sat-lingshui.webp',
  './media/basemaps/topo-lingshui.webp',
  './media/basemaps/sat-core.webp',
  './media/basemaps/topo-core.webp',
]);

function isCorePrecacheAsset(rel: string): boolean {
  if (rel === './index.html' || rel.startsWith('./assets/') || rel.startsWith('./media/fonts')) return true;
  if (CORE_BASEMAPS.has(rel)) return true;
  return false;
}

function pwaPrecachePlugin(): Plugin {
  return {
    name: 'offshore48-pwa-precache',
    apply: 'build',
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

async function warmHdAssets(cache) {
  const BATCH = 4;
  for (let i = 0; i < HD_URLS.length; i += BATCH) {
    const chunk = HD_URLS.slice(i, i + BATCH);
    await Promise.all(
      chunk.map(async (u) => {
        try {
          const hit = await cache.match(u, { ignoreSearch: true });
          if (!hit) {
            const res = await fetch(u);
            if (res.ok) await cache.put(u, res);
          }
        } catch {
          // Ignore transient offline errors during background HD warm-up
        }
      })
    );
  }
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  // Fast first-load: precache cover, app shell, fonts & base map immediately
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_URLS))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k))
      ))
      .then(() => self.clients.claim())
      .then(() => caches.open(CACHE_NAME).then((cache) => warmHdAssets(cache)))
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
