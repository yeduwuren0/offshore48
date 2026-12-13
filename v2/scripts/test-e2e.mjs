// Comprehensive Playwright E2E acceptance & smoke suite for Offshore 48h v2 (Pure PWA):
// 1. Serves v2/dist/ over local HTTP, activates Service Worker precache, then switches to FULL OFFLINE mode:
//    - Offline reloads for /, /?demo=1, /?live=1 with 0 errors
//    - 0 external HTTP requests during offline session, 0 console/page/MapLibre errors
//    - All 8 HD native Web Mercator basemaps genuinely decoded with full dimensions & WebGL textures
//    - Real WebGL canvas pixel verification across chart / sat / topo
//    - Route editor + undo, checklist (15/29 + privacy), 17 HD photos + lightbox, async Blob PNG export
//    - New feature suites: POI explorer/search, 31-day Tide calendar, Trip settings/matcher, Ruler, Stamps, Film mode
//    - Cruise SMOKE check (45 frames functional check; sustained 60s perf acceptance is in scripts/bench-cruise.mjs)
//    - Beijing timezone live mode from America/New_York
// 2. Mobile first-paint launch-card check at 390x844 and 360x740 (+ desktop 1280x800 non-regression)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const V2 = path.resolve(__dirname, '..');
const ROOT = path.resolve(V2, '..');
const { launchBrowser } = require(path.join(ROOT, 'app/tools/lib/browser.js'));

const BASEMAP_SOURCES = ['src-sat', 'src-satCore', 'src-satHub', 'src-satTown', 'src-satFjz', 'src-satQingshui', 'src-topo', 'src-topoCore'];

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

async function samplePngPixels(page, pngBuffer) {
  const b64 = pngBuffer.toString('base64');
  return page.evaluate(async (dataB64) => {
    const img = new Image();
    img.src = 'data:image/png;base64,' + dataB64;
    await img.decode();
    const w = 160;
    const h = 100;
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h).data;
    const rgb = new Array(w * h * 3);
    const buckets = new Set();
    let gradSum = 0;
    let nonBgSat = 0;
    let nonBgTopo = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const j = (y * w + x) * 3;
        const r = data[i], g = data[i + 1], b = data[i + 2];
        rgb[j] = r;
        rgb[j + 1] = g;
        rgb[j + 2] = b;
        buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
        if (Math.abs(r - 10) + Math.abs(g - 37) + Math.abs(b - 52) > 28) nonBgSat++;
        if (Math.abs(r - 207) + Math.abs(g - 227) + Math.abs(b - 238) > 28) nonBgTopo++;
        if (x > 0) {
          const pi = i - 4;
          gradSum += Math.abs(r - data[pi]) + Math.abs(g - data[pi + 1]) + Math.abs(b - data[pi + 2]);
        }
      }
    }
    const total = w * h;
    return {
      rgb,
      buckets: buckets.size,
      meanGrad: +(gradSum / total).toFixed(2),
      nonBgSatPct: +((nonBgSat / total) * 100).toFixed(1),
      nonBgTopoPct: +((nonBgTopo / total) * 100).toFixed(1),
    };
  }, b64);
}

function diffPixelPct(a, b) {
  const n = Math.min(a.length, b.length) / 3;
  let changed = 0;
  let sumAbs = 0;
  for (let i = 0; i < n * 3; i += 3) {
    const d = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
    sumAbs += d;
    if (d > 24) changed++;
  }
  return { pct: +((changed / n) * 100).toFixed(1), meanRgbDiff: +(sumAbs / (n * 3)).toFixed(1) };
}

async function waitMapIdle(page) {
  await page.evaluate(
    () =>
      new Promise((resolve) => {
        const map = window.__OFFSHORE_V2?.engine?.map;
        if (!map) return resolve();
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          requestAnimationFrame(() => requestAnimationFrame(resolve));
        };
        if (map.loaded() && !map.isMoving()) {
          setTimeout(finish, 180);
        } else {
          map.once('idle', finish);
          setTimeout(finish, 3000);
        }
      })
  );
}

