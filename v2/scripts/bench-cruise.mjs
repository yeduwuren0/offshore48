// Reproducible sustained cruise performance benchmark for Offshore 48h v2 (Pure PWA offline SW mode).
// Separated from test-e2e.mjs (which runs a 45-frame functional smoke check).
// Usage:
//   node scripts/bench-cruise.mjs [--duration=60] [--basemap=chart|sat|topo] [--width=1280] [--height=800] [--dpr=1] [--p95-gate=20] [--strict]
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(__dirname, '..');
const ROOT = path.resolve(V2, '..');
const { launchBrowser } = require(path.join(ROOT, 'app/tools/lib/browser.js'));

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
};

function startStaticServer(dir) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.join(dir, rel);
      if (!full.startsWith(dir) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, port: addr.port });
    });
  });
}

function parseArgs(argv) {
  const out = {
    duration: 60,
    basemap: 'chart',
    width: 1280,
    height: 800,
    dpr: 1,
    p95GateMs: 20,
    strict: false,
  };
  for (const arg of argv) {
    if (arg.startsWith('--duration=')) out.duration = Math.max(5, Number(arg.split('=')[1]) || 60);
    else if (arg.startsWith('--basemap=')) out.basemap = arg.split('=')[1] || 'chart';
    else if (arg.startsWith('--width=')) out.width = Math.max(320, Number(arg.split('=')[1]) || 1280);
    else if (arg.startsWith('--height=')) out.height = Math.max(480, Number(arg.split('=')[1]) || 800);
    else if (arg.startsWith('--dpr=')) out.dpr = Math.max(1, Number(arg.split('=')[1]) || 1);
    else if (arg.startsWith('--p95-gate=')) out.p95GateMs = Math.max(1, Number(arg.split('=')[1]) || 20);
    else if (arg === '--strict') out.strict = true;
  }
  return out;
}

