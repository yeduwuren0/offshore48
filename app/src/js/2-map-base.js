// ---------------------------------------------------------------- map: world layer, camera, overlay
const svg = $('#map'), world = $('#world'), overlay = $('#overlay'), wrap = $('#mapwrap');
let W = 800, H = 600;
const cam = { cx: 0, cy: 0, s: 1 };
const P = {}; // projected anchor for every stop / night id
for (const n of [...stops, ...nights, ...altStops]) P[n.id] = project(...ll(n));

const path = (rings) => rings.map((r) => 'M' + r.map(([x, y]) => { const p = project(x, y); return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join('L') + 'Z').join('');
const line = (pts) => 'M' + pts.map(([x, y]) => { const p = project(x, y); return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join('L');

function buildWorld() {
  if (typeof compileMapPaths === 'function') compileMapPaths();
}

function centroidOf(name) {
  const f = G.water.find((w) => w.n === name);
  if (!f) return null;
  let sx = 0, sy = 0, n = 0;
  for (const [x, y] of f.r[0]) { sx += x; sy += y; n++; }
  return [sx / n, sy / n];
}
function screen(p) { return [(p[0] - cam.cx) * cam.s + W / 2, (p[1] - cam.cy) * cam.s + H / 2]; }
function toMap(x, y) { return [(x - W / 2) / cam.s + cam.cx, (y - H / 2) / cam.s + cam.cy]; }

function boundsOf(ids) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const id of ids) { if (!P[id]) continue; const [x, y] = P[id]; x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
}
function camFor(b, padding, minW) {
  const pd = padding || { l: 60, r: 60, t: 60, b: 60 };
  let [x0, y0, x1, y1] = b;
  const mw = minW || 30;
  if (x1 - x0 < mw) { const c = (x0 + x1) / 2; x0 = c - mw / 2; x1 = c + mw / 2; }
  if (y1 - y0 < mw * 0.6) { const c = (y0 + y1) / 2; y0 = c - mw * 0.3; y1 = c + mw * 0.3; }
  const s = Math.min((W - pd.l - pd.r) / (x1 - x0), (H - pd.t - pd.b) / (y1 - y0));
  const cx = (x0 + x1) / 2 - (pd.l - pd.r) / 2 / s, cy = (y0 + y1) / 2 - (pd.t - pd.b) / 2 / s;
  return { cx, cy, s: clamp(s, 0.4, 60) };
}
const ROUTE_IDS = [...stops.filter((s) => s.kind !== 'gate').map((s) => s.id), ...nights.map((n) => n.id)];
function obscured() { return mobile() ? { t: 8, b: sheetPx() + 72 + 8 } : { t: 0, b: 0 }; }
function fitAll() {
  const o = obscured();
  const ids = state.customChain ? state.customChain.filter((c) => c.type !== 'leg' && P[c.x.id]).map((c) => c.x.id) : ROUTE_IDS;
  if (!state.touched && mobile()) return camFor(boundsOf(ids.length ? ids : ROUTE_IDS), {l:34,r:40,t:38,b:49});
  return camFor(boundsOf(ids.length ? ids : ROUTE_IDS), mobile() ? { l: 22, r: 22, t: 34 + o.t, b: 26 + o.b } : { l: 90, r: 120, t: 70, b: 90 });
}
function focusCam(id) {
  const fromLeg = legInto(id), ids = [id];
  if (fromLeg && fromLeg.mode !== 'ferry' && fromLeg.mode !== 'cable' && P[fromLeg.from]) ids.push(fromLeg.from);
  const o = obscured();
  return camFor(boundsOf(ids), mobile() ? { l: 50, r: 50, t: 50 + o.t, b: 40 + o.b } : { l: 120, r: 170, t: 110, b: 110 }, 50);
}
const MAP_B0 = project(109.76, 18.72), MAP_B1 = project(110.32, 18.28);
function camZoomLimits() {
  const minS = Math.max(W / (MAP_B1[0] - MAP_B0[0]), H / (MAP_B1[1] - MAP_B0[1]), 1.35);
  return [minS, 32];
}
function clampCam(c) {
  const [minS, maxS] = camZoomLimits();
  const s = clamp(Number.isFinite(c.s) ? c.s : cam.s, minS, maxS);
  const hw = (W / 2) / s, hh = (H / 2) / s;
  const xLo = MAP_B0[0] + hw, xHi = MAP_B1[0] - hw;
  const yLo = MAP_B0[1] + hh, yHi = MAP_B1[1] - hh;
  const cx0 = Number.isFinite(c.cx) ? c.cx : cam.cx;
  const cy0 = Number.isFinite(c.cy) ? c.cy : cam.cy;
  return {
    cx: xLo <= xHi ? clamp(cx0, xLo, xHi) : (MAP_B0[0] + MAP_B1[0]) / 2,
    cy: yLo <= yHi ? clamp(cy0, yLo, yHi) : (MAP_B0[1] + MAP_B1[1]) / 2,
    s,
  };
}
let camAnim = null;
function setCam(c) { Object.assign(cam, clampCam(c)); applyCam(); }
function tweenCam(target, ms) {
  if (typeof stopCamInertia === 'function') stopCamInertia();
  if (camAnim) cancelAnimationFrame(camAnim);
  target = clampCam(target);
  const from = { ...cam }, t0 = performance.now(), dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms || 420;
  // interpolate in log-scale for zoom so it feels even
  const step = (now) => {
    const u = dur ? clamp((now - t0) / dur, 0, 1) : 1, e = 1 - Math.pow(1 - u, 4);
    cam.s = Math.exp(Math.log(from.s) + (Math.log(target.s) - Math.log(from.s)) * e);
    cam.cx = from.cx + (target.cx - from.cx) * e;
    cam.cy = from.cy + (target.cy - from.cy) * e;
    applyCam();
    if (u < 1) camAnim = requestAnimationFrame(step); else camAnim = null;
  };
  camAnim = requestAnimationFrame(step);
}
let _lastScaleS = -1;
function applyCam() {
  world.setAttribute('transform', `translate(${(W / 2 - cam.cx * cam.s).toFixed(2)} ${(H / 2 - cam.cy * cam.s).toFixed(2)}) scale(${cam.s.toFixed(4)})`);
  if (typeof markCvDirty === 'function') { markCvDirty(); scheduleCvSettle(); }
  if (typeof drawOverlay === 'function') drawOverlay(true);
  if (typeof renderMapCanvas === 'function' && !(typeof CRUISE !== 'undefined' && CRUISE.on)) renderMapCanvas(performance.now());
  if (Math.abs(cam.s - _lastScaleS) > 1e-4) { _lastScaleS = cam.s; drawScale(); }
}