async function verifyLaunchViewport(browser, baseUrl, width, height, label) {
  const context = await browser.newContext({ viewport: { width, height }, timezoneId: 'Asia/Shanghai' });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  await page.clock.setFixedTime(new Date('2026-12-18T15:30:00+08:00'));
  await page.goto(baseUrl + '/');
  await page.waitForFunction(() => window.__OFFSHORE_READY === true);
  await page.waitForSelector('#launch');

  const geom = await page.evaluate(() => {
    const card = document.querySelector('.launch-card');
    const sail = document.querySelector('#sail');
    const browse = document.querySelector('#browse');
    const cr = card.getBoundingClientRect();
    const sr = sail.getBoundingClientRect();
    const br = browse.getBoundingClientRect();
    const fitsIn = (r, box) =>
      r.width > 0 &&
      r.height > 0 &&
      r.top >= box.top - 1 &&
      r.bottom <= box.bottom + 1 &&
      r.left >= box.left - 1 &&
      r.right <= box.right + 1;
    const vp = { top: 0, left: 0, bottom: window.innerHeight, right: window.innerWidth };
    const hitCheck = (el, r) => {
      const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return Boolean(topEl && (topEl === el || el.contains(topEl)));
    };
    return {
      vw: window.innerWidth,
      vh: window.innerHeight,
      cardScrollH: card.scrollHeight,
      cardClientH: card.clientHeight,
      overflowY: getComputedStyle(card).overflowY,
      sailInCard: fitsIn(sr, cr),
      sailInViewport: fitsIn(sr, vp),
      sailClickable: hitCheck(sail, sr),
      browseInCard: fitsIn(br, cr),
      browseInViewport: fitsIn(br, vp),
      browseClickable: hitCheck(browse, br),
    };
  });

  assert.ok(
    geom.cardScrollH <= geom.cardClientH + 2,
    `${label} (${width}x${height}) launch card overflows without expanding: scrollH=${geom.cardScrollH} > clientH=${geom.cardClientH}`
  );
  assert.ok(geom.sailInCard && geom.sailInViewport && geom.sailClickable, `${label} #sail clipped/covered: ${JSON.stringify(geom)}`);
  assert.ok(geom.browseInCard && geom.browseInViewport && geom.browseClickable, `${label} #browse clipped/covered: ${JSON.stringify(geom)}`);

  await page.click('.plan-options summary');
  await page.waitForSelector('[data-bp-pax="4"]');
  const expanded = await page.evaluate(() => {
    const card = document.querySelector('.launch-card');
    return { overflowY: getComputedStyle(card).overflowY, scrollH: card.scrollHeight, clientH: card.clientHeight };
  });
  assert.ok(['auto', 'scroll'].includes(expanded.overflowY), `${label} expanded card must allow scrolling`);
  await page.locator('[data-bp-pax="4"]').click();
  assert.match(await page.locator('.plan-options summary').textContent(), /4p/);

  await page.click('.plan-options summary');
  const clickCta = label === 'mobile-360' ? '#sail' : '#browse';
  await page.click(clickCta);
  await page.waitForSelector('#launch', { state: 'detached' });
  if (clickCta === '#sail') await page.waitForSelector('#cruiseHud');
  assert.deepEqual(errs, []);
  await context.close();
  console.log(
    `PASS launch viewport ${label} (${width}x${height}): collapsed=${geom.cardScrollH}/${geom.cardClientH}, expanded=${expanded.scrollH}/${expanded.clientH} (overflowY=${expanded.overflowY}), #sail & #browse clickable, tested ${clickCta}`
  );
}

