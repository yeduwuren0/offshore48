// ---------------------------------------------------------------- Cached Overscanned Canvas Engine + Interactive Ocean Ripples & Bathymetry
const _cvState = {
  built: false, dirty: true, moving: false, raf: 0, wavePhase: 0, lastTs: 0, lastDraw: 0, settleTimer: 0,
  lastInteract: 0, idleMs: 25000, boundIdle: false,
  ctx: null,
  landPath: null, bayPath: null, resPath: null,
  urbanPath: null, greenPath: null, aquaPath: null, beachPath: null, bldPath: null,
  rivers: [], piers: [], streetPaths: {}, roadPaths: {}, railPath: null, roadLabels: [],
  bldPts: [], raftLights: [], flowPts: [], rhumb: null, lmList: [], hills: [],
  ripples: [], paperPat: null,
  baseSlot: { cv: null, cx: 0, cy: 0, s: 1, w: 0, h: 0, cw: 0, ch: 0, t: -9999, tilt: false, dpr: 1, fast: false },
  altSlot:  { cv: null, cx: 0, cy: 0, s: 1, w: 0, h: 0, cw: 0, ch: 0, t: -9999, tilt: false, mode: '', dpr: 1, fast: false },
};

function _ringPath(rings, target) {
  const p = target || new Path2D();
  for (const r of rings) {
    if (!r || !r.length) continue;
    for (let i = 0; i < r.length; i++) {
      const [x, y] = project(r[i][0], r[i][1]);
      if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
    }
    p.closePath();
  }
  return p;
}
function _polyPath(pts, target, closed) {
  const p = target || new Path2D();
  if (!pts || !pts.length) return p;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = project(pts[i][0], pts[i][1]);
    if (i === 0) p.moveTo(x, y); else p.lineTo(x, y);
  }
  if (closed) p.closePath();
  return p;
}

function compileMapPaths() {
  if (_cvState.built) return;
  _cvState.built = true;
  const lp = new Path2D();
  for (const f of G.land) _ringPath(f.r, lp);
  _cvState.landPath = lp;

  const bayP = new Path2D(), resP = new Path2D();
  for (const f of G.water) _ringPath(f.r, f.k === 'bay' ? bayP : resP);
  _cvState.bayPath = bayP;
  _cvState.resPath = resP;

  const dt = G.detail || {};
  const addPolyGroup = (arr) => {
    if (!arr || !arr.length) return null;
    const p = new Path2D();
    for (const r of arr) _ringPath([r], p);
    return p;
  };
  _cvState.urbanPath = addPolyGroup(dt.urban);
  _cvState.greenPath = addPolyGroup(dt.greens);
  _cvState.aquaPath  = addPolyGroup(dt.aqua);
  _cvState.beachPath = addPolyGroup(dt.beaches);

  const rBy = {};
  if (dt.rivers) for (const rv of dt.rivers) {
    const k = rv.k || 'stream';
    if (!rBy[k]) rBy[k] = new Path2D();
    _polyPath(rv.c, rBy[k], false);
  }
  _cvState.rivers = Object.entries(rBy).map(([k, p]) => ({ k, p }));

  const prOpen = new Path2D(), prClosed = new Path2D();
  let hasOpen = false, hasClosed = false;
  if (dt.piers) for (const pr of dt.piers) {
    if (pr.cl) { _polyPath(pr.c, prClosed, true); hasClosed = true; }
    else { _polyPath(pr.c, prOpen, false); hasOpen = true; }
  }
  _cvState.piers = { open: hasOpen ? prOpen : null, closed: hasClosed ? prClosed : null };

  if (dt.buildings && dt.buildings.length) {
    const bp = new Path2D(), pts = [];
    for (let i = 0; i < dt.buildings.length; i++) {
      const r = dt.buildings[i];
      _ringPath([r], bp);
      if (i % 3 === 0 && r.length) {
        let sx = 0, sy = 0;
        for (const q of r) { sx += q[0]; sy += q[1]; }
        const [px, py] = project(sx / r.length, sy / r.length);
        pts.push([px, py, (i * 19) % 10]);
      }
    }
    _cvState.bldPath = bp;
    _cvState.bldPts = pts;
  }

  // Keep rivers + compile tiered streets & roadLabels
  // Build named street/highway shield anchors for real-map cartography
  const rLabels = [], seenBucket = new Set();
  const addRoadLabel = (pts, k, rawName) => {
    if (!pts || pts.length < 2 || !rawName || rawName === '规划路') return;
    let shield = '', txt = rawName;
    if (/G98|环线高速|环岛高速/.test(rawName)) { shield = 'G98'; txt = 'G98'; }
    else if (/G223|海榆东线/.test(rawName)) { shield = 'G223'; txt = 'G223'; }
    else if (/环岛旅游公路/.test(rawName)) { shield = 'tour'; txt = '环岛旅游公路'; }
    const cell = shield ? 0.09 : (k === 'motorway' || k === 'trunk' || k === 'primary' || k === 'secondary' ? 0.022 : 0.008);
    const tier = shield ? 0 : (k === 'motorway' || k === 'trunk' || k === 'primary' || k === 'secondary' ? 1 : 2);
    const step = shield ? Math.max(1, Math.floor(pts.length / 2)) : pts.length;
    const picks = shield ? [Math.floor(pts.length * 0.35), Math.floor(pts.length * 0.72)] : [Math.floor(pts.length * 0.5)];
    for (const mi of picks) {
      const a = pts[Math.max(0, Math.min(pts.length - 2, mi))];
      const b = pts[Math.max(1, Math.min(pts.length - 1, mi + 1))];
      const bk = txt + '@' + Math.round(a[0] / cell) + ',' + Math.round(a[1] / cell);
      if (seenBucket.has(bk)) continue;
      seenBucket.add(bk);
      const pa = project(a[0], a[1]), pb = project(b[0], b[1]);
      let ang = Math.atan2(pb[1] - pa[1], pb[0] - pa[0]);
      if (ang > Math.PI / 2) ang -= Math.PI;
      if (ang < -Math.PI / 2) ang += Math.PI;
      rLabels.push({ x: (pa[0] + pb[0]) * 0.5, y: (pa[1] + pb[1]) * 0.5, ang, txt, shield, tier });
    }
  };
  if (dt.roadNames) for (const r of dt.roadNames) addRoadLabel(r.c, r.k, r.n);
  if (dt.streets) for (const s of dt.streets) if (s.n) addRoadLabel(s.c, s.k, s.n);
  _cvState.roadLabels = rLabels;

  const stMap = {};
  if (dt.streets) for (const st of dt.streets) {
    const k = st.k || 'residential';
    if (!stMap[k]) stMap[k] = new Path2D();
    _polyPath(st.c, stMap[k], false);
  }
  _cvState.streetPaths = stMap;

  const rdMap = {};
  for (const r of G.roads) {
    const k = r.k || 'secondary';
    if (!rdMap[k]) rdMap[k] = new Path2D();
    _polyPath(r.c, rdMap[k], false);
  }
  _cvState.roadPaths = rdMap;

  if (G.rail && G.rail.length) {
    const rp = new Path2D();
    for (const r of G.rail) _polyPath(r.c, rp, false);
    _cvState.railPath = rp;
  }

  const [rx, ry] = project(110.135, 18.335);
  const rmMaj = new Path2D(), rmMin = new Path2D();
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const tgt = i % 4 === 0 ? rmMaj : rmMin;
    tgt.moveTo(rx, ry);
    tgt.lineTo(rx + Math.cos(a) * 900, ry + Math.sin(a) * 900);
  }
  _cvState.rhumb = { x: rx, y: ry, maj: rmMaj, min: rmMin };
  _cvState.lmList = [
    project(109.8741, 18.3980),
    project(110.14058, 18.43596),
    project(110.04569, 18.44645),
    project(109.97588, 18.41227),
  ];

  // Water-filtered glowing Tanka raft lights across Xincun Lagoon floating clusters
  const rafts = [];
  let rSeed = 180248;
  const rRnd = () => { rSeed = (rSeed * 1664525 + 1013904223) >>> 0; return rSeed / 4294967296; };
  const clusters = [
    [109.9759, 18.4123, 0.0055, 0.0042, 95],
    [109.9718, 18.4142, 0.0042, 0.0032, 45],
    [109.9808, 18.4106, 0.0046, 0.0034, 40],
  ];
  for (const [clng, clat, rx, ry, cnt] of clusters) {
    for (let i = 0; i < cnt; i++) {
      const lng = clng + (rRnd() - 0.5) * 2 * rx;
      const lat = clat + (rRnd() - 0.5) * 2 * ry;
      const [px, py] = project(lng, lat);
      const ph = rRnd() * 6.283;
      if (isWaterAt(px, py)) rafts.push({ x: px, y: py, batch: i % 5, ph });
    }
  }
  _cvState.raftLights = rafts;

  // Coastal topographic hill contours (Nanwan Ridge, Jianling, North Foothills, Diaoluoshan, Chiling, Riyue)
  _cvState.hills = [
    { pt: project(109.975, 18.401), rx: 14, ry: 9, ang: -0.2 },
    { pt: project(110.032, 18.396), rx: 10, ry: 7, ang: 0.35 },
    { pt: project(109.930, 18.545), rx: 22, ry: 14, ang: -0.4 },
    { pt: project(110.125, 18.565), rx: 18, ry: 11, ang: 0.25 },
    { pt: project(109.895, 18.715), rx: 28, ry: 18, ang: 0.15 },
    { pt: project(109.765, 18.395), rx: 15, ry: 10, ang: -0.3 },
    { pt: project(110.235, 18.625), rx: 19, ry: 12, ang: 0.45 },
    { pt: project(109.795, 18.560), rx: 24, ry: 15, ang: 0.2 },
    { pt: project(109.835, 18.620), rx: 26, ry: 16, ang: -0.25 },
    { pt: project(109.865, 18.490), rx: 20, ry: 13, ang: 0.35 },
    { pt: project(109.965, 18.650), rx: 22, ry: 14, ang: -0.15 },
    { pt: project(110.055, 18.640), rx: 20, ry: 12, ang: 0.4 },
  ];

  // 80 pure-water ocean current & monsoon filaments (strictly water-filtered so flows never drift over land)
  const flows = [];
  let seed = 481218;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  for (let tries = 0; tries < 420 && flows.length < 80; tries++) {
    const inBay = flows.length % 4 === 0;
    const lng = inBay ? 109.95 + rnd() * 0.14 : 109.72 + rnd() * 0.62;
    const lat = inBay ? 18.385 + rnd() * 0.045 : 18.23 + rnd() * 0.185;
    const [fx, fy] = project(lng, lat);
    if (!isWaterAt(fx, fy) || !isWaterAt(fx + 6, fy + 2)) continue;
    flows.push({ x: fx, y: fy, len: 7 + rnd() * 10, spd: 0.75 + rnd() * 0.6, ph: rnd() * 6.283, tier: flows.length % 2 });
  }
  _cvState.flowPts = flows;
  if (!_cvState.paperPat) {
    const pcv = document.createElement('canvas');
    pcv.width = 128; pcv.height = 128;
    const pctx = pcv.getContext('2d'), img = pctx.createImageData(128, 128);
    let ps = 918273;
    const prnd = () => { ps = (ps * 1664525 + 1013904223) >>> 0; return ps / 4294967296; };
    for (let i = 0; i < img.data.length; i += 4) {
      const v = prnd() > 0.5 ? 250 : 28;
      img.data[i] = v; img.data[i + 1] = Math.max(0, v - 8); img.data[i + 2] = Math.max(0, v - 18);
      img.data[i + 3] = Math.round(prnd() * 38);
    }
    pctx.putImageData(img, 0, 0);
    _cvState.paperPat = pctx.createPattern(pcv, 'repeat');
  }
  markCvDirty();
}

