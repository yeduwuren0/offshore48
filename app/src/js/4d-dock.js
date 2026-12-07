// ---------------------------------------------------------------- mobile bottom sheet with three docks (peek / half / full)
// Layout contract: on phones the map fills the screen under the top bar; the timeline and the drawer overlay it.
//   dock peek : 136 px   half : 48 dvh   full : 86 dvh      (the 72 px timeline sits on top of whichever dock is active)
const DOCK_PX = { peek: 136, half: 0.48, full: 0.86 };
function sheetPx() {
  if (!mobile()) return 0;
  const h = window.innerHeight;
  return state.dock === 'peek' ? DOCK_PX.peek : Math.round(h * DOCK_PX[state.dock]);
}
function setDock(d, instant) {
  state.dock = d;
  const dr = $('#drawer'), pxv = sheetPx();
  document.documentElement.style.setProperty('--dock', pxv + 'px');
  dr.dataset.dock = d;
  if (!instant) { sizeMap(); const f = focusItem(); if (state.follow) tweenCam(focusCam(f.id), 380); else tweenCam(fitAll(), 380); }
}
function bindDock() {
  const dr = $('#drawer');
  let g = null;
  const down = (e) => {
    if (!mobile()) return;
    const onGrab = e.target.closest('#grab,.tabs');
    const atTop = dr.scrollTop <= 0;
    if (!onGrab && !(atTop && state.dock !== 'peek')) return;
    g = { y: e.clientY, t0: performance.now(), px: sheetPx(), id: e.pointerId, moved: false, onGrab: !!onGrab };
  };
  const move = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const dy = g.y - e.clientY;
    if (!g.moved && Math.abs(dy) < 8) return;
    if (!g.moved && !g.onGrab && dy > 0) { g = null; return; } // inside the body, only a pull-down at scrollTop hands over
    if (!g.moved) { g.moved = true; dr.setPointerCapture(e.pointerId); dr.classList.add('dragging'); }
    const hMax = window.innerHeight * DOCK_PX.full;
    const px = clamp(g.px + dy, DOCK_PX.peek, hMax);
    document.documentElement.style.setProperty('--dock', px + 'px');
    g.cur = px;
  };
  const up = (e) => {
    if (!g || e.pointerId !== g.id) return;
    const x = g; g = null; dr.classList.remove('dragging');
    if (!x.moved) return;
    const v = (x.y - e.clientY) / Math.max(1, performance.now() - x.t0);
    const h = window.innerHeight, stops3 = [['peek', DOCK_PX.peek], ['half', h * DOCK_PX.half], ['full', h * DOCK_PX.full]];
    let best = stops3.reduce((a, b) => (Math.abs(b[1] - x.cur) < Math.abs(a[1] - x.cur) ? b : a))[0];
    const idx = stops3.findIndex((s) => s[0] === best);
    if (Math.abs(v) > 0.35) best = stops3[clamp(idx + (v > 0 ? 1 : -1), 0, 2)][0];
    setDock(best);
  };
  dr.addEventListener('pointerdown', down);
  dr.addEventListener('pointermove', move);
  dr.addEventListener('pointerup', up);
  dr.addEventListener('pointercancel', up);
  $('#mapwrap').addEventListener('pointerdown', (e) => { if (mobile() && state.dock === 'full' && !e.target.closest('#mapctl')) setDock('peek'); });
}
