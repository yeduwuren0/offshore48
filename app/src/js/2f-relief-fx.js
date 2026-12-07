// ---------------------------------------------------------------- 2.5D paper-cut relief, living vessels, atmosphere, draggable solar dial
let _cableArch = {};
function setTilt(on) {
  state.tilt = !!on;
  document.body.classList.toggle('tilt-on', state.tilt);
  wrap.classList.toggle('tilt', state.tilt);
  wrap.style.setProperty('--yaw', state.tiltYaw + 'deg');
  applyCam();
  if (typeof renderMapbar === 'function') renderMapbar();
}

function drawRelief(pos) {
  if (!state.tilt) { if (gRelief.firstChild) gRelief.textContent = ''; _cableArch = {}; return; }
  gRelief.textContent = '';
  _cableArch = {};
  const live = new Set(chain().map((c) => c.x.id));
  const focusId = focusItem().id;
  // ground drop-shadows and stem lift for active stops
  for (const id in mkEls) {
    if (!live.has(id) || !pos[id]) continue;
    const [x, y] = pos[id], gate = mkEls[id].s.kind === 'gate';
    el('ellipse', { class: 'pin-shadow', cx: x.toFixed(1), cy: (y + (gate ? 4 : 6)).toFixed(1), rx: gate ? 5 : 9.5, ry: gate ? 2.2 : 4 }, gRelief);
    if (id === focusId) {
      el('line', { class: 'pin-stem', x1: x.toFixed(1), y1: (y + 5).toFixed(1), x2: x.toFixed(1), y2: (y - 10).toFixed(1) }, gRelief);
    }
  }
  // elevated 2.5D parabolic cable-car arch across Xincun Lagoon
  let labeledCable = false;
  for (const l of chain().filter((c) => c.type === 'leg' && c.x.mode === 'cable').map((c) => c.x)) {
    const a = pos[l.from] || screen(P[l.from]), b = pos[l.to] || screen(P[l.to]);
    if (!a || !b) continue;
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 8) continue;
    const lift = clamp(len * 0.3, 18, 52);
    const aTop = [a[0], a[1] - 7], bTop = [b[0], b[1] - 7];
    const ctrl = [(aTop[0] + bTop[0]) / 2, (aTop[1] + bTop[1]) / 2 - lift];
    _cableArch[l.id] = { a: aTop, c: ctrl, b: bTop };
    el('line', { class: 'cable-shadow', x1: a[0].toFixed(1), y1: a[1].toFixed(1), x2: b[0].toFixed(1), y2: b[1].toFixed(1) }, gRelief);
    el('line', { class: 'cable-pylon', x1: a[0].toFixed(1), y1: a[1].toFixed(1), x2: aTop[0].toFixed(1), y2: aTop[1].toFixed(1) }, gRelief);
    el('line', { class: 'cable-pylon', x1: b[0].toFixed(1), y1: b[1].toFixed(1), x2: bTop[0].toFixed(1), y2: bTop[1].toFixed(1) }, gRelief);
    el('path', { class: 'cable-arch', d: `M${aTop[0].toFixed(1)} ${aTop[1].toFixed(1)}Q${ctrl[0].toFixed(1)} ${ctrl[1].toFixed(1)} ${bTop[0].toFixed(1)} ${bTop[1].toFixed(1)}` }, gRelief);
    if (!labeledCable) {
      labeledCable = true;
      const mx = 0.25 * aTop[0] + 0.5 * ctrl[0] + 0.25 * bTop[0], my = 0.25 * aTop[1] + 0.5 * ctrl[1] + 0.25 * bTop[1];
      const lbl = el('text', { class: 'cable-lbl', x: mx.toFixed(1), y: (my - 7).toFixed(1), 'text-anchor': 'middle' }, gRelief);
      lbl.textContent = state.lang === 'en' ? '2.1 km cableway' : '2.1 km 跨海索道';
    }
  }
}

function quadPt(A, C, B, u) {
  const v = 1 - u;
  const x = v * v * A[0] + 2 * v * u * C[0] + u * u * B[0];
  const y = v * v * A[1] + 2 * v * u * C[1] + u * u * B[1];
  const tx = 2 * v * (C[0] - A[0]) + 2 * u * (B[0] - C[0]);
  const ty = 2 * v * (C[1] - A[1]) + 2 * u * (B[1] - C[1]);
  return { x, y, ang: (Math.atan2(ty, tx) * 180) / Math.PI };
}