function percentile(sorted, p) {
  if (!sorted.length) return 0;
  const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * p));
  return sorted[idx];
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const distDir = path.join(V2, 'dist');
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'v2/dist/index.html missing — run `npm run build` first');

  const { server, port } = await startStaticServer(distDir);
  const origin = `http://127.0.0.1:${port}`;
  const browser = await launchBrowser();

  try {
    const context = await browser.newContext({
      viewport: { width: opts.width, height: opts.height },
      deviceScaleFactor: opts.dpr,
      timezoneId: 'Asia/Shanghai',
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);

    const pageErrors = [];
    const consoleErrors = [];
    const offlineExternalReqs = [];
    let offlineActive = false;

    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('request', (r) => {
      if (offlineActive && !r.url().startsWith(origin) && /^https?:/.test(r.url())) offlineExternalReqs.push(r.url());
    });

    // Activate SW precache then switch completely offline
    await page.goto(origin + '/');
    await page.waitForFunction(() => window.__OFFSHORE_READY === true);
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!reg.active) throw new Error('SW not active');
    });
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);
    offlineActive = true;
    await page.goto(origin + '/');
    await page.waitForFunction(() => window.__OFFSHORE_READY === true);

    await page.click('#browse');
    await page.waitForSelector('#launch', { state: 'detached' });

    if (opts.basemap !== 'chart') {
      await page.click(`[data-bm-btn="${opts.basemap}"]`);
    }
    await page.waitForTimeout(400);

    const envInfo = await page.evaluate(() => {
      const cv = document.createElement('canvas');
      const gl = cv.getContext('webgl2') || cv.getContext('webgl');
      let renderer = 'unknown';
      let vendor = 'unknown';
      if (gl) {
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
        vendor = ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
      }
      return {
        dpr: window.devicePixelRatio,
        viewport: `${window.innerWidth}x${window.innerHeight}`,
        webglVendor: String(vendor),
        webglRenderer: String(renderer),
      };
    });

    const clockStart = await page.locator('#clock').textContent();
    await page.click('#play');
    await page.waitForSelector('#cruiseHud');

    console.log(
      `[BENCH] Starting sustained PWA offline cruise benchmark: duration=${opts.duration}s, basemap=${opts.basemap}, viewport=${envInfo.viewport}@${envInfo.dpr}x, renderer="${envInfo.webglRenderer}"`
    );

    const targetMs = opts.duration * 1000;
    const sample = await page.evaluate(
      (durMs) =>
        new Promise((resolve) => {
          const deltas = [];
          let restarts = 0;
          let last = performance.now();
          const start = last;

          const tick = (now) => {
            const dt = now - last;
            last = now;
            if (dt > 0) deltas.push(dt);
            const hud = document.querySelector('#cruiseHud');
            if (!hud) {
              const playBtn = document.querySelector('#play');
              if (playBtn) {
                playBtn.click();
                restarts++;
              }
            }
            if (now - start >= durMs) {
              resolve({
                elapsedMs: Math.round(now - start),
                restarts,
                deltas,
                mapErrors: window.__OFFSHORE_V2?.engine?.errors || [],
              });
              return;
            }
            requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        }),
      targetMs
    );

    const clockEnd = await page.locator('#clock').textContent();
    if (await page.locator('#cruiseHud').count()) await page.click('#play');

    const sorted = [...sample.deltas].sort((a, b) => a - b);
    const frames = sorted.length;
    const elapsedSec = +(sample.elapsedMs / 1000).toFixed(2);
    const avgFps = +(frames / Math.max(0.001, elapsedSec)).toFixed(1);
    const p50 = +percentile(sorted, 0.5).toFixed(2);
    const p95 = +percentile(sorted, 0.95).toFixed(2);
    const p99 = +percentile(sorted, 0.99).toFixed(2);
    const maxMs = +(sorted[sorted.length - 1] || 0).toFixed(2);
    const over20 = sorted.filter((d) => d > 20).length;
    const over33 = sorted.filter((d) => d > 33.33).length;
    const over50 = sorted.filter((d) => d > 50).length;

    const report = {
      scope: 'Desktop Chromium host ONLY (untested devices such as mid/low-end Android & real iPhone are NOT verified by this run)',
      mode: 'Pure PWA (SW precached, offline=true)',
      host: {
        platform: `${os.platform()} ${os.release()} (${os.arch()})`,
        cpus: os.cpus().length,
        viewport: envInfo.viewport,
        dpr: envInfo.dpr,
        webglRenderer: envInfo.webglRenderer,
      },
      config: {
        targetDurationSec: opts.duration,
        basemap: opts.basemap,
        p95GateMs: opts.p95GateMs,
      },
      measured: {
        elapsedSec,
        frames,
        avgFps,
        restarts: sample.restarts,
        clockStart,
        clockEnd,
        p50Ms: p50,
        p95Ms: p95,
        p99Ms: p99,
        maxMs,
        framesOver20Ms: over20,
        framesOver20Pct: +((over20 / Math.max(1, frames)) * 100).toFixed(2),
        framesOver33Ms: over33,
        framesOver50Ms: over50,
      },
      integrity: {
        offlineExternalReqs: offlineExternalReqs.length,
        mapErrors: sample.mapErrors.length,
        pageErrors: pageErrors.length,
        consoleErrors: consoleErrors.length,
      },
      hostP95GatePass: p95 < opts.p95GateMs,
    };

    console.log('[BENCH] Sustained Cruise Report:\n' + JSON.stringify(report, null, 2));

    assert.equal(offlineExternalReqs.length, 0);
    assert.equal(sample.mapErrors.length, 0);
    assert.equal(pageErrors.length, 0);
    assert.equal(consoleErrors.length, 0);
    assert.ok(frames >= opts.duration * 10);
    if (opts.strict) {
      assert.ok(p95 < opts.p95GateMs, `Sustained P95 ${p95}ms exceeded ${opts.p95GateMs}ms gate`);
    }

    await context.close();
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
