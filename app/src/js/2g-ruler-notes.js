// ---------------------------------------------------------------- brass nautical divider ruler + roommate map sticky notes
let _ruler = null; // { aLngLat, bLngLat, aLabel, bLabel, active }

function clientToSvgXY(e) {
  const r = wrap.getBoundingClientRect();
  const sx0 = e.clientX - r.left, sy0 = e.clientY - r.top;
  if (!state.tilt) return [sx0, sy0];
  const d = 1200, ox = W * 0.5, oy = H * 0.62;
  const rx = (36 * Math.PI) / 180, yaw = ((state.tiltYaw != null ? state.tiltYaw : -4) * Math.PI) / 180;
  const sx = sx0 - ox, sy = sy0 - oy;
  const denom = Math.cos(rx) * d + sy * Math.sin(rx);
  if (Math.abs(denom) < 1) return [sx0, sy0];
  const v1 = (sy * d) / denom;
  const z2 = v1 * Math.sin(rx);
  const u1 = (sx * (d - z2)) / d;
  const u2 = u1 / 1.22, v2 = v1 / 1.22;
  const cy = Math.cos(yaw), syaw = Math.sin(yaw);
  return [ox + u2 * cy + v2 * syaw, oy - u2 * syaw + v2 * cy];
}

function snapStopAt(sx, sy) {
  let best = null, bestD = 16;
  const live = new Set(chain().map((c) => c.x.id));
  for (const id of live) {
    if (!P[id] || !posCache || !posCache[id]) continue;
    const [mx, my] = posCache[id], d = Math.hypot(mx - sx, my - sy);
    if (d < bestD) { bestD = d; best = byId[id]; }
  }
  if (best) return { lngLat: ll(best), label: best.no ? `${best.no} ${nameOf(best)}` : nameOf(best) };
  const [ux, uy] = toMap(sx, sy);
  return { lngLat: unproject(ux, uy), label: null };
}

function setRulerMode(on) {
  state.ruler = !!on;
  wrap.classList.toggle('ruler-on', state.ruler);
  if (!state.ruler) clearRuler();
  if (typeof renderMapbar === 'function') renderMapbar();
}

function clearRuler() {
  _ruler = null;
  gRuler.textContent = '';
}

function rulerDown(e) {
  touch(); stopTimeAnim();
  const [sx, sy] = clientToSvgXY(e);
  const a = snapStopAt(sx, sy);
  _ruler = { pid: e.pointerId, aLngLat: a.lngLat, bLngLat: a.lngLat, aLabel: a.label, bLabel: a.label, active: true };
  wrap.setPointerCapture(e.pointerId);
  drawRuler();
}

function rulerMove(e) {
  if (!_ruler || !_ruler.active || e.pointerId !== _ruler.pid) return false;
  const [sx, sy] = clientToSvgXY(e);
  const b = snapStopAt(sx, sy);
  _ruler.bLngLat = b.lngLat;
  _ruler.bLabel = b.label;
  if (typeof sndTick === 'function' && Math.random() < 0.15) sndTick();
  drawRuler();
  return true;
}

function rulerUp(e) {
  if (!_ruler || !_ruler.active || e.pointerId !== _ruler.pid) return false;
  _ruler.active = false;
  const km = haversineKm(_ruler.aLngLat[0], _ruler.aLngLat[1], _ruler.bLngLat[0], _ruler.bLngLat[1]);
  if (km < 0.04) clearRuler();
  else drawRuler();
  return true;
}

function bindRuler() {
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !state.sheet && (_ruler || state.ruler)) {
      e.preventDefault();
      setRulerMode(false);
    }
  });
}