function renderVessel(xform) {
  const cur = itemAt(state.t);
  if (cur.type !== 'leg') { if (gBoat.firstChild) gBoat.textContent = ''; return; }
  gBoat.textContent = '';
  const l = cur.x, E = legEls[l.id];
  if (!E || !(E.len > 0) || !E.spts) return;
  const k = xform ? xform.k : 1, dx = xform ? xform.dx : 0, dy = xform ? xform.dy : 0;
  const toScr = (q) => (xform ? { x: q.x * k + dx, y: q.y * k + dy, ang: q.ang } : q);
  const dist = E.len * E.p;
  const pt = toScr(sampleLegPt(E, dist));
  let x = pt.x, y = pt.y, ang = pt.ang;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(ang)) return;
  const dark = paletteAt(state.t).dark > 0.45;
  const wet = l.mode === 'ferry' || l.mode === 'cable';
  if (l.mode === 'cable' && state.tilt && _cableArch[l.id]) {
    const ar = _cableArch[l.id], q = quadPt(ar.a, ar.c, ar.b, E.p);
    el('ellipse', { class: 'pin-shadow', cx: pt.x.toFixed(1), cy: pt.y.toFixed(1), rx: 6, ry: 3 }, gBoat);
    x = q.x; y = q.y; ang = q.ang;
  }
  // Glowing comet tail along the last 46 px of traveled path
  if (dist * k > 4 && !(l.mode === 'cable' && state.tilt)) {
    const tailPts = [], steps = 8, startD = Math.max(0, dist - 46 / k);
    for (let i = 0; i <= steps; i++) {
      const q = toScr(sampleLegPt(E, startD + ((dist - startD) * i) / steps));
      tailPts.push(`${q.x.toFixed(1)} ${q.y.toFixed(1)}`);
    }
    el('path', { class: 'nav-tail' + (wet ? ' wet' : ''), d: 'M' + tailPts.join('L') }, gBoat);
  }
  if (l.mode === 'walk') {
    for (let idx = 1; idx <= 3; idx++) {
      const f = toScr(sampleLegPt(E, Math.max(0, dist - (idx * 10) / k)));
      el('circle', { class: 'walk-dot', cx: f.x.toFixed(1), cy: f.y.toFixed(1), r: (3.2 - idx * 0.5).toFixed(1), opacity: (0.85 - idx * 0.2).toFixed(2) }, gBoat);
    }
  }
  // Bold navigation beacon puck (scales harmoniously with zoom)
  const navS = clamp(Math.pow(Math.max(0.7, cam.s) / 3.0, 0.28), 0.78, 1.24);
  const vg = el('g', { class: 'vessel mode-' + l.mode + (wet ? ' wet' : ''), transform: `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${navS.toFixed(3)})` }, gBoat);
  el('circle', { class: 'nav-halo', r: 20 }, vg);
  el('circle', { class: 'nav-puck', r: 12 }, vg);
  const rg = el('g', { transform: `rotate(${ang.toFixed(1)})` }, vg);
  if (l.mode === 'ferry') {
    el('path', { class: 'wake', d: 'M-11 -3L-24 -10M-11 3L-24 10M-15 -2L-27 -6.5M-15 2L-27 6.5' }, rg);
    el('path', { class: 'nav-glyph', d: 'M6.5 0L-4.5 -4.2L-2.5 0L-4.5 4.2Z' }, rg);
  } else if (l.mode === 'cable') {
    el('line', { class: 'hanger', x1: 0, y1: -7, x2: 0, y2: -1 }, vg);
    el('rect', { class: 'cabin', x: -5.5, y: -1, width: 11, height: 7.5, rx: 1.8 }, vg);
  } else {
    if (dark) el('path', { class: 'headlight', d: 'M8 0L44 -15L44 15Z' }, rg);
    el('path', { class: 'nav-glyph', d: 'M6.5 0L-4.5 -4.5L-2 0L-4.5 4.5Z' }, rg);
  }
  // Attached live floating tag right next to the moving vehicle
  const km = legDistanceKm(l);
  const tagTxt = `${state.lang === 'en' ? l.mode_en : l.mode_zh} · ${km >= 0.4 ? km.toFixed(1) + ' km' : l.planned_min + ' min'}`;
  const bx = clamp(x + 16, 12, W - 130), by = clamp(y - 24, 34, H - 30);
  const pill = el('rect', { class: 'nav-pill', x: bx.toFixed(1), y: by.toFixed(1), width: 108, height: 19, rx: 2 }, gBoat);
  const ptTxt = el('text', { class: 'nav-pill-txt', x: (bx + 6).toFixed(1), y: (by + 13).toFixed(1) }, gBoat);
  ptTxt.textContent = tagTxt;
  const wEst = Math.max(66, Math.round(tagTxt.replace(/[^\x00-\xff]/g, 'xx').length * 6.4 + 14));
  pill.setAttribute('width', wEst);
}

