// Fast Node-only unit, property/fuzz, and cross-language budget consistency tests for the route planner.
// Run: node app/tools/test-planner-unit.js (requires app/dist/index.html built first).
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const ROOT = path.resolve(__dirname, '../..');
const APP = path.join(ROOT, 'app');

function extractDataScript(html) {
  const m = html.match(/<script>(window\.FIELD_AUDIO=[\s\S]*?)<\/script>/);
  assert.ok(m, 'Could not find inline DATA script in app/dist/index.html');
  return m[1];
}

function createPlannerSandbox() {
  const html = fs.readFileSync(path.join(APP, 'dist/index.html'), 'utf8');
  const dataJs = extractDataScript(html);

  const win = {
    innerWidth: 1280,
    innerHeight: 800,
    matchMedia: () => ({ matches: true, addEventListener() {} }),
    addEventListener() {},
  };
  const ctx = vm.createContext({
    window: win,
    document: {
      documentElement: { hasAttribute: () => false },
      querySelector: () => null,
      querySelectorAll: () => [],
      getElementById: () => null,
    },
    location: { search: '?demo=1', hash: '', pathname: '/' },
    URLSearchParams,
    console,
    Math, Date, Set, Map, Array, Object, Number, String, Boolean, JSON, RegExp, Int32Array, Float64Array,
    parseInt, parseFloat, isNaN, isFinite,
    // Minimal stubs for UI helpers referenced only when committing to DOM
    P: {}, mkEls: {}, legEls: {}, customLegs: [],
    buildOneLeg() {}, buildOneMarker() {}, clearPreview() {}, drawTimeline() {},
    renderTop() {}, renderMapbar() {}, renderStampBar() {}, renderLaunchDock() {},
    setT() {}, openSheetRefresh() {}, cruiseStop() {}, stopTimeAnim() {}, touch() {},
    tweenCam() {}, fitAll() { return {}; }, routeNotice() {}, showMapToast() {},
    segsOf() { return []; },
    SEGS: [], UTOT: 0, posCache: null, _settledPos: null, camKeyPrev: '', _settledKey: '',
    lastDrawerKey: '', _lastStoryBarKey: '', _lastForkKey: '', _lastUiKey: '',
    CRUISE: { on: false },
  });

  vm.runInContext(dataJs, ctx, { filename: 'inline-data.js' });
  const modules = ['1-core.js', '1b-text.js', '2h-router.js', '4f-sim.js', '4g-routes.js', '4l-planner.js'];
  const src = modules.map((f) => fs.readFileSync(path.join(APP, 'src/js', f), 'utf8')).join('\n');
  vm.runInContext(
    `${src}\nthis.__API = { state, R, G, M, POIS, stops, byId, chains, chain, START: () => START, END: () => END, _decodePoly, _unpackGeo, openAt, nextEdge, computeBudget, planRoute, presetPlan, restoreRouteHash, routePoints, offshoreOnly, routeWindow, hhmm, dayOf, applyDeparture, setTransport, setParty, FOOD_DAY_STOPS, LIGHTHOUSE_DAY_STOPS };`,
    ctx,
    { filename: 'planner-modules.js' }
  );
  return ctx.__API;
}

