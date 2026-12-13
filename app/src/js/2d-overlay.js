// ---------------------------------------------------------------- overlay part 3: driver, geographic labels, sun compass + sunset cone, scale
const GEOLBL = [
  { zh: '新村潟湖', en: 'Xincun Lagoon', at: [109.997, 18.414], cls: 'water' },
  { zh: '黎安潟湖', en: "Li'an Lagoon", at: centroidOf('黎安潟湖'), cls: 'water' },
  { zh: '南湾半岛', en: 'Nanwan Peninsula', at: [109.952, 18.381], cls: 'pen' },
  { zh: '黎安半岛', en: "Li'an Peninsula", at: [110.048, 18.378], cls: 'pen' },
  { zh: '陵水县城', en: 'Lingshui', at: [110.0, 18.527], cls: 'town' },
  { zh: '南  海', en: 'South China Sea', at: [110.13, 18.33], cls: 'sea' },
  { zh: '清水湾', en: 'Qingshui Bay', at: [109.895, 18.395], cls: 'water', minS: 1.4 },
  { zh: '香水湾', en: 'Xiangshui Bay', at: [110.155, 18.565], cls: 'water', minS: 1.4 },
  { zh: '双帆石', en: 'Shuangfan Rocks', at: [110.141, 18.436], cls: 'pen', minS: 2.3 },
  { zh: '加井岛', en: 'Jiajing Island', at: [110.228, 18.675], cls: 'pen', minS: 2.2 },
  { zh: '英州镇', en: 'Yingzhou', at: [109.864, 18.425], cls: 'town', minS: 2.6 },
  { zh: '新村镇', en: 'Xincun', at: [109.974, 18.422], cls: 'town', minS: 3.4 },
  { zh: 'G98 环岛高速', en: 'G98 Ring Expy', at: [109.93, 18.484], cls: 'town', minS: 3.6 },
  { zh: '土福湾', en: 'Tufu Bay', at: [109.785, 18.375], cls: 'water' },
  { zh: '海棠湾', en: 'Haitang Bay', at: [109.735, 18.315], cls: 'water', minS: 1.1 },
  { zh: '蜈支洲岛', en: 'Wuzhizhou', at: [109.762, 18.312], cls: 'pen' },
  { zh: '日月湾', en: 'Riyue Bay', at: [110.275, 18.625], cls: 'water' },
  { zh: '石梅湾', en: 'Shimei Bay', at: [110.305, 18.675], cls: 'water', minS: 1.2 },
  { zh: '大洲岛', en: 'Dazhou Island', at: [110.478, 18.672], cls: 'pen' },
  { zh: '▲ 吊罗山', en: 'Diaoluoshan', at: [109.895, 18.725], cls: 'peak', minS: 1.0 },
  { zh: '▲ 牛岭', en: 'Niuling Ridge', at: [110.175, 18.604], cls: 'peak', minS: 3.6 },
  { zh: '陵水河', en: 'Lingshui River', at: [110.036, 18.506], cls: 'water', minS: 4.2 },
  { zh: '新村港出海口', en: 'Xincun Inlet', at: [109.969, 18.404], cls: 'water', minS: 4.8 },
  { zh: '黎安港出海口', en: "Li'an Inlet", at: [110.049, 18.419], cls: 'water', minS: 4.8 },
  ...((G.detail && G.detail.peaks) || []).map((pk) => ({ zh: '▲ ' + pk.n + (pk.ele ? ' ' + pk.ele + 'm' : ''), en: '', at: pk.c, cls: 'peak', minS: 3.2 })),
];
function buildGeoLabels() {
  GEOLBL.forEach((L) => { L.g = el('g', null, gGeoL); L.txtEl = el('text', { class: 'geolbl ' + L.cls, 'text-anchor': 'middle' }, L.g); L._lblKey = ''; });
}
let camKeyPrev = '', focusPrev = '', posCache = null, branchPrev = '', _settledCam = null, _settledPos = null, _settledKey = '', _legsXform = null;
const _gratPool = [];
function _setGratLabel(idx, txt, x, y) {
  let tt = _gratPool[idx];
  if (!tt) { tt = el('text', { class: 'gratlbl' }, gGratL); _gratPool[idx] = tt; }
  tt.style.display = '';
  tt.setAttribute('x', x); tt.setAttribute('y', y);
  if (tt.textContent !== txt) tt.textContent = txt;
}
// During short manual camera moves, the existing vector labels and paths
// travel as one layer. Any change to the itinerary or time forces a real layout.
let _overlayView = null;
function drawOverlay(cameraOnly = false) {
  const t = state.t;
  const v = _overlayView, now = performance.now();
  if (cameraOnly && v && _cvState.moving && !CRUISE.on && !state.tilt && !state.notes &&
      !state.ruler && !state.lens && v.w === W && v.h === H && v.t === t &&
      now-v.at < 220 && v.lang === state.lang && v.branch === state.branch) {
    const k = cam.s / v.s, dx = (v.cx-cam.cx)*cam.s, dy = (v.cy-cam.cy)*cam.s;
    if (k >= 0.83 && k <= 1.2 && Math.abs(dx)<W*0.22 && Math.abs(dy)<H*0.22) {
      svg.style.transform = 'translate3d('+dx+'px,'+dy+'px,0) scale('+k+')';
      gGratL.style.visibility = 'hidden';
      return;
    }
  }
  if (svg.style.transform) svg.style.transform = '';
  gGratL.style.visibility = _cvState.moving && !CRUISE.on ? 'hidden' : '';
  _overlayView = {...cam,w:W,h:H,t,at:now,lang:state.lang,branch:state.branch};
  const camKey = [cam.cx.toFixed(3), cam.cy.toFixed(3), cam.s.toFixed(4), W, H, state.lang, state.branch, state.preset, state.poiFilter, state.tilt, state.notes, state.delay, state.skipped.size].join();
  const camChanged = camKey !== camKeyPrev, focusId = focusItem().id;
  const relayout = camChanged || focusPrev !== focusId || branchPrev !== state.branch;
  camKeyPrev = camKey; focusPrev = focusId; branchPrev = state.branch;
  if (camChanged) {
    const [mLng0, mLat1] = unproject(...toMap(-W * 0.25, -H * 0.25));
    const [mLng1, mLat0] = unproject(...toMap(W * 1.25, H * 1.25));
    const gStep = cam.s >= 12 ? 0.01 : cam.s >= 5.5 ? 0.02 : 0.05;
    let gi = 0;
    for (let lng = Math.ceil(mLng0 / gStep) * gStep; lng <= mLng1; lng += gStep) {
      const [x] = screen(project(lng, LAT1));
      if (x >= 40 && x <= W - 100) _setGratLabel(gi++, dm(lng, 'E', 'W').replace('.0′', '′'), (x + 3).toFixed(1), 12);
    }
    for (let lat = Math.ceil(mLat0 / gStep) * gStep; lat <= mLat1; lat += gStep) {
      const [, y] = screen(project(LNG0, lat));
      if (y >= 24 && y <= H - 50) _setGratLabel(gi++, dm(lat, 'N', 'S').replace('.0′', '′'), 6, (y - 3).toFixed(1));
    }
    for (let j = gi; j < _gratPool.length; j++) _gratPool[j].style.display = 'none';
    const geoS = clamp(Math.pow(Math.max(0.7, cam.s) / 3.4, 0.34), 0.68, 1.45);
    GEOLBL.forEach((L) => {
      if (!L.at || (L.minS && cam.s < L.minS)) { L.g.style.display = 'none'; L.hiddenByLod = true; return; }
      L.hiddenByLod = false;
      const [x, y] = screen(project(L.at[0], L.at[1]));
      L.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${geoS.toFixed(3)})`);
      const showEn = state.lang === 'en' || (state.lang === 'bi' && cam.s >= 2.2), showZh = state.lang !== 'en';
      const lk = state.lang + '|' + (showEn ? 1 : 0);
      if (L._lblKey !== lk) {
        L._lblKey = lk;
        L._mKey = '';
        L.txtEl.textContent = '';
        if (showZh) L.txtEl.appendChild(document.createTextNode(L.zh));
        if (showEn && L.en) {
          const ts = document.createElementNS(NS, 'tspan');
          if (showZh) { ts.setAttribute('class', 'sub'); ts.setAttribute('dy', '1.25em'); }
          ts.setAttribute('x', '0');
          ts.textContent = L.en;
          L.txtEl.appendChild(ts);
        }
      }
    });
  }
  let fastTransform = false;
  const sKey = [state.lang, state.branch, state.preset, state.delay, state.skipped.size, W, H, state.customChain ? state.customChain.length : 0].join();
  const canFastXform = (typeof _cvState !== 'undefined' && _cvState.moving) && !state.tilt && _settledCam && cam.s / _settledCam.s < 1.14 && cam.s / _settledCam.s > 0.88 && _settledPos && _settledKey === sKey;
  if (camChanged || !posCache) {
    if (canFastXform) {
      fastTransform = true;
      const k = cam.s / _settledCam.s;
      const dx = W / 2 - (cam.cx - _settledCam.cx) * cam.s - (W / 2) * k;
      const dy = H / 2 - (cam.cy - _settledCam.cy) * cam.s - (H / 2) * k;
      _legsXform = { k, dx, dy };
      gLegs.setAttribute('transform', `translate(${dx.toFixed(2)} ${dy.toFixed(2)}) scale(${k.toFixed(5)})`);
      const nextPos = {};
      for (const id in _settledPos) {
        const p = _settledPos[id];
        nextPos[id] = [p[0] * k + dx, p[1] * k + dy];
      }
      posCache = nextPos;
    } else {
      fastTransform = false;
      _legsXform = null;
      gLegs.removeAttribute('transform');
      const minD = mobile() ? (cam.s < 2 ? 20 : 25) : (cam.s < 1.8 ? 20 : cam.s < 4.5 ? 25 : 29);
      posCache = relax([...mapStops().map((s) => s.id), ...nights.map((n) => n.id)], minD);
      _settledCam = { cx: cam.cx, cy: cam.cy, s: cam.s };
      _settledPos = posCache;
      _settledKey = sKey;
    }
  } else if (relayout) {
    fastTransform = false;
    _legsXform = null;
    gLegs.removeAttribute('transform');
    _settledCam = { cx: cam.cx, cy: cam.cy, s: cam.s };
    _settledPos = posCache;
    _settledKey = sKey;
  } else {
    fastTransform = !!_legsXform;
  }
  const pos = posCache;
  drawLegs(pos, relayout, fastTransform, _legsXform);
  paintMarkers(pos, relayout);
  if (!CRUISE.on && typeof drawExplorePois === 'function') drawExplorePois(pos);
  if (typeof drawAtmo === 'function') drawAtmo();
  if (typeof drawRelief === 'function') drawRelief(pos);
  drawSolar();
  drawBoat(_legsXform);
  if (typeof drawRoommateNotes === 'function') drawRoommateNotes(pos);
  if (typeof drawRuler === 'function') drawRuler();
}
let overlayQueued = false;
function requestOverlay() {
  if (overlayQueued) return;
  overlayQueued = true;
  requestAnimationFrame(() => { overlayQueued = false; drawOverlay(); });
}
function drawBoat(xform) {
  if (typeof renderVessel === 'function') { renderVessel(xform); return; }
  gBoat.textContent = '';
  const cur = itemAt(state.t);
  if (cur.type !== 'leg') return;
  const E = legEls[cur.x.id];
  if (!(E.len > 0)) return;
  const pt = E.done.getPointAtLength(E.len * E.p);
  const bx = xform ? pt.x * xform.k + xform.dx : pt.x;
  const by = xform ? pt.y * xform.k + xform.dy : pt.y;
  el('circle', { class: 'ring', cx: bx, cy: by, r: 10 }, gBoat);
  el('circle', { cx: bx, cy: by, r: 5 }, gBoat);
}

// ---------------------------------------------------------------- sun: compass dial + sunset cone from the current stop
const COMPASS_R = 34;
function buildCompass() {
  const box = $('#compass');
  if (!box) return;
  const ticks = [];
  for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, r1 = i % 8 === 0 ? 27 : i % 4 === 0 ? 30 : 32; ticks.push(`M${(37 + Math.sin(a) * r1).toFixed(2)} ${(37 - Math.cos(a) * r1).toFixed(2)}L${(37 + Math.sin(a) * 34).toFixed(2)} ${(37 - Math.cos(a) * 34).toFixed(2)}`); }
  box.innerHTML = `<svg viewBox="0 0 74 74"><circle cx="37" cy="37" r="34" fill="none" stroke="var(--ink2)" stroke-width=".9"/><circle cx="37" cy="37" r="24" fill="none" stroke="var(--ink2)" stroke-width=".5" stroke-dasharray="1 2"/><path d="${ticks.join('')}" stroke="var(--ink2)" stroke-width=".8"/><path d="M37 10 41 37 37 33 33 37z" fill="var(--accent)"/><path d="M37 64 41 37 37 41 33 37z" fill="none" stroke="var(--ink2)" stroke-width=".8"/><text x="37" y="7.5" text-anchor="middle" font-family="PM" font-size="7" fill="var(--ink)">N</text><circle id="sunhalo" r="7.5" fill="var(--warm)" opacity=".28" cy="37" cx="37"/><circle id="sunpip" r="4.6" fill="var(--warm)" stroke="var(--land)" stroke-width="1.4" cy="37" cx="37"/></svg><div id="sunread" class="mono"></div>`;
}
const compass8 = (az) => ['N', 'NNE', 'NE', 'ENE', 'E', 'ESE', 'SE', 'SSE', 'S', 'SSW', 'SW', 'WSW', 'W', 'WNW', 'NW', 'NNW'][Math.round(az / 22.5) % 16];
let _lastSunKey = '', _lastConeKey = '';
function drawSolar() {
  const d = dayOf(state.t), S = sunSetOn(d), R = sunRiseOn(d);
  const sun = sunAt(state.t), pip = $('#sunpip'), halo = $('#sunhalo');
  const m = tod(state.t), toSet = S - m;
  const sunKey = [Math.round(sun.az * 2), sun.alt > 0 ? 1 : (sun.alt > -4 ? 0 : -1), m, state.lang].join('|');
  if (pip && sunKey !== _lastSunKey) {
    _lastSunKey = sunKey;
    const a = sun.az * Math.PI / 180, r = COMPASS_R - 1;
    const sx = 37 + Math.sin(a) * r, sy = 37 - Math.cos(a) * r;
    pip.setAttribute('cx', sx.toFixed(1)); pip.setAttribute('cy', sy.toFixed(1));
    pip.style.opacity = sun.alt > -4 ? 1 : 0.38;
    if (halo) { halo.setAttribute('cx', sx.toFixed(1)); halo.setAttribute('cy', sy.toFixed(1)); halo.style.opacity = sun.alt > -4 ? 0.28 : 0.1; }
    let note;
    if (sun.alt > 0) note = `SUN ${Math.round(sun.az)}° ${compass8(sun.az)}`;
    else if (m > 720) note = state.lang === 'en' ? `Dusk · sunrise ${SUN_DAYS[d].sunrise}` : `夜 · 日出 ${SUN_DAYS[d].sunrise}`;
    else note = state.lang === 'en' ? `Before dawn · ${SUN_DAYS[d].sunrise}` : `黎明前 · ${SUN_DAYS[d].sunrise}`;
    if (sun.alt > 0 && toSet >= 0 && toSet <= 90) note += (state.lang === 'en' ? ` · ${toSet} min to sunset` : ` · 距日落 ${toSet} 分`);
    $('#sunread').textContent = note;
  }
  const f = focusItem();
  const lead = S - m;
  if (!f || !f.view_sunset || !stopStatus(f, state.t).open || lead < -20 || lead > 75) {
    if (_lastConeKey !== '') { _lastConeKey = ''; gSolar.textContent = ''; }
    return;
  }
  const [x, y] = (posCache && posCache[f.id]) || screen(P[f.id]);
  const coneKey = [f.id, Math.round(lead), Math.round(x), Math.round(y), Math.round(W), Math.round(H), state.lang].join('|');
  if (coneKey === _lastConeKey) return;
  _lastConeKey = coneKey;
  gSolar.textContent = '';
  const op = clamp(1 - Math.abs(lead - 5) / 70, 0.15, 1);
  const azDeg = sunAt(d * 1440 + S).az, az = azDeg * Math.PI / 180, half = 16 * Math.PI / 180, R0 = Math.min(W, H) * 0.34;
  const p = (a, r) => [(x + Math.sin(a) * r).toFixed(1), (y - Math.cos(a) * r).toFixed(1)];
  const a1 = p(az - half, R0), a2 = p(az + half, R0);
  const g = el('g', { opacity: op }, gSolar);
  const id = 'cone' + Math.round(R0);
  const grad = el('radialGradient', { id, cx: x, cy: y, r: R0, gradientUnits: 'userSpaceOnUse' }, g);
  el('stop', { offset: 0, 'stop-color': '#E88C41', 'stop-opacity': 0.5 }, grad); el('stop', { offset: 1, 'stop-color': '#E88C41', 'stop-opacity': 0 }, grad);
  el('path', { d: `M${x} ${y}L${a1[0]} ${a1[1]}A${R0} ${R0} 0 0 1 ${a2[0]} ${a2[1]}Z`, fill: `url(#${id})` }, g);
  for (const q of [a1, a2]) el('line', { x1: x, y1: y, x2: q[0], y2: q[1], class: 'cone-edge' }, g);
  const mid = p(az, R0 * 0.62), tt = el('text', { class: 'cone-lbl', x: mid[0], y: mid[1], 'text-anchor': 'middle', transform: `rotate(${(azDeg - 270).toFixed(1)} ${mid[0]} ${mid[1]})` }, g);
  tt.textContent = `${Math.round(azDeg)}° ${compass8(azDeg)} · ${state.lang === 'en' ? 'sunset' : '日落'} ${SUN_DAYS[d].sunset}`;
}
function drawScale() {
  const kmPerPx = KM_PER_UNIT / cam.s, target = 90 * kmPerPx;
  const nice = [0.05, 0.1, 0.2, 0.5, 1, 2, 3, 5, 10, 20].reduce((b, v) => (v <= target ? v : b), 0.05);
  $('#scale .bar').style.width = (nice / kmPerPx).toFixed(0) + 'px';
  const label = $('#scale span');
  const text = nice < 1 ? '0 — ' + Math.round(nice * 1000) + ' m' : '0 — ' + nice + ' km';
  if (label.textContent !== text) label.textContent = text;
}
