// Reproducible Node + Chrome performance benchmark for core hot paths.
// Run: node app/tools/bench-perf.js
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { performance } = require('node:perf_hooks');
const { launchBrowser } = require('./lib/browser');

const ROOT = path.resolve(__dirname, '../..');
const APP = path.join(ROOT, 'app');

function loadCoreSandbox() {
  const html = fs.readFileSync(path.join(APP, 'dist/index.html'), 'utf8');
  const m = html.match(/<script>(window\.FIELD_AUDIO=[\s\S]*?)<\/script>/);
  const ctx = vm.createContext({
    window: { innerWidth: 1280, innerHeight: 800, matchMedia: () => ({ matches: true, addEventListener() {} }), addEventListener() {} },
    document: { documentElement: { hasAttribute: () => false }, querySelector: () => null, querySelectorAll: () => [], getElementById: () => null },
    location: { search: '?demo=1', hash: '', pathname: '/' },
    URLSearchParams, console, Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Int32Array, Float64Array, Uint8Array,
    parseInt, parseFloat, isNaN, isFinite,
    P: {}, mkEls: {}, legEls: {}, customLegs: [],
    buildOneLeg() {}, buildOneMarker() {}, clearPreview() {}, drawTimeline() {},
    renderTop() {}, renderMapbar() {}, renderStampBar() {}, renderLaunchDock() {},
    setT() {}, openSheetRefresh() {}, cruiseStop() {}, stopTimeAnim() {}, touch() {},
    tweenCam() {}, fitAll() { return {}; }, routeNotice() {}, showMapToast() {},
    segsOf() { return []; }, SEGS: [], UTOT: 0, posCache: null, _settledPos: null, camKeyPrev: '', _settledKey: '',
    lastDrawerKey: '', _lastStoryBarKey: '', _lastForkKey: '', _lastUiKey: '', CRUISE: { on: false },
  });
  vm.runInContext(m[1], ctx);
  const src = ['1-core.js', '1b-text.js', '2h-router.js', '4f-sim.js', '4g-routes.js', '4l-planner.js']
    .map((f) => fs.readFileSync(path.join(APP, 'src/js', f), 'utf8')).join('\n');
  vm.runInContext(`${src}\nthis.__B = { stops, POIS, nextEdge, stopStatus, buildRoadGraph, nearestRoadNode, routeBetween, planRoute, presetPlan, resetRG: () => { _rg = null; }, clearCache: () => { routeLegCache.clear(); }, ll, FOOD_DAY_STOPS, LIGHTHOUSE_DAY_STOPS };`, ctx);
  return ctx.__B;
}

async function benchChrome() {
  const browser = await launchBrowser();
  try {
    const html = fs.readFileSync(path.join(APP, 'dist/index.html'), 'utf8')
      .replace(/\ninit\(\);\s*\}\)\(\);/, '\nwindow.__BENCH={_seaLayer,resetSea:()=>{_offshore=null;},compileMapPaths,project,setCam};init();})();');
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, offline: true, reducedMotion: 'reduce' });
    await page.route('http://localhost/**', (r) => r.fulfill({ contentType: 'text/html', body: html }));
    const t0 = performance.now();
    await page.goto('http://localhost/?demo=1&offline=1');
    await page.waitForFunction(() => window.__OFFSHORE_READY === true);
    const bootMs = performance.now() - t0;
    const seaMs = await page.evaluate(() => {
      window.__BENCH.resetSea();
      const s0 = performance.now();
      window.__BENCH._seaLayer();
      return performance.now() - s0;
    });
    await page.close();
    return { bootMs, seaMs };
  } finally {
    await browser.close();
  }
}

async function main() {
  const b = loadCoreSandbox();
  const timedStops = b.stops.filter((s) => s.hours);

  // 1. nextEdge x 2000
  const tNext0 = performance.now();
  let sumNext = 0;
  for (let i = 0; i < 2000; i++) {
    const s = timedStops[i % timedStops.length];
    const t = 840 + ((i * 37) % 2880);
    const v = b.nextEdge(s.hours, t, i % 2 === 0);
    if (v != null) sumNext += v;
  }
  const nextMs = performance.now() - tNext0;

  // 2. buildRoadGraph cold (average of 5 runs)
  let rgMs = 0;
  for (let i = 0; i < 5; i++) {
    b.resetRG();
    const t0 = performance.now();
    b.buildRoadGraph();
    rgMs += performance.now() - t0;
  }
  rgMs /= 5;

  // 3. routeBetween (40 real POI pairs)
  const pts = b.stops.filter((s) => s.kind === 'stop').map((s) => b.ll(s));
  const pairs = [];
  for (let i = 0; i < pts.length && pairs.length < 40; i++) {
    for (let j = i + 1; j < pts.length && pairs.length < 40; j++) pairs.push([pts[i], pts[j]]);
  }
  const tRt0 = performance.now();
  let totalKm = 0;
  for (const [a, c] of pairs) totalKm += b.routeBetween(a, c, 'taxi').km;
  const routeMs = performance.now() - tRt0;

  // 4. planRoute cold-cache (10 runs of lighthouse + windy)
  const tPl0 = performance.now();
  for (let i = 0; i < 10; i++) {
    b.clearCache();
    b.planRoute(b.LIGHTHOUSE_DAY_STOPS.map((r) => r.slice()));
    b.planRoute(b.FOOD_DAY_STOPS.map((r) => r.slice()));
  }
  const planMs = performance.now() - tPl0;

  // 5. Chrome boot + _seaLayer
  const ch = await benchChrome();

  console.log(JSON.stringify({
    nextEdge_2000_ms: +nextMs.toFixed(2),
    buildRoadGraph_cold_ms: +rgMs.toFixed(2),
    routeBetween_40_ms: +routeMs.toFixed(2),
    planRoute_20_cold_ms: +planMs.toFixed(2),
    chrome_boot_ms: +ch.bootMs.toFixed(1),
    chrome_seaLayer_ms: +ch.seaMs.toFixed(1),
    checksum: { sumNext, totalKm: +totalKm.toFixed(2) },
  }, null, 2));
}

main().catch((err) => { console.error(err); process.exit(1); });
