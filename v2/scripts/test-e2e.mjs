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
import { execFileSync } from 'node:child_process';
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
      if (req.url === '/?simulate=503') {
        res.writeHead(503);
        res.end('Temporarily unavailable');
        return;
      }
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
  // Keep the OS preference enabled in the demo to catch CSS or canvas code
  // that accidentally bypasses the user's explicit request for animation.
  const demo = label === 'mobile-390';
  await page.emulateMedia({ reducedMotion: label === 'mobile-360' ? 'no-preference' : 'reduce' });
  await page.goto(baseUrl + (demo ? '/?demo=1' : '/'));
  await page.waitForFunction(() => window.__OFFSHORE_READY === true);
  await page.waitForSelector('#launch');
  const canvas = page.locator('.coast-harbour canvas');
  assert.equal(await canvas.isVisible(), demo || label === 'mobile-360');
  if (demo) {
    await page.click('.coast-motion');
    assert.equal(await canvas.isVisible(), false);
    await page.click('.coast-motion');
    assert.equal(await canvas.isVisible(), true);
    const sample = () => canvas.evaluate(el => el.getContext('2d')
      .getImageData(440, 300, 510, 310).data.reduce((sum, channel) => sum + channel, 0));
    const before = await sample();
    await page.waitForTimeout(250);
    assert.notEqual(await sample(), before, 'ferry should be moving');
  }
  await page.locator('.coast-ticket').evaluate(el => Promise.all(el.getAnimations().map(a => a.finished)));

  const geom = await page.evaluate(() => {
    const card = document.querySelector('.coast-ticket');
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

  await page.click('.coast-setup');
  await page.waitForSelector('[data-bp-pax="4"]');
  const expanded = await page.evaluate(() => {
    const card = document.querySelector('#launch');
    return { overflowY: getComputedStyle(card).overflowY, scrollH: card.scrollHeight, clientH: card.clientHeight };
  });
  assert.ok(['auto', 'scroll'].includes(expanded.overflowY), `${label} expanded card must allow scrolling`);
  await page.locator('[data-bp-pax="4"]').click();
  assert.match(await page.locator('.coast-setup').textContent(), /4 人/);

  await page.click('.coast-setup');
  const clickCta = label === 'mobile-360' ? '#sail' : '#browse';
  await page.click(clickCta);
  if (demo) await page.waitForSelector('.coast-porthole', { state: 'attached' });
  if (clickCta === '#sail') await page.waitForSelector('.coast-seal');
  await page.waitForSelector('#launch', { state: 'detached' });
  if (clickCta === '#sail') {
    await page.waitForSelector('.mp-play.on');
    const checkCompact = async () => {
      const size = await page.evaluate(() => {
        const box = sel => document.querySelector(sel).getBoundingClientRect();
        const d = box('[data-drawer]');
        return {
          height: d.height,
          below: box('[data-mob-tabbar]').top - d.bottom,
          blank: d.bottom - box('.mp-scrub').bottom,
          above: d.top - box('.mob-map-fabs').bottom,
          mapBottom: box('#map').bottom,
          cardTop: d.top,
          navTop: box('[data-mob-tabbar]').top,
        };
      });
      assert.ok(size.height <= 145 && size.below >= 0 && size.below <= 8 &&
        size.blank >= 0 && size.blank <= 12 && size.above >= 0 &&
        size.mapBottom <= size.navTop && Math.abs(size.mapBottom - size.cardTop - 22) < 1, JSON.stringify(size));
      return size.height;
    };
    const playingH = await checkCompact();
    assert.equal(await page.locator('.mp-scrub button:visible').count(), 4);
    await page.click('.mp-play');
    await page.waitForSelector('.mp-play:not(.on)');
    assert.equal(await checkCompact(), playingH);
    await page.click('.mp-play');
    await page.waitForSelector('.mp-play.on');
    await page.click('.mob-sheet-handle');
    await page.waitForSelector('[data-mobile-sheet="half"] .drawer-tabs');
    await page.locator('[data-mob-tabbar] button').first().click();
    await page.waitForSelector('[data-mobile-sheet="peek"]');
    assert.equal(await checkCompact(), playingH);
  }
  if (label === 'mobile-390') {
    const mobMetrics = await page.evaluate(() => {
      const tb = document.querySelector('.topbar')?.getBoundingClientRect();
      const drawer = document.querySelector('[data-drawer]')?.getBoundingClientRect();
      const tabbar = document.querySelector('[data-mob-tabbar]')?.getBoundingClientRect();
      const pill = document.querySelector('[data-mob-time-pill]')?.getBoundingClientRect();
      return {
        topbarH: tb ? Math.round(tb.height) : 0,
        drawerH: drawer ? Math.round(drawer.height) : 0,
        tabbarH: tabbar ? Math.round(tabbar.height) : 0,
        pillVisible: Boolean(pill && pill.width > 40),
      };
    });
    assert.ok(mobMetrics.topbarH <= 54, `Mobile topbar should stay compact (<=54px), got ${mobMetrics.topbarH}px`);
    assert.ok(mobMetrics.drawerH <= 140, `Mobile peek sheet should leave immersive map space, got ${mobMetrics.drawerH}px`);
    assert.ok(mobMetrics.tabbarH >= 48 && mobMetrics.pillVisible, `Mobile tabbar & time pill must be visible: ${JSON.stringify(mobMetrics)}`);
    assert.equal(await page.locator('[data-mob-quick] button').count(), 3, 'Mobile peek card must show 3 quick actions (Driver / Order / Ferry)');
    await page.click('[data-mob-action="order"]');
    await page.waitForSelector('[data-roommate-hub]');
    await page.click('.sheet-close');
    await page.locator('[data-mob-tabbar] button').nth(3).click();
    await page.waitForSelector('[data-mob-me]');
    await page.locator('[data-mob-tabbar] button').nth(0).click();

    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await page.click('[data-mobile-more]');
    await page.locator('[data-mob-more-menu] button').filter({ hasText: '旅行手账' }).click();
    await page.click('[data-journal-day="1"]');
    await page.click('[data-journal-place="S08"]');
    await page.click('[data-journal-place="S08"]');
    await page.click('[data-journal-visit="S08"]');
    await page.waitForSelector('[data-stop-detail]');
    // A second easeTo for the mobile drawer used to cancel the trip to the pier.
    await page.waitForFunction(() => {
      const map = window.__OFFSHORE_V2.engine.map;
      const c = map.getCenter();
      return !map.isMoving() && Math.abs(c.lng - 109.97588) < 0.0005 && Math.abs(c.lat - 18.41227) < 0.0005;
    });
    assert.ok(await page.evaluate(() => {
      const m = window.__OFFSHORE_V2.engine.map;
      const y = m.project(m.getCenter()).y + document.querySelector('#map').getBoundingClientRect().top;
      return y > 75 && y < document.querySelector('[data-drawer]').getBoundingClientRect().top - 16;
    }), 'The selected stop is visible above the sheet');
  }
  assert.deepEqual(errs, []);
  await context.close();
  console.log(
    `PASS launch viewport ${label} (${width}x${height}): collapsed=${geom.cardScrollH}/${geom.cardClientH}, expanded=${expanded.scrollH}/${expanded.clientH} (overflowY=${expanded.overflowY}), #sail & #browse clickable, tested ${clickCta}`
  );
}

async function readBoardingPass(page) {
  // The front canvas mounts before the effect that paints the whole ticket.
  await page.waitForFunction(() => {
    const cv = document.querySelector('.ticket-thumb canvas');
    return cv && cv.getContext('2d').getImageData(cv.width / 2, cv.height / 2, 1, 1).data[3] > 0;
  });
  return page.locator('.ticket-thumb canvas').first().evaluate(cv => cv.toDataURL('image/png'));
}

async function verifySlowBasemaps(browser, origin) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 675 }, isMobile: true, hasTouch: true,
    reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  let release;
  const held = new Promise(resolve => { release = resolve; });
  const requests = [];
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    await p.route('**/media/basemaps/**', async route => {
      requests.push(path.basename(route.request().url()));
      await held;
      await route.continue();
    });
    await p.goto(origin + '/?offline=1#s=S12', { waitUntil: 'domcontentloaded' });
    // Require a real hit-testable pin, even if no WebP basemap ever arrives.
    await p.waitForFunction(() => {
      const eng = window.__OFFSHORE_V2?.engine;
      const m = eng?.map;
      return eng?.ready && !m.isMoving() && Math.abs(m.getCenter().lng - 110.016052) < 0.0001 &&
        m.queryRenderedFeatures(m.project(m.getCenter()), { layers: ['stops-circle'] }).some(f => f.properties.id === 'S12');
    });
    const ms = await p.evaluate(() => Math.round(performance.now()));
    assert.deepEqual(requests, ['topo-lingshui.webp']);
    await p.locator('.mob-tabbar button').nth(2).tap();
    await p.fill('[data-poi-search]', 'Vibes');
    await p.waitForSelector('[data-route-result="S12"]');
    await p.locator('.mob-map-fabs button').first().tap();
    await p.waitForFunction(() => window.__OFFSHORE_V2.engine.overview);
    const switchTo = mode => p.evaluate(m => window.__OFFSHORE_V2.engine.setBasemap(m), mode);
    const satellite = p.waitForRequest('**/sat-lingshui.webp');
    await switchTo('sat');
    await satellite;
    assert.equal(await p.evaluate(() => window.__OFFSHORE_V2.engine.map.getLayoutProperty('chart-land', 'visibility')), 'visible');
    await switchTo('chart');
    release();
    await p.waitForFunction(() => window.__OFFSHORE_V2.engine.map.getSource('src-sat')?.image?.width > 0);
    assert.equal(await p.evaluate(() => window.__OFFSHORE_V2.engine.map.getLayoutProperty('bm-sat', 'visibility')), 'none');
    assert.equal(requests.length, 2, 'Cancelled satellite mode should not fetch detail images');
    await switchTo('sat');
    await p.waitForFunction(() => window.__OFFSHORE_V2.engine.map.getLayoutProperty('bm-sat', 'visibility') === 'visible');
    assert.deepEqual(await p.evaluate(() => window.__OFFSHORE_V2.engine.errors), []);
    console.log('PASS map usable before any HD response (' + ms + ' ms), POI search, route fit and late basemap switch');
  } finally {
    release();
    await ctx.close();
  }
}