function wakeCanvasLoop(markActive) {
  if (markActive) _cvState.lastInteract = performance.now();
  if (!_cvState.raf && !document.hidden) startCanvasLoop();
}

function markCvDirty(force) {
  _cvState.dirty = true;
  if (force) {
    _cvState.baseSlot.t = -9999;
    _cvState.altSlot.t = -9999;
    _cvState.baseSlot.visKey = '';
    _cvState.altSlot.visKey = '';
  }
  wakeCanvasLoop(false);
}

function scheduleCvSettle() {
  wakeCanvasLoop(true);
  if (!_cvState.moving) svg.style.willChange = 'transform';
  _cvState.moving = true;
  if (_cvState.settleTimer) clearTimeout(_cvState.settleTimer);
  _cvState.settleTimer = setTimeout(() => {
    _cvState.settleTimer = 0;
    _cvState.moving = false;
    svg.style.willChange = '';
    const slot = _cvState.baseSlot;
    const drift = Math.max(Math.abs(cam.cx-slot.cx),Math.abs(cam.cy-slot.cy))*cam.s;
    markCvDirty(_tileDirty || drift > 32);
    _tileDirty = false;
    if (typeof camKeyPrev !== 'undefined') camKeyPrev = '';
    if (typeof drawOverlay === 'function') drawOverlay();
    renderMapCanvas(performance.now());
  }, 115);
}

const _hitCtx = document.createElement('canvas').getContext('2d');
const _bmImgs = {};
const _bmKeys = ['sat', 'satCore', 'satHub', 'satTown', 'topo', 'topoCore'];
function _ensureBasemaps() {
  const src = window.BASEMAPS || {};
  for (const k of _bmKeys) {
    if (!src[k] || _bmImgs[k]) continue;
    const img = new Image();
    img.onload = () => {
      markCvDirty(true);
      if (typeof refreshScenicCanvas === 'function') refreshScenicCanvas();
    };
    img.src = src[k].u;
    _bmImgs[k] = { img, b: src[k].b };
  }
}

function _toQuadKey(x, y, z) {
  let q = '';
  for (let i = z; i > 0; i--) {
    let d = 0, m = 1 << (i - 1);
    if ((x & m) !== 0) d += 1;
    if ((y & m) !== 0) d += 2;
    q += d;
  }
  return q;
}
const FORCE_OFFLINE = PORTABLE_DEMO || /[?&]offline=1\b/.test(location.search) || /(^|&)offline=1(&|$)/.test(location.hash.slice(1));
let _tileStatus = 'loading';
function updateBasemapAttrib() {
  const elA = $('#attrib');
  if (!elA) return;
  const bm = state.basemap || 'sat';
  const off = FORCE_OFFLINE || (typeof navigator !== 'undefined' && navigator.onLine === false);
  const status = bm === 'chart' ? 'chart' : off ? 'local' : _tileStatus;
  const pre = tx(({local:['本地底图','Local map'],loading:['载入高清图','Loading tiles'],
    hd:['在线高清','Online HD'],mixed:['分级影像','Mixed detail'],sea:['外海示意','Open sea illustration'],chart:['矢量海图','Vector chart']})[status]) + ' · ';
  const txt = bm === 'sat'
    ? (status === 'sea' ? '' : tx(['外海示意','Illustrated offshore waters']) + ' · ') + 'Imagery © Microsoft Bing Aerial · Vector © OpenStreetMap'
    : bm === 'topo'
      ? 'Topographic © Esri · Vector © OpenStreetMap'
      : 'Chart © OpenStreetMap contributors · Relief © Esri';
  if (elA.textContent !== pre + txt) elA.textContent = pre + txt;
}
const _TILE_URLS = {
  sat:  (z, x, y) => `https://ecn.t${(x + y) & 3}.tiles.virtualearth.net/tiles/a${_toQuadKey(x, y, z)}.jpeg?g=14326`,
  topo: (z, x, y) => `https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/${z}/${y}/${x}`,
};
const _tileCache = new Map();
const _tileMax = () => (typeof mobile === 'function' && mobile()) ? 140 : 520;
window.addEventListener('online', () => {
  if (FORCE_OFFLINE) return;
  for (const [key, item] of _tileCache) if (item.state === 'err') _tileCache.delete(key);
  _tileStatus = 'loading'; updateBasemapAttrib(); markCvDirty(true);
});
window.addEventListener('offline', updateBasemapAttrib);
// Incoming tiles must not invalidate the whole overscan buffer mid-gesture.
let _tileDelay = 0, _tileDirty = false;
function _scheduleTileRedraw() {
  _tileDirty = true;
  if (_cvState.moving || _tileDelay) return;
  _tileDelay = setTimeout(() => {
    _tileDelay = 0;
    if (_cvState.moving || !_tileDirty) return;
    _tileDirty = false;
    markCvDirty(true);
  }, 110);
}

// A missing aerial tile may be HTTP 200 with a pale crossed-camera PNG.
// Probe a small, isolated canvas once per decoded image, never the map itself.
const _tileProbe = document.createElement('canvas');
_tileProbe.width = _tileProbe.height = 32;
const _probeCtx = _tileProbe.getContext('2d', {willReadFrequently:true});
function _noAerialImage(img) {
  const ctx = _probeCtx;
  ctx.clearRect(0,0,32,32);
  ctx.drawImage(img,0,0,32,32);
  const data = ctx.getImageData(0,0,32,32).data;
  if (data[3] === 0 && data[2115] === 0 && data[4095] === 0) return true;
  if (Math.abs(data[0]-244)>6 || Math.abs(data[1]-241)>6 || Math.abs(data[2]-237)>6) return false;
  let ink = 0;
  for (let y=0; y<32; y++) for (let x=0; x<32; x++) {
    const i = 4*(32*y+x);
    if (x<10 || x>21 || y<10 || y>21) {
      if (Math.abs(data[i]-data[0])+Math.abs(data[i+1]-data[1])+Math.abs(data[i+2]-data[2]) > 10) return false;
    } else if (data[0]-data[i] > 8) ink++;
  }
  return ink >= 6;
}

