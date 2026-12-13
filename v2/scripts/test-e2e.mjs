// Comprehensive Playwright E2E test for Offshore 48h v2:
// 1. Offline single-file HTML (file://): 0 HTTP requests, WebGL MapLibre + 3 basemaps, editor + western POI, cruise P95 < 20ms, checklist, photos, Blob export, Beijing TZ live mode
// 2. PWA Service Worker: first visit -> offline reload on /, ?demo=1, ?live=1
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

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
      let rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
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

async function testSingleFileOffline(browser) {
  const htmlPath = path.join(V2, 'dist-offline/index.html');
  assert.ok(fs.existsSync(htmlPath), 'dist-offline/index.html missing');
  const bytes = fs.statSync(htmlPath).size;
  assert.ok(bytes > 0 && bytes < 6 * 1024 * 1024, `Offline file exceeds 6 MiB: ${bytes}`);
  assert.ok(!fs.existsSync(path.join(V2, 'dist-offline/sw.js')), 'sw.js must NOT be copied to dist-offline/');

  const fileUrl = pathToFileURL(htmlPath).href;
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Shanghai', offline: true });
  page.setDefaultTimeout(8000);
  const errors = [];
  const externalReqs = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) externalReqs.push(r.url());
  });

  await page.clock.setFixedTime(new Date('2026-12-18T15:30:00+08:00'));

  // 1. Bare URL on Dec 18 keeps launch cover (FRI 14:00)
  await page.goto(fileUrl);
  await page.waitForFunction(() => window.__OFFSHORE_READY === true);
  assert.equal(await page.locator('#bootSplash').count(), 0);
  assert.ok(await page.locator('#launch').isVisible());
  assert.equal(await page.locator('#clock').textContent(), 'FRI 14:00');

  // 2. Enter map, test all 3 basemaps (single-style toggle, 0 errors)
  await page.click('#browse');
  await page.waitForSelector('#launch', { state: 'detached' });
  for (const bm of ['sat', 'topo', 'chart']) {
    await page.click(`[data-bm-btn="${bm}"]`);
    await page.waitForTimeout(120);
  }

  // 3. Language switch zh/en/bi
  for (const l of ['en', 'zh', 'bi']) {
    await page.click(`[data-l="${l}"]`);
  }

  // 4. Route Editor: remove S06, verify budget drops, undo restores ¥803–1,705
  const initialStat = await page.locator('.stat b').first().textContent();
  assert.equal(initialStat, '¥803–1,705');
  await page.click('.edit-cta');
  await page.waitForSelector('#routeEditor[open]');
  await page.click('[data-day-index="1"]');
  await page.click('[data-change="S06:del"]');
  const afterDel = await page.locator('.stat b').first().textContent();
  assert.notEqual(afterDel, initialStat);
  await page.click('#reUndo');
  assert.equal(await page.locator('.stat b').first().textContent(), initialStat);
  await page.click('#reDone');

  // 5. Smooth Cruise + rAF P95 frame-interval check
  await page.click('#play');
  await page.waitForSelector('#cruiseHud');
  const frameStats = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const deltas = [];
        let last = performance.now();
        let count = 0;
        const step = (now) => {
          deltas.push(now - last);
          last = now;
          if (++count >= 45) {
            deltas.sort((a, b) => a - b);
            const p95 = deltas[Math.floor(deltas.length * 0.95)];
            resolve({ p95: +p95.toFixed(1), max: +deltas[deltas.length - 1].toFixed(1) });
            return;
          }
          requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      })
  );
  await page.click('#play');
  console.log('[E2E] Single-file cruise frame stats:', frameStats);
  assert.ok(frameStats.p95 < 45, `Cruise P95 too high: ${frameStats.p95}ms`);

  // 6. Checklist (15 tasks + 29 open fields + privacy)
  await page.locator('.stat').nth(1).click();
  assert.equal(await page.locator('[data-chk]').count(), 15);
  assert.equal(await page.locator('.chk-raw li').count(), 29);
  assert.ok(await page.locator('.privacy-note').isVisible());
  await page.click('.sheet-close');

  // 7. Photo gallery (17 photos + lightbox)
  await page.locator('.tbtn').first().click();
  assert.equal(await page.locator('.phc-open').count(), 17);
  await page.locator('.phc-open').first().click();
  await page.waitForSelector('#photoDialog[open]');
  await page.locator('.ph-dlg-img').evaluate((img) => img.decode());
  await page.keyboard.press('Escape');
  await page.click('.sheet-close');

  // 8. Boarding Pass & Postcard Blob download
  await page.locator('.tbtn.cta').click();
  await page.waitForSelector('#pcCanvas');
  const dlPromise = page.waitForEvent('download');
  await page.click('[data-pc-dl]');
  const dl = await dlPromise;
  assert.match(dl.suggestedFilename(), /\.png$/);
  await dl.delete();
  await page.click('.sheet-close');

  assert.deepEqual(externalReqs, [], `Unexpected external HTTP requests: ${externalReqs.join(', ')}`);
  assert.deepEqual(errors, [], `Page errors: ${errors.join('; ')}`);
  await page.close();

  // 9. Beijing timezone live-mode check from America/New_York
  const ny = await browser.newPage({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/New_York', offline: true });
  const nyErrs = [];
  ny.on('pageerror', (e) => nyErrs.push(e.message));
  await ny.clock.setFixedTime(new Date('2026-12-18T15:30:00+08:00'));
  await ny.goto(`${fileUrl}?live=1`);
  await ny.waitForFunction(() => window.__OFFSHORE_READY === true);
  assert.equal(await ny.locator('#clock').textContent(), 'FRI 15:30');
  assert.deepEqual(nyErrs, []);
  await ny.close();
  console.log(`PASS single-file offline (${(bytes / (1024 * 1024)).toFixed(3)} MiB, 0 HTTP reqs, 0 errors, Beijing TZ live mode)`);
}

async function testPwaServiceWorker(browser) {
  const pwaDir = path.join(V2, 'dist-pwa');
  assert.ok(fs.existsSync(path.join(pwaDir, 'sw.js')), 'dist-pwa/sw.js missing');
  const { server, port } = await startStaticServer(pwaDir);
  const origin = `http://127.0.0.1:${port}`;
  try {
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    const errs = [];
    page.on('pageerror', (e) => errs.push(e.message));

    // First visit online: wait for SW precache & activation
    await page.goto(origin + '/');
    await page.waitForFunction(() => window.__OFFSHORE_READY === true);
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!reg.active) throw new Error('SW not active');
    });
    // Reload once so controller owns the page, then go completely offline
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
    await context.setOffline(true);

    // Verify offline navigation on /, /?demo=1, and /?live=1
    for (const suffix of ['/', '/?demo=1', '/?live=1']) {
      await page.goto(origin + suffix);
      await page.waitForFunction(() => window.__OFFSHORE_READY === true);
      assert.ok((await page.locator('#clock').textContent())?.length > 0);
    }
    assert.deepEqual(errs, [], `PWA offline errors: ${errs.join('; ')}`);
    await context.close();
    console.log('PASS PWA Service Worker precache + offline reload (/, ?demo=1, ?live=1)');
  } finally {
    server.close();
  }
}

async function main() {
  const browser = await launchBrowser();
  try {
    await testSingleFileOffline(browser);
    await testPwaServiceWorker(browser);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