function drawRuler() {
  gRuler.textContent = '';
  if (!_ruler) return;
  const a = screen(project(..._ruler.aLngLat)), b = screen(project(..._ruler.bLngLat));
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
  if (len < 6) return;
  const km = haversineKm(_ruler.aLngLat[0], _ruler.aLngLat[1], _ruler.bLngLat[0], _ruler.bLngLat[1]);
  const brg = bearingDeg(_ruler.aLngLat[0], _ruler.aLngLat[1], _ruler.bLngLat[0], _ruler.bLngLat[1]);
  const dir = compass8(brg);
  // subtle compass rose arc around anchor A
  el('circle', { class: 'ruler-rose', cx: a[0].toFixed(1), cy: a[1].toFixed(1), r: Math.min(len, 42).toFixed(1) }, gRuler);
  // slight bow arc for cartographic divider feel
  const nx = -dy / len, ny = dx / len, bow = clamp(len * 0.08, 4, 20);
  const cx = (a[0] + b[0]) / 2 + nx * bow, cy = (a[1] + b[1]) / 2 + ny * bow;
  el('line', { class: 'ruler-chord', x1: a[0].toFixed(1), y1: a[1].toFixed(1), x2: b[0].toFixed(1), y2: b[1].toFixed(1) }, gRuler);
  el('path', { class: 'ruler-arc', d: `M${a[0].toFixed(1)} ${a[1].toFixed(1)}Q${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}` }, gRuler);
  // 1 km tick marks along chord
  const wholeKm = Math.floor(km);
  for (let k = 1; k <= wholeKm && k <= 25; k++) {
    const u = k / km, tx = a[0] + dx * u, ty = a[1] + dy * u;
    el('line', { class: 'ruler-tick', x1: (tx - nx * 4).toFixed(1), y1: (ty - ny * 4).toFixed(1), x2: (tx + nx * 4).toFixed(1), y2: (ty + ny * 4).toFixed(1) }, gRuler);
  }
  for (const p of [a, b]) {
    el('circle', { class: 'ruler-pt', cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 4.5 }, gRuler);
    el('circle', { class: 'ruler-pt-in', cx: p[0].toFixed(1), cy: p[1].toFixed(1), r: 1.6 }, gRuler);
  }
  // readout pill at midpoint
  const cabMin = Math.max(2, Math.round((km * 1.25 / 35) * 60)), walkMin = Math.max(1, Math.round((km / 4.5) * 60));
  const txt1 = `${km.toFixed(2)} km · ${Math.round(brg)}° ${dir}`;
  const txt2 = state.lang === 'en' ? `straight · est. cab ~${cabMin}m / walk ~${walkMin}m` : `直线 · 约车 ~${cabMin} 分 / 步行 ~${walkMin} 分`;
  const mx = clamp((a[0] + b[0]) / 2, 118, W - 118), my = clamp((a[1] + b[1]) / 2 - 26, 56, H - 46);
  const bg = el('rect', { class: 'ruler-pill', x: (mx - 108).toFixed(1), y: (my - 20).toFixed(1), width: 216, height: 34, rx: 2 }, gRuler);
  const t1 = el('text', { class: 'ruler-t1', x: mx.toFixed(1), y: (my - 5).toFixed(1), 'text-anchor': 'middle' }, gRuler);
  t1.textContent = txt1;
  const t2 = el('text', { class: 'ruler-t2', x: mx.toFixed(1), y: (my + 9).toFixed(1), 'text-anchor': 'middle' }, gRuler);
  t2.textContent = txt2;
  const wMax = Math.max(t1.getComputedTextLength(), t2.getComputedTextLength()) + 20;
  bg.setAttribute('x', (mx - wMax / 2).toFixed(1));
  bg.setAttribute('width', wMax.toFixed(1));
}

// ---------------------------------------------------------------- roommate sticky-note map layer
function shortRoommateQuote(s) {
  const raw = String(s.roommate_en || '').trim();
  if (!raw) return '';
  const m = /^.{18,78}?[.!?](?=\s|$)/.exec(raw);
  if (m) return m[0];
  return raw.length > 76 ? raw.slice(0, 74).trimEnd() + '…' : raw;
}

function drawRoommateNotes(pos) {
  const layer = $('#notelayer');
  if (!layer) return;
  if (!state.notes || state.sheet) { layer.innerHTML = ''; return; }
  const focusId = focusItem().id;
  const liveStops = chain().filter((c) => c.type === 'stop' && c.x.roommate_en).map((c) => c.x);
  liveStops.sort((a, b) => (a.id === focusId ? -1 : b.id === focusId ? 1 : a.arrive - b.arrive));
  // reserved HUD rects so sticky notes never cover controls or markers
  const taken = [];
  for (const sel of ['#mapbar', '#compass', '#mapctl', '#launch', '#cruisehud', '#scale']) {
    const elm = $(sel);
    if (!elm || elm.hidden || elm.classList.contains('gone')) continue;
    const r = elm.getBoundingClientRect(), wr = wrap.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) taken.push([r.left - wr.left - 6, r.top - wr.top - 6, r.right - wr.left + 6, r.bottom - wr.top + 6]);
  }
  for (const id in pos) taken.push([pos[id][0] - 18, pos[id][1] - 18, pos[id][0] + 18, pos[id][1] + 18]);

  const maxNotes = mobile() ? 2 : 5, nw = mobile() ? 168 : 196, nh = 68;
  const offsets = [[22, -74], [-nw - 22, -74], [22, 18], [-nw - 22, 18], [-nw / 2, -nh - 24], [-nw / 2, 24]];
  const placed = [];
  let html = '';
  for (const s of liveStops) {
    if (placed.length >= maxNotes) break;
    const p = pos[s.id];
    if (!p || p[0] < 10 || p[0] > W - 10 || p[1] < 40 || p[1] > H - 20) continue;
    let chosen = null;
    for (const [ox, oy] of offsets) {
      const x = p[0] + ox, y = p[1] + oy;
      if (x < 10 || x + nw > W - 10 || y < 48 || y + nh > H - 14) continue;
      const box = [x, y, x + nw, y + nh];
      if (!taken.some((b) => ov2(box, b) > 0)) { chosen = box; break; }
    }
    if (!chosen) continue;
    taken.push(chosen);
    placed.push(chosen);
    const tilt = ((s.id.charCodeAt(s.id.length - 1) % 3) - 1) * 1.1;
    const tag = s.culture_tag ? `<span class="rnote-tag">${esc(s.culture_tag.en)}</span>` : '';
    const active = s.id === focusId ? ' cur' : '';
    html += `<button class="rnote${active}" data-go="${s.id}" style="left:${chosen[0].toFixed(0)}px;top:${chosen[1].toFixed(0)}px;width:${nw}px;--rt:${tilt}deg">` +
      `<div class="rnote-h"><span class="mono">${esc(s.no || '')} ${esc(s.card_title_en)}</span>${tag}</div>` +
      `<p>${esc(shortRoommateQuote(s))}</p></button>`;
  }
  layer.innerHTML = html;
  layer.querySelectorAll('[data-go]').forEach((b) => (b.onclick = (e) => { e.stopPropagation(); goStop(b.dataset.go, true); }));
}
