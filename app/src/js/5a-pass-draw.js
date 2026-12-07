// ---------------------------------------------------------------- boarding pass: 1080 x 1920 native canvas, front and back
const PASS = { w: 1080, h: 1920, m: 56 };
const TONES = {
  salt: { bg: '#F4EFE6', sea: '#C6DDE0', shallow: '#DCE9EA', coast: '#89AEB5', ink: '#16262E', ink2: '#526872', rule: '#D8D1C4', accent: '#D94E34', teal: '#1E7A72', note: '#EFE5C8', warm: '#C47B1B', row: '#EAE3D5', road: '#CFC4B2' },
  sunset: { bg: '#F7EAD8', sea: '#E6B391', shallow: '#EFCBAE', coast: '#C98B68', ink: '#2A1B15', ink2: '#7A5646', rule: '#E3C8B0', accent: '#C8432B', teal: '#1E7A72', note: '#F0D9B5', warm: '#B36A12', row: '#EEDAC2', road: '#DDBFA2' },
  night: { bg: '#16232B', sea: '#0A141A', shallow: '#0F1C24', coast: '#3A5F72', ink: '#EAE4D7', ink2: '#9DB3BF', rule: '#2B4250', accent: '#E8684A', teal: '#45B0A5', note: '#24323B', warm: '#F2B84B', row: '#1E313C', road: '#2D4656' },
};
const passOpts = { names: '', lang: 'bi', tone: 'salt', tier: 'lean' };
const FS = '"SC Sans","PingFang SC","Microsoft YaHei UI",sans-serif', FZ = '"SC Serif","Songti SC",serif', FN = '"NR",Georgia,serif', FM = '"PM",Consolas,monospace';
function cv(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
// fit text into a width: shrink the font until it fits, never truncate Chinese (Sol: no truncation); ellipsis only as a last resort
function fit(ctx, text, maxW, size, font, minSize) {
  let s = size;
  ctx.font = `${s}px ${font}`;
  while (ctx.measureText(text).width > maxW && s > (minSize || size * 0.7)) { s -= 1; ctx.font = `${s}px ${font}`; }
  if (ctx.measureText(text).width > maxW) { let t = text; while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1); return t + '…'; }
  return text;
}
function wrapText(ctx, text, maxW, lineH, x, y, maxLines) {
  const words = /[　-鿿]/.test(text) ? [...text] : text.split(/(\s+)/);
  let line = '', n = 0;
  for (const w of words) {
    const t = line + w;
    if (ctx.measureText(t).width > maxW && line) { ctx.fillText(line.trim(), x, y); y += lineH; n++; line = w.trimStart(); if (maxLines && n >= maxLines) return y; }
    else line = t;
  }
  if (line) { ctx.fillText(line.trim(), x, y); y += lineH; }
  return y;
}
function drawMiniMap(ctx, x, y, w, h, P_) {
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  ctx.fillStyle = P_.sea; ctx.fillRect(x, y, w, h);
  const ids = ROUTE_IDS.filter((i) => P[i]);
  let [x0, y0, x1, y1] = boundsOf(ids);
  const padp = 40, sc = Math.min((w - padp * 2) / (x1 - x0), (h - padp * 2) / (y1 - y0)), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const T = ([px, py]) => [x + w / 2 + (px - cx) * sc, y + h / 2 + (py - cy) * sc];
  const tracePath = (rings, close) => { ctx.beginPath(); for (const r of rings) { r.forEach((p, i) => { const q = T(project(p[0], p[1])); i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]); }); if (close) ctx.closePath(); } };
  for (const f of G.land) tracePath(f.r, true), ctx.fillStyle = P_.bg, ctx.fill('evenodd'), ctx.strokeStyle = P_.coast, ctx.lineWidth = 1.5, ctx.stroke();
  for (const f of G.water) { tracePath(f.r, true); ctx.fillStyle = P_.shallow; ctx.fill(); ctx.strokeStyle = P_.coast; ctx.lineWidth = 1; ctx.stroke(); }
  ctx.strokeStyle = P_.road; ctx.lineWidth = 1.2;
  for (const r of G.roads) { if (r.k === 'secondary') continue; tracePath([r.c], false); ctx.stroke(); }
  const liveLegs = chain().filter((c) => c.type === 'leg').map((c) => c.x);
  for (const l of liveLegs) {
    const pts = l.coords.map(([lx, ly]) => T(project(lx, ly)));
    ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.lineJoin = ctx.lineCap = 'round';
    if (l.mode === 'ferry' || l.mode === 'cable') { ctx.strokeStyle = P_.teal; ctx.lineWidth = 3; ctx.setLineDash(l.mode === 'cable' ? [10, 4, 3, 4] : []); }
    else if (l.mode === 'walk') { ctx.strokeStyle = P_.ink2; ctx.lineWidth = 3; ctx.setLineDash([1, 6]); }
    else { ctx.strokeStyle = P_.accent; ctx.lineWidth = 3.2; ctx.setLineDash([]); }
    ctx.stroke(); ctx.setLineDash([]);
  }
  const liveStops = chain().filter((c) => c.type === 'stop' && (c.x.kind === 'stop' || c.x.kind === 'origin')).map((c) => c.x);
  for (const s of liveStops) {
    const q = T(P[s.id]), r = 11, sk = state.skipped.has(s.id);
    ctx.save();
    if (sk) ctx.globalAlpha = 0.35;
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 7); ctx.fillStyle = P_.bg; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = P_.ink;
    if (s.coord.precision !== 'exact' || sk) ctx.setLineDash([3, 3]);
    ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = P_.ink; ctx.font = `500 12px ${FM}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(s.no, q[0], q[1] + 0.5);
    ctx.restore();
  }
  // compass with the sunset bearing
  const cx2 = x + w - 52, cy2 = y + 56;
  ctx.strokeStyle = P_.ink2; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(cx2, cy2, 32, 0, 7); ctx.stroke();
  ctx.fillStyle = P_.accent; ctx.beginPath(); ctx.moveTo(cx2, cy2 - 30); ctx.lineTo(cx2 + 4, cy2); ctx.lineTo(cx2 - 4, cy2); ctx.fill();
  const a = SUNSET_AZ * Math.PI / 180; ctx.fillStyle = P_.warm; ctx.beginPath(); ctx.arc(cx2 + Math.sin(a) * 32, cy2 - Math.cos(a) * 32, 5, 0, 7); ctx.fill();
  ctx.fillStyle = P_.ink2; ctx.font = `12px ${FM}`; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillText(Math.round(SUNSET_AZ) + '° WSW', cx2, cy2 + 50);
  ctx.textAlign = 'left'; ctx.fillStyle = P_.ink2; ctx.font = `12px ${FM}`; ctx.fillText('0 — 5 km · © OpenStreetMap contributors', x + 14, y + h - 12);
  ctx.restore();
  ctx.strokeStyle = P_.ink; ctx.lineWidth = 1.5; ctx.strokeRect(x, y, w, h);
}
