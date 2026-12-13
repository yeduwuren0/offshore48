import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { defineConfig, type Plugin } from 'vite';
import preact from '@preact/preset-vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const WARN_BYTES = Math.floor(5.75 * 1024 * 1024);
const MAX_BYTES = 6 * 1024 * 1024;

function offlineCspAndBudgetPlugin(): Plugin {
  return {
    name: 'offshore48-offline-csp-budget',
    apply: 'build',
    transformIndexHtml(html) {
      const csp = [
        "default-src 'none'",
        'img-src data: blob:',
        'font-src data:',
        "style-src 'unsafe-inline'",
        "script-src 'unsafe-inline'",
        'worker-src blob:',
        'child-src blob:',
        "connect-src 'none'",
      ].join('; ');
      return html.replace(
        '<meta name="theme-color"',
        `<meta http-equiv="Content-Security-Policy" content="${csp}" />\n  <meta name="theme-color"`
      );
    },
    closeBundle() {
      const outPath = path.resolve(__dirname, 'dist-offline/index.html');
      if (!fs.existsSync(outPath)) return;
      const bytes = fs.statSync(outPath).size;
      const mib = (bytes / (1024 * 1024)).toFixed(3);
      if (bytes >= MAX_BYTES) {
        throw new Error(`Offline single-file exceeded 6 MiB limit: ${bytes} bytes (${mib} MiB)`);
      }
      if (bytes >= WARN_BYTES) {
        console.warn(`[WARN] Offline single-file above 5.75 MiB threshold: ${bytes} bytes (${mib} MiB)`);
      } else {
        console.log(`[OK] Offline single-file size: ${bytes.toLocaleString()} bytes (${mib} MiB, headroom ${Math.round((MAX_BYTES - bytes) / 1024)} KiB)`);
      }
    },
  };
}

function pwaPrecachePlugin(): Plugin {
  return {
    name: 'offshore48-pwa-precache',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(__dirname, 'dist-pwa');
      if (!fs.existsSync(outDir)) return;
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else {
            const rel = './' + path.relative(outDir, full).replace(/\\/g, '/');
            if (rel !== './sw.js' && !rel.endsWith('.map')) files.push(rel);
          }
        }
      };
      walk(outDir);
      files.sort();
      const hash = crypto.createHash('sha256').update(files.join('|')).digest('hex').slice(0, 10);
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
      caches.match('./index.html', { ignoreSearch: true }).then((hit) => hit || fetch(req))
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
      console.log(`[OK] PWA Service Worker precache manifest generated (${files.length} assets, cache=${hash})`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const isOffline = mode === 'offline';
  return {
    base: './',
    publicDir: isOffline ? false : 'public',
    define: {
      __OFFLINE_SINGLEFILE__: JSON.stringify(isOffline),
    },
    plugins: [
      preact(),
      ...(isOffline
        ? [viteSingleFile({ removeViteModuleLoader: true }), offlineCspAndBudgetPlugin()]
        : [pwaPrecachePlugin()]),
    ],
    build: {
      outDir: isOffline ? 'dist-offline' : 'dist-pwa',
      emptyOutDir: true,
      target: 'es2022',
      sourcemap: !isOffline,
      assetsInlineLimit: isOffline ? 100_000_000 : 8192,
      chunkSizeWarningLimit: 1400,
      rollupOptions: isOffline
        ? {}
        : {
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
  };
});