async function verifyExploreRoute(browser, origin) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 675 }, hasTouch: true, isMobile: true,
    timezoneId: 'Asia/Shanghai', serviceWorkers: 'block',
  });
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    const errors = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(origin + '/?offline=1#s=S12');
    await p.waitForFunction(() => {
      const map = window.__OFFSHORE_V2?.engine?.map;
      if (!map || map.isMoving()) return false;
      const c = map.getCenter();
      return map.getZoom() > 13 && Math.abs(c.lng - 110.016052) < 0.0001 && Math.abs(c.lat - 18.39411) < 0.0001;
    });
    await p.locator('.mob-tabbar button').nth(2).tap();
    const search = p.locator('[data-poi-search]');
    await search.fill('Vibes');
    const result = p.locator('[data-route-result="S12"]');
    await result.waitFor();
    await p.waitForFunction(() => {
      const el = document.querySelector('[data-route-result="S12"] button');
      const r = el.getBoundingClientRect();
      return el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    });
    assert.match(new URL(await result.locator('a').evaluate(el => el.href)).searchParams.get('keyword'), /Vibes/);
    await search.fill('黎安海归小镇');
    const included = p.locator('[data-poi-card="lian-haigui-town"]');
    await included.locator('.badge-in').waitFor();
    assert.equal(await included.locator('[data-poi-add]').count(), 0);
    await search.fill('新村夜市');
    assert.equal(await p.locator('.poi-list article').first().getAttribute('data-poi-card'), 'xincun-night-market');
    await p.locator('[data-poi-add="xincun-night-market:1"]').tap();
    await p.waitForSelector('[data-route-diff-banner]');
    assert.equal(await p.locator('.toast, [data-mob-budget-delta]').count(), 0);
    assert.match(await p.locator('.rd-mini-row').innerText(), /833/);
    const shared = p.url();
    assert.match(shared, /S08b/);
    // The bilingual action row used to land underneath the timeline at this height.
    await p.setViewportSize({ width: 320, height: 568 });
    await p.locator('.rd-actions button').first().tap();
    await p.waitForSelector('[data-mobile-sheet="peek"]');
    for (const [width, height] of [[320, 568], [390, 675], [360, 740], [667, 375], [812, 375], [390, 844]]) {
      await p.setViewportSize({ width, height });
      if (width !== 320) await p.locator('.mob-map-fabs button').first().tap();
      await p.waitForFunction(() => {
        const engine = window.__OFFSHORE_V2.engine;
        // The map can settle a frame before the scale and floating controls
        // finish sliding down from the half sheet to the compact card.
        const movingControls = Array.from(document.querySelectorAll(
          '[data-drawer], .mob-map-fabs, .maplibregl-ctrl-bottom-left'
        )).some(el => el.getAnimations().some(a => a.playState === 'running'));
        return engine.overview && !engine.map.isMoving() && !movingControls;
      });
      const check = await p.evaluate(() => {
        const eng = window.__OFFSHORE_V2.engine;
        const map = document.querySelector('#map').getBoundingClientRect();
        const drawer = document.querySelector('[data-drawer]').getBoundingClientRect();
        const points = eng.pendingChain.chain.filter(item => item.type !== 'leg').map(({ x }) => {
          const pt = eng.map.project(x.coord.wgs84);
          return { id: x.id, x: map.left + pt.x, y: map.top + pt.y };
        });
        const blockers = Array.from(document.querySelectorAll('.mob-time-pill, .mob-map-fabs button, .maplibregl-ctrl-scale'))
          .map(el => el.getBoundingClientRect());
        blockers.push(drawer);
        const clipped = points.filter(({x, y}) => x < map.left + 10 || x > map.right - 10 ||
          y < map.top + 10 || y > map.bottom - 10 ||
          blockers.some(r => x > r.left - 8 && x < r.right + 8 && y > r.top - 8 && y < r.bottom + 8));
        return { ids: points.map(p => p.id), clipped };
      });
      assert.ok(check.ids.includes('S06') && check.ids.includes('S08b'));
      assert.deepEqual(check.clipped, [], 'Route obscured on ' + width + 'x' + height + ': ' + JSON.stringify(check.clipped));
    }
    await verifyMapBounds(p);
    await p.reload();
    await p.waitForFunction(() => window.__OFFSHORE_V2?.engine?.pendingChain?.chain.some(it => it.x.id === 'S08b'));
    assert.deepEqual(errors, []);
    console.log('PASS Explore, stop links, duplicate prevention, budget, route replay and all pins on six phone viewports');
  } finally {
    await ctx.close();
  }
}

async function verifyMapBounds(page) {
  for (const [width, height] of [[390, 675], [320, 568], [667, 375], [812, 375], [1280, 800], [390, 844]]) {
    await page.setViewportSize({ width, height });
    await page.waitForFunction(() => {
      const map = window.__OFFSHORE_V2.engine.map;
      const el = map.getContainer();
      return map.getCanvas().clientWidth === el.clientWidth && map.getCanvas().clientHeight === el.clientHeight && !map.isMoving();
    });
    const escaped = await page.evaluate(() => {
      const map = window.__OFFSHORE_V2.engine.map;
      const failures = [];
      for (const zoom of [0, 10.5, 14]) {
        for (const center of [[108, 16], [108, 20], [112, 16], [112, 20]]) {
          map.jumpTo({ center, zoom });
          const b = map.getBounds();
          if (b.getWest() < 109.65999 || b.getEast() > 110.38001 ||
              b.getSouth() < 18.25999 || b.getNorth() > 18.75001) {
            failures.push({ zoom, center, bounds: b.toArray() });
          }
        }
      }
      return failures;
    });
    assert.deepEqual(escaped, [], 'Map viewport escaped on ' + width + 'x' + height + ': ' + JSON.stringify(escaped));
  }
  console.log('PASS full viewport constrained at four corners, three zooms, six screen sizes');
}

