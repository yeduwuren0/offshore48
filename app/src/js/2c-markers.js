// ---------------------------------------------------------------- overlay part 2: markers, status, label placement
const ICON = {
  taxi: '<path d="M2.5 10.5h11V7.6L11.8 4H4.2L2.5 7.6z"/><circle cx="5" cy="11.6" r="1.3"/><circle cx="11" cy="11.6" r="1.3"/>',
  car: '<path d="M2.5 10.5h11V7.6L11.8 4H4.2L2.5 7.6z"/><circle cx="5" cy="11.6" r="1.3"/><circle cx="11" cy="11.6" r="1.3"/>',
  bus: '<rect x="3" y="2.5" width="10" height="9.5" rx="1.4"/><line x1="3" y1="8" x2="13" y2="8"/><circle cx="5.2" cy="10.2" r=".9"/><circle cx="10.8" cy="10.2" r=".9"/><line x1="4.5" y1="12" x2="4.5" y2="13.5"/><line x1="11.5" y1="12" x2="11.5" y2="13.5"/>',
  ebike: '<circle cx="4.2" cy="11.5" r="2.1"/><circle cx="11.8" cy="11.5" r="2.1"/><path d="M4.2 11.5L7 6.5h3l1.8 5M6 4.5h3"/>',
  walk: '<path d="M6.2 2.6c1.1.1 1.4 1.6 1.1 3S6.3 8 5.5 7.9 4.4 6.5 4.6 5s.6-2.5 1.6-2.4zM5 9.6h1.7l-.3 1.8c-.2.8-1.3.7-1.3-.1zM10.6 6c1 .1 1.3 1.5 1 2.8s-.9 2.2-1.6 2.1-1-1.3-.9-2.7.5-2.3 1.5-2.2zM9.6 12.4h1.6l-.2 1.3c-.2.7-1.2.7-1.3 0z"/>',
  ferry: '<path d="M2.2 10.2h11.6l-1.9 2.6H4.1zM4.2 10.2V7.1h6.9l1.5 3.1M6.6 7.1V4.6h2.8v2.5"/><path d="M1.5 14.6c1.1 0 1.1-.7 2.2-.7s1.1.7 2.2.7 1.1-.7 2.2-.7 1.1.7 2.2.7 1.1-.7 2.2-.7 1.1.7 2.2.7"/>',
  cable: '<path d="M1.5 3.5 14.5 6.5M8 5v3"/><rect x="5.5" y="8" width="5" height="4" rx="1"/>',
  lock: '<rect x="3.5" y="7" width="9" height="6.5" rx="1"/><path d="M5.5 7V5.2a2.5 2.5 0 0 1 5 0V7"/>',
  moon: '<path d="M10.8 2.8a5.3 5.3 0 1 0 2.6 8.4A4.4 4.4 0 0 1 10.8 2.8z"/>',
  coin: '<circle cx="8" cy="8" r="5.5"/><path d="M5.8 5.5 8 8.2l2.2-2.7M8 8.2v3.6M6 9.2h4"/>',
  pin: '<path d="M8 14s4.5-4.3 4.5-7.6a4.5 4.5 0 0 0-9 0C3.5 9.7 8 14 8 14z"/><circle cx="8" cy="6.4" r="1.6"/>',
  anchor: '<circle cx="8" cy="3.5" r="1.6"/><path d="M8 5v8.5M4.5 8.5H11.5M3 10.5c.4 2 2.4 3.3 5 3.3s4.6-1.3 5-3.3"/>',
};
const ico = (k) => `<svg class="ico" viewBox="0 0 16 16">${ICON[k] || ICON.taxi}</svg>`;
const modeIcon = (m) => (ICON[m] ? m : 'taxi');
const LABEL_SIDE = { S00: 's', S14: 'e', S01: 'w', S02: 'w', S03: 'e', S05: 'w', S06: 'w', S07: 'w', S08: 'e', S09: 'n', S10: 'w', S11: 's', S12: 'w', S08a: 'n', S08b: 'e' };
const SIDES = { e: [16, 4, 'start'], w: [-16, 4, 'end'], s: [0, 28, 'middle'], n: [0, -18, 'middle'], se: [12, 22, 'start'], sw: [-12, 22, 'end'], ne: [12, -14, 'start'], nw: [-12, -14, 'end'] };

