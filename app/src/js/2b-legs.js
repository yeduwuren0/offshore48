// ---------------------------------------------------------------- overlay part 1: legs (follow roads), per-mode styling, progress
const svgOverlay = $('#overlay');
const gGratL = el('g', null, svgOverlay), gAtmo = el('g', { class: 'atmo' }, svgOverlay), gGeoL = el('g', null, svgOverlay),
  gExplore = el('g', { class: 'explore-pois' }, svgOverlay), gGhost = el('g', { class: 'ghost-preview' }, svgOverlay),
  gLegs = el('g', null, svgOverlay), gRelief = el('g', { class: 'relief-fx' }, svgOverlay),
  gSolar = el('g', null, svgOverlay), gNight = el('g', null, svgOverlay), gMk = el('g', null, svgOverlay),
  gBoat = el('g', { class: 'boat' }, svgOverlay), gRuler = el('g', { class: 'ruler' }, svgOverlay);
const legEls = {}, mkEls = {}, nightEls = {}, customLegs = [];
// per-mode look: [upcoming width, done width, dash, base class]
const LEGSTYLE = {
  taxi: { dash: '6 4', w0: 1.7, w1: 2.6 }, walk: { dash: '0.1 5', w0: 2.1, w1: 2.6 }, ferry: { dash: '', w0: 1.8, w1: 2.4 }, cable: { dash: '9 3 2 3', w0: 1.6, w1: 2.2 },
};
const allLegs = () => [...legs, ...altLegs, ...customLegs];
function buildOneLeg(l) {
  if (legEls[l.id]) return;
  const straightEst = l.routed === false && l.mode !== 'ferry' && l.mode !== 'cable';
  const g = el('g', { class: 'legg mode-' + l.mode + (altLegs.includes(l) ? ' alt' : '') + (straightEst ? ' straight-est' : '') }, gLegs);
  const hl = el('path', { class: 'leg hl' }, g);
  const base = el('path', { class: 'leg base' }, g);
  const done = el('path', { class: 'leg done' }, g);
  const dir = el('path', { class: 'leg-dir', d: 'M-3.4 -2.5 L2.4 0 L-3.4 2.5' }, g);
  const hit = el('path', { class: 'leg hit' }, g);
  const st = LEGSTYLE[l.mode] || LEGSTYLE.taxi;
  base.setAttribute('stroke-dasharray', straightEst ? '2.5 5' : st.dash);
  base.setAttribute('stroke-width', st.w0);
  done.setAttribute('stroke-width', st.w1);
  if (l.mode === 'ferry' || l.mode === 'cable') { base.classList.add('wet'); done.classList.add('wet'); dir.classList.add('wet'); }
  hit.addEventListener('pointerenter', (e) => showTip(l, e, hl));
  hit.addEventListener('pointermove', moveTip);
  hit.addEventListener('pointerleave', () => hideTip(hl));
  hit.addEventListener('click', (e) => { e.stopPropagation(); goStop(l.to, true); });
  legEls[l.id] = { g, base, done, dir, hit, hl, len: 0, pts: l.coords.map(([x, y]) => project(x, y)) };
}
function buildLegs() {
  for (const l of allLegs()) buildOneLeg(l);
}
// screen path of a leg, with its ends moved to the displayed (relaxed) marker positions
function _ptsLenAndCum(spts) {
  const n = spts.length, cdist = new Float64Array(n);
  let len = 0;
  for (let i = 1; i < n; i++) {
    len += Math.hypot(spts[i][0] - spts[i - 1][0], spts[i][1] - spts[i - 1][1]);
    cdist[i] = len;
  }
  return { cdist, len };
}
function sampleLegPt(E, dist) {
  const pts = E.spts, c = E.cdist;
  if (!pts || !pts.length) return { x: 0, y: 0, ang: 0 };
  if (pts.length === 1 || !(E.len > 0)) return { x: pts[0][0], y: pts[0][1], ang: 0 };
  const d = clamp(dist, 0, E.len);
  let i = 1;
  while (i < c.length - 1 && c[i] < d) i++;
  const d0 = c[i - 1], seg = Math.max(0.0001, c[i] - d0), u = clamp((d - d0) / seg, 0, 1);
  const a = pts[i - 1], b = pts[i];
  return {
    x: a[0] + (b[0] - a[0]) * u,
    y: a[1] + (b[1] - a[1]) * u,
    ang: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI,
  };
}
function legD(l, a, b) {
  const E = legEls[l.id], pts = E.pts.map((p) => screen(p));
  if (a) pts[0] = a;
  if (b) pts[pts.length - 1] = b;
  let spts = pts;
  if (l.mode === 'ferry') spts = wavePts(pts[0], pts[pts.length - 1]);
  else if (l.mode === 'cable') spts = [pts[0], pts[pts.length - 1]];
  E.spts = spts;
  const { cdist, len } = _ptsLenAndCum(spts);
  E.cdist = cdist;
  E.len = len;
  let d = 'M' + spts[0][0].toFixed(1) + ' ' + spts[0][1].toFixed(1);
  for (let i = 1; i < spts.length; i++) d += 'L' + spts[i][0].toFixed(1) + ' ' + spts[i][1].toFixed(1);
  return d;
}
function wavePts(a, b) {
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (len < 4) return [a, b];
  const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len, N = Math.max(10, Math.round(len / 3)), pts = [];
  for (let i = 0; i <= N; i++) {
    const u = i / N, w = Math.sin(u * len / 4.4) * 2.2 * Math.min(1, len / 28) * Math.min(1, u * 6, (1 - u) * 6);
    pts.push([a[0] + (b[0] - a[0]) * u + nx * w, a[1] + (b[1] - a[1]) * u + ny * w]);
  }
  return pts;
}
function legProgress(l, t) { return t >= l.arrive ? 1 : t <= l.depart ? 0 : (t - l.depart) / (l.arrive - l.depart); }
// day focus: legs of other days fade, legs of the current branch stay
function drawLegs(pos, relayout, fastTransform, xform) {
  const cur = itemAt(state.t), curDay = (state.tab === 'log' && state.scrollDay != null) ? state.scrollDay : dayOf(state.t);
  const ch = chain();
  if (!ch._liveSet) {
    const s = new Set();
    for (let i = 0; i < ch.length; i++) if (ch[i].type === 'leg') s.add(ch[i].x.id);
    ch._liveSet = s;
  }
  const live = ch._liveSet;
  const k = xform ? xform.k : 1;
  const legMul = clamp(0.76 + Math.log2(Math.max(0.85, cam.s)) * 0.22, 0.76, 1.55);
  for (const l of allLegs()) {
    const E = legEls[l.id], show = live.has(l.id);
    E.g.style.display = show ? '' : 'none';
    if (!show) continue;
    const st = LEGSTYLE[l.mode] || LEGSTYLE.taxi;
    if (!fastTransform && (relayout || !E.spts)) {
      const d = legD(l, pos[l.from], pos[l.to]);
      E.base.setAttribute('d', d);
      E.done.setAttribute('d', d);
      E.hit.setAttribute('d', d);
      E.hl.setAttribute('d', d);
      E.base.setAttribute('stroke-width', (st.w0 * legMul).toFixed(2));
      E.done.setAttribute('stroke-width', (st.w1 * legMul).toFixed(2));
      if (E.dir) {
        if (E.len >= 58) {
          const mid = sampleLegPt(E, E.len * 0.52);
          E.dir.style.display = '';
          E.dir.setAttribute('transform', `translate(${mid.x.toFixed(1)} ${mid.y.toFixed(1)}) rotate(${mid.ang.toFixed(1)})`);
        } else {
          E.dir.style.display = 'none';
        }
      }
    }
    const p = legProgress(l, state.t);
    E.p = p;
    if (E.dir) E.dir.classList.toggle('passed', p >= 0.52);
    if (p <= 0) {
      E.done.style.display = 'none';
    } else {
      E.done.style.display = '';
      if (p >= 0.9999) {
        E.done.removeAttribute('stroke-dasharray');
      } else {
        E.done.setAttribute('stroke-dasharray', `${(E.len * p * k).toFixed(1)} ${(E.len * k + 10).toFixed(1)}`);
      }
    }
    const sameDay = dayOf(l.depart) === curDay || (cur.type === 'leg' && cur.x.id === l.id);
    E.g.classList.toggle('dim', !sameDay);
    E.g.classList.toggle('now', cur.type === 'leg' && cur.x.id === l.id);
  }
}
// leg tooltip
const tip = document.createElement('div');
tip.id = 'tip';
wrap.appendChild(tip);
function legTip(l) {
  const c = l.cost, est = c.confidence === 'estimate' ? '≈' : '';
  const cost = c.max === 0 ? tx(['免费', 'free']) : est + range(c.min, c.max) + tx(['/人', ' pp']);
  const straightTag = l.routed === false && l.mode !== 'ferry' && l.mode !== 'cable' ? tx([' · 直线估算', ' · straight-line est.']) : '';
  return `${state.lang === 'en' ? l.mode_en : l.mode_zh} · ${tx(UI.planned)} ${l.planned_min} min · ${cost}${straightTag}`;
}
function showTip(l, e, hl) {
  tip.innerHTML = `<div class="tip-meta mono">${esc(legTip(l))}</div>`;
  tip.style.display = 'block';
  if (hl && hl.parentNode) hl.parentNode.classList.add('leg-hov');
  moveTip(e);
}
function moveTip(e) {
  const r = wrap.getBoundingClientRect();
  const tw = tip.offsetWidth || 210, th = tip.offsetHeight || 56;
  let x = e.clientX - r.left + 14, y = e.clientY - r.top - th - 12;
  if (x + tw > r.width - 10) x = Math.max(10, e.clientX - r.left - tw - 14);
  if (y < 10) y = Math.min(r.height - th - 10, e.clientY - r.top + 18);
  tip.style.left = Math.round(x) + 'px';
  tip.style.top = Math.round(y) + 'px';
}
function hideTip(hl) { tip.style.display = 'none'; if (hl && hl.parentNode) hl.parentNode.classList.remove('leg-hov'); }