const STARS = [[110.12, 18.35], [110.15, 18.33], [110.18, 18.36], [110.14, 18.39], [110.2, 18.41], [110.16, 18.44], [110.11, 18.31], [110.19, 18.32], [110.17, 18.48], [110.19, 18.51], [110.21, 18.37], [110.09, 18.33], [110.07, 18.32]];
let _lastAtmoKey = '';
function drawAtmo() {
  const pal = paletteAt(state.t);
  if (pal.gold <= 0.12 && pal.dark <= 0.45) {
    if (_lastAtmoKey !== '') { _lastAtmoKey = ''; if (gAtmo.firstChild) gAtmo.textContent = ''; }
    return;
  }
  const atmoKey = [Math.round(pal.gold * 10), Math.round(pal.dark * 10), Math.round(cam.cx), Math.round(cam.cy), cam.s.toFixed(2), Math.round(W), Math.round(H)].join('|');
  if (atmoKey === _lastAtmoKey) return;
  _lastAtmoKey = atmoKey;
  gAtmo.textContent = '';
  // golden-hour water shimmer on the two lagoons
  if (pal.gold > 0.12) {
    for (const nm of ['新村潟湖', '黎安潟湖']) {
      const c = centroidOf(nm);
      if (!c) continue;
      const [sx, sy] = screen(project(c[0], c[1]));
      if (sx < -40 || sx > W + 40 || sy < -40 || sy > H + 40) continue;
      for (let i = -1; i <= 1; i++) {
        const w = (20 - Math.abs(i) * 5) * clamp(cam.s / 3, 0.7, 1.8);
        el('line', { class: 'atmo-glint', x1: (sx - w).toFixed(1), y1: (sy + i * 7).toFixed(1), x2: (sx + w).toFixed(1), y2: (sy + i * 7).toFixed(1), opacity: (pal.gold * (0.55 - Math.abs(i) * 0.12)).toFixed(2) }, gAtmo);
      }
    }
  }
  // night-mode stars over open sea + restrained harbor lighthouse beams
  if (pal.dark > 0.45) {
    const op = clamp((pal.dark - 0.45) * 1.6, 0, 0.85);
    STARS.forEach(([lng, lat], idx) => {
      const [sx, sy] = screen(project(lng, lat));
      if (sx < 10 || sx > W - 10 || sy < 10 || sy > H - 10) return;
      el('circle', { class: 'atmo-star', cx: sx.toFixed(1), cy: sy.toFixed(1), r: idx % 3 === 0 ? 1.3 : 0.85, opacity: (op * (0.5 + (idx % 3) * 0.18)).toFixed(2) }, gAtmo);
    });
    const beacons = [['S00', 0], ['S06', 4.5], ['S08', 9]];
    for (const [id, delay] of beacons) {
      if (!P[id]) continue;
      const bp = (posCache && posCache[id]) || screen(P[id]);
      if (!bp || !Number.isFinite(bp[0]) || !Number.isFinite(bp[1])) continue;
      const [bx, by] = bp;
      if (bx < -80 || bx > W + 80 || by < -80 || by > H + 80) continue;
      const bg = el('g', { class: 'atmo-beacon', transform: `translate(${bx.toFixed(1)} ${by.toFixed(1)})` }, gAtmo);
      const beam = el('path', { class: 'atmo-beam', d: 'M0 0L68 -13A70 70 0 0 1 68 13Z', opacity: (op * 0.32).toFixed(2), style: `animation-delay:-${delay}s` }, bg);
      if (id === 'S06') beam.setAttribute('transform', 'rotate(115)');
    }
  }
}

function bindCompass() {
  const box = $('#compass');
  if (!box) return;
  let drag = null;
  const center = () => { const s = box.querySelector('svg'), r = s.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  const ang = (e, c) => (Math.atan2(e.clientY - c[1], e.clientX - c[0]) * 180) / Math.PI;
  box.addEventListener('pointerdown', (e) => {
    const svgEl = e.target.closest('svg');
    if (!svgEl) return;
    e.preventDefault(); e.stopPropagation();
    touch(); stopTimeAnim();
    if (typeof cruiseStop === 'function') cruiseStop();
    const c = center();
    drag = { id: e.pointerId, c, prev: ang(e, c), tickAcc: 0 };
    box.setPointerCapture(e.pointerId);
    box.classList.add('scrubbing');
  });
  box.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const a = ang(e, drag.c);
    let da = a - drag.prev;
    if (da > 180) da -= 360;
    if (da < -180) da += 360;
    drag.prev = a;
    drag.tickAcc += Math.abs(da);
    if (drag.tickAcc >= 8) { drag.tickAcc = 0; if (typeof sndTick === 'function') sndTick(); }
    setT(state.t + da * 2);
  });
  const end = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    drag = null;
    box.classList.remove('scrubbing');
    if (state.follow) tweenCam(focusCam(focusItem().id), 500);
  };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  box.title = tx(['拖动太阳拨动时刻', 'Drag the sun to scrub time']);
}