function assertPlanInvariants(api, p, label) {
  assert.ok(!p.error, `${label}: unexpected error ${p.error}`);
  const ch = p.out || p.base;
  assert.ok(Array.isArray(ch) && ch.length > 0, `${label}: empty chain`);
  const ids = ch.map((c) => c.x.id);
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    assert.ok(c.a <= c.b, `${label}[${c.x.id}]: a(${c.a}) > b(${c.b})`);
    const expectedStart = i === 0 ? api.START() : ch[i - 1].b;
    assert.equal(c.a, expectedStart, `${label}[${c.x.id}]: time gap (${c.a} !== ${expectedStart})`);
    if (c.type === 'leg') {
      assert.equal(c.b - c.a, c.x.planned_min, `${label}[${c.x.id}]: leg duration mismatch`);
      assert.equal(c.x.from, ch[i - 1].x.id, `${label}[${c.x.id}]: leg.from mismatch`);
      assert.equal(c.x.to, ch[i + 1].x.id, `${label}[${c.x.id}]: leg.to mismatch`);
    }
    if (c.x.kind === 'stop') {
      const d = Math.floor(c.a / 1440);
      const vs = (c.x.visitStart ?? c.a) % 1440;
      const ve = c.b % 1440 || 1440;
      const okWin = api.routeWindow(c.x, d).some(([u, v]) => u <= vs && v >= ve);
      assert.ok(okWin, `${label}[${c.x.id}]: visit ${vs}-${ve} outside window`);
    }
  }
  assert.equal(ch[ch.length - 1].b, api.END(), `${label}: chain does not end at END`);
  // Island gate bracketing invariants
  const iS06 = ids.indexOf('S06');
  if (iS06 >= 0) {
    assert.ok(ids.includes('G1') && ids.includes('G2'), `${label}: S06 missing G1/G2 gates`);
    assert.ok(ids.indexOf('G1') < iS06 && iS06 < ids.indexOf('G2'), `${label}: G1/S06/G2 order invalid`);
  }
  const iS11 = ids.indexOf('S11');
  if (iS11 >= 0) {
    assert.ok(ids.includes('G3') && ids.includes('G4'), `${label}: S11 missing G3/G4 gates`);
    assert.ok(ids.indexOf('G3') < iS11 && iS11 < ids.indexOf('G4'), `${label}: G3/S11/G4 order invalid`);
  }
  const bud = api.computeBudget(ch);
  assert.ok(bud.lean.total >= 0 && bud.lean.total <= bud.comfort.total, `${label}: budget min > max`);
  for (const cat of ['transport', 'food', 'tickets', 'lodging']) {
    assert.ok(bud.lean.by_cat[cat] >= 0 && bud.lean.by_cat[cat] <= bud.comfort.by_cat[cat], `${label}: ${cat} min > max`);
  }
}