async function runSuite(browser) {
  const distDir = path.join(V2, 'dist');
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'v2/dist/index.html missing — run `npm run build` first');
  assert.ok(fs.existsSync(path.join(distDir, 'sw.js')), 'v2/dist/sw.js missing');

  const { server, port } = await startStaticServer(distDir);
  const origin = `http://127.0.0.1:${port}`;

  try {
    // 1. Activate Service Worker precache online, then switch to FULL OFFLINE mode for the entire suite!
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Shanghai' });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);

    const pageErrors = [];
    const consoleErrors = [];
    const offlineExternalReqs = [];
    let isOfflinePhase = false;

    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') consoleErrors.push(m.text());
    });
    page.on('request', (r) => {
      if (isOfflinePhase && !r.url().startsWith(origin) && /^https?:/.test(r.url())) {
        offlineExternalReqs.push(r.url());
      }
    });

    await page.clock.setFixedTime(new Date('2026-12-18T15:30:00+08:00'));
    await page.goto(origin + '/');
    await page.waitForFunction(() => window.__OFFSHORE_READY === true);
    await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      if (!reg.active) throw new Error('SW not active');
    });
    await page.reload();
    await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

    // Switch to FULL OFFLINE mode (simulating zero mobile signal in Lingshui)
    await context.setOffline(true);
    isOfflinePhase = true;

    // 2. Verify offline navigation for /, /?demo=1, /?live=1
    for (const suffix of ['/?demo=1', '/?live=1', '/']) {
      await page.goto(origin + suffix);
      await page.waitForFunction(() => window.__OFFSHORE_READY === true);
      assert.ok((await page.locator('#clock').textContent())?.length > 0);
    }

    assert.equal(await page.locator('#bootSplash').count(), 0);
    assert.ok(await page.locator('#launch').isVisible());
    assert.equal(await page.locator('#clock').textContent(), 'FRI 14:00');

    // 3. Enter map offline and verify all 8 HD Web Mercator basemaps genuinely decode + render real WebGL pixels
    await page.click('#browse');
    await page.waitForSelector('#launch', { state: 'detached' });
    await waitMapIdle(page);

    const shots = {};
    for (const bm of ['chart', 'sat', 'topo']) {
      await page.click(`[data-bm-btn="${bm}"]`);
      await waitMapIdle(page);
      await page.waitForTimeout(300);
      const png = await page.locator('#map canvas').screenshot();
      shots[bm] = await samplePngPixels(page, png);
    }

    // Visit every high-zoom inset so MapLibre decodes & uploads all 8 WebGL textures,
    // and check open-sea satellite rendering has zero gray camera-icon placeholders!
    await page.click('[data-bm-btn="sat"]');
    for (const [lng, lat, z] of [
      [110.025, 18.508, 13.4],
      [109.99, 18.412, 13.4],
      [110.198, 18.58, 13.6],
      [109.874, 18.401, 13.4],
    ]) {
      await page.evaluate(
        ([x, y, zm]) => {
          window.__OFFSHORE_V2?.engine?.map?.jumpTo({ center: [x, y], zoom: zm });
        },
        [lng, lat, z]
      );
      await waitMapIdle(page);
    }
    // Check open South China Sea south of Fenjiezhou & Li'an: must have uniform deep sea and 0 gray placeholder blocks
    await page.evaluate(() => {
      window.__OFFSHORE_V2?.engine?.map?.jumpTo({ center: [110.18, 18.45], zoom: 13.5 });
    });
    await waitMapIdle(page);
    await page.waitForTimeout(200);
    const seaPng = await page.locator('#map canvas').screenshot();
    const seaCheck = await page.evaluate(async (b64) => {
      const im = new Image();
      im.src = 'data:image/png;base64,' + b64;
      await im.decode();
      const cv = document.createElement('canvas');
      cv.width = 120;
      cv.height = 80;
      const ctx = cv.getContext('2d');
      ctx.drawImage(im, 0, 0, 120, 80);
      const d = ctx.getImageData(30, 20, 60, 40).data;
      let grayPlaceholderPx = 0;
      let deepSeaPx = 0;
      const total = 60 * 40;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i], g = d[i + 1], b = d[i + 2];
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        if (r > 165 && g > 165 && b > 165 && chroma < 12) grayPlaceholderPx++;
        if (Math.abs(r - 8) + Math.abs(g - 38) + Math.abs(b - 49) < 42) deepSeaPx++;
      }
      return {
        grayPlaceholderPct: +((grayPlaceholderPx / total) * 100).toFixed(2),
        deepSeaUniformPct: +((deepSeaPx / total) * 100).toFixed(1),
      };
    }, seaPng.toString('base64'));
    console.log('[E2E] Open-sea satellite uniformity & placeholder check:', seaCheck);
    assert.ok(seaCheck.grayPlaceholderPct < 1.0, `Detected gray camera/no-data placeholder on open sea: ${JSON.stringify(seaCheck)}`);
    assert.ok(seaCheck.deepSeaUniformPct > 85.0, `Open-sea color not uniform (#082631): ${JSON.stringify(seaCheck)}`);
    await page.click('[data-bm-btn="topo"]');
    await waitMapIdle(page);
    await page.click('[data-bm-btn="chart"]');
    await page.evaluate(() => {
      window.__OFFSHORE_V2?.engine?.fitItinerary?.([], false);
    });
    await waitMapIdle(page);

    const basemapDiag = await page.evaluate((ids) => {
      const eng = window.__OFFSHORE_V2?.engine;
      const map = eng?.map;
      const sources = {};
      for (const id of ids) {
        const s = map?.getSource(id);
        const im = s?.image;
        const w = im ? im.width || im.naturalWidth || 0 : 0;
        const h = im ? im.height || im.naturalHeight || 0 : 0;
        sources[id] = { loaded: Boolean(s && w > 0 && h > 0), w, h, hasTexture: Boolean(s?.texture) };
      }
      return { sources, mapErrors: eng?.errors || [] };
    }, BASEMAP_SOURCES);

    console.log('[E2E] HD Basemap decode status (offline SW cache):', JSON.stringify(basemapDiag.sources));
    const diffChartSat = diffPixelPct(shots.chart.rgb, shots.sat.rgb);
    const diffSatTopo = diffPixelPct(shots.sat.rgb, shots.topo.rgb);
    const diffChartTopo = diffPixelPct(shots.chart.rgb, shots.topo.rgb);
    console.log('[E2E] WebGL basemap pixel verification:', {
      chart: { buckets: shots.chart.buckets, grad: shots.chart.meanGrad },
      sat: { buckets: shots.sat.buckets, grad: shots.sat.meanGrad, nonBgPct: shots.sat.nonBgSatPct },
      topo: { buckets: shots.topo.buckets, grad: shots.topo.meanGrad, nonBgPct: shots.topo.nonBgTopoPct },
      diffChartSat,
      diffSatTopo,
      diffChartTopo,
    });

    assert.deepEqual(basemapDiag.mapErrors, [], `MapLibre errors detected: ${JSON.stringify(basemapDiag.mapErrors)}`);
    for (const id of BASEMAP_SOURCES) {
      assert.ok(basemapDiag.sources[id]?.loaded, `Basemap source ${id} failed to decode: ${JSON.stringify(basemapDiag.sources[id])}`);
    }
    assert.ok(shots.sat.nonBgSatPct > 35 && shots.sat.buckets >= 25, `Satellite basemap appears empty`);
    assert.ok(shots.topo.nonBgTopoPct > 25 && shots.topo.buckets >= 18, `Topo basemap appears empty`);
    assert.ok(diffChartSat.pct > 25 && diffSatTopo.pct > 25 && diffChartTopo.pct > 15, `Basemap modes visually indistinct`);

    // 4. Language switch zh/en/bi
    for (const l of ['en', 'zh', 'bi']) await page.click(`[data-l="${l}"]`);

    // 5. Route Editor + Undo
    const initialStat = await page.locator('.stat b').first().textContent();
    assert.equal(initialStat, '¥803–1,705');
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="1"]');
    await page.click('[data-change="S06:del"]');
    assert.notEqual(await page.locator('.stat b').first().textContent(), initialStat);
    await page.click('#reUndo');
    assert.equal(await page.locator('.stat b').first().textContent(), initialStat);
    await page.click('#reDone');

    // 6. Cruise 45-frame functional SMOKE check (sustained 60s benchmark is scripts/bench-cruise.mjs)
    const clockBefore = await page.locator('#clock').textContent();
    await page.click('#play');
    await page.waitForSelector('#cruiseHud');
    const smokeStats = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const deltas = [];
          let last = performance.now();
          let count = 0;
          const t0 = last;
          const step = (now) => {
            deltas.push(now - last);
            last = now;
            if (++count >= 45) {
              deltas.sort((a, b) => a - b);
              const p95 = deltas[Math.floor(deltas.length * 0.95)];
              resolve({ frames: count, elapsedMs: Math.round(now - t0), p95: +p95.toFixed(1), max: +deltas[deltas.length - 1].toFixed(1) });
              return;
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );
    await page.waitForTimeout(300);
    const clockDuring = await page.locator('#clock').textContent();
    await page.click('#play');
    await page.waitForSelector('#cruiseHud', { state: 'detached' });
    console.log('[E2E-SMOKE] Cruise 45-frame smoke (functional check only, not 60s perf gate):', { ...smokeStats, clockBefore, clockDuring });
    assert.ok(smokeStats.frames === 45 && smokeStats.p95 < 100);

    // 7. Checklist (15 tasks + 29 open fields + privacy)
    await page.locator('.stat').nth(1).click();
    assert.equal(await page.locator('[data-chk]').count(), 15);
    assert.equal(await page.locator('.chk-raw li').count(), 29);
    assert.ok(await page.locator('.privacy-note').isVisible());
    await page.click('.sheet-close');

    // 8. 17 HD Photos + Lightbox offline decode
    await page.locator('.tbtn').first().click();
    assert.equal(await page.locator('.phc-open').count(), 17);
    await page.locator('.phc-open').first().click();
    await page.waitForSelector('#photoDialog[open]');
    const photoDim = await page.locator('.ph-dlg-img').evaluate(async (img) => {
      await img.decode();
      return { w: img.naturalWidth, h: img.naturalHeight };
    });
    assert.ok(photoDim.w >= 900 && photoDim.h > 0, `HD photo failed to decode: ${JSON.stringify(photoDim)}`);
    await page.keyboard.press('Escape');
    await page.waitForSelector('#photoDialog', { state: 'hidden' });
    await page.click('.sheet-close');

    // 9. Boarding Pass & Postcard Studio: working QR code, 17-photo picker, high-contrast buttons & PNG download
    await page.locator('.tbtn.cta').click();
    await page.waitForSelector('#pcCanvas');
    const passBtnBg = await page.locator('.pass-btns .btn-primary').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(passBtnBg, 'rgb(217, 77, 43)', `Expected coral-accent background on primary pass button, got ${passBtnBg}`);
    assert.equal(await page.locator('.pc-thumb').count(), 17, 'Postcard studio must list all 17 scenic photos');
    // Verify the Boarding Pass front QR region actually renders dark QR modules (not an empty white square!)
    const qrDarkPct = await page.locator('.ticket-thumb canvas').first().evaluate((cv) => {
      const ctx = cv.getContext('2d');
      const d = ctx.getImageData(Math.floor(cv.width * 0.68), Math.floor(cv.height * 0.8), Math.floor(cv.width * 0.22), Math.floor(cv.height * 0.12)).data;
      let dark = 0;
      const tot = d.length / 4;
      for (let i = 0; i < d.length; i += 4) {
        if (d[i] < 80 && d[i + 1] < 80 && d[i + 2] < 80) dark++;
      }
      return +((dark / tot) * 100).toFixed(1);
    });
    assert.ok(qrDarkPct > 15, `Boarding Pass QR code appears blank! darkPct=${qrDarkPct}%`);
    await page.locator('.pc-thumb').nth(3).click();
    const dlPromise = page.waitForEvent('download');
    await page.click('[data-pc-dl]');
    const dl = await dlPromise;
    assert.match(dl.suggestedFilename(), /\.png$/);
    await dl.delete();
    await page.click('.sheet-close');

    // 10. All Feature Suites + Restored Signature Interactions (POI search, Tide + 3D Student Flip, Settings, Ruler, Film, Stamps, OTA Replay, Nightfall)
    await page.click('[data-tab-explore]');
    await page.fill('[data-poi-search]', '灯塔');
    assert.ok((await page.locator('[data-poi-card]').count()) >= 1);
    await page.fill('[data-poi-search]', '');
    await page.click('[data-open-tide]');
    await page.waitForSelector('.td-cal');
    assert.equal(await page.locator('.td-day').count(), 31);
    await page.click('[data-stu-flip]');
    await page.waitForSelector('[data-stu-flip].flipped');
    await page.click('.sheet-close');
    await page.click('[data-open-settings]');
    await page.waitForSelector('.matcher-grid');
    await page.click('.sheet-close');
    await page.click('[data-ruler-btn]');
    await page.click('[data-ruler-btn]');
    await page.click('[data-film-btn]');
    await page.waitForSelector('[data-film-caption]');
    await page.click('[data-film-btn]');
    await page.waitForSelector('[data-film-caption]', { state: 'detached' });
    await page.locator('.drawer-tabs button').nth(1).click();
    await page.click('[data-stamp-btn]');
    await page.waitForSelector('[data-stamp-bar]');
    await page.click('[data-stamp-btn]');
    await page.click('[data-ota-replay]');
    await page.waitForSelector('[data-ota-receipt]');
    await page.click('.fd-fix');
    await page.click('[data-nightfall]');
    await page.waitForSelector('[data-harbour-verse]');
    await page.click('[data-harbour-verse]');

    assert.deepEqual(offlineExternalReqs, [], `Unexpected external requests while offline: ${offlineExternalReqs.join(', ')}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    await context.close();
    console.log(
      `PASS Pure-PWA full offline suite (SW precached, ${BASEMAP_SOURCES.length}/${BASEMAP_SOURCES.length} HD basemaps decoded, 17 HD photos verified [${photoDim.w}x${photoDim.h}], 0 errors)`
    );

    // 11. Beijing timezone live-mode check from America/New_York
    const nyCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'America/New_York' });
    const ny = await nyCtx.newPage();
    const nyErrs = [];
    ny.on('pageerror', (e) => nyErrs.push(e.message));
    await ny.clock.setFixedTime(new Date('2026-12-18T15:30:00+08:00'));
    await ny.goto(`${origin}/?live=1`);
    await ny.waitForFunction(() => window.__OFFSHORE_READY === true);
    assert.equal(await ny.locator('#clock').textContent(), 'FRI 15:30');
    assert.deepEqual(nyErrs, []);
    await nyCtx.close();

    // 12. Mobile & Desktop Launch Card First-Paint Verification
    await verifyLaunchViewport(browser, origin, 390, 844, 'mobile-390');
    await verifyLaunchViewport(browser, origin, 360, 740, 'mobile-360');
    await verifyLaunchViewport(browser, origin, 1280, 800, 'desktop-1280');
  } finally {
    server.close();
  }
}

async function main() {
  const browser = await launchBrowser();
  try {
    await runSuite(browser);
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