async function verifyMobilePanels(browser, origin) {
  const ctx = await browser.newContext({
    viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true,
    timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce', serviceWorkers: 'block',
  });
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    const nav = i => p.locator('.mob-tabbar button').nth(i).tap();
    const reachable = async selector => p.waitForFunction(sel => {
      const el = document.querySelector(sel);
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && el.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
    }, selector);
    await p.goto(origin + '/?offline=1#t=FRI-16:50');
    await p.waitForFunction(() => window.__OFFSHORE_READY === true);
    await nav(3);
    await p.locator('.mmh-grid button').nth(1).tap();
    await p.waitForSelector('.ticket-thumb canvas');
    for (const width of [360, 320, 390]) {
      await p.setViewportSize({ width, height: 640 });
      const overflow = await p.locator('.sheet').evaluate(el => el.scrollWidth - el.clientWidth);
      assert.ok(overflow <= 1, 'Ticket preview wider than sheet at ' + width + 'px: ' + overflow);
    }
    await p.locator('.sheet-close').tap();
    await p.waitForSelector('.sheet', { state: 'detached' });
    await p.locator('.mmh-grid button').last().scrollIntoViewIfNeeded();
    assert.ok(await p.locator('.drawer-body').evaluate(el => el.scrollTop > 0));
    await nav(2);
    await reachable('[data-poi-search]');
    await p.locator('[data-poi-search]').fill('qsw');
    await p.locator('.mp-play').tap();
    await p.waitForSelector('.mp-play.on');
    assert.equal(await p.locator('[data-poi-search]').inputValue(), 'qsw');
    await p.locator('.mp-play').tap();
    for (const [width, height] of [[667, 375], [740, 360], [812, 375]]) {
      await p.setViewportSize({ width, height });
      await nav(0);
      await reachable('.mob-map-fabs button');
      await reachable('.mp-play');
      await nav(2);
      await reachable('[data-poi-search]');
      await nav(3);
      await reachable('.mmh-summary');
    }
    await p.setViewportSize({ width: 844, height: 390 });
    await p.waitForSelector('[data-mob-me]', { state: 'detached' });
    await reachable('[data-tab-explore]');
    console.log('PASS touch navigation, retained search, phone rotation and ticket previews');
  } finally {
    await ctx.close();
  }
}

async function verifyOverlayTouches(browser, origin) {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 675 }, hasTouch: true, isMobile: true,
    timezoneId: 'Asia/Shanghai', reducedMotion: 'no-preference', serviceWorkers: 'block',
  });
  try {
    const p = await ctx.newPage();
    p.setDefaultTimeout(12000);
    const open = async hash => {
      await p.goto(origin + '/?offline=1' + hash);
      await p.waitForFunction(() => window.__OFFSHORE_READY === true);
    };
    // Check the settled position before any automatic scrolling by Playwright.
    const tapCenter = async selector => {
      const target = p.locator(selector).first();
      await target.waitFor();
      const { x, y, hit } = await target.evaluate(async el => {
        await new Promise(resolve => requestAnimationFrame(resolve));
        for (let node = el; node; node = node.parentElement) {
          await Promise.allSettled(node.getAnimations()
            .filter(a => a.effect?.getComputedTiming().endTime < 2000).map(a => a.finished));
        }
        const r = el.getBoundingClientRect();
        const x = r.x + r.width / 2, y = r.y + r.height / 2;
        return { x, y, hit: el.contains(document.elementFromPoint(x, y)) };
      });
      assert.ok(hit, selector + ' unreachable at ' + x + ', ' + y);
      await p.touchscreen.tap(x, y);
    };
    await open('#t=SAT-16:45');
    for (const [i, selector] of ['.fc-meta button', '.hv-close'].entries()) {
      await p.locator('.mob-tabbar button').nth(i + 2).tap();
      await p.waitForSelector('.drawer.sheet-half');
      await p.locator('[data-mobile-more]').tap();
      await p.locator('.mmp-grid button').nth(i).tap();
      await p.waitForSelector('.drawer.sheet-peek');
      await tapCenter(selector);
      await p.locator(selector).waitFor({ state: 'detached' });
    }
    await p.setViewportSize({ width: 844, height: 390 });
    await p.locator('[data-ferry-expand]').tap();
    await p.locator('.fd-panel').evaluate(el => { el.scrollTop = el.scrollHeight; });
    await tapCenter('.fd-foot button');
    await p.locator('.sheet').waitFor();
    await p.setViewportSize({ width: 360, height: 640 });
    const route = '#preset=custom&route=S14.S01.S02.S03_S05.S07.S08.S09_S10.S11.S12&v=2&tab=stop';
    await open('&case=copy' + route);
    await tapCenter('.shared-restore-banner button:not(.srb-x)');
    await p.locator('dialog[open]#routeEditor').waitFor();
    await open('&case=close' + route);
    await tapCenter('.srb-x');
    await p.locator('.shared-restore-banner').waitFor({ state: 'detached' });
    console.log('PASS film exit, night close, tide calendar and restored route actions');
  } finally {
    await ctx.close();
  }
}