function main() {
  const api = createPlannerSandbox();
  const routeJson = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/route.json'), 'utf8'));

  // 1. Cross-language budget consistency (Python data/route.json vs JS computeBudget)
  const jsClassic = api.computeBudget(api.chains.main);
  const pySum = routeJson.cost_summary;
  assert.equal(jsClassic.lean.total, pySum.total.min, 'Classic lean total JS vs Python mismatch');
  assert.equal(jsClassic.comfort.total, pySum.total.max, 'Classic comfort total JS vs Python mismatch');
  for (const cat of ['transport', 'food', 'tickets', 'lodging']) {
    assert.equal(jsClassic.lean.by_cat[cat], pySum.categories[cat].min, `Classic lean ${cat} mismatch`);
    assert.equal(jsClassic.comfort.by_cat[cat], pySum.categories[cat].max, `Classic comfort ${cat} mismatch`);
  }
  console.log(`PASS cross-language budget consistency: ¥${jsClassic.lean.total}–${jsClassic.comfort.total}`);

  // 2. GEO polyline decoding sanity (bounds, non-empty rings/lines, lossless 1e5 precision)
  assert.ok(api.G.land.length > 0 && api.G.water.length > 0 && api.G.roads.length > 0);
  const samplePt = api.G.land[0].r[0][0];
  assert.ok(samplePt[0] > 109 && samplePt[0] < 111.5 && samplePt[1] > 18 && samplePt[1] < 20, `Bad unpacked coord: ${samplePt}`);
  console.log(`PASS GEO polyline decode (${api.G.land.length} land, ${api.G.roads.length} roads, ${api.G.detail.streets.length} streets)`);

  // 3. Preset invariants
  for (const name of ['classic', 'lighthouse', 'windy']) {
    const p = api.presetPlan(name);
    assertPlanInvariants(api, p, `preset:${name}`);
    if (name !== 'classic') {
      const ch = p.out || p.base;
      assert.equal(ch.filter((c) => ['ferry', 'cable'].includes(c.x.mode)).length, 0, `${name} should have no ferry/cable`);
    }
  }
  console.log('PASS all 3 presets invariants');

  // 4. URL route hash hardening
  const maliciousHashes = [
    `preset=custom&route=${'S01,'.repeat(200)}~~`,
    'preset=custom&route=S01~S02',
    'preset=custom&route=FAKE_STOP~~',
    'preset=custom&route=S01,S01~~',
    'preset=custom&route=P_shuangfan-shi~~',
    `preset=custom&route=${['S01','S02','S03','S05','S06','S07','S08','S09','S10','S11','S12','S14','S08a'].join(',')}~~`,
  ];
  for (const q of maliciousHashes) {
    api.state.customChain = null;
    api.state.preset = 'classic';
    api.restoreRouteHash(new URLSearchParams(q));
    assert.equal(api.state.customChain, null, `Malicious route hash was not rejected: ${q.slice(0, 60)}`);
  }
  console.log(`PASS URL hash hardening (${maliciousHashes.length} adversarial cases rejected)`);

  // 5. Randomized property testing (150 deterministic seeded edit mutations)
  let seed = 20261218;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const candidatePool = [...api.routePoints.entries()]
    .filter(([id, s]) => s.kind === 'stop' && !api.offshoreOnly.has(id))
    .map(([id]) => id);

  let currentDays = [0, 1, 2].map((d) =>
    api.chains.main.filter((c) => c.x.kind === 'stop' && api.dayOf(c.a) === d).map((c) => c.x.id)
  );
  let accepted = 0, rejected = 0;
  for (let step = 0; step < 150; step++) {
    const trial = currentDays.map((r) => r.slice());
    const op = Math.floor(rnd() * 4);
    const d = Math.floor(rnd() * 3);
    const flat = trial.flat();
    if (op === 0 && trial[d].length > 1) {
      // delete random stop
      trial[d].splice(Math.floor(rnd() * trial[d].length), 1);
    } else if (op === 1) {
      // insert random unused stop
      const unused = candidatePool.filter((id) => !flat.includes(id));
      if (unused.length) {
        const pick = unused[Math.floor(rnd() * unused.length)];
        trial[d].splice(Math.floor(rnd() * (trial[d].length + 1)), 0, pick);
      }
    } else if (op === 2 && trial[d].length >= 2) {
      // swap adjacent stops within day
      const i = Math.floor(rnd() * (trial[d].length - 1));
      [trial[d][i], trial[d][i + 1]] = [trial[d][i + 1], trial[d][i]];
    } else if (op === 3 && trial[d].length > 1) {
      // move stop to another day
      const dst = (d + 1 + Math.floor(rnd() * 2)) % 3;
      const [moved] = trial[d].splice(Math.floor(rnd() * trial[d].length), 1);
      trial[dst].splice(Math.floor(rnd() * (trial[dst].length + 1)), 0, moved);
    }
    const p = api.planRoute(trial);
    if (!p.error) {
      assertPlanInvariants(api, p, `fuzz#${step}`);
      currentDays = trial;
      accepted++;
    } else {
      rejected++;
    }
    // Periodically reset to a preset so fuzz explores diverse regions
    if (step === 50) currentDays = api.LIGHTHOUSE_DAY_STOPS.map((r) => r.slice());
    if (step === 100) currentDays = api.FOOD_DAY_STOPS.map((r) => r.slice());
  }
  assert.ok(accepted >= 40, `Too few accepted fuzz mutations: ${accepted}`);
  console.log(`PASS randomized planner fuzz (150 ops: ${accepted} valid & verified, ${rejected} cleanly rejected)`);

  // 6. Exhaustive nextEdge O(k) vs O(2880) brute-force oracle equivalence (2,000 test points across all stops & weekdays)
  const oracleNextEdge = (h, t, wantOpen) => {
    for (let u = Math.ceil(t); u < t + 2 * 1440; u += 1) if (api.openAt(h, u) === wantOpen) return u;
    return null;
  };
  const timedStops = api.stops.filter((s) => s.hours);
  for (let i = 0; i < 2000; i++) {
    const s = timedStops[i % timedStops.length];
    const t = -120 + ((i * 73.5) % 4800);
    const wantOpen = (i & 1) === 0;
    const fast = api.nextEdge(s.hours, t, wantOpen);
    const slow = oracleNextEdge(s.hours, t, wantOpen);
    assert.equal(fast, slow, `nextEdge mismatch on ${s.id} t=${t} wantOpen=${wantOpen}: fast=${fast} vs oracle=${slow}`);
  }
  console.log('PASS nextEdge O(k) === brute-force oracle on 2,000 edge/fractional cases');
}

main();
