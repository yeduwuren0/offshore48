import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';

function pwaPrecachePlugin(): Plugin {
  return {
    name: 'offshore48-pwa-precache',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(outDir)) return;
      const files: string[] = [];
      let totalBytes = 0;
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else {
            const rel = './' + path.relative(outDir, full).replace(/\\/g, '/');
            if (rel !== './sw.js' && !rel.endsWith('.map')) {
              files.push(rel);
              totalBytes += fs.statSync(full).size;
            }
          }
        }
      };
      walk(outDir);
      files.sort();
      const digest = crypto.createHash('sha256');
      for (const f of files) {
        const st = fs.statSync(path.join(outDir, f.slice(2)));
        digest.update(`${f}:${st.size}:${Math.floor(st.mtimeMs)}|`);
      }
      const hash = digest.digest('hex').slice(0, 10);
      const swCode = `// Generated precache Service Worker (offshore48-v2-${hash})
const CACHE_PREFIX = 'offshore48-v2-';
const CACHE_NAME = CACHE_PREFIX + '${hash}';
const PRECACHE_URLS = ${JSON.stringify(['./', ...files])};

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
`;
      fs.writeFileSync(path.join(outDir, 'sw.js'), swCode);
      const mib = (totalBytes / (1024 * 1024)).toFixed(2);
      console.log(`[OK] PWA precache Service Worker generated (${files.length} assets, ${mib} MiB cached offline, cache=${hash})`);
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
