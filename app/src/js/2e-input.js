// ---------------------------------------------------------------- map input (smooth inertial pan, spring wheel zoom, pinch)
let _inertiaRaf = 0, _wheelRaf = 0, _zoomTarget = null;
function stopCamInertia() {
  if (_inertiaRaf) { cancelAnimationFrame(_inertiaRaf); _inertiaRaf = 0; }
  if (_wheelRaf) { cancelAnimationFrame(_wheelRaf); _wheelRaf = 0; }
  _zoomTarget = null;
}
function zoomAt(f, x, y) {
  const [minS, maxS] = camZoomLimits();
  const s = clamp(cam.s * f, minS, maxS);
  if (Math.abs(s - cam.s) < 1e-5) return;
  const [mx, my] = toMap(x, y);
  setCam({ s, cx: mx - (x - W / 2) / s, cy: my - (y - H / 2) / s });
}
function zoomAnimate(factor, x, y, ms) {
  const [minS, maxS] = camZoomLimits();
  const s = clamp(cam.s * factor, minS, maxS);
  const [mx, my] = toMap(x, y);
  tweenCam({ s, cx: mx - (x - W / 2) / s, cy: my - (y - H / 2) / s }, ms || 220);
}
function sizeMap() {
  const r = wrap.getBoundingClientRect();
  W = Math.max(200, r.width); H = Math.max(150, r.height);
}
function bindMap() {
  const pts = new Map();
  let drag = null, pinch = null, panRaf = 0, pendingCam = null;
  const schedulePanCam = (next) => {
    pendingCam = next;
    if (panRaf) return;
    panRaf = requestAnimationFrame(() => {
      panRaf = 0;
      if (pendingCam) { setCam(pendingCam); pendingCam = null; }
    });
  };
  const startInertia = (vx0, vy0) => {
    stopCamInertia();
    let vx = clamp(vx0, -2.6, 2.6), vy = clamp(vy0, -2.6, 2.6);
    let lastT = performance.now();
    const step = (now) => {
      const dt = Math.min(34, Math.max(4, now - lastT));
      lastT = now;
      const decay = Math.pow(0.915, dt / 16);
      vx *= decay; vy *= decay;
      if (Math.hypot(vx, vy) < 0.025 || drag || pinch) { _inertiaRaf = 0; return; }
      const tiltY = state.tilt ? 1 / 0.88 : 1;
      setCam({ cx: cam.cx - (vx * dt) / cam.s, cy: cam.cy - (vy * dt * tiltY) / cam.s });
      _inertiaRaf = requestAnimationFrame(step);
    };
    _inertiaRaf = requestAnimationFrame(step);
  };
  const stepWheelZoom = () => {
    let lastT = performance.now();
    const step = (now) => {
      if (!_zoomTarget) { _wheelRaf = 0; return; }
      const dt = Math.min(34, Math.max(4, now - lastT));
      lastT = now;
      const diff = Math.abs(Math.log(_zoomTarget.s / cam.s));
      if (diff < 0.002) {
        const z = _zoomTarget; _zoomTarget = null; _wheelRaf = 0;
        const [mx, my] = toMap(z.ax, z.ay);
        setCam({ s: z.s, cx: mx - (z.ax - W / 2) / z.s, cy: my - (z.ay - H / 2) / z.s });
        return;
      }
      const alpha = 1 - Math.exp(-dt * 0.019);
      const nextS = Math.exp(Math.log(cam.s) + Math.log(_zoomTarget.s / cam.s) * alpha);
      const [mx, my] = toMap(_zoomTarget.ax, _zoomTarget.ay);
      setCam({ s: nextS, cx: mx - (_zoomTarget.ax - W / 2) / nextS, cy: my - (_zoomTarget.ay - H / 2) / nextS });
      _wheelRaf = requestAnimationFrame(step);
    };
    if (!_wheelRaf) _wheelRaf = requestAnimationFrame(step);
  };
  wrap.addEventListener('pointerdown', (e) => {
    if (e.target.closest('#launch,#sheet,#mapctl,#sheetdock,#mapbar,#explorepop,#ghostcard,#toolrail,#delaypop,#cruisehud,#compass,#notelayer,#lensui,#ferrydock,#deppop,#stampbar,#sonarpop,#storyfork,#storybar')) return;
    stopCamInertia();
    if (typeof portalPointerDown === 'function' && portalPointerDown(e)) { e.preventDefault(); return; }
    if ((e.shiftKey || state.ruler) && typeof rulerDown === 'function') { e.preventDefault(); rulerDown(e); return; }
    if (e.target.closest('.mk,.night-mk,.epoi')) return;
    if (camAnim) { cancelAnimationFrame(camAnim); camAnim = null; }
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    wrap.setPointerCapture(e.pointerId);
    const now = performance.now();
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, lx: e.clientX, ly: e.clientY, t: now, vx: 0, vy: 0, cx: cam.cx, cy: cam.cy, moved: false };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), s: cam.s }; drag = null; }
  });
  wrap.addEventListener('pointermove', (e) => {
    if (typeof portalPointerMove === 'function' && portalPointerMove(e)) return;
    if (typeof rulerMove === 'function' && rulerMove(e)) return;
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && pts.size === 2) {
      const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]), r = wrap.getBoundingClientRect();
      zoomAt((pinch.s * d / pinch.d) / cam.s, (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top);
      state.follow = false; touch();
      return;
    }
    if (!drag) return;
    const now = performance.now(), dt = Math.max(4, now - drag.t);
    const mdx = e.clientX - drag.lx, mdy = e.clientY - drag.ly;
    drag.vx = drag.vx * 0.58 + (mdx / dt) * 0.42;
    drag.vy = drag.vy * 0.58 + (mdy / dt) * 0.42;
    drag.lx = e.clientX; drag.ly = e.clientY; drag.t = now;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(dx) + Math.abs(dy) > 3) { drag.moved = true; wrap.classList.add('dragging'); state.follow = false; touch(); }
    const tiltY = state.tilt ? 1 / 0.88 : 1;
    schedulePanCam({ cx: drag.cx - dx / cam.s, cy: drag.cy - (dy * tiltY) / cam.s });
  });
  const end = (e) => {
    if (typeof portalPointerUp === 'function') portalPointerUp();
    if (typeof rulerUp === 'function' && rulerUp(e)) return;
    const d0 = drag;
    const wasCleanTap = d0 && !d0.moved && e.type === 'pointerup' && e.button === 0 && !e.shiftKey && !e.target.closest('.mk,.night-mk,.epoi,#launch,#sheet,#mapbar,#toolrail,#compass,#lensui,#ferrydock,#deppop,#stampbar,#storyfork');
    if (wasCleanTap && typeof emitSonarPing === 'function') {
      const r = wrap.getBoundingClientRect();
      emitSonarPing(e.clientX - r.left, e.clientY - r.top);
    }
    pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (!pts.size) { drag = null; wrap.classList.remove('dragging'); }
    const red = typeof _reduceMotion !== 'undefined' ? _reduceMotion : false;
    if (d0 && d0.moved && !pts.size && !red && e.type === 'pointerup' && performance.now() - d0.t < 85 && Math.hypot(d0.vx, d0.vy) > 0.16) {
      startInertia(d0.vx, d0.vy);
    }
  };
  wrap.addEventListener('pointerup', end);
  wrap.addEventListener('pointercancel', end);
  wrap.addEventListener('wheel', (e) => {
    if (e.target.closest('#sheet,#deppop,#ferrydock,#delaypop,#launch,#explorepop,#storyfork,#stampbar,#mapbar,#toolrail,#cruisehud')) return;
    e.preventDefault();
    const r = wrap.getBoundingClientRect();
    const [ax, ay] = (state.tilt && typeof clientToSvgXY === 'function') ? clientToSvgXY(e) : [e.clientX - r.left, e.clientY - r.top];
    const f = Math.exp(-clamp(e.deltaY, -140, 140) * 0.0022);
    state.follow = false;
    if (typeof _reduceMotion !== 'undefined' && _reduceMotion) { zoomAt(f, ax, ay); return; }
    const [minS, maxS] = camZoomLimits();
    const baseS = _zoomTarget ? _zoomTarget.s : cam.s;
    _zoomTarget = { s: clamp(baseS * f, minS, maxS), ax, ay };
    stepWheelZoom();
  }, { passive: false });
  $('#zIn').onclick = () => zoomAnimate(1.5, W / 2, H / 2, 220);
  $('#zOut').onclick = () => zoomAnimate(1 / 1.5, W / 2, H / 2, 220);
  $('#zFit').onclick = () => { state.follow = false; state.scrollDay = null; document.querySelectorAll('#drawer .day[data-day]').forEach((elD) => elD.classList.remove('active-day')); if (typeof requestOverlay === 'function') requestOverlay(); tweenCam(fitAll(), 420); };
}