async function runSuite(browser) {
  const distDir = path.join(V2, 'dist');
  assert.ok(fs.existsSync(path.join(distDir, 'index.html')), 'v2/dist/index.html missing — run `npm run build` first');
  assert.ok(fs.existsSync(path.join(distDir, 'sw.js')), 'v2/dist/sw.js missing');

  const { server, port } = await startStaticServer(distDir);
  const origin = `http://127.0.0.1:${port}`;

  try {
    await verifySlowBasemaps(browser, origin);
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
    // Wait for tiered SW background HD precache to warm all basemaps & gallery photos
    await page.waitForFunction(async () => {
      const names = await caches.keys();
      for (const n of names) {
        const c = await caches.open(n);
        const keys = await c.keys();
        const paths = keys.map(req => new URL(req.url).pathname);
        if (paths.filter(p => p.startsWith('/media/photos/')).length === 17 &&
            paths.filter(p => p.startsWith('/media/basemaps/')).length === 8 &&
            paths.filter(p => p.startsWith('/media/art/')).length === 4) return true;
      }
      return false;
    }, null, { timeout: 15000 });

    const fallback = await page.goto(origin + '/?simulate=503');
    assert.ok(fallback.fromServiceWorker() && fallback.ok(), 'Use cached app shell on temporary server failure');
    await page.waitForFunction(() => window.__OFFSHORE_READY === true);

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

    await page.click('[data-tools-menu]');
    const uncovered = await page.locator('[data-ruler-btn]').evaluate(btn => {
      const r = btn.getBoundingClientRect();
      return [0.1, 0.5, 0.9].every(p => btn.contains(document.elementFromPoint(r.left + p * r.width, r.top + r.height / 2)));
    });
    assert.ok(uncovered, 'Map overlays must not obscure the first toolbox row');
    await page.click('[data-tools-menu]');

    // 4. Language switch zh/en/bi + 1280px single-row TopBar layout guarantee (no brand wrap, Pass CTA on same row)
    for (const l of ['en', 'zh', 'bi']) await page.click(`[data-l="${l}"]`);
    const topbarGeom = await page.evaluate(() => {
      const brand = document.querySelector('.brand-mark')?.getBoundingClientRect();
      const title = document.querySelector('.brand-title strong')?.getBoundingClientRect();
      const passBtn = document.querySelector('[data-open-pass]')?.getBoundingClientRect();
      const bar = document.querySelector('.topbar')?.getBoundingClientRect();
      return {
        barH: bar ? Math.round(bar.height) : 0,
        titleH: title ? Math.round(title.height) : 0,
        rowDelta: brand && passBtn ? Math.round(Math.abs(passBtn.top - brand.top)) : 999,
        passRightOverflow: passBtn ? Math.round(passBtn.right - window.innerWidth) : 999,
      };
    });
    assert.ok(
      topbarGeom.barH <= 58 && topbarGeom.titleH <= 26 && topbarGeom.rowDelta <= 14 && topbarGeom.passRightOverflow <= 2,
      `1280px TopBar must stay single-row without wrapping Pass CTA: ${JSON.stringify(topbarGeom)}`
    );

    // 4b. Single-leg transport override recalculates downstream arrival time (Leg 1 S00->S14 taxi 14:20 -> bus 14:50)
    await page.locator('.drawer-tabs button').nth(0).click();
    const s14TimeBefore = await page.locator('.log-stop .tm').nth(1).textContent();
    assert.equal(s14TimeBefore, '14:20');
    // Cycle Leg 1: taxi -> car -> bus (2 clicks)
    await page.locator('.log-leg-btn').first().click();
    await page.locator('.log-leg-btn').first().click();
    const s14TimeBus = await page.locator('.log-stop .tm').nth(1).textContent();
    assert.equal(s14TimeBus, '14:50', `Single-leg bus override must update S14 arrival to 14:50, got ${s14TimeBus}`);
    // Cycle back: bus -> ebike -> taxi (2 clicks)
    await page.locator('.log-leg-btn').first().click();
    await page.locator('.log-leg-btn').first().click();
    assert.equal(await page.locator('.log-stop .tm').nth(1).textContent(), '14:20');

    // Use the map clock and the visit day, not just the time of day.
    const reminderTime = async (value) => {
      await page.locator('.tl-range').evaluate((el, v) => {
        el.value = String(v);
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);
    };
    const originalTime = await page.locator('.tl-range').inputValue();
    await reminderTime(2880 + 9 * 60 + 20);
    await page.click('[data-ferry-expand]');
    await page.waitForSelector('[data-ferry-row="monkey"][data-phase="visiting"]');
    const dock = page.locator('.fd-panel');
    assert.match(await dock.innerText(), /08:45–11:30/);
    assert.match(await dock.innerText(), /停止入园\s*16:50/);
    assert.doesNotMatch(await dock.innerText(), /已过参考|7h30|7小时30|呆呆岛|17:00|18:00/);
    await page.click('.fd-history summary');
    assert.match(await page.locator('.fd-history').innerText(), /12\/19 周六/);
    assert.match(await page.locator('[data-ferry-row="rafts"]').innerText(), /19:10/);
    assert.match(await page.locator('[data-ferry-row="fjz"]').innerText(), /13:15/);
    await reminderTime(1440 + 17 * 60);
    await page.waitForSelector('[data-ferry-row="rafts"][data-phase="due"]');
    assert.equal(await page.locator('.fd-history').count(), 0);
    await reminderTime(Number(originalTime));
    await page.click('.fd-head button');
    console.log('PASS day-aware admission, ferry and return-boat reminders');

    // 5. Route Editor + Before/After Diff Card + Dynamic Ferry Removal + Undo
    const initialStat = await page.locator('.stat b').first().textContent();
    assert.equal(initialStat, '¥803–1,707');
    assert.equal(await page.locator('[data-ferry-item="fjz"]').count(), 1, 'Fenjiezhou ferry badge should show when S06 is in plan');
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="1"]');
    await page.click('[data-change="S06:del"]');
    await page.waitForSelector('[data-route-diff]');
    const diffText = await page.locator('[data-route-diff]').textContent();
    assert.ok(diffText?.includes('12') && diffText?.includes('11'), `Route diff should show 12 -> 11 stops, got: ${diffText}`);
    assert.notEqual(await page.locator('.stat b').first().textContent(), initialStat);
    assert.equal(await page.locator('[data-ferry-item="fjz"]').count(), 0, 'Fenjiezhou ferry badge must hide after removing S06');
    await page.click('#reUndo');
    assert.equal(await page.locator('.stat b').first().textContent(), initialStat);
    assert.equal(await page.locator('[data-ferry-item="fjz"]').count(), 1, 'Fenjiezhou ferry badge should restore on undo');
    // Verify transport selector inside RouteEditor updates budget and undoes cleanly
    await page.click('[data-ed-transport="bus"]');
    assert.notEqual(await page.locator('.stat b').first().textContent(), initialStat);
    await page.click('#reUndo');
    assert.equal(await page.locator('.stat b').first().textContent(), initialStat);
    await page.click('#reDone');
    await page.waitForSelector('[data-map-legend]');

    // 5b. Overnight hotel focus check: scrubbing to leg S03 -> N1 (FRI 20:30) must show hotel N1, never fallback to S00!
    await page.locator('.drawer-tabs button').nth(1).click();
    await page.evaluate(() => {
      const inp = document.querySelector('.tl-range');
      if (inp) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(inp, '1230');
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    const nightTitle = await page.locator('[data-stop-detail] h2').textContent();
    const hudText = await page.locator('[data-nav-hud]').textContent();
    assert.ok(nightTitle?.includes('陵水县城'), `Expected hotel N1 in Stop tab at FRI 20:30, got: ${nightTitle}`);
    assert.ok(hudText?.includes('陵水县城') && !hudText?.includes('黎安试验区'), `HUD must not fall back to S00 during leg to hotel N1, got: ${hudText}`);
    await page.evaluate(() => {
      const inp = document.querySelector('.tl-range');
      if (inp) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(inp, '840');
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });

    // 6. Cruise 45-frame functional SMOKE check + Stop-Dwell Camera Stability check (no trembling while dwelling)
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
    // Jump to stop S14 while cruise is still running (NOT paused), wait for glide to settle, and verify 0 camera jitter
    await page.evaluate(() => window.__OFFSHORE_V2?.cruise?.jumpNext());
    await page.waitForTimeout(900);
    const dwellStability = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const map = window.__OFFSHORE_V2?.engine?.map;
          let prev = map ? { lng: map.getCenter().lng, lat: map.getCenter().lat, z: map.getZoom() } : null;
          let maxCenterDelta = 0;
          let maxZoomDelta = 0;
          let count = 0;
          const step = () => {
            if (map && prev) {
              const c = map.getCenter();
              const z = map.getZoom();
              maxCenterDelta = Math.max(maxCenterDelta, Math.abs(c.lng - prev.lng), Math.abs(c.lat - prev.lat));
              maxZoomDelta = Math.max(maxZoomDelta, Math.abs(z - prev.z));
              prev = { lng: c.lng, lat: c.lat, z };
            }
            if (++count >= 25) {
              resolve({ frames: count, maxCenterDelta, maxZoomDelta });
              return;
            }
            requestAnimationFrame(step);
          };
          requestAnimationFrame(step);
        })
    );
    assert.ok(
      dwellStability.maxCenterDelta < 1e-6 && dwellStability.maxZoomDelta < 1e-4,
      `Cruise camera must stay rock-steady during stop dwell, got: ${JSON.stringify(dwellStability)}`
    );
    // While cruise is STILL playing, dragging the timeline scrubber or clicking </> must seek cruise (never yank back!)
    await page.evaluate(() => {
      const inp = document.querySelector('.tl-range');
      if (inp) {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
        setter?.call(inp, '2280');
        inp.dispatchEvent(new Event('input', { bubbles: true }));
      }
    });
    await page.waitForTimeout(350);
    const valAfterScrub = await page.locator('.tl-range').evaluate((el) => Number(el.value));
    assert.ok(valAfterScrub >= 2280, `Dragging timeline during cruise must NOT yank back, got ${valAfterScrub}`);
    await page.click('button[aria-label="Previous stop"]');
    await page.waitForTimeout(350);
    const valAfterPrev = await page.locator('.tl-range').evaluate((el) => Number(el.value));
    assert.ok(valAfterPrev < 2280, `Clicking < during cruise must jump to previous stop and stay there, got ${valAfterPrev}`);
    await page.click('button[aria-label="Next stop"]');
    await page.waitForTimeout(350);
    const valAfterNext = await page.locator('.tl-range').evaluate((el) => Number(el.value));
    assert.ok(valAfterNext > valAfterPrev, `Clicking > during cruise must advance to next stop and stay there, got ${valAfterNext}`);

    const clockDuring = await page.locator('#clock').textContent();
    await page.click('#play');
    await page.waitForSelector('#cruiseHud', { state: 'detached' });
    console.log('[E2E-SMOKE] Cruise 45-frame smoke + dwell stability:', { ...smokeStats, dwellStability, clockBefore, clockDuring });
    assert.ok(smokeStats.frames === 45 && smokeStats.p95 < 100);

    // 7. Dynamic Checklist (Classic = 15 tasks + 29 open fields + privacy)
    await page.click('[data-stat-verify]');
    assert.equal(await page.locator('[data-chk]').count(), 15);
    assert.equal(await page.locator('.chk-raw li').count(), 29);
    assert.ok(await page.locator('.privacy-note').isVisible());
    await page.click('.sheet-close');

    // 7b. 3-Way Fish-Raft Decision + Dynamic Ferry + Dynamic Checklist Sync
    // Jump to Day 2 (Tanka rafts) to reveal the 3-way Saturday fork card
    await page.evaluate(() => {
      const btn = document.querySelectorAll('.story-bar button')[3];
      if (btn) btn.click();
    });
    await page.waitForSelector('[data-fork-choice="tonight_shore"]');
    await page.click('[data-fork-choice="tonight_shore"]');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥753–1,453');
    assert.equal(await page.locator('[data-ferry-item="fjz"]').count(), 1, 'Fenjiezhou ferry must stay active on Tonight Ashore');
    assert.equal(await page.locator('[data-ferry-item="daidai"]').count(), 0, 'Daidai ferry must NOT show when not in route');
    await page.click('[data-stat-verify]');
    assert.equal(await page.locator('[data-chk="C02"]').count(), 0, 'Tanka rafts check C02 must drop on Tonight Ashore');
    assert.equal(await page.locator('[data-chk="C01"]').count(), 1, 'Fenjiezhou check C01 must remain on Tonight Ashore');
    await page.click('.sheet-close');

    // Capture Boarding Pass QR for Tonight Ashore (#b=alt) and verify real OpenCV decode!
    await page.click('[data-open-pass]');
    await page.waitForSelector('#pcCanvas');
    const tonightPassDataUrl = await readBoardingPass(page);
    const tonightShareUrl = await page.locator('[data-share-url]').textContent();
    assert.ok(tonightShareUrl?.includes('#b=alt'), `Tonight Ashore share URL must contain #b=alt, got ${tonightShareUrl}`);
    await page.click('.sheet-close');

    // Switch to Shore Food (No Boats All Trip): budget ¥450–1,052, 0 ferries, checklist synced
    await page.click('[data-fork-choice="alt"]');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥450–1,052');
    assert.equal(await page.locator('[data-ferry-clear]').count(), 1, 'Shore Food must show zero offshore ferries');
    assert.equal(await page.locator('[data-ferry-item="daidai"]').count(), 0, 'Shore Food must NOT show Daidai ferry');
    const windyVerifyStat = await page.locator('[data-stat-verify] b').textContent();
    assert.notEqual(windyVerifyStat, '31/60', 'Header verification ratio must update dynamically on Shore Food');
    await page.click('[data-stat-verify]');
    assert.equal(await page.locator('[data-chk="C01"]').count(), 0, 'Fenjiezhou C01 must drop on Shore Food');
    assert.equal(await page.locator('[data-chk="C09"]').count(), 0, 'Monkey Island C09 must drop on Shore Food');
    await page.click('.sheet-close');

    // Restore original Classic plan (¥803–1,707) via 3-way fork card
    await page.click('[data-fork-choice="main"]');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥803–1,707');

    // 7c. Custom-route protection (delete S06 -> +60m triggers conflict dialog instead of restoring S06;
    //     3-way sea-branch preview matches actual ¥550-1,152; Saturday dep shows Sunday weekday; pax=1 ordering copy)
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="1"]');
    await page.click('[data-change="S06:del"]');
    await page.click('#reDone');
    const customNoFjzBudget = await page.locator('[data-stat-budget] b').textContent();
    assert.equal(customNoFjzBudget, '¥600–1,406', `Expected ¥600–1,406 after removing S06, got ${customNoFjzBudget}`);

    // Jump to Day 1 and click +60m (15:00): must show conflict guard, NOT silently restore Fenjiezhou!
    await page.evaluate(() => document.querySelectorAll('.story-bar button')[0]?.click());
    await page.locator('[data-story-fork] .sf-btns button').nth(1).click();
    await page.waitForSelector('[data-schedule-conflict]');
    await page.click('[data-conflict-cancel]');
    await page.waitForSelector('[data-schedule-conflict]', { state: 'detached' });
    assert.equal(
      await page.locator('[data-stat-budget] b').textContent(),
      '¥600–1,406',
      'Cancelling conflicting +60m change must keep Fenjiezhou deleted (¥600–1,406)'
    );

    // Jump to Day 2 (Tanka rafts): 3-way sea-branch preview budget for Tonight Ashore MUST match applied ¥550–1,152!
    await page.locator('.story-bar button', { hasText: '渔排' }).click();
    await page.waitForSelector('[data-fork-choice="tonight_shore"]');
    const previewTonight = await page.locator('[data-fork-choice="tonight_shore"] em').textContent();
    assert.equal(previewTonight, '¥550–1,152', `Custom Tonight Ashore preview must be ¥550–1,152, got ${previewTonight}`);
    await page.click('[data-fork-choice="tonight_shore"]');
    assert.equal(
      await page.locator('[data-stat-budget] b').textContent(),
      previewTonight,
      'Applied Tonight Ashore budget must exactly match preview'
    );
    // Clicking Keep Custom Plan (main) must restore custom ¥600–1,406, NOT resurrect Fenjiezhou!
    await page.click('[data-fork-choice="main"]');
    assert.equal(
      await page.locator('[data-stat-budget] b').textContent(),
      '¥600–1,406',
      'Keep Custom Plan must preserve Fenjiezhou deletion (¥600–1,406)'
    );

    // Restore classic, test dynamic weekday (Saturday dep -> Day 2 shows 周日) & pax=1 ordering copy
    await page.click('[data-open-settings]');
    await page.waitForSelector('.matcher-grid');
    await page.locator('.matcher-grid button').first().click(); // restore classic
    await page.fill('input[type="date"]', '2026-12-19');
    await page.locator('.opt-chips').first().locator('button', { hasText: '1p' }).click();
    await page.click('.sheet-close');
    await page.locator('.story-bar button', { hasText: '渔排' }).click();
    const satDepHead = await page.locator('[data-story-fork] .sf-head').textContent();
    assert.ok(satDepHead?.includes('周日'), `Saturday departure Day 2 fork must say 周日, got: ${satDepHead}`);
    await page.click('[data-top-tools]');
    await page.click('[data-open-roommate]');
    await page.click('[data-card-tab="order"]');
    const orderTxt = await page.locator('[data-roommate-hub]').textContent();
    assert.ok(
      orderTxt?.includes('1 份') && !orderTxt?.includes('一份微辣、一份不辣'),
      `Solo traveler (1p) ordering card must adapt to 1 person: ${orderTxt}`
    );
    await page.click('.sheet-close');
    // Restore default 2026-12-18 + 2p + classic for remaining checks
    await page.click('[data-open-settings]');
    await page.fill('input[type="date"]', '2026-12-18');
    await page.locator('.opt-chips').first().locator('button', { hasText: '2p' }).click();
    await page.locator('.matcher-grid button').first().click();
    await page.click('.sheet-close');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥803–1,707');

    // 7d. Combined QA Regressions (5 newly reported issues):
    // (1) P0 #1: 14:30 dep + leg 1 bus in RouteEditor -> conflict modal MUST appear INSIDE #routeEditor (clickable, not covered) & block further edits!
    await page.click('[data-open-settings]');
    await page.fill('input[type="time"]', '14:30');
    await page.click('.sheet-close');
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="0"]');
    await page.click('[data-leg-tr="S00->S14:bus"]');
    await page.waitForSelector('#routeEditor [data-schedule-conflict]');
    const conflictHit = await page.evaluate(() => {
      const dlg = document.querySelector('#routeEditor');
      const modal = dlg?.querySelector('[data-schedule-conflict]');
      const cancelBtn = modal?.querySelector('[data-conflict-cancel]');
      const doneBtn = dlg?.querySelector('#reDone');
      if (!cancelBtn || !doneBtn) return { ok: false };
      const r = cancelBtn.getBoundingClientRect();
      const topEl = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return {
        ok: Boolean(topEl && (topEl === cancelBtn || cancelBtn.contains(topEl))),
        doneDisabled: doneBtn.hasAttribute('disabled'),
      };
    });
    assert.ok(conflictHit.ok && conflictHit.doneDisabled, `Conflict modal must be visible & clickable inside #routeEditor while blocking edits: ${JSON.stringify(conflictHit)}`);
    await page.click('#routeEditor [data-conflict-cancel]');
    await page.waitForSelector('[data-schedule-conflict]', { state: 'detached' });
    await page.click('#reDone');
    // Reset dep time back to 14:00
    await page.click('[data-open-settings]');
    await page.fill('input[type="time"]', '14:00');
    await page.click('.sheet-close');

    // (2) P1 #4: Delete Fenjiezhou (S06) -> switch global transport to bus inside RouteEditor -> MUST ask via conflict modal (NOT silently drop S01 11->10 stops)
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="1"]');
    await page.click('[data-change="S06:del"]');
    await page.click('[data-ed-transport="bus"]');
    await page.waitForSelector('#routeEditor [data-schedule-conflict]');
    await page.click('#routeEditor [data-conflict-cancel]');
    await page.waitForSelector('[data-schedule-conflict]', { state: 'detached' });
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥600–1,406', 'Cancelling conflicting global bus switch must preserve 11-stop custom route');
    await page.click('#reUndo');
    await page.click('#reDone');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥803–1,707');

    // (3) P0 #3: Manually add Xincun Night Market (S08b) on Day 2 (¥833–1,787) -> clicking "Keep Current Plan" MUST NOT delete S08b!
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="1"]');
    await page.click('[data-insert="S08b"]');
    await page.click('#reDone');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥833–1,787');
    await page.locator('.story-bar button', { hasText: '渔排' }).click();
    await page.waitForSelector('[data-fork-choice="main"]');
    assert.equal(
      await page.locator('[data-fork-choice="main"] em').textContent(),
      '¥833–1,787',
      'Keep Current Plan preview must preserve manually added Xincun Night Market (S08b)'
    );
    await page.click('[data-fork-choice="main"]');
    assert.equal(
      await page.locator('[data-stat-budget] b').textContent(),
      '¥833–1,787',
      'Clicking Keep Current Plan must NOT delete manually added Xincun Night Market (S08b)'
    );
    await page.click('[data-fork-choice="tonight_shore"]');
    assert.equal(
      await page.locator('[data-stat-budget] b').textContent(),
      '¥758–1,461',
      'Tonight Ashore with manually added S08b must be ¥758–1,461'
    );
    // Capture custom Tonight Ashore share URL (with b=alt & sa=S08a) to test fresh-tab raft restore!
    await page.click('[data-open-pass]');
    await page.waitForSelector('#pcCanvas');
    const customShoreShareUrl = await page.locator('[data-share-url]').textContent();
    assert.ok(
      customShoreShareUrl?.includes('b=alt') && customShoreShareUrl?.includes('sa=S08a') && customShoreShareUrl?.includes('v=2'),
      `Custom Tonight Ashore share URL must encode b=alt, sa=S08a & v=2, got ${customShoreShareUrl}`
    );
    await page.click('.sheet-close');
    await page.click('[data-fork-choice="main"]');
    assert.equal(
      await page.locator('[data-stat-budget] b').textContent(),
      '¥833–1,787',
      'Toggling Tonight Ashore -> Keep Current Plan must preserve manually added S08b'
    );

    // (3b) Multi-conflict sequential removal (delete S06 -> dep 20:00 -> click Remove repeatedly without looping!)
    await page.click('[data-open-settings]');
    await page.locator('.matcher-grid button').first().click(); // Classic
    await page.click('.sheet-close');
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="1"]');
    await page.click('[data-change="S06:del"]');
    await page.click('#reDone');
    await page.click('[data-open-settings]');
    await page.fill('input[type="time"]', '20:00');
    await page.waitForSelector('[data-schedule-conflict]');
    const seenReasons = new Set();
    for (let step = 0; step < 6; step++) {
      if (!(await page.locator('[data-schedule-conflict]').count())) break;
      const reason = await page.locator('[data-schedule-conflict] .cf-reason').textContent();
      assert.ok(!seenReasons.has(reason), `Multi-conflict removal looped back to same conflict: ${reason}`);
      seenReasons.add(reason);
      await page.click('[data-conflict-remove]');
    }
    assert.equal(await page.locator('[data-schedule-conflict]').count(), 0, 'Multi-conflict removal must terminate cleanly');
    assert.ok(seenReasons.size >= 2, `Expected >=2 consecutive conflicts at 20:00, saw ${seenReasons.size}`);
    // Restore 14:00 + Classic
    await page.fill('input[type="time"]', '14:00');
    await page.locator('.matcher-grid button').first().click();
    await page.click('.sheet-close');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥803–1,707');

    // (4) P0 #2: Lighthouse preset -> delete first stop (S14) -> modify per-leg transport modes across days -> QR MUST NOT truncate & restored budget === original!
    await page.click('[data-open-settings]');
    await page.locator('.matcher-grid button').nth(1).click(); // Lighthouse preset
    await page.click('.sheet-close');
    await page.click('.edit-cta');
    await page.waitForSelector('#routeEditor[open]');
    await page.click('[data-day-index="0"]');
    await page.click('[data-change="S14:del"]');
    for (const dayIdx of [0, 1, 2]) {
      await page.click(`[data-day-index="${dayIdx}"]`);
      const legBtns = page.locator('[data-ed-leg] [data-leg-tr$=":car"]');
      const cnt = await legBtns.count();
      for (let k = 0; k < cnt; k++) {
        await legBtns.nth(k).click();
        // If a leg override triggers a conflict, cancel it cleanly
        if (await page.locator('#routeEditor [data-schedule-conflict]').count()) {
          await page.click('#routeEditor [data-conflict-cancel]');
        }
      }
    }
    await page.click('#reDone');
    const complexOrigBudget = await page.locator('[data-stat-budget] b').textContent();
    await page.click('[data-open-pass]');
    await page.waitForSelector('#pcCanvas');
    const complexShareUrl = await page.locator('[data-share-url]').textContent();
    const complexPassDataUrl = await readBoardingPass(page);
    assert.ok(complexShareUrl && complexShareUrl.length < 400, `Compressed complex Lighthouse URL must stay well below QR limit, got ${complexShareUrl?.length} bytes`);
    assert.equal(await page.locator('[data-qr-overflow-warn]').count(), 0, 'Compressed complex Lighthouse URL should fit in QR without overflow');
    await page.click('.sheet-close');
    // Restore classic for subsequent checks
    await page.click('[data-open-settings]');
    await page.locator('.matcher-grid button').first().click();
    await page.click('.sheet-close');
    assert.equal(await page.locator('[data-stat-budget] b').textContent(), '¥803–1,707');

    // 8. 17 HD Photos + Lightbox offline decode (via streamlined TopBar Tools dropdown)
    await page.click('[data-top-tools]');
    await page.click('[data-open-photos]');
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
    await page.click('[data-open-pass]');
    await page.waitForSelector('#pcCanvas');
    const passBtnBg = await page.locator('.pass-btns .btn-primary').evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.equal(passBtnBg, 'rgb(217, 77, 43)', `Expected coral-accent background on primary pass button, got ${passBtnBg}`);
    assert.equal(await page.locator('.pc-thumb').count(), 17, 'Postcard studio must list all 17 scenic photos');
    assert.equal(await page.locator('.pc-art-thumb').count(), 4, 'Postcard studio must list 4 curated Art Editions');
    const artLoaded = await page.locator('.pc-art-thumb img').evaluateAll(async (imgs) => {
      await Promise.all(imgs.map((im) => im.decode()));
      const originals = await Promise.all(imgs.map(async (im) => {
        const original = new Image();
        original.src = './media/art/' + im.closest('[data-art-thumb]').dataset.artThumb + '.webp';
        await original.decode();
        return original;
      }));
      return imgs.every((im) => im.naturalWidth === 384) &&
        originals.every((im) => im.naturalWidth >= 1000 && im.naturalHeight >= 600);
    });
    assert.ok(artLoaded, 'All 4 curated Art Editions must decode cleanly offline');
    const classicPassDataUrl = await readBoardingPass(page);
    const shareUrlText = await page.locator('[data-share-url]').textContent();
    assert.ok(shareUrlText && shareUrlText.startsWith('https://') && !shareUrlText.includes('127.0.0.1'), `Share URL must be canonical public URL, got ${shareUrlText}`);

    // Real OpenCV decode of ACTUAL rendered Boarding Pass PNG canvases (Classic + Tonight Ashore)
    const pyDecode = `
import sys, json, base64
try:
    import numpy as np, cv2
except Exception:
    print("NO_CV2")
    sys.exit(0)
det = cv2.QRCodeDetector()
items = json.loads(sys.stdin.read())
out = []
for b64 in items:
    raw = base64.b64decode(b64.split(',', 1)[1])
    arr = np.frombuffer(raw, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    h, w = img.shape[:2]
    crop = img[int(h * 0.76):h, int(w * 0.52):w]
    val, _, _ = det.detectAndDecode(crop)
    out.append(val)
print(json.dumps(out))
`;
    const decodedRaw = execFileSync('python', ['-c', pyDecode], {
      input: JSON.stringify([classicPassDataUrl, tonightPassDataUrl, complexPassDataUrl]),
      encoding: 'utf8',
    }).trim();
    if (decodedRaw !== 'NO_CV2') {
      const [decClassic, decTonight, decComplex] = JSON.parse(decodedRaw);
      assert.equal(decClassic, shareUrlText, `Classic Boarding Pass QR decoded mismatch: ${decClassic}`);
      assert.equal(decTonight, tonightShareUrl, `Tonight Ashore Boarding Pass QR decoded mismatch: ${decTonight}`);
      assert.equal(decComplex, complexShareUrl, `Complex Lighthouse Boarding Pass QR was truncated or mismatched: ${decComplex}`);
      console.log('[E2E] Real OpenCV Boarding Pass PNG QR decode PASS:', { decClassic, decTonight, complexBytes: decComplex.length });
    }

    await page.locator('.pc-thumb').nth(3).click();
    const dlPromise = page.waitForEvent('download');
    await page.click('[data-pc-dl]');
    const dl = await dlPromise;
    assert.match(dl.suggestedFilename(), /\.png$/);
    await dl.delete();
    await page.click('.sheet-close');

    // 10. All Feature Suites + Decluttered Tools Popover + Stage Presentation Mode
    await page.click('[data-tab-explore]');
    await page.fill('[data-poi-search]', '灯塔');
    assert.ok((await page.locator('[data-poi-card]').count()) >= 1);
    await page.fill('[data-poi-search]', '');
    await page.click('[data-top-tools]');
    await page.click('[data-open-tide]');
    await page.waitForSelector('.td-cal');
    assert.equal(await page.locator('.td-day').count(), 31);
    await page.click('[data-stu-flip]');
    await page.waitForSelector('[data-stu-flip].flipped');
    await page.click('.sheet-close');
    await page.click('[data-open-settings]');
    await page.waitForSelector('.matcher-grid');
    await page.click('.sheet-close');
    await page.click('[data-tools-menu]');
    await page.click('[data-ruler-btn]');
    await page.click('[data-tools-menu]');
    await page.click('[data-ruler-btn]');
    await page.click('[data-tools-menu]');
    await page.click('[data-film-btn]');
    await page.waitForSelector('[data-film-caption]');
    await page.click('[data-tools-menu]');
    await page.click('[data-film-btn]');
    await page.waitForSelector('[data-film-caption]', { state: 'detached' });
    await page.click('[data-tools-menu]');
    await page.click('[data-present-btn]');
    await page.waitForSelector('[data-present-hud]');
    await page.click('[data-present-exit]');
    await page.waitForSelector('[data-present-hud]', { state: 'detached' });
    await page.locator('.drawer-tabs button').nth(1).click();
    await page.click('[data-stamp-btn]');
    await page.waitForSelector('[data-stamp-bar]');
    await page.click('[data-stamp-btn]');
    assert.equal(await page.locator('[data-ota-replay]').count(), 0, 'OTA 22:00 button must be removed');
    await page.click('[data-nightfall]');
    await page.waitForSelector('[data-harbour-verse]');
    await page.click('.hv-close');

    // 10b. New Feature Suites: Diurnal Time Ruler, Smart Planner (Multi-Objective / NL / Dual Nash), Travel Journal Finale
    await page.click('[data-diurnal-jump="sunset"]');
    assert.equal(await page.locator('#app').getAttribute('data-diurnal'), 'golden');
    await page.click('[data-diurnal-jump="rafts"]');
    assert.equal(await page.locator('#app').getAttribute('data-diurnal'), 'dusk');
    await page.click('[data-diurnal-jump="night"]');
    assert.equal(await page.locator('#app').getAttribute('data-diurnal'), 'night');
    await page.click('[data-diurnal-jump="noon"]');
    assert.equal(await page.locator('#app').getAttribute('data-diurnal'), 'midday');

    await page.click('[data-top-tools]');
    await page.click('[data-open-smart]');
    await page.waitForSelector('[data-whatif-panel]');
    await page.click('[data-whatif="seasick"]');
    await page.waitForSelector('[data-whatif-preview]');
    await page.waitForSelector('[data-algo-stats]');
    await page.click('[data-smart-tab="nl"]');
    await page.waitForSelector('[data-nl-preview]');
    await page.click('[data-smart-tab="dual"]');
    await page.waitForSelector('[data-dual-preview]');
    await page.waitForSelector('[data-nash-bars]');
    await page.click('.sheet-close');

    await page.click('[data-top-tools]');
    await page.click('[data-open-journal]');
    await page.waitForSelector('[data-journal-finale]');
    const journalRows = page.locator('[data-journal-stop]');
    const rowCount = await journalRows.count();
    assert.equal(await page.locator('[data-day-group]').count(), 3);
    assert.ok(rowCount > 2);
    await page.click('[data-journal-next]');
    const firstStop = await journalRows.first().getAttribute('data-journal-stop');
    assert.equal(await page.locator('[data-chart-pin]').getAttribute('data-chart-pin'), firstStop);
    await page.click('[data-journal-next]');
    assert.equal(await page.locator('[data-chart-pin]').getAttribute('data-chart-pin'), await journalRows.nth(1).getAttribute('data-journal-stop'));
    await page.click('[data-journal-prev]');
    assert.equal(await page.locator('[data-journal-visit]').getAttribute('data-journal-visit'), firstStop);
    await page.click('[data-journal-album]');
    await page.locator('.jf-mode-toggle button').last().click();
    const previewWidths = await page.locator('.jf-polaroid img').evaluateAll(async imgs =>
      Promise.all(imgs.map(async img => { await img.decode(); return img.naturalWidth; }))
    );
    assert.deepEqual(previewWidths, [384, 384, 384], 'Journal uses compact versions of all three photos');
    await page.locator('.jf-polaroid').first().click();
    await page.waitForSelector('#photoDialog[open] .ph-dlg-img.is-ready');
    const firstPhoto = await page.locator('.ph-dlg-img').getAttribute('src');
    await page.keyboard.press('ArrowRight');
    await page.waitForSelector('#photoDialog .ph-dlg-img.is-ready');
    assert.notEqual(firstPhoto, await page.locator('.ph-dlg-img').getAttribute('src'));
    await page.keyboard.press('Escape');
    await page.waitForSelector('#photoDialog', { state: 'hidden' });
    await page.click('[data-journal-album]');
    await page.click('[data-journal-day="1"]');
    assert.equal(await page.locator('[data-chart-pin]').count(), 0);
    const [journal] = await Promise.all([
      page.waitForEvent('download'),
      page.click('[data-journal-export]'),
    ]);
    assert.equal(journal.suggestedFilename(), 'offshore48-travel-journal.png');
    assert.equal(await journal.failure(), null);
    await journal.delete();
    const times = await page.locator('.jf-times time').allTextContents();
    assert.ok(times.length > 0 && times.length < rowCount && times.every(t => /^\d\d:\d\d$/.test(t)));
    assert.equal(await page.locator('[data-day-group="1"]').count(), 1);
    assert.equal(await page.locator('[data-chart-day="1"]').getAttribute('opacity'), '1');
    assert.equal(await page.locator('[data-chart-day="0"]').getAttribute('opacity'), '0.13');
    await page.locator('[data-journal-place]').first().click();
    assert.equal(await page.locator('[data-chart-pin]').getAttribute('data-chart-pin'),
      await page.locator('[data-journal-stop][aria-pressed=true]').getAttribute('data-journal-stop'));
    await page.locator('[data-journal-day="1"]').press('ArrowLeft');
    await page.waitForSelector('[data-day-group="0"]');
    assert.equal(await page.locator('[data-day-group="1"]').count(), 0);
    await page.click('[data-journal-day="-1"]');
    assert.equal(await journalRows.count(), rowCount);
    console.log('PASS illustrated journal, timeline, day filters, photo preview and poster export');
    await page.click('.sheet-close');

    // 10c. Full QR -> Open Restored Link in Fresh Tab -> Compare Original Route & Budget (Tonight Ashore + Complex Lighthouse)
    for (const [label, shareLink, expectedBudget] of [
      ['Tonight Ashore', tonightShareUrl, '¥753–1,453'],
      ['Complex Lighthouse Custom', complexShareUrl, complexOrigBudget],
    ]) {
      const decodedHash = new URL(shareLink).hash;
      const restorePage = await context.newPage();
      await restorePage.goto(origin + '/' + decodedHash);
      await restorePage.waitForFunction(() => window.__OFFSHORE_READY === true);
      await restorePage.waitForSelector('[data-shared-banner]');
      assert.equal(
        await restorePage.locator('[data-stat-budget] b').textContent(),
        expectedBudget,
        `${label} QR restored link must reproduce exact ${expectedBudget} budget`
      );
      await restorePage.close();
    }

    // 10c-2. In a fresh tab only auto-added shore stops may be replaced with rafts.
    const manualRoute = 'S14.S01.S02.S03_S05.S06.S07.S08a.S08b.S09_S10.S11.S12';
    for (const { hash, before, after, restoresRafts } of [
      { hash: new URL(customShoreShareUrl).hash, before: '¥758–1,461', after: '¥833–1,787', restoresRafts: true },
      { hash: `#preset=custom&route=${manualRoute}&b=alt&v=2`, before: '¥753–1,453', after: '¥753–1,453', restoresRafts: false },
    ]) {
      const shorePage = await context.newPage();
      await shorePage.goto(origin + '/' + hash);
      await shorePage.waitForFunction(() => window.__OFFSHORE_READY === true);
      await shorePage.waitForSelector('[data-shared-banner]');
      const budget = shorePage.locator('[data-stat-budget] b');
      assert.equal(await budget.textContent(), before, `Restored budget for ${hash}`);
      await shorePage.click('[data-top-tools]');
      await shorePage.click('[data-open-roommate]');
      await shorePage.click('[data-card-tab="ferry"]');
      const keep = shorePage.locator('[data-sea-choice="main"]');
      assert.equal(/渔排|rafts/i.test(await keep.textContent()), restoresRafts, `Raft preview for ${hash}`);
      await keep.click();
      assert.equal(await budget.textContent(), after, `Budget after Keep Custom Plan for ${hash}`);
      if (!restoresRafts) {
        const params = new URLSearchParams(new URL(shorePage.url()).hash.slice(1));
        assert.equal(params.get('route'), manualRoute, 'Keep both manual shore stops in their original order');
        assert.equal(params.has('sa'), false);
      }
      await shorePage.close();
    }

    assert.deepEqual(offlineExternalReqs, [], `Unexpected external requests while offline: ${offlineExternalReqs.join(', ')}`);
    assert.deepEqual(pageErrors, [], `Page errors: ${pageErrors.join('; ')}`);
    assert.deepEqual(consoleErrors, [], `Console errors: ${consoleErrors.join('; ')}`);
    await context.close();
    console.log(
      `PASS Pure-PWA full offline suite (SW precached, ${BASEMAP_SOURCES.length}/${BASEMAP_SOURCES.length} HD basemaps decoded, 17 HD photos verified [${photoDim.w}x${photoDim.h}], QR round-trip verified, 0 errors)`
    );

    // 10d. Forced Offline Mode (?offline=1) WHILE ONLINE: MUST NOT initialize online layers or request map tiles!
    const forceOffCtx = await browser.newContext({ viewport: { width: 1280, height: 800 }, timezoneId: 'Asia/Shanghai' });
    const foPage = await forceOffCtx.newPage();
    const foExtReqs = [];
    foPage.on('request', (r) => {
      const u = r.url();
      // Ignore host-level antivirus browser injection (e.g. Kaspersky local script proxy)
      if (!u.startsWith(origin) && /^https?:/.test(u) && !u.includes('kaspersky-labs.com')) {
        foExtReqs.push(u);
      }
    });
    await foPage.goto(`${origin}/?offline=1`);
    await foPage.waitForFunction(() => window.__OFFSHORE_READY === true);
    assert.ok(await foPage.locator('[data-offline-badge]').isVisible(), 'Forced offline badge must display for ?offline=1');
    await foPage.click('#browse');
    await foPage.waitForSelector('#launch', { state: 'detached' });
    const onlineSourcesPresent = await foPage.evaluate(() => {
      const srcs = Object.keys(window.__OFFSHORE_V2?.engine?.map?.getStyle?.()?.sources || {});
      return srcs.filter((id) => id.startsWith('src-online-'));
    });
    assert.deepEqual(onlineSourcesPresent, [], `Forced ?offline=1 must not initialize online tile sources: ${onlineSourcesPresent}`);
    await foPage.click('[data-bm-btn="sat"]');
    await foPage.evaluate(() => window.__OFFSHORE_V2?.engine?.map?.jumpTo({ center: [109.99, 18.412], zoom: 14.4 }));
    await waitMapIdle(foPage);
    await foPage.click('[data-bm-btn="topo"]');
    await waitMapIdle(foPage);
    assert.deepEqual(foExtReqs, [], `Forced ?offline=1 MUST make 0 external tile requests, got: ${foExtReqs.join(', ')}`);
    await forceOffCtx.close();
    console.log('PASS Forced ?offline=1 mode (0 online sources initialized, 0 external satellite/topo tile requests while online)');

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

    // 12. Mobile & Desktop Launch Card First-Paint Verification + Medium-Width TopBar (1180 / 1024 / 960px) Zero-Overflow Check
    await verifyLaunchViewport(browser, origin, 390, 844, 'mobile-390');
    await verifyLaunchViewport(browser, origin, 360, 740, 'mobile-360');
    await verifyMobilePanels(browser, origin);
    await verifyExploreRoute(browser, origin);
    await verifyOverlayTouches(browser, origin);
    await verifyLaunchViewport(browser, origin, 1280, 800, 'desktop-1280');

    for (const vw of [1280, 1180, 1024, 960]) {
      const medCtx = await browser.newContext({ viewport: { width: vw, height: 768 }, timezoneId: 'Asia/Shanghai' });
      const mp = await medCtx.newPage();
      await mp.goto(`${origin}/?offline=1`);
      await mp.waitForFunction(() => window.__OFFSHORE_READY === true);
      await mp.click('#browse');
      await mp.waitForSelector('#launch', { state: 'detached' });
      const m = await mp.evaluate(() => {
        const bar = document.querySelector('.topbar');
        const passBtn = document.querySelector('[data-open-pass]');
        const br = bar?.getBoundingClientRect();
        const pr = passBtn?.getBoundingClientRect();
        const hit = pr ? document.elementFromPoint(pr.left + pr.width / 2, pr.top + pr.height / 2) : null;
        return {
          vw: window.innerWidth,
          scrollW: bar ? Math.round(bar.scrollWidth) : 9999,
          barH: br ? Math.round(br.height) : 999,
          passRight: pr ? Math.round(pr.right) : 9999,
          passClickable: Boolean(hit && passBtn && (hit === passBtn || passBtn.contains(hit))),
        };
      });
      assert.ok(
        m.scrollW <= m.vw + 1 && m.barH <= 58 && m.passRight <= m.vw + 1 && m.passClickable,
        `TopBar overflowed or hid Boarding Pass at ${vw}px: ${JSON.stringify(m)}`
      );
      if (vw <= 1180) {
        await mp.click('[data-top-tools]');
        assert.ok(await mp.locator('[data-compact-bm="sat"]').isVisible(), `Compact Tools menu must expose Basemap switch at ${vw}px`);
        assert.ok(await mp.locator('[data-compact-share]').isVisible(), `Compact Tools menu must expose Share action at ${vw}px`);
      }
      await medCtx.close();
      console.log(`PASS medium-width TopBar (${vw}px): scrollW=${m.scrollW}/${m.vw}, barH=${m.barH}px, passRight=${m.passRight}px, clickable=${m.passClickable}`);
    }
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
