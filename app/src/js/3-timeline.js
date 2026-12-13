// ---------------------------------------------------------------- 48 h timeline (nights folded to 30 % width)
const track = $('#track'), tl = $('#tlsvg');
const NIGHT_W = 0.3;
let TW = 800, TH = 100;
const PADL = 14, PADR = 18;
function segsOf() { return chain().filter((c) => c.b > c.a).map((c) => ({ a: c.a, b: c.b, w: (c.b - c.a) * (c.type === 'night' ? NIGHT_W : 1) })); }
let SEGS = segsOf(), UTOT = SEGS.reduce((s, g) => s + g.w, 0);
function tx2x(t) {
  let u = 0;
  for (const g of SEGS) {
    if (t >= g.b) { u += g.w; continue; }
    if (t > g.a) u += ((t - g.a) / (g.b - g.a)) * g.w;
    break;
  }
  return PADL + (u / UTOT) * (TW - PADL - PADR);
}
function x2t(x) {
  let u = ((x - PADL) / (TW - PADL - PADR)) * UTOT;
  if (u <= 0) return START;
  for (const g of SEGS) {
    if (u <= g.w) return g.a + (u / g.w) * (g.b - g.a);
    u -= g.w;
  }
  return END;
}
const Y = { day: 13, hr: 27, band: 34, bandH: 40, num: 88 };
let cursorG = null, tlCurLine = null, tlCurRect = null, tlCurText = null, tlDays = [], tlStops = [], tlStopNos = [];
function drawTimeline() {
  SEGS = segsOf(); UTOT = SEGS.reduce((s, g) => s + g.w, 0);
  tlDays = []; tlStops = []; tlStopNos = [];
  const r = track.getBoundingClientRect();
  TW = Math.max(200, r.width); TH = Math.max(60, r.height);
  const compact = TH < 90;
  Y.band = compact ? 22 : 34; Y.bandH = compact ? 30 : 40; Y.num = Y.band + Y.bandH + 13; Y.hr = Y.band - 6;
  tl.setAttribute('viewBox', `0 0 ${TW} ${TH}`);
  tl.textContent = '';
  const defs = el('defs', null, tl);
  const lg = el('linearGradient', { id: 'sky', x1: 0, x2: TW, y1: 0, y2: 0, gradientUnits: 'userSpaceOnUse' }, defs);
  for (let t = START; t <= END; t += 10) el('stop', { offset: (tx2x(t) / TW).toFixed(4), 'stop-color': paletteAt(t).deep }, lg);
  const ht = el('pattern', { id: 'tlhatch', width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  el('rect', { width: 5, height: 5, fill: 'rgba(0,0,0,.14)' }, ht);
  el('line', { x1: 0, y1: 0, x2: 0, y2: 5, stroke: 'rgba(255,255,255,.2)', 'stroke-width': 2 }, ht);
  const x0 = tx2x(START), x1 = tx2x(END);
  el('rect', { x: x0, y: Y.band, width: x1 - x0, height: Y.bandH, fill: 'url(#sky)' }, tl);
  for (const n of nights) {
    const a = tx2x(n.start), b = tx2x(n.end), narrow = (b - a) < 62;
    el('rect', { class: 'tl-night', x: a, y: Y.band, width: b - a, height: Y.bandH }, tl);
    const t1 = el('text', { class: 'tl-nightlbl', x: (a + b) / 2, y: Y.band + Y.bandH / 2 + 4 }, tl);
    t1.textContent = narrow
      ? (state.lang === 'en' ? 'N' + n.id.slice(1) : '宿' + n.id.slice(1))
      : (state.lang === 'en' ? 'NIGHT ' + n.id.slice(1) : n.name_zh.replace('宿 · ', '宿·'));
  }
  for (let d = 0; d < 3; d++) {
    const xm = d === 0 ? x0 : tx2x(d * 1440);
    if (d > 0) el('line', { class: 'tl-mid', x1: xm, x2: xm, y1: 4, y2: Y.band + Y.bandH }, tl);
    const dx = d === 0 ? xm : xm + 4;
    const lbl = el('text', { class: 'tl-day', x: dx, y: Y.day }, tl);
    lbl.textContent = DAYS[d] + ' ' + DATES[d];
    tlDays.push({ el: lbl, x: dx, w: lbl.getComputedTextLength ? lbl.getComputedTextLength() : 54, op: '' });
  }
  for (let t = Math.ceil(START / 120) * 120; t < END; t += 120) {
    if (nights.some((n) => t > n.start && t < n.end)) continue;
    const x = tx2x(t);
    el('line', { class: 'tl-tick', x1: x, x2: x, y1: Y.band - 3, y2: Y.band }, tl);
    if (tod(t) === 0 || compact) continue;
    const h = el('text', { class: 'tl-hr', x, y: Y.hr, 'text-anchor': 'middle' }, tl);
    h.textContent = hhmm(t).slice(0, 2);
  }
  for (let d = 0; d < 3; d++) for (const m of [sunRiseOn(d), sunSetOn(d)]) {
    const t = d * 1440 + m;
    if (t < START || t > END) continue;
    const x = tx2x(t);
    el('path', { class: 'tl-sun', d: `M${x - 4} ${Y.band}L${x + 4} ${Y.band}L${x} ${Y.band + 5}z` }, tl);
  }
  const ly = Y.band + Y.bandH * 0.62;
  for (const c of chain()) {
    if (c.type !== 'leg') continue;
    const l = c.x, a = tx2x(l.depart), b = tx2x(l.arrive);
    if (l.mode === 'ferry') {
      let d = `M${a} ${ly}`;
      for (let x = a; x <= b; x += 1) d += `L${x.toFixed(1)} ${(ly + Math.sin((x - a) / 1.6) * 1.8).toFixed(1)}`;
      el('path', { class: 'tl-leg halo', d }, tl); el('path', { class: 'tl-leg', d }, tl);
    } else {
      const da = l.mode === 'walk' ? '1 2.5' : l.mode === 'cable' ? '7 2 1.5 2' : '4 3';
      el('line', { class: 'tl-leg halo', x1: a, x2: b, y1: ly, y2: ly }, tl);
      el('line', { class: 'tl-leg', x1: a, x2: b, y1: ly, y2: ly, 'stroke-dasharray': da, 'stroke-linecap': l.mode === 'walk' ? 'round' : 'butt' }, tl);
    }
  }
  let lastNum = -99;
  for (const c of chain()) {
    if (c.type === 'leg' || c.type === 'night') continue;
    const s = c.x, a = tx2x(s.arrive), b = Math.max(tx2x(s.depart), a + 3), gate = s.kind === 'gate';
    const skip = state.skipped.has(s.id), imp = typeof delayImpactFor === 'function' ? delayImpactFor(s.id) : null;
    const cls = 'tl-stop' + (gate ? ' gate' : '') + (s.hours && s.hours.confidence === 'estimate' ? ' est' : '') + (skip ? ' skipped' : '') + (imp ? ' warn-' + imp.kind : '');
    const r2 = el('rect', { class: cls, x: s.kind === 'stop' ? a : a - 1.5, y: ly - (gate ? 4 : 6), width: s.kind === 'stop' || gate ? b - a : 3, height: gate ? 8 : 12, rx: 1, 'data-id': s.id }, tl);
    r2.addEventListener('pointerdown', (e) => { e.stopPropagation(); startTlDrag(e, s.id); });
    tlStops.push({ el: r2, s });
    if (imp) {
      const cx = (a + b) / 2, cy = Y.band + 4;
      el('path', { class: 'tl-warn ' + imp.kind, d: `M${cx} ${cy - 3.5}L${cx + 3.5} ${cy}L${cx} ${cy + 3.5}L${cx - 3.5} ${cy}Z` }, tl);
    }
    if (numbered(s) && s.no && (a + b) / 2 - lastNum > 15) {
      lastNum = (a + b) / 2;
      const n = el('text', { class: 'tl-stopno', x: (a + b) / 2, y: Y.num, 'data-id': s.id }, tl);
      n.textContent = s.id === 'S13' ? '' : s.no;
      n.addEventListener('pointerdown', (e) => { e.stopPropagation(); startTlDrag(e, s.id); });
      tlStopNos.push({ el: n, id: s.id });
    }
  }
  if (!compact) {
    const lgnd = el('g', { class: 'tl-lg', transform: `translate(${PADL} ${TH - 8})` }, tl);
    let x = 0;
    for (const [dash, k] of [['', 4], ['4 3', 2], ['wave', 4], ['1 2.5', 6], ['7 2 1.5 2', 0], ['night', 8], ['sun', 10]]) {
      if (dash === 'wave') el('path', { class: 'tl-leg', d: `M${x} -3q2 -3 4 0t4 0t4 0t4 0` }, lgnd);
      else if (dash === 'night') el('rect', { x, y: -7, width: 16, height: 8, fill: 'url(#tlhatch)', stroke: 'var(--rule)' }, lgnd);
      else if (dash === 'sun') el('path', { class: 'tl-sun', d: `M${x + 4} -7L${x + 12} -7L${x + 8} -2z` }, lgnd);
      else if (dash === '' && k === 4) continue;
      else el('line', { class: 'tl-leg', x1: x, x2: x + 16, y1: -3, y2: -3, 'stroke-dasharray': dash, 'stroke-linecap': 'round' }, lgnd);
      const tt = el('text', { class: 'tl-hr', x: x + 21, y: 0 }, lgnd);
      tt.textContent = dash === 'sun' ? tx(['日落 / 日出', 'sunset / sunrise']) : state.lang === 'en' ? UI.legend[k + 1] : UI.legend[k];
      x += 21 + tt.getComputedTextLength() + 16;
    }
  }
  cursorG = el('g', { class: 'tl-cursor' }, tl);
  tlCurLine = el('line', { y1: Y.band - 4, y2: Y.band + Y.bandH + 4 }, cursorG);
  tlCurRect = el('rect', { y: compact ? 0 : 1, height: compact ? 15 : 17, rx: 2 }, cursorG);
  tlCurText = el('text', { y: compact ? 11 : 13 }, cursorG);
  drawCursor();
}
function drawCursor() {
  if (!cursorG) return;
  const x = tx2x(state.t), w = 74, bx = clamp(x - w / 2, 0, TW - w);
  track.setAttribute('aria-valuenow', Math.round(state.t));
  track.setAttribute('aria-valuetext', fmtT(state.t));
  tlCurLine.setAttribute('x1', x.toFixed(1)); tlCurLine.setAttribute('x2', x.toFixed(1));
  tlCurRect.setAttribute('x', bx.toFixed(1)); tlCurRect.setAttribute('width', w);
  tlCurText.setAttribute('x', (bx + w / 2).toFixed(1)); tlCurText.textContent = fmtT(state.t);
  for (let i = 0; i < tlDays.length; i++) {
    const d = tlDays[i], op = (d.x + d.w > bx - 4 && d.x < bx + w + 4) ? '0' : '';
    if (d.op !== op) { d.op = op; d.el.style.opacity = op; }
  }
  const focus = focusItem().id, t = state.t;
  for (let i = 0; i < tlStops.length; i++) {
    const item = tlStops[i], s = item.s, dep = s.kind === 'origin' ? START : s.depart;
    item.el.classList.toggle('done', t >= dep && !(s.kind === 'origin' && t === START));
    item.el.classList.toggle('now', t >= s.arrive && t < s.depart);
  }
  for (let i = 0; i < tlStopNos.length; i++) {
    const n = tlStopNos[i];
    n.el.classList.toggle('cur', n.id === focus);
  }
}
// one pointer handler for the whole track. A press that starts on a stop block is a drag unless it ends without moving:
// then it is a tap and jumps to the stop (Sol M1).
let tlDrag = null;
function tFromEvent(e) {
  const x = e.clientX - (tlDrag ? tlDrag.left : track.getBoundingClientRect().left);
  let t = x2t(x);
  // snap to the nearest arrival only inside a narrow window: 4 px of screen, never more than 12 minutes
  let best = null;
  for (const s of chain().map((c) => c.x).filter((x) => x.arrive != null)) {
    const px = Math.abs(tx2x(s.arrive) - x), mins = Math.abs(s.arrive - t);
    if (px <= 4 && mins <= 12 && (!best || px < best.px)) best = { px, t: s.arrive };
  }
  if (best) t = best.t; else t = Math.round(t / 5) * 5;
  return clamp(t, START, END);
}
function startTlDrag(e, stopId) {
  stopTimeAnim(); touch();
  const hv = $('#tlHover'); if (hv) hv.hidden = true;
  if (CRUISE.on) cruiseStop();
  tlDrag = { left: track.getBoundingClientRect().left, x: e.clientX, y: e.clientY, id: e.pointerId, stopId: stopId || null, moved: false, locked: stopId ? false : true };
  track.setPointerCapture(e.pointerId);
  state.tab = 'stop';
  if (!stopId) setT(tFromEvent(e));
}
function bindTimeline() {
  let hovEl = $('#tlHover');
  if (!hovEl) {
    hovEl = document.createElement('div');
    hovEl.id = 'tlHover';
    hovEl.hidden = true;
    track.appendChild(hovEl);
  }
  const hideHover = () => { if (hovEl) hovEl.hidden = true; };
  track.addEventListener('pointerdown', (e) => { hideHover(); startTlDrag(e, null); });
  track.addEventListener('pointermove', (e) => {
    if (!tlDrag || e.pointerId !== tlDrag.id) {
      if (!tlDrag && e.pointerType !== 'touch') {
        const r = track.getBoundingClientRect();
        const x = e.clientX - r.left;
        if (x >= PADL && x <= TW - PADR) {
          const ht = clamp(Math.round(x2t(x) / 5) * 5, START, END);
          const it = itemAt(ht);
          const lbl = it.type === 'leg' ? (state.lang === 'en' ? it.x.mode_en : it.x.mode_zh)
            : it.type === 'night' ? (state.lang === 'en' ? it.x.name_en : it.x.name_zh)
            : ((it.x.no ? it.x.no + ' ' : '') + nameOf(it.x));
          hovEl.textContent = `${fmtT(ht)} · ${lbl}`;
          hovEl.style.left = clamp(x, 68, Math.max(68, TW - 68)) + 'px';
          hovEl.hidden = false;
        } else {
          hideHover();
        }
      }
      return;
    }
    const dx = e.clientX - tlDrag.x, dy = e.clientY - tlDrag.y;
    if (!tlDrag.moved && Math.hypot(dx, dy) > 4) {
      tlDrag.moved = true;
      if (Math.abs(dy) > Math.abs(dx) * 1.4 && tlDrag.stopId) { tlDrag = null; return; }
    }
    if (tlDrag.moved || tlDrag.locked) {
      const d = tlDrag;
      d.target = tFromEvent(e);
      if (!d.frame) d.frame = requestAnimationFrame(() => {
        d.frame = 0;
        if (d === tlDrag && d.target !== state.t) setT(d.target);
      });
    }
  });
  track.addEventListener('pointerleave', hideHover);
  const end = (e) => {
    if (!tlDrag || e.pointerId !== tlDrag.id) return;
    const d = tlDrag;
    if (d.frame) cancelAnimationFrame(d.frame);
    if (d.timer) clearTimeout(d.timer);
    const target = e.type === 'pointerup' && d.moved ? tFromEvent(e) : d.target;
    tlDrag = null;
    if (d.moved || d.locked) setT(target ?? state.t);
    if (d.stopId && !d.moved) goStop(d.stopId, true);
    else if (state.follow) tweenCam(focusCam(focusItem().id));
  };
  track.addEventListener('pointerup', end);
  track.addEventListener('pointercancel', end);
  track.setAttribute('role', 'slider'); track.setAttribute('tabindex', '0');
  track.setAttribute('aria-label', '时间轴 Timeline');
  track.setAttribute('aria-valuemin', START); track.setAttribute('aria-valuemax', END);
  track.addEventListener('keydown', (e) => {
    const k = { ArrowLeft: -15, ArrowRight: 15, PageDown: -60, PageUp: 60, Home: START - state.t, End: END - state.t }[e.key];
    if (k == null) return;
    e.preventDefault(); e.stopPropagation(); touch(); stopTimeAnim();
    setT(state.t + (e.shiftKey ? k * 4 : k));
  });
}