function _lng2tile(lng, z) { return Math.floor(((lng + 180) / 360) * (1 << z)); }
function _lat2tile(lat, z) {
  const r = (lat * Math.PI) / 180;
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * (1 << z));
}
function _tile2lng(x, z) { return (x / (1 << z)) * 360 - 180; }
function _tile2lat(y, z) {
  const n = Math.PI - (2 * Math.PI * y) / (1 << z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}
function _requestTile(bm, z, x, y) {
  const fn = _TILE_URLS[bm];
  if (!fn || (typeof navigator !== 'undefined' && navigator.onLine === false)) return null;
  const key = `${bm}/${z}/${x}/${y}`;
  if (_tileCache.has(key)) return _tileCache.get(key);
  const maxTiles = _tileMax();
  while (_tileCache.size >= maxTiles) {
    const oldest = _tileCache.keys().next().value;
    if (!oldest) break;
    _tileCache.delete(oldest);
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  const entry = { img, state: 'loading', bm, z, x, y };
  _tileCache.set(key, entry);
  img.onload = () => {
    try {
      entry.state = bm === 'sat' && _noAerialImage(img) ? 'missing' : 'ok';
    } catch {
      // A failed decode or inaccessible image must never taint the displayed map.
      _tileProbe.width = 32;
      img.onerror();
      return;
    }
    if (entry.state === 'missing') entry.img = null;
    _scheduleTileRedraw();
  };
  img.onerror = () => { entry.state = 'err'; entry.retryAt = performance.now() + 30000; _scheduleTileRedraw(); };
  img.src = fn(z, x, y);
  return entry;
}
// One world-anchored sea layer for all satellite resolutions. The coastline,
// lagoons and named rocks retain photographic detail, including in the local map.
let _offshore = null;
function _seaLayer() {
  if (_offshore) return _offshore;
  const cv = document.createElement('canvas');
  const x = Math.floor(MAP_B0[0])-150, y = Math.floor(MAP_B0[1])-150;
  const res = 1;
  const w = cv.width = (Math.ceil(MAP_B1[0]-x)+150)*res;
  const h = cv.height = (Math.ceil(MAP_B1[1]-y)+150)*res;
  const ctx = cv.getContext('2d');
  const water = ctx.createLinearGradient(0,0,w,h);
  water.addColorStop(0,'#0B3843');
  water.addColorStop(0.55,'#092A36');
  water.addColorStop(1,'#071D2D');
  ctx.fillStyle = water;
  ctx.fillRect(0,0,w,h);
  ctx.scale(res,res);
  ctx.translate(-x,-y);
  const coast = new Path2D(_cvState.landPath);
  coast.addPath(_cvState.bayPath);
  for (const mark of GEOLBL) {
    if (mark.cls !== 'pen') continue;
    const [mx,my] = project(...mark.at);
    coast.moveTo(mx+1,my);
    coast.arc(mx,my,1,0,2*Math.PI);
  }
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Keep surf and beaches visible, progressively neutralise glint over the water.
  ctx.strokeStyle = '#0d5159';
  ctx.globalAlpha = 0.09;
  for (const r of [13, 10.5, 8, 6, 4, 2.5]) {
    ctx.lineWidth = 2*r;
    ctx.stroke(coast);
  }
  ctx.globalCompositeOperation = 'destination-out';
  ctx.globalAlpha = 1;
  ctx.fill(coast);
  for (const [r,a] of [[8,0.03],[5.5,0.08],[3.5,0.22],[2,0.52],[1,1]]) {
    ctx.globalAlpha = a;
    ctx.lineWidth = 2*r;
    ctx.stroke(coast);
  }
  // Downsampled summed-area table (~16x fewer pixels vs res=2) with conservative 1-cell margin for O(1) open-sea tile exclusion.
  const maskScale = 0.25;
  const mw = Math.max(1, Math.ceil(w * maskScale)), mh = Math.max(1, Math.ceil(h * maskScale));
  const mcv = document.createElement('canvas');
  mcv.width = mw; mcv.height = mh;
  const mctx = mcv.getContext('2d', { willReadFrequently: true });
  mctx.drawImage(cv, 0, 0, mw, mh);
  const data = mctx.getImageData(0, 0, mw, mh).data, stride = mw + 1;
  const sum = new Uint32Array(stride * (mh + 1));
  for (let j = 0; j < mh; j++) {
    let count = 0;
    for (let i = 0; i < mw; i++) {
      if (data[(j * mw + i) * 4 + 3] < 252) count++;
      sum[(j + 1) * stride + i + 1] = count + sum[j * stride + i + 1];
    }
  }
  const sFactor = res * maskScale;
  function covers(p, q) {
    const l = Math.floor((p[0] - x) * sFactor) - 1, t = Math.floor((p[1] - y) * sFactor) - 1;
    const r = Math.ceil((q[0] - x) * sFactor) + 1, b = Math.ceil((q[1] - y) * sFactor) + 1;
    return l >= 0 && t >= 0 && r <= mw && b <= mh &&
      sum[b * stride + r] - sum[b * stride + l] === sum[t * stride + r] - sum[t * stride + l];
  }
  return _offshore = { cv, x, y, w: w / res, h: h / res, covers };
}
function _drawOnlineTiles(ctx, bm, c, w, h, opts) {
  if (FORCE_OFFLINE || (opts && opts.offlineOnly) || !_TILE_URLS[bm]) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  const s = c.s;
  const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
  const maxZ = bm === 'topo' ? 15 : 18;
  let z = clamp(Math.ceil(Math.log2((360 * KX * s * dpr) / 256)), 11, maxZ);
  // A very large screen must not keep evicting and requesting its own visible tiles.
  const maxTiles = _tileMax();
  while (z > 11) {
    const span = 360 * KX * s / (1 << z);
    if ((Math.ceil(w / span) + 2) * (Math.ceil(h / span) + 2) < maxTiles - 24) break;
    z--;
  }
  const maxIdx = (1 << z) - 1;
  const [lonW, latN] = unproject(c.cx - w / (2 * s), c.cy - h / (2 * s));
  const [lonE, latS] = unproject(c.cx + w / (2 * s), c.cy + h / (2 * s));
  const x0 = clamp(_lng2tile(lonW, z), 0, maxIdx), x1 = clamp(_lng2tile(lonE, z), 0, maxIdx);
  const y0 = clamp(_lat2tile(latN, z), 0, maxIdx), y1 = clamp(_lat2tile(latS, z), 0, maxIdx);
  const pad = 0.5 / s;
  const sea = bm === 'sat' && _seaLayer();
  const requests = new Map();
  let visible = 0, ready = 0, failed = 0, parents = 0;
  const now = performance.now();
  for (let ty = y0; ty <= y1; ty++) {
    const latTop = _tile2lat(ty, z), latBot = _tile2lat(ty + 1, z);
    for (let tx = x0; tx <= x1; tx++) {
      const lngL = _tile2lng(tx, z), lngR = _tile2lng(tx + 1, z);
      const p0 = project(lngL, latTop), p1 = project(lngR, latBot);
      if (sea && sea.covers(p0,p1)) continue;
      const dw = p1[0] - p0[0] + pad, dh = p1[1] - p0[1] + pad;
      const key = `${bm}/${z}/${tx}/${ty}`;
      let entry = _tileCache.get(key);
      const dx = Math.abs(((p0[0] + p1[0]) / 2 - c.cx) * s);
      const dy = Math.abs(((p0[1] + p1[1]) / 2 - c.cy) * s);
      const onScreen = dx < (W + dw * s) / 2 && dy < (H + dh * s) / 2;
      if (entry?.state === 'err' && now > entry.retryAt) { _tileCache.delete(key); entry = null; }
      if (onScreen) {
        visible++;
        if (entry?.state === 'ok') ready++;
        if (entry?.state === 'err' || entry?.state === 'missing') failed++;
      }
      if (entry && entry.state === 'ok') {
        _tileCache.delete(key);
        _tileCache.set(key, entry);
        ctx.drawImage(entry.img, p0[0], p0[1], dw, dh);
        continue;
      }
      // Only descend another level for known holes. Share one request across siblings.
      const rank = dx*dx + dy*dy;
      const canLoad = onScreen && !opts.fast;
      let needParent = canLoad && entry?.state === 'missing';
      for (let pz = z - 1; pz >= 11; pz--) {
        const dz = z - pz, px = tx >> dz, py = ty >> dz;
        const pk = [bm,pz,px,py].join('/');
        const pe = _tileCache.get(pk);
        if (needParent && (!pe || (pe.state === 'err' && now > pe.retryAt))) {
          if (pe) _tileCache.delete(pk);
          if (!requests.has(pk)) requests.set(pk,{tx:px,ty:py,z:pz,rank});
        }
        needParent = needParent && pe?.state === 'missing';
        if (pe && pe.state === 'ok' && pe.img.naturalWidth) {
          if (onScreen) parents++;
          const split = 1 << dz;
          const sw = pe.img.naturalWidth / split, sh = pe.img.naturalHeight / split;
          const sx = (tx - (px << dz)) * sw, sy = (ty - (py << dz)) * sh;
          ctx.drawImage(pe.img, sx, sy, sw, sh, p0[0], p0[1], dw, dh);
          break;
        }
      }
      if (!entry && canLoad) requests.set(key,{tx,ty,z,rank});
    }
  }
  // Prioritise the viewport and bound concurrent downloads during camera movement.
  let pending = 0;
  for (const item of _tileCache.values()) if (item.state === 'loading') pending++;
  for (const tile of [...requests.values()].sort((a,b) => a.rank - b.rank)) {
    if (pending++ >= 20) break;
    _requestTile(bm, tile.z, tile.tx, tile.ty);
  }
  const status = !visible ? 'sea' : ready === visible ? 'hd' :
    ready + failed < visible ? 'loading' : ready || parents ? 'mixed' : 'local';
  if (bm === state.basemap && status !== _tileStatus) { _tileStatus = status; updateBasemapAttrib(); }
}
function paintStopAerial(cv, s) {
  if (!cv || !s || !s.coord) return;
  _ensureBasemaps();
  const ctx = cv.getContext('2d');
  const cw = cv.width, ch = cv.height;
  const { lng, lat } = s.coord.wgs84;
  const order = ['satHub', 'satTown', 'satCore', 'sat'];
  let rec = null, tier = 'sat';
  for (const k of order) {
    const r = _bmImgs[k];
    if (!r || !r.img || !r.img.complete || !r.img.naturalWidth) continue;
    const [w, sl, e, nl] = r.b;
    const m = k === 'sat' ? 0 : 0.002;
    if (lng >= w + m && lng <= e - m && lat >= sl + m && lat <= nl - m) { rec = r; tier = k; break; }
  }
  ctx.clearRect(0, 0, cw, ch);
  ctx.fillStyle = '#0E2231';
  ctx.fillRect(0, 0, cw, ch);
  let rx = cw * 0.5, ry = ch * 0.44;
  if (rec) {
    const [w, sl, e, nl] = rec.b;
    const iw = rec.img.naturalWidth, ih = rec.img.naturalHeight;
    const spanLng = tier === 'satHub' || tier === 'satTown' ? 0.015 : tier === 'satCore' ? 0.024 : 0.040;
    const spanLat = (spanLng * (ch / cw)) * Math.cos((lat * Math.PI) / 180);
    const sw = clamp((spanLng / (e - w)) * iw, 48, iw);
    const sh = clamp((spanLat / (nl - sl)) * ih, 24, ih);
    const px = ((lng - w) / (e - w)) * iw;
    const py = ((nl - lat) / (nl - sl)) * ih;
    const sx = clamp(px - sw * 0.5, 0, iw - sw);
    const sy = clamp(py - sh * 0.44, 0, ih - sh);
    rx = ((px - sx) / sw) * cw;
    ry = ((py - sy) / sh) * ch;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(rec.img, sx, sy, sw, sh, 0, 0, cw, ch);
  }
  const pal = typeof paletteAt === 'function' ? paletteAt(state.t) : { dark: 0, gold: 0 };
  const topDark = 0.22 + pal.dark * 0.34;
  const botDark = 0.68 + pal.dark * 0.18;
  const gr = ctx.createLinearGradient(0, 0, 0, ch);
  gr.addColorStop(0, `rgba(10, 22, 34, ${topDark.toFixed(2)})`);
  gr.addColorStop(0.55, pal.gold > 0.2 ? `rgba(180, 95, 42, ${(pal.gold * 0.16).toFixed(2)})` : 'rgba(10, 22, 34, 0.06)');
  gr.addColorStop(1, `rgba(10, 20, 32, ${botDark.toFixed(2)})`);
  ctx.fillStyle = gr;
  ctx.fillRect(0, 0, cw, ch);

  // Fine cartographic survey reticle centered on verified WGS-84 pin
  ctx.save();
  ctx.strokeStyle = 'rgba(223, 245, 138, 0.65)';
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  ctx.beginPath(); ctx.moveTo(rx, 4); ctx.lineTo(rx, ch - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, ry); ctx.lineTo(cw - 8, ry); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.arc(rx, ry, 13, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(rx, ry, 4.5, 0, Math.PI * 2);
  ctx.fillStyle = '#E04F33';
  ctx.fill();
  ctx.strokeStyle = '#FFFDF8';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.restore();
}
function _bmStateKey(bm) {
  let k = bm;
  for (const name of _bmKeys) k += ':' + (_bmImgs[name] && _bmImgs[name].img.complete ? 1 : 0);
  return k;
}
function isWaterAt(mx, my) {
  if (!_cvState.landPath) return false;
  if (!_hitCtx.isPointInPath(_cvState.landPath, mx, my, 'evenodd')) return true;
  if (_cvState.bayPath && _hitCtx.isPointInPath(_cvState.bayPath, mx, my, 'evenodd')) return true;
  return false;
}
function emitWaterRipple(sx, sy, isSonar, vx, vy) {
  const [mx, my] = toMap(sx, sy);
  if (!isWaterAt(mx, my)) return false;
  if (!isSonar && Math.hypot(vx || 0, vy || 0) <= 1.5) return false;
  if (_cvState.ripples.length >= 18) _cvState.ripples.shift();
  _cvState.ripples.push({ mx, my, born: performance.now(), sonar: !!isSonar, ang: Math.atan2(vy || 0, vx || 1) });
  _cvState.dirty = true;
  wakeCanvasLoop(true);
  return true;
}

function _roadSpec(k, pal, s) {
  const isNight = false;
  const zMul = clamp(0.62 + Math.log2(Math.max(0.85, s)) * 0.34, 0.62, 2.25);
  const spec = {
    motorway:  { cw: 6.4, w: 3.8, c: isNight ? '#0B1A26' : '#BA6E1E', f: isNight ? '#5E8DA6' : '#F3A747' },
    primary:   { cw: 5.0, w: 3.0, c: isNight ? '#0B1A26' : '#BE9852', f: isNight ? '#4B758C' : '#F9D882' },
    secondary: { cw: 3.8, w: 2.2, c: isNight ? '#0B1A26' : '#B7AE9E', f: isNight ? '#35596F' : '#FFFFFF' },
    track:     { cw: 2.4, w: 1.3, c: isNight ? '#0B1A26' : '#C6BDAD', f: isNight ? '#2B4A5E' : '#FAF6EE' },
  }[k] || { cw: 3.6, w: 2.0, c: pal.land, f: pal.roads };
  return { cw: (spec.cw * zMul) / s, w: (spec.w * zMul) / s, c: spec.c, f: spec.f };
}

function _drawCanvasRoadLabels(ctx, w, h, c, bm, isNight, cultureTone) {
  const s = c.s, list = _cvState.roadLabels || [];
  if (!list.length || s < (bm === 'chart' ? 1.15 : 2.1) || cultureTone) return;
  const satMode = bm === 'sat', topoMode = bm === 'topo', dark = satMode || isNight;
  const placed = [];
  const collides = (r) => {
    if (r[2] < 0 || r[0] > w || r[3] < 0 || r[1] > h) return true;
    for (const b of placed) if (r[0] < b[2] && r[2] > b[0] && r[1] < b[3] && r[3] > b[1]) return true;
    return false;
  };
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  const shS = clamp(Math.pow(Math.max(0.8, s) / 2.2, 0.34), 0.72, 1.42);
  const fsStreet = clamp(8.8 + Math.log2(Math.max(1, s)) * 1.35, 8.8, 14.5);
  for (const rl of list) {
    if (rl.tier === 0) {
      if (rl.txt === 'G223' && s < (satMode || topoMode ? 2.2 : 1.65)) continue;
      if (rl.txt === '环岛旅游公路' && s < (satMode || topoMode ? 2.3 : 1.85)) continue;
    } else if (satMode || topoMode) {
      if (rl.tier === 1 && s < 4.8) continue;
      if (rl.tier > 1 && s < 6.0) continue;
    } else if (rl.tier === 1) {
      if (s < 2.1) continue;
    } else if (s < 4.4) continue;

    const sx = (rl.x - c.cx) * s + w / 2, sy = (rl.y - c.cy) * s + h / 2;
    if (sx < -40 || sx > w + 40 || sy < -30 || sy > h + 30) continue;

    if (rl.shield) {
      const bw = (rl.txt === '环岛旅游公路' ? 62 : 30) * shS, bh = 14.5 * shS;
      const rect = [sx - bw / 2 - 6, sy - bh / 2 - 5, sx + bw / 2 + 6, sy + bh / 2 + 5];
      if (collides(rect)) continue;
      placed.push(rect);
      ctx.fillStyle = rl.shield === 'G98' ? '#1E824C' : rl.shield === 'G223' ? '#B83B2A' : '#0E7C7B';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(0.9, 1.15 * shS);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(sx - bw / 2, sy - bh / 2, bw, bh, 2.5 * shS);
      else ctx.rect(sx - bw / 2, sy - bh / 2, bw, bh);
      ctx.fill(); ctx.stroke();
      ctx.font = `600 ${(9.0 * shS).toFixed(1)}px "PM","SC Sans",sans-serif`;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillText(rl.txt, sx, sy + 0.5);
      continue;
    }

    ctx.font = `${rl.tier === 1 ? 600 : 500} ${fsStreet.toFixed(1)}px "SC Sans",sans-serif`;
    const tw = ctx.measureText(rl.txt).width, pad = 10;
    const ca = Math.abs(Math.cos(rl.ang)), sa = Math.abs(Math.sin(rl.ang));
    const hx = (tw * ca + fsStreet * sa) * 0.5 + pad, hy = (tw * sa + fsStreet * ca) * 0.5 + pad * 0.6;
    const rect = [sx - hx, sy - hy, sx + hx, sy + hy];
    if (collides(rect)) continue;
    placed.push(rect);
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rl.ang);
    ctx.strokeStyle = dark ? 'rgba(10, 20, 28, 0.88)' : 'rgba(255, 255, 255, 0.94)';
    ctx.lineWidth = 3.2;
    ctx.strokeText(rl.txt, 0, 0);
    ctx.fillStyle = dark ? (rl.tier === 1 ? '#F7E7B8' : '#E2ECEF') : (rl.tier === 1 ? '#2A3942' : '#4E5D66');
    ctx.fillText(rl.txt, 0, 0);
    ctx.restore();
  }
  ctx.restore();
}

function drawBaseScene(ctx, pal, t, opts) {
  if (!_cvState.built) compileMapPaths();
  _ensureBasemaps();
  const w = opts.w, h = opts.h, c = opts.cam || cam, s = c.s;
  const cultureTone = opts.tone === 'culture';
  const bm = opts.basemap || state.basemap || 'chart';
  const isNight = false;
  const seaBg = cultureTone ? '#D7E6E6' : (bm === 'chart' && !isNight ? '#CFE3EE' : pal.deep);
  const landBg = cultureTone ? '#F6EFE2' : (bm === 'chart' && !isNight ? '#F3EFE6' : pal.land);
  const shallowBg = cultureTone ? '#BBD5D8' : (bm === 'chart' && !isNight ? '#ABD7E5' : pal.shallow);

  // Fast Raster + Progressive XYZ Tile Pyramid branch (Satellite & Topo — 海图 always uses full Vector Nautical Chart)
  const bmSlot = (!cultureTone && bm !== 'chart') ? _bmImgs[bm === 'sat' ? 'sat' : 'topo'] : null;
  if (bmSlot && bmSlot.img.complete) {
    ctx.save();
    ctx.fillStyle = bm === 'sat' ? '#0C2838' : pal.deep;
    ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2 - c.cx * s, h / 2 - c.cy * s);
    ctx.scale(s, s);
    const drawLayerImg = (rec) => {
      if (!rec || !rec.img || !rec.img.complete) return;
      const [lon0, lat0, lon1, lat1] = rec.b;
      const p0 = project(lon0, lat1), p1 = project(lon1, lat0);
      const sx0 = (p0[0] - c.cx) * s + w / 2, sy0 = (p0[1] - c.cy) * s + h / 2;
      const sx1 = (p1[0] - c.cx) * s + w / 2, sy1 = (p1[1] - c.cy) * s + h / 2;
      if (sx1 < 0 || sx0 > w || sy1 < 0 || sy0 > h) return;
      ctx.drawImage(rec.img, p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
    };
    const coreCov = bm === 'sat' && s >= 1.4 && _bmImgs.satCore && _bmImgs.satCore.img.complete && (() => {
      const [lon0, lat0, lon1, lat1] = _bmImgs.satCore.b;
      const p0 = project(lon0, lat1), p1 = project(lon1, lat0);
      return ((p0[0] - c.cx) * s + w / 2) <= 2 && ((p1[0] - c.cx) * s + w / 2) >= w - 2 &&
             ((p0[1] - c.cy) * s + h / 2) <= 2 && ((p1[1] - c.cy) * s + h / 2) >= h - 2;
    })();
    if (!coreCov) drawLayerImg(bmSlot);
    if (bm === 'sat') {
      if (s >= 1.4) drawLayerImg(_bmImgs.satCore);
      if (s >= 3.4) { drawLayerImg(_bmImgs.satHub); drawLayerImg(_bmImgs.satTown); }
    } else if (s >= 1.5) {
      drawLayerImg(_bmImgs.topoCore);
    }
    _drawOnlineTiles(ctx, bm, c, w, h, opts);
    if (bm === 'sat') {
      const sea = _seaLayer();
      ctx.drawImage(sea.cv,sea.x,sea.y,sea.w,sea.h);
      const zMul = clamp(0.60 + Math.log2(Math.max(0.85, s)) * 0.34, 0.60, 2.2);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      // Progressive secondary coastal roads at close zoom so pier approaches stay crisp on offline basemap too
      if (s >= 3.6 && _cvState.roadPaths.secondary) {
        ctx.strokeStyle = 'rgba(10, 20, 28, 0.42)';
        ctx.lineWidth = (2.1 * zMul) / s;
        ctx.stroke(_cvState.roadPaths.secondary);
        ctx.strokeStyle = 'rgba(255, 250, 236, 0.48)';
        ctx.lineWidth = (1.05 * zMul) / s;
        ctx.stroke(_cvState.roadPaths.secondary);
      }
      for (const k of ['primary', 'motorway']) {
        const p = _cvState.roadPaths[k];
        if (!p) continue;
        ctx.strokeStyle = 'rgba(10, 20, 28, 0.55)';
        ctx.lineWidth = ((k === 'motorway' ? 3.8 : 2.6) * zMul) / s;
        ctx.stroke(p);
        ctx.strokeStyle = isNight ? 'rgba(255, 196, 87, 0.72)' : (k === 'motorway' ? 'rgba(243, 167, 71, 0.88)' : 'rgba(249, 216, 130, 0.78)');
        ctx.lineWidth = ((k === 'motorway' ? 2.2 : 1.45) * zMul) / s;
        ctx.stroke(p);
      }
      if (s >= 2.2 && _cvState.railPath) {
        ctx.strokeStyle = 'rgba(18, 30, 38, 0.65)'; ctx.lineWidth = 2.1 / s; ctx.stroke(_cvState.railPath);
        ctx.save(); ctx.setLineDash([4.5 / s, 4.5 / s]);
        ctx.strokeStyle = 'rgba(232, 240, 244, 0.78)'; ctx.lineWidth = 1.05 / s; ctx.stroke(_cvState.railPath);
        ctx.restore();
      }
      if (s >= 4.2 && _cvState.piers) {
        if (_cvState.piers.closed) { ctx.fillStyle = 'rgba(246, 236, 212, 0.62)'; ctx.fill(_cvState.piers.closed); }
        if (_cvState.piers.open) { ctx.strokeStyle = 'rgba(246, 236, 212, 0.72)'; ctx.lineWidth = 1.5 / s; ctx.stroke(_cvState.piers.open); }
      }
    } else if (bm === 'topo' && s >= 2.0 && _cvState.railPath) {
      ctx.strokeStyle = 'rgba(72, 66, 56, 0.55)'; ctx.lineWidth = 1.9 / s; ctx.stroke(_cvState.railPath);
      ctx.save(); ctx.setLineDash([4 / s, 4 / s]);
      ctx.strokeStyle = 'rgba(248, 244, 236, 0.85)'; ctx.lineWidth = 1.0 / s; ctx.stroke(_cvState.railPath);
      ctx.restore();
    }
    ctx.restore();
    if ((bm === 'sat' || bm === 'topo') && !opts.fast) _drawCanvasRoadLabels(ctx, w, h, c, bm, isNight, cultureTone);

    // Subtle coastal graticule hairlines over raster map
    ctx.save();
    const [lonA, latB] = unproject((0 - w / 2) / s + c.cx, (0 - h / 2) / s + c.cy);
    const [lonB, latA] = unproject((w - w / 2) / s + c.cx, (h - h / 2) / s + c.cy);
    const gStep = s >= 12 ? 0.01 : s >= 5.5 ? 0.02 : 0.05;
    ctx.strokeStyle = bm === 'sat' || isNight ? 'rgba(255, 255, 255, 0.14)' : 'rgba(20, 62, 82, 0.11)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let lng = Math.ceil(lonA / gStep) * gStep; lng <= lonB; lng += gStep) {
      const sx = (project(lng, LAT1)[0] - c.cx) * s + w / 2;
      ctx.moveTo(sx, 0); ctx.lineTo(sx, h);
    }
    for (let lat = Math.ceil(latA / gStep) * gStep; lat <= latB; lat += gStep) {
      const sy = (project(LNG0, lat)[1] - c.cy) * s + h / 2;
      ctx.moveTo(0, sy); ctx.lineTo(w, sy);
    }
    ctx.stroke();
    ctx.restore();
    return;
  }

  ctx.save();
  // 1. Deep sea background + radial lagoon luminosity
  ctx.fillStyle = seaBg;
  ctx.fillRect(0, 0, w, h);
  const baySx = (P.li_an ? P.li_an[0] - c.cx : 0) * s + w / 2;
  const baySy = (P.li_an ? P.li_an[1] - c.cy : 0) * s + h / 2;
  const grd = ctx.createRadialGradient(baySx, baySy, 10, baySx, baySy, Math.max(w, h) * 0.85);
  grd.addColorStop(0, cultureTone ? 'rgba(130, 180, 188, 0.28)' : isNight ? 'rgba(32, 102, 128, 0.36)' : 'rgba(255, 255, 255, 0.28)');
  grd.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, w, h);

  // 2. Solar glint over open sea
  const sun = sunAt(t);
  if (sun.alt > 2 && !cultureTone) {
    const azRad = ((sun.az - 90) * Math.PI) / 180;
    const gx = w * 0.5 + Math.cos(azRad) * w * 0.26;
    const gy = h * 0.72 + Math.sin(azRad) * h * 0.14;
    const sg = ctx.createRadialGradient(gx, gy, 8, gx, gy, w * 0.36);
    sg.addColorStop(0, sun.alt < 12 ? 'rgba(255, 198, 120, 0.30)' : 'rgba(255, 252, 232, 0.25)');
    sg.addColorStop(1, 'rgba(255, 252, 232, 0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.translate(w / 2 - c.cx * s, h / 2 - c.cy * s);
  ctx.scale(s, s);

  // 3. Rhumb lines
  if (_cvState.rhumb) {
    ctx.strokeStyle = cultureTone ? 'rgba(130, 96, 52, 0.16)' : isNight ? 'rgba(120, 186, 210, 0.10)' : 'rgba(42, 105, 125, 0.10)';
    ctx.lineWidth = 0.5 / s; ctx.stroke(_cvState.rhumb.min);
    ctx.lineWidth = 0.9 / s; ctx.stroke(_cvState.rhumb.maj);
  }

  // 4. 3-tier graduated tropical coral-shelf bathymetry + dashed nautical isobath contour
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const bathy = [[34, 0.14], [14, 0.28], [4, 0.54]];
  ctx.strokeStyle = shallowBg;
  for (const [lw, al] of bathy) {
    ctx.globalAlpha = al;
    ctx.lineWidth = lw / s;
    ctx.stroke(_cvState.landPath);
  }
  ctx.globalAlpha = 1;
  if (!opts.fast) {
    ctx.save();
    ctx.setLineDash([4.5 / s, 3.5 / s]);
    ctx.strokeStyle = cultureTone ? 'rgba(130, 102, 68, 0.22)' : 'rgba(42, 118, 142, 0.26)';
    ctx.lineWidth = 0.85 / s;
    ctx.stroke(_cvState.landPath);
    ctx.restore();
  }

  // 5. 2.5D stacked paper-cut depth slabs
  if (state.tilt) {
    const step = 2.8 / s;
    const shades = isNight ? ['#091D2C', '#113044', '#18435C'] : ['#6E9AA8', '#8BB4C0', '#ABD0D9'];
    for (let layer = 3; layer >= 1; layer--) {
      ctx.save();
      ctx.translate(0, layer * step);
      ctx.fillStyle = shades[3 - layer];
      ctx.fill(_cvState.landPath);
      ctx.restore();
    }
  }

  // 6. Sunlit land mass floating over turquoise sea (no slow shadowBlur/clip!)
  if (s < 10) {
    ctx.strokeStyle = isNight ? 'rgba(0, 0, 0, 0.38)' : 'rgba(14, 72, 92, 0.16)';
    ctx.lineWidth = 3.2 / s;
    ctx.stroke(_cvState.landPath);
  }
  ctx.fillStyle = landBg;
  ctx.fill(_cvState.landPath, 'evenodd');

  // Rich inland relief for vector nautical chart (left mountains + upper-middle hills, zero external tiles)
  if (!cultureTone && _bmImgs.topo && _bmImgs.topo.img.complete) {
    ctx.save();
    ctx.clip(_cvState.landPath, 'evenodd');
    const drawChartRelief = (rec) => {
      if (!rec || !rec.img || !rec.img.complete) return;
      const [lon0, lat0, lon1, lat1] = rec.b;
      const p0 = project(lon0, lat1), p1 = project(lon1, lat0);
      const sx0 = (p0[0] - c.cx) * s + w / 2, sy0 = (p0[1] - c.cy) * s + h / 2;
      const sx1 = (p1[0] - c.cx) * s + w / 2, sy1 = (p1[1] - c.cy) * s + h / 2;
      if (sx1 < 0 || sx0 > w || sy1 < 0 || sy0 > h) return;
      ctx.drawImage(rec.img, p0[0], p0[1], p1[0] - p0[0], p1[1] - p0[1]);
    };
    ctx.globalAlpha = 0.44;
    drawChartRelief(_bmImgs.topo);
    if (s >= 1.5) drawChartRelief(_bmImgs.topoCore);
    // Warm archival parchment glaze so relief blends naturally with editorial chart tones
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(244, 239, 230, 0.28)';
    ctx.fillRect(c.cx - w / (2 * s) - 10, c.cy - h / (2 * s) - 10, w / s + 20, h / s + 20);
    ctx.restore();
  }

  // Subtle illustrated terrain elevation contours over inland ridges
  ctx.strokeStyle = cultureTone ? 'rgba(148, 118, 82, 0.18)' : isNight ? 'rgba(84, 152, 178, 0.14)' : 'rgba(130, 146, 122, 0.18)';
  ctx.lineWidth = 0.85 / s;
  for (const hl of _cvState.hills) {
    for (let k = 1; k <= 3; k++) {
      ctx.beginPath();
      ctx.ellipse(hl.pt[0], hl.pt[1], hl.rx * k * 0.42, hl.ry * k * 0.42, hl.ang, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  ctx.strokeStyle = cultureTone ? '#8D7356' : pal.coast;
  ctx.lineWidth = 0.85 / s;
  ctx.globalAlpha = 0.72;
  ctx.stroke(_cvState.landPath);
  ctx.globalAlpha = 1;

  // 7. OSM landcover, lagoon bays, golden beaches & waterways
  if (_cvState.urbanPath) {
    ctx.fillStyle = cultureTone ? 'rgba(175, 138, 96, 0.14)' : isNight ? 'rgba(110, 156, 182, 0.16)' : '#E8E1D3';
    ctx.fill(_cvState.urbanPath);
  }
  if (_cvState.greenPath) {
    ctx.fillStyle = cultureTone ? 'rgba(128, 152, 92, 0.22)' : isNight ? 'rgba(32, 96, 82, 0.36)' : '#C9E0B8';
    ctx.fill(_cvState.greenPath);
  }
  if (_cvState.aquaPath) {
    ctx.fillStyle = isNight ? 'rgba(20, 74, 96, 0.50)' : 'rgba(148, 214, 224, 0.52)';
    ctx.fill(_cvState.aquaPath);
  }
  if (_cvState.beachPath) {
    ctx.fillStyle = isNight ? 'rgba(204, 182, 126, 0.26)' : '#F6DEAA';
    ctx.fill(_cvState.beachPath);
    if (s >= 2.2) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.44)';
      ctx.lineWidth = 0.7 / s;
      ctx.stroke(_cvState.beachPath);
    }
  }
  if (_cvState.bayPath) {
    ctx.fillStyle = shallowBg;
    ctx.fill(_cvState.bayPath);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = cultureTone ? '#8D7356' : isNight ? pal.coast : '#6FA9C2';
    ctx.lineWidth = 0.78 / s;
    ctx.stroke(_cvState.bayPath);
    if (s >= 2.2 && !cultureTone) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      ctx.lineWidth = 0.45 / s;
      ctx.stroke(_cvState.bayPath);
    }
  }
  if (_cvState.resPath) {
    ctx.fillStyle = shallowBg;
    ctx.fill(_cvState.resPath);
  }
  for (const rv of _cvState.rivers) {
    ctx.strokeStyle = isNight ? 'rgba(56, 148, 182, 0.58)' : '#7EB9CE';
    ctx.lineWidth = (rv.k === 'river' || rv.k === 'canal' ? 2.2 : 1.1) / s;
    ctx.stroke(rv.p);
  }
  if (s >= 2.4) {
    if (_cvState.piers.closed) { ctx.fillStyle = isNight ? '#3A5464' : '#D5CBB8'; ctx.fill(_cvState.piers.closed); }
    if (_cvState.piers.open)   { ctx.strokeStyle = isNight ? '#6E8EA0' : '#8A7E6E'; ctx.lineWidth = 1.6 / s; ctx.stroke(_cvState.piers.open); }
  }

  // 8. Buildings + real astronomical sun shadows (skipped during fast motion)
  if (_cvState.bldPath && s >= 2.8 && !opts.fast) {
    if (s >= 4.4 && sun.alt > 2) {
      const shLen = clamp(1.1 / Math.max(0.18, Math.tan(sun.alt * Math.PI / 180)), 0.4, 2.8) / s;
      const shRad = ((sun.az + 180 - 90) * Math.PI) / 180;
      ctx.save();
      ctx.translate(Math.cos(shRad) * shLen, Math.sin(shRad) * shLen);
      ctx.fillStyle = isNight ? 'rgba(4, 12, 20, 0.46)' : 'rgba(34, 52, 66, 0.20)';
      ctx.fill(_cvState.bldPath);
      ctx.restore();
    }
    ctx.fillStyle = cultureTone ? '#C9BBA4' : isNight ? '#244154' : '#DDD3C0';
    ctx.fill(_cvState.bldPath);
    if (s >= 4.6) {
      ctx.strokeStyle = isNight ? '#3C627A' : '#BCB29E';
      ctx.lineWidth = 0.5 / s;
      ctx.stroke(_cvState.bldPath);
    }
  }

  // 9. Minor streets at mid/high zoom (skipped during fast motion)
  if (s >= 2.6 && !opts.fast) {
    const zMul = clamp(0.62 + Math.log2(Math.max(0.85, s)) * 0.34, 0.62, 2.25);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const [k, p] of Object.entries(_cvState.streetPaths)) {
      const isFoot = k === 'footway' || k === 'path';
      const isTert = k.startsWith('tertiary') || k.endsWith('_link');
      if (isFoot && s < 6.2) continue;
      if (!isTert && !isFoot && s < 4.2) continue;
      const bw = (isFoot ? 1.0 : isTert ? 2.1 : 1.65) * zMul;
      if (!isFoot && !isNight && !cultureTone) {
        ctx.strokeStyle = '#CFC7B7';
        ctx.lineWidth = (bw + 1.1 * zMul) / s;
        ctx.stroke(p);
      }
      ctx.strokeStyle = isNight ? (isTert ? '#385C72' : '#2A475A') : isFoot ? '#CFC6B6' : '#FFFFFF';
      ctx.lineWidth = bw / s;
      ctx.stroke(p);
    }
  }

  // 10. Dual-cased highway & arterial roads + railway
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const k of ['track', 'secondary', 'primary', 'motorway']) {
    const p = _cvState.roadPaths[k];
    if (!p) continue;
    if (k === 'secondary' && s < 1.55) continue;
    if (k === 'track' && s < 3.6) continue;
    const rs = _roadSpec(k, pal, s);
    ctx.strokeStyle = cultureTone ? '#EFE4D0' : rs.c; ctx.lineWidth = rs.cw; ctx.stroke(p);
    ctx.strokeStyle = cultureTone ? '#B99F78' : rs.f; ctx.lineWidth = rs.w;  ctx.stroke(p);
  }
  if (_cvState.railPath) {
    ctx.strokeStyle = isNight ? '#5C7C90' : '#7E7668'; ctx.lineWidth = 2.0 / s; ctx.stroke(_cvState.railPath);
    ctx.save();
    ctx.setLineDash([4 / s, 4 / s]);
    ctx.strokeStyle = landBg; ctx.lineWidth = 1.1 / s; ctx.stroke(_cvState.railPath);
    ctx.restore();
  }
  ctx.restore();
  if (!opts.fast) _drawCanvasRoadLabels(ctx, w, h, c, 'chart', isNight, cultureTone);

  // 11. Subtle coastal latitude/longitude hairlines
  ctx.save();
  const [lonA, latB] = unproject((0 - w / 2) / s + c.cx, (0 - h / 2) / s + c.cy);
  const [lonB, latA] = unproject((w - w / 2) / s + c.cx, (h - h / 2) / s + c.cy);
  const gStep = s >= 12 ? 0.01 : s >= 5.5 ? 0.02 : 0.05;
  ctx.strokeStyle = isNight ? 'rgba(116, 182, 206, 0.14)' : 'rgba(20, 62, 82, 0.08)';
  ctx.lineWidth = 0.75;
  ctx.beginPath();
  for (let lng = Math.ceil(lonA / gStep) * gStep; lng <= lonB; lng += gStep) {
    const sx = (project(lng, LAT1)[0] - c.cx) * s + w / 2;
    ctx.moveTo(sx, 0); ctx.lineTo(sx, h);
  }
  for (let lat = Math.ceil(latA / gStep) * gStep; lat <= latB; lat += gStep) {
    const sy = (project(LNG0, lat)[1] - c.cy) * s + h / 2;
    ctx.moveTo(0, sy); ctx.lineTo(w, sy);
  }
  ctx.stroke();
  ctx.restore();
  if (_cvState.paperPat && !opts.fast) {
    ctx.save();
    ctx.globalAlpha = isNight ? 0.03 : 0.055;
    ctx.fillStyle = _cvState.paperPat;
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function _ensureSlotCache(slot, pal, t, w, h, opts) {
  const cruising = typeof CRUISE !== 'undefined' && CRUISE.on;
  const dragOrWheel = _cvState.moving && !cruising;
  const cruiseActiveMove = cruising && _cvState.moving;
  const fastMove = dragOrWheel || cruiseActiveMove;
  // Keep one backing-store size through pointer down, cruise and dwell.
  const padMul = (window.devicePixelRatio || 1) > 1.25 ? 1.36 : 1.48;
  const cw = Math.max(1, Math.round(w * padMul));
  const ch = Math.max(1, Math.round(h * padMul));
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  if (!slot.cv) slot.cv = document.createElement('canvas');
  if (slot.cv.width !== Math.round(cw * dpr) || slot.cv.height !== Math.round(ch * dpr)) {
    slot.cv.width = Math.round(cw * dpr);
    slot.cv.height = Math.round(ch * dpr);
    slot.visKey = '';
  }
  const k = cam.s / (slot.s || 1);
  const tx = w / 2 - (cam.cx - slot.cx) * cam.s - (cw * k) / 2;
  const ty = h / 2 - (cam.cy - slot.cy) * cam.s - (ch * k) / 2;
  const zHi = dragOrWheel ? 1.55 : (cruiseActiveMove ? 1.48 : 1.10);
  const zLo = dragOrWheel ? 0.48 : (cruiseActiveMove ? 0.68 : 0.90);
  const outOfBounds = tx > 2 || ty > 2 || tx + cw * k < w - 2 || ty + ch * k < h - 2 || k > zHi || k < zLo;
  const bmNow = opts.basemap || state.basemap || 'chart';
  const visKey = opts.tone === 'culture' ? 'culture' : 'base';
  const visDiff = slot.visKey !== visKey;
  const modeDiff = slot.mode !== undefined && slot.mode !== (opts.tone || 'normal');
  const bmKey = _bmStateKey(bmNow);
  const bmDiff = slot.bm !== bmKey;
  const tiltDiff = slot.tilt !== !!state.tilt;
  const dprUpgrade = !fastMove && slot.dpr !== dpr;
  const fastUpgrade = !fastMove && (!!slot.fast || Math.abs(k - 1) > 0.002);

  if (outOfBounds || visDiff || modeDiff || bmDiff || tiltDiff || dprUpgrade || fastUpgrade || slot.w !== w || slot.h !== h) {
    slot.cx = cam.cx; slot.cy = cam.cy; slot.s = cam.s;
    slot.w = w; slot.h = h; slot.cw = cw; slot.ch = ch; slot.t = t;
    slot.visKey = visKey; slot.bm = bmKey;
    slot.tilt = !!state.tilt; slot.dpr = dpr; slot.fast = !!fastMove;
    if (slot.mode !== undefined) slot.mode = opts.tone || 'normal';
    const bctx = slot.bctx || (slot.bctx = slot.cv.getContext('2d'));
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    drawBaseScene(bctx, pal, t, { w: cw, h: ch, cam: { cx: slot.cx, cy: slot.cy, s: slot.s }, tone: opts.tone, fast: fastMove });
  }
  const kk = cam.s / slot.s;
  return {
    dx: w / 2 - (cam.cx - slot.cx) * cam.s - (cw * kk) / 2,
    dy: h / 2 - (cam.cy - slot.cy) * cam.s - (ch * kk) / 2,
    dw: cw * kk, dh: ch * kk,
  };
}

function drawDynamicAtmosphere(ctx, pal, t, w, h, now, wavePhase, cultureTone, sceneCam) {
  const view = sceneCam || cam;
  if (!cultureTone) {
    const bm = state.basemap || 'chart';
    const gA = pal.gold * (bm === 'chart' ? 0.17 : 0.15);
    const dA = pal.dark * (bm === 'chart' ? 0.52 : 0.56);
    if (gA > 0.003) {
      ctx.fillStyle = `rgba(246, 162, 76, ${gA.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (dA > 0.003) {
      ctx.fillStyle = `rgba(6, 18, 32, ${dA.toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }
  }
  const isNight = pal.dark > 0.45 && !cultureTone;
  const sun = sunAt(t), s = view.s;
  ctx.save();
  ctx.translate(w / 2 - view.cx * s, h / 2 - view.cy * s);
  ctx.scale(s, s);

  // 1. Sleek animated ocean current & wind filaments
  const windy = state.branch === 'alt' || state.preset === 'windy';
  const waveAng = windy ? -2.52 : 0.42;
  const speedMul = windy ? 2.6 : 1.0;
  const dx = Math.cos(waveAng), dy = Math.sin(waveAng);
  const phase = wavePhase * speedMul;
  const flowAlpha = windy ? (isNight ? 0.36 : 0.44) : (isNight ? 0.20 : 0.26);
  for (let tier = 0; tier < 2; tier++) {
    ctx.beginPath();
    for (let i = 0; i < _cvState.flowPts.length; i++) {
      const f = _cvState.flowPts[i];
      if (f.tier !== tier) continue;
      const drift = ((phase * f.spd + f.ph) % 6.283) / 6.283;
      const travel = (drift - 0.5) * (windy ? 28 : 14);
      const sx = f.x + dx * travel, sy = f.y + dy * travel;
      const al = (f.len * (windy ? 1.45 : 0.9)) / Math.max(1, s * 0.48);
      ctx.moveTo(sx, sy); ctx.lineTo(sx + dx * al, sy + dy * al);
    }
    ctx.strokeStyle = windy
      ? (tier ? `rgba(255,255,255,${flowAlpha})` : `rgba(190,235,248,${flowAlpha * 0.85})`)
      : (isNight ? (tier ? `rgba(116,208,230,${flowAlpha})` : `rgba(74,162,190,${flowAlpha * 0.8})`)
                 : (tier ? `rgba(255,255,255,${flowAlpha * 1.15})` : `rgba(70,154,178,${flowAlpha * 0.85})`));
    ctx.lineWidth = (windy ? (tier ? 1.35 : 0.9) : 0.95) / s;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // 2. Warm night village lights + 18:08 Tanka raft lights + rotating lighthouse beacon + OTA ferry counterfactual
  if ((isNight || sun.alt < 2) && s >= 4.2 && _cvState.bldPts.length) {
    const pulse = 0.72 + 0.28 * Math.sin(now * 0.0022), ws = 1.8 / s;
    ctx.fillStyle = `rgba(255, 205, 112, ${(0.72 * pulse).toFixed(2)})`;
    ctx.beginPath();
    for (const [bx, by, seed] of _cvState.bldPts) {
      if ((seed + (Math.floor(now / 2600) % 3)) % 2 === 0) continue;
      ctx.rect(bx - ws * 0.5, by - ws * 0.5, ws, ws);
    }
    ctx.fill();
  }
  const mTod = tod(t), ssMin = sunSetOn(dayOf(t)), srMin = sunRiseOn(dayOf(t));
  if (!cultureTone && _cvState.raftLights.length && (mTod >= ssMin - 18 || mTod < srMin - 15)) {
    const litFrac = mTod < srMin - 15 ? 1 : clamp((mTod - ssMin + 2) / 23, 0, 1);
    const maxBatch = Math.ceil(litFrac * 5);
    const haloR = clamp(5.2 / s, 0.26, 4.8), coreS = clamp(2.2 / s, 0.12, 2.2);
    ctx.fillStyle = 'rgba(255, 188, 72, 0.24)';
    ctx.beginPath();
    for (let i = 0; i < _cvState.raftLights.length; i++) {
      const rf = _cvState.raftLights[i];
      if (rf.batch >= maxBatch) continue;
      const r = haloR * (0.85 + 0.15 * Math.sin(now * 0.003 + rf.ph));
      ctx.moveTo(rf.x + r, rf.y);
      ctx.arc(rf.x, rf.y, r, 0, Math.PI * 2);
    }
    ctx.fill();
    // Reflections follow the lights, with shorter, broken ripples further below each lamp.
    if (s >= 5) {
      ctx.save();
      ctx.lineWidth = 1 / s;
      for (let row = 1; row <= 5; row++) {
        ctx.strokeStyle = 'rgba(255,198,104,' + (0.42 / Math.sqrt(row)) + ')';
        ctx.beginPath();
        for (const rf of _cvState.raftLights) {
          if (rf.batch >= maxBatch) continue;
          const phase = rf.ph + now * .002 + row;
          const dx = (1 + Math.sin(phase) * .5) * (6 - row) * .4 / s;
          const x = rf.x + Math.cos(phase) / s, y = rf.y + (2 + row * 1.9) / s;
          ctx.moveTo(x - dx, y); ctx.lineTo(x + dx, y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.fillStyle = '#FFE599';
    ctx.beginPath();
    for (let i = 0; i < _cvState.raftLights.length; i++) {
      const rf = _cvState.raftLights[i];
      if (rf.batch >= maxBatch) continue;
      ctx.rect(rf.x - coreS * 0.5, rf.y - coreS * 0.5, coreS, coreS);
    }
    ctx.fill();
  }
  if ((isNight || sun.alt < 3) && _cvState.lmList.length) {
    const [lx, ly] = _cvState.lmList[0], sweep = now * 0.0014, beamLen = 52 / s;
    const bg = ctx.createRadialGradient(lx, ly, 1 / s, lx, ly, beamLen);
    bg.addColorStop(0, 'rgba(255, 224, 140, 0.62)');
    bg.addColorStop(1, 'rgba(255, 224, 140, 0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.arc(lx, ly, beamLen, sweep - 0.26, sweep + 0.26); ctx.closePath(); ctx.fill();
    // Classic twin-lobe lighthouse optics (subtle counter-beam)
    ctx.beginPath(); ctx.moveTo(lx, ly); ctx.arc(lx, ly, beamLen * 0.68, sweep + Math.PI - 0.20, sweep + Math.PI + 0.20); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF3C4';
    ctx.beginPath(); ctx.arc(lx, ly, Math.max(1.4, 2.2) / s, 0, Math.PI * 2); ctx.fill();
    // Subtle maritime harbor entrance beacons at Li'an Inlet & Xincun Pier at dusk/night
    if (s >= 2.2) {
      for (let bi = 2; bi < _cvState.lmList.length; bi++) {
        const [bx, by] = _cvState.lmList[bi];
        const blink = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(now * 0.0024 + bi * 2.1), 2);
        const br = (5.5 + 3.5 * blink) / s;
        ctx.fillStyle = bi === 2 ? `rgba(110, 231, 183, ${(0.24 * blink).toFixed(3)})` : `rgba(253, 224, 71, ${(0.28 * blink).toFixed(3)})`;
        ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = bi === 2 ? '#A7F3D0' : '#FEF08A';
        ctx.beginPath(); ctx.arc(bx, by, 1.4 / s, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  if (sceneCam) { ctx.restore(); return; }
  if (state.otaMode && !cultureTone) {
    const pier = project(110.17715, 18.58924), isl = project(110.19637, 18.57824);
    const away = project(110.228, 18.562), qsw = project(109.9759, 18.4123);
    const gone = mTod >= 18 * 60;
    ctx.save();
    ctx.setLineDash([5 / s, 4 / s]);
    ctx.lineWidth = 2.0 / s;
    ctx.strokeStyle = gone ? 'rgba(217, 78, 52, 0.85)' : 'rgba(223, 245, 138, 0.85)';
    ctx.beginPath(); ctx.moveTo(pier[0], pier[1]); ctx.lineTo(isl[0], isl[1]); ctx.stroke();
    // Alternative "our plan" vector pointing SW toward Xincun / Clearwater sunset
    ctx.strokeStyle = '#C8F56A';
    ctx.lineWidth = 2.2 / s;
    ctx.beginPath(); ctx.moveTo(pier[0], pier[1]); ctx.lineTo(qsw[0], qsw[1]); ctx.stroke();
    ctx.setLineDash([]);
    if (gone) {
      const drift = clamp((mTod - (18 * 60)) / 90, 0, 1);
      const bx = isl[0] + (away[0] - isl[0]) * (0.15 + 0.85 * drift);
      const by = isl[1] + (away[1] - isl[1]) * (0.15 + 0.85 * drift);
      ctx.strokeStyle = 'rgba(255, 107, 74, 0.65)';
      ctx.lineWidth = 1.6 / s;
      ctx.beginPath(); ctx.moveTo(isl[0], isl[1]); ctx.lineTo(bx, by); ctx.stroke();
      const bw = 9 / s, bh = 5 / s;
      ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = '#B3261A'; ctx.lineWidth = 1.6 / s;
      ctx.beginPath(); ctx.rect(bx - bw * 0.5, by - bh * 0.5, bw, bh); ctx.fill(); ctx.stroke();
      const rPulse = (8 + 8 * (0.5 + 0.5 * Math.sin(now * 0.005))) / s;
      ctx.strokeStyle = 'rgba(179, 38, 26, 0.78)'; ctx.lineWidth = 1.8 / s;
      ctx.beginPath(); ctx.arc(pier[0], pier[1], rPulse, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.restore();
  }

  // 2c. Live GPS / Simulated On-Site Beacon
  if (state.userLoc && state.userLoc.lng != null && state.userLoc.lat != null) {
    const [ux, uy] = project(state.userLoc.lng, state.userLoc.lat);
    const pulse = (now % 1800) / 1800;
    ctx.save();
    ctx.beginPath();
    ctx.arc(ux, uy, (9 + 26 * pulse) / s, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(37, 99, 235, ${(0.55 * (1 - pulse)).toFixed(3)})`;
    ctx.lineWidth = 2.2 / s;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ux, uy, 14 / s, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(ux, uy, 6.2 / s, 0, Math.PI * 2);
    ctx.fillStyle = '#2563EB';
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.2 / s;
    ctx.fill();
    ctx.stroke();
    const lbl = state.userLoc.simulated ? tx(['模拟现场', 'Demo Pos']) : tx(['我在现场', 'You']);
    ctx.font = `600 ${(11 / s).toFixed(2)}px "SC Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3 / s;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.strokeText(lbl, ux, uy - 12 / s);
    ctx.fillStyle = '#1D4ED8';
    ctx.fillText(lbl, ux, uy - 12 / s);
    ctx.restore();
  }

  // 3. Delicate Water-Drop Ripples on Click (pearl-white on dark/sat, subtle sea-teal on chart)
  if (_cvState.ripples.length) {
    const lightSea = (state.basemap === 'chart' || state.basemap === 'topo') && !isNight;
    const rgb = lightSea ? '14, 124, 123' : '255, 251, 240';
    for (let i = _cvState.ripples.length - 1; i >= 0; i--) {
      const rp = _cvState.ripples[i];
      const age = (now - rp.born) / 1000;
      const life = 1.15;
      if (age > life) { _cvState.ripples.splice(i, 1); continue; }
      const u = age / life, ease = 1 - Math.pow(1 - u, 3);
      // Outer surface-tension ring
      const r1 = (5 + 34 * ease) / s;
      const a1 = 0.52 * Math.pow(1 - u, 1.6);
      ctx.beginPath();
      ctx.arc(rp.mx, rp.my, r1, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, ${a1.toFixed(3)})`;
      ctx.lineWidth = (1.35 - 0.85 * u) / s;
      ctx.stroke();
      // Delayed secondary harmonic ring
      if (u > 0.16) {
        const u2 = clamp((u - 0.16) / 0.84, 0, 1);
        const e2 = 1 - Math.pow(1 - u2, 2.6);
        ctx.beginPath();
        ctx.arc(rp.mx, rp.my, (3 + 22 * e2) / s, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${rgb}, ${(0.34 * Math.pow(1 - u2, 1.5)).toFixed(3)})`;
        ctx.lineWidth = (0.85 * (1 - 0.5 * u2)) / s;
        ctx.stroke();
      }
      // Soft initial water-drop shimmer dot
      if (u < 0.34) {
        const u0 = 1 - u / 0.34;
        ctx.beginPath();
        ctx.arc(rp.mx, rp.my, (2.6 * u0) / s, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${rgb}, ${(0.45 * u0).toFixed(3)})`;
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

const _rmMQ = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)');
let _reduceMotion = !!(_rmMQ && _rmMQ.matches);
if (_rmMQ && _rmMQ.addEventListener) _rmMQ.addEventListener('change', (e) => { _reduceMotion = e.matches; });

function renderMapCanvas(now) {
  const cv = document.getElementById('mapcv');
  if (!cv) return;
  const w = Math.max(1, Math.round(W)), h = Math.max(1, Math.round(H));
  // Keep only effects on the transparent front buffer.
  const dpr = Math.min(state.lens ? 2 : 1.25, window.devicePixelRatio || 1);
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    _cvState.dirty = true;
  }
  const dt = _cvState.lastTs ? Math.min(0.05, (now - _cvState.lastTs) / 1000) : 0.016;
  _cvState.lastTs = now;
  const anim = !_reduceMotion && !document.hidden;
  if (anim) _cvState.wavePhase += dt * (state.branch === 'alt' || state.preset === 'windy' ? 3.2 : 1.15);

  const active = _cvState.dirty || state.lens || _cvState.ripples.length || state.userLoc;
  if (!_cvState.dirty && now - _cvState.lastDraw < 8) return;
  if (!active && (!anim || now - _cvState.lastDraw < 60)) return;
  _cvState.lastDraw = now;
  _cvState.dirty = false;
  if (!_cvState.built) compileMapPaths();
  const pal = paletteAt(state.t);
  const ctx = _cvState.ctx || (_cvState.ctx = cv.getContext('2d'));
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const b = _ensureSlotCache(_cvState.baseSlot, pal, state.t, w, h, {});
  // Move the cached raster on the compositor instead of copying millions of pixels per frame.
  const slot = _cvState.baseSlot, surface = slot.cv;
  if (!surface.isConnected) {
    surface.className = 'map-surface';
    surface.setAttribute('aria-hidden','true');
    cv.before(surface);
  }
  if (surface.style.width !== slot.cw+'px') surface.style.width = slot.cw+'px';
  if (surface.style.height !== slot.ch+'px') surface.style.height = slot.ch+'px';
  const px = x => _cvState.moving ? x : Math.round(x * slot.dpr) / slot.dpr;
  const transform = 'translate3d('+px(b.dx)+'px,'+px(b.dy)+'px,0) scale('+(b.dw/slot.cw)+')';
  if (slot.transform !== transform) surface.style.transform = slot.transform = transform;
  ctx.clearRect(0,0,w,h);
  drawDynamicAtmosphere(ctx, pal, state.t, w, h, now, _cvState.wavePhase, false);
  if (state.lens && typeof drawPortalOverlay === 'function') drawPortalOverlay(ctx, w, h, now, _cvState.wavePhase);
}

function startCanvasLoop() {
  if (!_cvState.boundIdle) {
    _cvState.boundIdle = true;
    _cvState.lastInteract = performance.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (_cvState.raf) { cancelAnimationFrame(_cvState.raf); _cvState.raf = 0; }
      } else {
        _cvState.lastTs = 0;
        wakeCanvasLoop(true);
      }
    });
    const onActivity = () => {
      const t = performance.now();
      if (t - _cvState.lastInteract > 400 || !_cvState.raf) wakeCanvasLoop(true);
    };
    for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'touchstart']) {
      window.addEventListener(ev, onActivity, { passive: true });
    }
  }
  if (_cvState.raf || document.hidden) return;
  const tick = (now) => {
    _cvState.raf = 0;
    if (document.hidden) return;
    if (!CRUISE.on && !filmOpen) renderMapCanvas(now);
    const needsAnim = _cvState.dirty || _cvState.moving || state.lens || _cvState.ripples.length > 0 || !!state.userLoc || CRUISE.on || filmOpen || (!_reduceMotion && (now - _cvState.lastInteract) < _cvState.idleMs);
    if (needsAnim) _cvState.raf = requestAnimationFrame(tick);
  };
  _cvState.raf = requestAnimationFrame(tick);
}