function _highlightStopLegs(stopId, on) {
  if (typeof gLegs !== 'undefined' && gLegs) gLegs.classList.toggle('hov-dim', !!on);
  for (const id in legEls) {
    const l = byId[id];
    if (!l || !legEls[id] || !legEls[id].g) continue;
    legEls[id].g.classList.toggle('hov-hl', !!(on && (l.from === stopId || l.to === stopId)));
  }
}
function _stopCostBrief(s) {
  if (!s.costs || !s.costs.length) return '';
  let lo = 0, hi = 0;
  for (const c of s.costs) {
    if (c.optional) continue;
    lo += c.min || 0;
    hi += c.max || 0;
  }
  if (hi <= 0) return tx(['免费', 'Free']);
  return lo === hi ? `¥${lo}` : `¥${lo}–${hi}`;
}
function buildOneMarker(s) {
  if (s.kind === 'end' || mkEls[s.id]) return;
  const gate = s.kind === 'gate', alt = altStops.includes(s), approx = s.coord.precision !== 'exact';
  const g = el('g', { class: 'mk' + (gate ? ' gate' : '') + (approx ? ' approx' : '') + (alt ? ' alt' : ''), tabindex: 0, role: 'button' }, gMk);
  const pin = el('g', { class: 'mk-pin' }, g);
  const fx = el('g', { class: 'mk-fx' }, pin);
  if (gate) {
    el('circle', { class: 'mk-hit', r: 12 }, fx);
    el('circle', { class: 'mk-ring', r: 9.5 }, fx);
    el('path', { class: 'dot', d: 'M0 -5.5L5.5 0L0 5.5L-5.5 0Z' }, fx);
  } else {
    el('circle', { class: 'gl', r: 24 }, fx);
    el('circle', { class: 'mk-hit', r: 14 }, fx);
    el('circle', { class: 'mk-ring', r: 12 }, fx);
    if (s.kind === 'origin') { el('circle', { class: 'ring2', r: 12 }, fx); el('circle', { class: 'pulse', r: 8.5 }, fx); el('circle', { class: 'pulse p2', r: 8.5 }, fx); }
    el('circle', { class: 'dot', r: 8.5 }, fx);
    const num = el('text', { class: 'num' }, fx);
    num.textContent = s.no || '';
    const lk = el('g', { class: 'lock', transform: 'translate(3 -16) scale(.82)' }, fx);
    lk.innerHTML = ICON.lock;
  }
  const lbl = el('text', { class: 'lbl' }, g);
  g.addEventListener('click', (e) => { e.stopPropagation(); state.selectedPoi = null; goStop(s.id, true); });
  if (!gate) g.addEventListener('dblclick', (e) => { e.stopPropagation(); if (typeof toggleStamp === 'function') toggleStamp(s.id); });
  g.addEventListener('pointerenter', (e) => {
    s=mkEls[s.id].s;
    if (e.pointerType === 'touch' || typeof tip === 'undefined') return;
    _highlightStopLegs(s.id, true);
    g.classList.add('hovered');
    const st = stopStatus(s, s.arrive || state.t);
    const stBadge = !s.hours ? '' : st.open
      ? `<span class="tip-st ok">${tx(['营业中', 'Open'])}</span>`
      : `<span class="tip-st bad">${tx(['已闭馆', 'Closed'])}</span>`;
    const noTag = gate ? '<span class="tip-no">⚓</span>' : s.no ? `<span class="tip-no">${esc(s.no)}</span>` : '';
    const tm = s.arrive != null && s.depart != null && s.depart > s.arrive
      ? `${hhmm(s.arrive)}–${hhmm(s.depart)}`
      : (s.hours ? (state.lang === 'en' ? s.hours.display_en : s.hours.display_zh) : '');
    const pr = _stopCostBrief(s);
    const meta = [tm, pr].filter(Boolean).join(' · ');
    const oneRaw = state.lang === 'en' ? (s.one_liner_en || '') : (s.one_liner_zh || '');
    const oneTxt = oneRaw.length > 34 ? oneRaw.slice(0, 32) + '…' : oneRaw;
    const act = gate
      ? tx(['点击切换至换乘节点', 'Click to jump to gate'])
      : (state.stamped && state.stamped.has(s.id) ? tx(['✓ 已盖章 · 点击看详情 / 双击取消', '✓ Stamped · Click details']) : tx(['点击查看详情 · 双击盖章', 'Click details · Dbl-click stamp']));
    tip.innerHTML =
      `<div class="tip-h">${noTag}<b>${esc(nameOf(s))}</b>${stBadge}</div>` +
      (meta ? `<div class="tip-meta mono">${esc(meta)}</div>` : '') +
      (oneTxt ? `<div class="tip-one">${esc(oneTxt)}</div>` : '') +
      `<div class="tip-act">${esc(act)}</div>`;
    tip.style.display = 'block';
    if (typeof moveTip === 'function') moveTip(e);
  });
  g.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' && typeof moveTip === 'function') moveTip(e); });
  g.addEventListener('pointerleave', () => {
    _highlightStopLegs(s.id, false);
    g.classList.remove('hovered');
    if (typeof tip !== 'undefined') tip.style.display = 'none';
  });
  g.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); state.selectedPoi = null; goStop(s.id, true); } });
  g.setAttribute('aria-label', s.name_zh + ' ' + s.name_en);
  mkEls[s.id] = { g, pin, fx, lbl, side: LABEL_SIDE[s.id] || 'e', s };
}
function buildMarkers() {
  for (const s of [...stops, ...altStops]) buildOneMarker(s);
  for (const n of nights) {
    const g = el('g', { class: 'night-mk', tabindex: 0, role: 'button' }, gNight);
    g.innerHTML = `<g class="nm-fx"><circle class="mk-hit" r="13"/><g transform="translate(-8 -8)"><path d="${ICON.moon.match(/d="([^"]+)"/)[1]}"/></g><text x="10" y="4"></text></g>`;
    g.addEventListener('click', (e) => { e.stopPropagation(); goNight(n.id); });
    g.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch' || typeof tip === 'undefined') return;
      const nm = state.lang === 'en' ? n.name_en : n.name_zh;
      const costStr = n.cost ? `¥${n.cost.min}–${n.cost.max}${tx(['/人', '/pp'])}` : '';
      tip.innerHTML =
        `<div class="tip-h"><span class="tip-no">☽</span><b>${esc(nm)}</b></div>` +
        (costStr ? `<div class="tip-meta mono">${esc(costStr)}</div>` : '') +
        `<div class="tip-act">${esc(tx(['点击查看夜宿指南', 'Click for lodging notes']))}</div>`;
      tip.style.display = 'block';
      if (typeof moveTip === 'function') moveTip(e);
    });
    g.addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch' && typeof moveTip === 'function') moveTip(e); });
    g.addEventListener('pointerleave', () => { if (typeof tip !== 'undefined') tip.style.display = 'none'; });
    nightEls[n.id] = g;
  }
}
// markers that overlap on screen are pushed apart; displayed positions are shared by markers, legs and labels
function relax(ids, minD) {
  const pos = {};
  const uniq = [...new Set(ids)].filter((id) => P[id] && Number.isFinite(P[id][0]) && Number.isFinite(P[id][1]));
  uniq.forEach((id) => (pos[id] = screen(P[id])));
  const maxIt = (typeof _cvState !== 'undefined' && _cvState.moving) ? 18 : 48;
  for (let it = 0; it < maxIt; it++) {
    let moved = false;
    for (let i = 0; i < uniq.length; i++) for (let j = i + 1; j < uniq.length; j++) {
      const a = pos[uniq[i]], b = pos[uniq[j]];
      if (!a || !b) continue;
      const ga = mkEls[uniq[i]] && mkEls[uniq[i]].s.kind === 'gate', gb = mkEls[uniq[j]] && mkEls[uniq[j]].s.kind === 'gate';
      const need = ga || gb ? minD * 0.6 : minD;
      let dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy);
      if (d >= need) continue;
      if (d < 0.01) { const ang = (i * 2.4 + j) % 6.28; dx = Math.cos(ang); dy = Math.sin(ang); d = 1; }
      const push = (need - d) / 2 + 0.2;
      a[0] -= (dx / d) * push; a[1] -= (dy / d) * push; b[0] += (dx / d) * push; b[1] += (dy / d) * push;
      moved = true;
    }
    if (!moved) break;
  }
  return pos;
}
function markerState(s, t) {
  const st = stopStatus(s, t), focusId = focusItem().id;
  const isCur = s.id === focusId || (s.kind === 'origin' && focusId === 'S13');
  const done = s.kind === 'origin' ? t > START : t >= s.depart;
  return { st, isCur, done: done && !isCur, closed: s.kind !== 'gate' && !st.open && st.kind !== 'always', est: st.est };
}
function paintMarkers(pos, relayout) {
  const t = state.t, tasks = [], dark = paletteAt(t).dark > 0.4;
  const pinS = clamp(Math.pow(Math.max(0.6, cam.s) / 4.0, 0.36), 0.58, 1.48);
  const mkFs = clamp(11 + Math.log2(Math.max(0.8, cam.s)) * 1.25, 10.4, 16);
  const fontSize = (_cvState.moving ? Math.round(mkFs) : mkFs.toFixed(1)) + 'px';
  if (svgOverlay.style.getPropertyValue('--mk-fs') !== fontSize) svgOverlay.style.setProperty('--mk-fs', fontSize);
  const live = new Set(chain().map((c) => c.x.id));
  for (const id in mkEls) {
    const E = mkEls[id], s = E.s;
    if (s.kind === 'end') continue;
    const vis = live.has(id);
    E.g.style.display = vis ? '' : 'none';
    if (!vis) {
      if (E.tL) { E.tL.style.display = 'none'; E.tC.style.display = 'none'; }
      continue;
    }
    const pt = pos[id] || (P[id] ? screen(P[id]) : null);
    if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !P[id]) { E.g.style.display = 'none'; continue; }
    const [x, y] = pt, [x0, y0] = screen(P[id]), m = markerState(s, t);
    const numEl = E.g.querySelector('.num'); if (numEl && s.no != null && numEl.textContent !== String(s.no)) numEl.textContent = s.no;
    const skip = state.skipped.has(id), imp = typeof delayImpactFor === 'function' ? delayImpactFor(id) : null;
    E.g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    if (E.pin) E.pin.setAttribute('transform', `scale(${(m.isCur ? pinS * 1.12 : pinS).toFixed(3)})`);
    E.g.classList.toggle('cur', m.isCur);
    E.g.classList.toggle('done', m.done);
    E.g.classList.toggle('closed', m.closed);
    E.g.classList.toggle('skipped', skip);
    E.g.classList.toggle('delay-miss', !!(imp && (imp.kind === 'miss' || imp.kind === 'sunset')));
    E.g.classList.toggle('delay-tight', !!(imp && imp.kind === 'tight'));
    E.g.classList.toggle('est', !!m.est && !m.closed);
    E.g.classList.toggle('glow', m.st.open && m.st.kind !== 'always' && dark && glowy(s) && s.kind === 'stop');
    const pl = E.g.querySelectorAll('.pulse, .ring2');
    pl.forEach((p) => (p.style.display = s.kind === 'origin' && Math.abs(t - START) < 1 ? '' : 'none'));
    if (Math.hypot(x - x0, y - y0) > 4) {
      if (!E.tL) {
        E.tL = el('line', { class: 'tether' }, gMk);
        E.tC = el('circle', { class: 'tether', r: 1.8, fill: 'var(--ink2)' }, gMk);
      }
      E.tL.style.display = ''; E.tC.style.display = '';
      E.tL.setAttribute('x1', x0.toFixed(1)); E.tL.setAttribute('y1', y0.toFixed(1));
      E.tL.setAttribute('x2', x.toFixed(1));  E.tL.setAttribute('y2', y.toFixed(1));
      E.tC.setAttribute('cx', x0.toFixed(1)); E.tC.setAttribute('cy', y0.toFixed(1));
    } else if (E.tL) {
      E.tL.style.display = 'none'; E.tC.style.display = 'none';
    }
    const ap = s.coord.precision !== 'exact' && s.kind === 'stop' ? (state.lang === 'en' ? ' ≈' : ' 约') : '';
    const zh = s.kind === 'origin' ? '黎安试验区 · 起终点' : s.card_title_zh, en = s.kind === 'origin' ? "Li'an campus · start/finish" : s.card_title_en;
    E.lblHtml = [state.lang === 'en' ? en : zh, ap, state.lang === 'bi' && cam.s >= 2.2 ? en : ''];
    const pri = m.isCur ? 0 : s.kind === 'origin' ? 1 : s.kind === 'gate' ? (cam.s > 6 ? 5 : 99) : 2 + chain().findIndex((c) => c.x.id === id) * 0.01;
    tasks.push({ E, x, y, pri });
  }
  const inMotion = (typeof _cvState !== 'undefined' && _cvState.moving) || (typeof CRUISE !== 'undefined' && CRUISE.on);
  const focusId = focusItem().id, nowMs = performance.now();
  const motionTick = inMotion && (focusId !== _lblFocusPrev || nowMs - _lblLastAt > (_cvState.moving ? 540 : 240));
  if (!_inTransit && (relayout === 'force' || !_lblRan || (!inMotion && relayout) || motionTick || focusId !== _lblFocusPrev)) {
    _lblRan = true;
    _lblDirty = false;
    _lblFocusPrev = focusId;
    if (_lblTimer) { clearTimeout(_lblTimer); _lblTimer = 0; }
    _lblLastAt = nowMs;
    placeLabels(tasks, pos);
  } else if (relayout && !_inTransit && !_cvState.moving) {
    _schedulePlaceLabels(pos);
  }
  for (const id in nightEls) {
    const g = nightEls[id], pt = pos[id] || (P[id] ? screen(P[id]) : null);
    if (!pt || !Number.isFinite(pt[0]) || !Number.isFinite(pt[1])) continue;
    const [x, y] = pt, cur = itemAt(t);
    g.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(pinS * 0.94).toFixed(3)})`);
    const label = g.querySelector('text'), name = state.lang === 'en' ? 'Night ' + id.slice(1) : '宿';
    if (label.textContent !== name) label.textContent = name;
    g.style.opacity = cur.type === 'night' && cur.x.id === id ? 1 : 0.85;
  }
}
let _lblTimer = 0, _lblDirty = false, _lblRan = false, _lblLastAt = 0, _lblFocusPrev = '';
function _schedulePlaceLabels(pos) {
  _lblDirty = true;
  if (_lblTimer) clearTimeout(_lblTimer);
  _lblTimer = setTimeout(() => {
    _lblTimer = 0;
    if (!_lblDirty || !posCache) return;
    _lblDirty = false;
    _lblLastAt = performance.now();
    paintMarkers(posCache, 'force');
  }, 110);
}
function placeLabels(tasks, pos) {
  const boxes = [];
  const pinS = clamp(Math.pow(Math.max(0.6, cam.s) / 4.0, 0.36), 0.58, 1.48);
  const boxR = Math.round(9.5 * pinS + 2);
  for (const id in pos) boxes.push([pos[id][0] - boxR, pos[id][1] - boxR, pos[id][0] + boxR, pos[id][1] + boxR]);
  const ov = (r) => boxes.reduce((s, b) => s + Math.max(0, Math.min(r[2], b[2]) - Math.max(r[0], b[0])) * Math.max(0, Math.min(r[3], b[3]) - Math.max(r[1], b[1])), 0);
  // Batch all writes, then all geometry reads. Candidate positions below
  // are pure arithmetic, so testing eight anchors never forces eight layouts.
  for (const tk of tasks) {
    const E = tk.E, [first, ap, en] = E.lblHtml;
    if (tk.pri >= 99) { E.lbl.textContent = ''; continue; }
    const contentKey = first + '\x00' + ap + '\x00' + en;
    if (contentKey !== E.labelContent || !E.lbl.firstChild) {
      E.labelContent = contentKey;
      E.lbl.textContent = '';
      E.lbl.appendChild(document.createTextNode(first));
      if (ap) {
        const yue = document.createElementNS(NS, 'tspan');
        yue.setAttribute('class', 'yue');
        yue.textContent = ap;
        E.lbl.appendChild(yue);
      }
      if (en) {
        const l2 = document.createElementNS(NS, 'tspan');
        l2.setAttribute('class', 'l2');
        l2.setAttribute('x', '0');
        l2.setAttribute('dy', '1.25em');
        l2.textContent = en;
        E.lbl.appendChild(l2);
        E.secondLine = l2;
      } else {
        E.secondLine = null;
      }
    }
    E.lbl.setAttribute('text-anchor', 'start');
    E.lbl.setAttribute('x', 0); E.lbl.setAttribute('y', 0);
    if (E.secondLine) E.secondLine.setAttribute('x', 0);
  }
  // Cache unscaled SVG geo-label boxes per language so panning avoids redundant getBBox reflows.
  const lblLangKey = state.lang + ':' + (document.fonts ? document.fonts.status : '1');
  const needMeasureGeo = [];
  GEOLBL.forEach((L) => {
    if (L.hiddenByLod) { L.g.style.display = 'none'; L.box = null; return; }
    if (L._mKey !== lblLangKey) { L.g.style.display = ''; needMeasureGeo.push(L); }
  });
  for (const L of needMeasureGeo) {
    L._rawBox = L.g.getBBox();
    L._mKey = lblLangKey;
  }
  GEOLBL.forEach((L) => {
    if (L.hiddenByLod) return;
    const b = L._rawBox, m = /translate\(([-\d.]+) ([-\d.]+)\)(?:\s*scale\(([-\d.]+)\))?/.exec(L.g.getAttribute('transform'));
    const gs = m && m[3] ? +m[3] : 1;
    L.box = m && b && b.width ? [b.x * gs + +m[1] - 2, b.y * gs + +m[2] - 2, (b.x + b.width) * gs + +m[1] + 2, (b.y + b.height) * gs + +m[2] + 2] : null;
  });
  for (const tk of tasks) if (tk.pri < 99) tk.metrics = tk.E.lbl.getBBox();
  // two geographic names may not sit on each other; the earlier one in GEOLBL wins
  const kept = [];
  GEOLBL.forEach((L) => {
    if (!L.box) { L.g.style.display = 'none'; return; }
    const clash = kept.some((k) => ov2(L.box, k) > 0);
    L.g.style.display = clash ? 'none' : '';
    if (!clash) kept.push(L.box);
  });
  boxes.push(...kept);
  tasks.sort((a, b) => a.pri - b.pri);
  const placed = [];
  for (const tk of tasks) {
    const E = tk.E, [first, ap, en] = E.lblHtml;
    if (tk.pri >= 99) continue;
    const order = [E.side, 'e', 'w', 's', 'n', 'se', 'sw', 'ne', 'nw'].filter((v, i, a) => a.indexOf(v) === i);
    let best = null;
    const gap = Math.round(9.5 * pinS + 4);
    const sidePad = (sd) => {
      const [bx, by, anchor] = SIDES[sd];
      const ax = bx > 0 ? gap : bx < 0 ? -gap : 0;
      const ay = (sd === 's' ? gap + 12 : sd === 'n' ? -(gap + 4) : (sd[0] === 'n' ? -(gap + 1) : sd[0] === 's' ? gap + 8 : by));
      return [ax, sd[0] === 'n' && en ? ay - 14 : ay, anchor];
    };
    for (const side of order) {
      const [ax, ay, anchor] = sidePad(side);
      const b = tk.metrics, x = tk.x + ax + b.x - (anchor === 'end' ? b.width : anchor === 'middle' ? b.width / 2 : 0);
      const y = tk.y + ay + b.y;
      const r = [x - 1, y - 1, x + b.width + 1, y + b.height + 1];
      const inside = r[0] > 2 && r[2] < W - 2 && r[1] > 36 && r[3] < H - 2;
      const score = ov(r) + (inside ? 0 : 1e6);
      if (!best || score < best.score) best = { score, side, r };
      if (score === 0) break;
    }
    if (best.score >= 1e6 || (best.score > 0 && tk.pri > 0)) { E.lbl.textContent = ''; continue; }
    const [ax, ay, anchor] = sidePad(best.side);
    E.lbl.setAttribute('text-anchor', anchor); E.lbl.setAttribute('x', ax); E.lbl.setAttribute('y', ay);
    if (E.secondLine) E.secondLine.setAttribute('x', ax);
    boxes.push(best.r); placed.push(best.r);
  }
  // a geographic name still under a placed stop label loses: only the current stop is allowed to sit on top of one
  GEOLBL.forEach((L) => { if (L.box && L.g.style.display !== 'none' && placed.some((b) => ov2(L.box, b) > 0)) L.g.style.display = 'none'; });
}
const ov2 = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
