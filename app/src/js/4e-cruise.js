// ---------------------------------------------------------------- auto-cruise: turn-by-turn follow-cam playback across the 48h
const CRUISE = { on: false, raf: null, last: 0, dwellUntil: 0, itemKey: null };
const CRUISE_DWELL_MS = 2000;
const cruiseReduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function legMapPoint(l, p) {
  if (l._projCoords !== l.coords) {
    const pts = (l.coords || []).map(([lng, lat]) => project(lng, lat));
    let total = 0;
    const segs = [];
    for (let i = 1; i < pts.length; i++) {
      const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
      segs.push(d); total += d;
    }
    l._projCoords = l.coords;
    l._projPts = pts;
    l._projSegs = segs;
    l._projTot = total;
  }
  const pts = l._projPts, segs = l._projSegs, total = l._projTot;
  if (!pts.length) return [cam.cx, cam.cy];
  if (pts.length === 1 || total < 1e-6) return pts[0];
  let target = clamp(p, 0, 1) * total;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const u = segs[i] > 1e-6 ? target / segs[i] : 0;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u];
    }
    target -= segs[i];
  }
  return pts[pts.length - 1];
}

function cruiseCam() {
  const it = itemAt(state.t);
  if (it.type === 'leg') {
    const l = it.x, km = legDistanceKm(l);
    const [vx, vy] = legMapPoint(l, legProgress(l, state.t));
    const s = clamp(10.2 - km * 0.25, mobile() ? 4.2 : 5.6, mobile() ? 8.2 : 11.0);
    return clampCam({ cx: vx, cy: vy, s });
  }
  if (it.type === 'night') return fitAll();
  return clampCam(focusCam(it.x.id));
}
function cruiseNextEdge(t) {
  let best = null;
  for (const it of chain()) if (it.a > t + 1e-6 && (best == null || it.a < best)) best = it.a;
  return best;
}

function cumulativeTelemetry(t) {
  let km = 0, spend = 0, stopIdx = 0, stopTotal = 0;
  const isComfort = state.tier === 'comfort';
  for (const it of chain()) {
    if (it.type === 'leg') {
      const p = legProgress(it.x, t);
      km += legDistanceKm(it.x) * p;
      if (t >= it.x.depart) spend += isComfort ? it.x.cost.max : it.x.cost.min;
    } else if (it.type === 'night') {
      if (t >= it.x.start) spend += isComfort ? it.x.cost.max : it.x.cost.min;
    } else if (it.type === 'stop' && it.x.kind === 'stop') {
      stopTotal++;
      if (t >= it.x.arrive) {
        stopIdx++;
        if (!state.skipped.has(it.x.id)) {
          for (const c of it.x.costs || []) spend += isComfort ? c.max : ((c.optional || c.water) ? 0 : c.min);
        }
      }
    }
  }
  return { km, spend, stopIdx, stopTotal };
}

let _hudRefs = null, _hudLastAt = 0, _hudKey = '';
function _ensureCruiseHud(hud) {
  if (_hudRefs && hud.firstElementChild) return _hudRefs;
  hud.innerHTML =
    `<div class="ch-top">` +
      `<span class="ch-ico" id="chIco"></span>` +
      `<span class="mono" id="chDay"></span>` +
      `<span class="mono" id="chKm"></span>` +
      `<span class="mono" id="chSpend"></span>` +
      `<button id="cruiseTilt" class="ch-spd" title="2.5D">2.5D</button>` +
      `<button id="cruiseFol" class="ch-spd"></button>` +
      `<button id="cruiseSpd" class="ch-spd mono"></button>` +
      `<button id="cruiseNext" class="ch-spd">⏭</button>` +
    `</div>` +
    `<div class="ch-cap"><span class="ch-main" id="chMain"></span><span class="ch-sub" id="chSub"></span></div>` +
    `<div class="ch-bar"><i id="chBar"></i></div>`;
  _hudRefs = {
    ico: $('#chIco'), day: $('#chDay'), km: $('#chKm'), spend: $('#chSpend'),
    tilt: $('#cruiseTilt'), fol: $('#cruiseFol'), spd: $('#cruiseSpd'), next: $('#cruiseNext'),
    main: $('#chMain'), sub: $('#chSub'), bar: $('#chBar'),
  };
  _hudRefs.tilt.onclick = (e) => { e.stopPropagation(); if (typeof setTilt === 'function') setTilt(!state.tilt); renderCruiseHud(true); };
  _hudRefs.spd.onclick  = (e) => { e.stopPropagation(); state.cruiseSpeed = state.cruiseSpeed === 1 ? 2 : state.cruiseSpeed === 2 ? 0.5 : 1; renderCruiseHud(true); };
  _hudRefs.fol.onclick  = (e) => { e.stopPropagation(); state.navFollow = !state.navFollow; renderCruiseHud(true); };
  _hudRefs.next.onclick = (e) => { e.stopPropagation(); const ed = cruiseNextEdge(state.t); if (ed != null) { setT(ed); CRUISE.dwellUntil = performance.now() + 900; renderCruiseHud(true); } };
  return _hudRefs;
}
function renderCruiseHud(force) {
  const hud = $('#cruisehud');
  if (!hud) return;
  if (!CRUISE.on) { hud.hidden = true; return; }
  hud.hidden = false;
  const now = performance.now();
  const curKey = CRUISE.itemKey + '|' + state.lang + '|' + state.tier + '|' + state.tilt + '|' + state.navFollow + '|' + state.cruiseSpeed;
  if (!force && curKey === _hudKey && now - _hudLastAt < 110) return;
  _hudLastAt = now;
  _hudKey = curKey;
  const H = _ensureCruiseHud(hud);
  const it = itemAt(state.t), tel = cumulativeTelemetry(state.t), L = state.lang;
  const day = dayOf(state.t) + 1;
  let cap = '', sub = '', pct = 0, modeIco = 'taxi';
  if (it.type === 'leg') {
    const l = it.x, dest = byId[l.to], p = legProgress(l, state.t);
    pct = Math.round(p * 100);
    modeIco = modeIcon(l.mode);
    const mode = L === 'en' ? l.mode_en : l.mode_zh;
    const toNm = dest ? (L === 'en' ? (dest.card_title_en || dest.name_en || '') : (dest.card_title_zh || dest.name_zh || '')) : '';
    const remKm = Math.max(0, legDistanceKm(l) * (1 - p)).toFixed(1);
    const remMin = Math.max(1, Math.round(l.planned_min * (1 - p)));
    const sts = (l.streets && l.streets.length) ? l.streets : (typeof matchRoadNames === 'function' ? (l.streets = matchRoadNames(l.coords)) : []);
    const via = sts.length ? (L === 'en' ? 'Via ' + sts.slice(0, 2).join(' → ') + ' · ' : '沿 ' + sts.slice(0, 2).join(' → ') + ' · ') : '';
    cap = `${via}${tx([`前往 ${toNm}`, `To ${toNm}`])}`;
    sub = `${mode} · ${tx([`余 ${remKm} km · 约 ${remMin} 分`, `${remKm} km · ~${remMin} min left`])}`;
  } else if (it.type === 'night') {
    modeIco = 'moon'; pct = 100;
    cap = `${L === 'en' ? it.x.name_en : it.x.name_zh}`;
    sub = tx(['夜间快进 · 休整至次日晨', 'Night fast-forward']);
  } else {
    const s = it.x;
    modeIco = 'pin'; pct = 100;
    cap = L === 'en' ? (s.card_title_en || s.name_en) : (s.card_title_zh || s.name_zh);
    const line2 = L === 'en' ? (s.roommate_en ? shortRoommateQuote(s) : s.one_liner_en) : (s.one_liner_zh || '');
    sub = line2 || '';
  }
  if (H.ico.dataset.m !== modeIco) { H.ico.dataset.m = modeIco; H.ico.innerHTML = ico(modeIco); }
  H.day.textContent = `DAY ${day} · ${pad(tel.stopIdx)}/${pad(tel.stopTotal)}`;
  H.km.textContent = `${tel.km.toFixed(1)} km`;
  H.spend.textContent = `≈¥${money(tel.spend)}`;
  H.tilt.classList.toggle('on', !!state.tilt);
  H.fol.textContent = tx(state.navFollow ? UI.followLock : UI.followFree);
  H.spd.textContent = `${state.cruiseSpeed}×`;
  H.main.textContent = cap;
  H.sub.textContent = sub;
  H.sub.style.display = sub ? '' : 'none';
  H.bar.style.width = pct + '%';
}

function cruiseFrame(now) {
  if (!CRUISE.on) return;
  const dt = Math.min(80, now - CRUISE.last);
  CRUISE.last = now;
  const spd = state.cruiseSpeed || 1;
  const curIt = itemAt(state.t);
  if (now >= CRUISE.dwellUntil) {
    // Phase-based readable pacing: legs take ~2.8-4.5s, stays sweep smoothly, nights fast-forward in ~1.6s
    let minPerMs;
    if (curIt.type === 'leg') {
      const durMs = clamp(2500 + legDistanceKm(curIt.x) * 200, 2600, 4600);
      minPerMs = Math.max(0.002, (curIt.b - curIt.a) / durMs);
    } else if (curIt.type === 'night') {
      minPerMs = Math.max(0.05, (curIt.b - curIt.a) / 1600);
    } else {
      minPerMs = Math.max(0.01, (curIt.b - curIt.a) / 1400);
    }
    const adv = dt * minPerMs * spd, edge = cruiseNextEdge(state.t);
    if (edge != null && state.t + adv >= edge) {
      setT(edge);
      if (itemAt(edge).type === 'stop') CRUISE.dwellUntil = now + CRUISE_DWELL_MS / spd;
    } else {
      setT(Math.min(END, state.t + adv));
    }
  }
  const it = itemAt(state.t), key = it.type + ':' + it.x.id;
  if (key !== CRUISE.itemKey) {
    CRUISE.itemKey = key;
    if (it.type === 'stop') {
      if (typeof stampStop === 'function' && STAMP_CODES[it.x.id]) stampStop(it.x.id, false);
      if ((it.x.view_sunset || ['S00', 'S06', 'S08', 'S11', 'S13'].includes(it.x.id)) && typeof sndBell === 'function') sndBell();
    }
  }
  // Continuous frame-by-frame smooth follow camera (settles cleanly at stops for crisp HiDPI dwell)
  let camMoved = false;
  if (state.navFollow) {
    if (camAnim) { cancelAnimationFrame(camAnim); camAnim = null; }
    const target = cruiseCam();
    if (Math.abs(target.cx - cam.cx) > 0.04 || Math.abs(target.cy - cam.cy) > 0.04 || Math.abs(target.s - cam.s) > 0.004) {
      const k = 1 - Math.exp(-dt * (it.type === 'leg' ? 0.0085 : 0.0055));
      setCam({
        cx: cam.cx + (target.cx - cam.cx) * k,
        cy: cam.cy + (target.cy - cam.cy) * k,
        s: Math.exp(Math.log(cam.s) + (Math.log(target.s) - Math.log(cam.s)) * k),
      });
      camMoved = true;
    }
  }
  if (!camMoved && typeof drawOverlay === 'function') drawOverlay();
  // Paint the base and SVG using the same camera and timestamp.
  renderMapCanvas(now);
  if (typeof sndUpdate === 'function') sndUpdate(it, state.t);
  renderCruiseHud();
  if (state.t >= END) {
    cruiseStop();
    state.follow = false; state.tab = 'stop'; lastDrawerKey = '';
    if (mobile()) setDock('half', true);
    setT(END); tweenCam(fitAll(), 850);
    return;
  }
  CRUISE.raf = requestAnimationFrame(cruiseFrame);
}
function cruiseStart() {
  if (CRUISE.on) return;
  touch(); stopTimeAnim();
  if (state.sheet) openSheet(state.sheet);
  if (state.otaMode) { state.otaMode = false; if (typeof markCvDirty === 'function') markCvDirty(); if (typeof renderFerryDock === 'function') renderFerryDock(); }
  if (typeof clearPreview === 'function') clearPreview();
  if (typeof _highlightStopLegs === 'function') _highlightStopLegs(null, false);
  if (typeof tip !== 'undefined') tip.style.display = 'none';
  if (typeof gLegs !== 'undefined' && gLegs) {
    gLegs.removeAttribute('transform');
    gLegs.querySelectorAll('.legg.leg-hov').forEach((g) => g.classList.remove('leg-hov'));
  }
  if (typeof _legsXform !== 'undefined') _legsXform = null;
  camKeyPrev = '';
  if (state.t >= END - 1) setT(START);
  state.tab = 'stop'; state.follow = true; state.navFollow = true; state.selectedPoi = null;
  if (mobile() && state.dock === 'peek' && innerHeight >= 770) setDock('half');
  CRUISE.on = true; CRUISE.itemKey = null;
  CRUISE.last = performance.now(); CRUISE.dwellUntil = CRUISE.last + 800;
  hashLock = true;
  document.body.classList.add('cruising');
  cruiseUi();
  if (typeof renderMapbar === 'function') renderMapbar();
  if (typeof renderStoryBar === 'function') renderStoryBar();
  if (typeof renderStoryFork === 'function') renderStoryFork();
  renderCruiseHud(true);
  CRUISE.raf = requestAnimationFrame(cruiseFrame);
}
function cruiseStop() {
  if (!CRUISE.on) return;
  CRUISE.on = false;
  if (CRUISE.raf) cancelAnimationFrame(CRUISE.raf);
  CRUISE.raf = null;
  hashLock = false;
  document.body.classList.remove('cruising');
  cruiseUi(); if (typeof renderMapbar === 'function') renderMapbar(); if (typeof renderStoryBar === 'function') renderStoryBar(); if (typeof renderStoryFork === 'function') renderStoryFork(); renderCruiseHud(true);
  if (typeof sndUpdate === 'function') sndUpdate(null, state.t);
  if (typeof _cvState !== 'undefined') { _cvState.moving = false; _cvState.dirty = true; }
  camKeyPrev = '';
  if (typeof requestOverlay === 'function') requestOverlay();
  writeHash();
}
function cruiseToggle() { if (CRUISE.on) cruiseStop(); else cruiseStart(); }
function cruiseUi() {
  const b = $('#play');
  if (!b) return;
  b.classList.toggle('on', CRUISE.on);
  b.setAttribute('aria-pressed', CRUISE.on ? 'true' : 'false');
  b.setAttribute('aria-label', tx(CRUISE.on ? UI.pause : UI.play));
  b.title = tx(CRUISE.on ? UI.pause : UI.play);
}
function bindCruise() {
  const b = $('#play');
  if (b) b.onclick = (e) => { e.stopPropagation(); cruiseToggle(); };
  const mine = (e) => e.target && e.target.closest && e.target.closest('#play,#navPlay,#cruisehud,#mapctl,#mapbar button,#langSeg');
  window.addEventListener('pointerdown', (e) => {
    if (!CRUISE.on || mine(e)) return;
    if (state.navFollow) cruiseStop();
  }, true);
  window.addEventListener('wheel', (e) => {
    if (!CRUISE.on) return;
    if (e.target && e.target.closest && e.target.closest('#sheet,#drawer,#launch,#deppop,#ferrydock,#delaypop,#explorepop,#storyfork,#mapbar,#toolrail,#cruisehud')) return;
    if (state.navFollow) {
      state.navFollow = false;
      renderCruiseHud(true);
      if (typeof showMapToast === 'function') showMapToast(tx(['已切为自由缩放，点上方「自由」可恢复跟随', 'Free zoom active — tap Follow above to resume']));
    }
  }, { capture: true, passive: true });
  window.addEventListener('keydown', (e) => {
    if (filmOpen || e.target.closest('input,textarea,select')) return;
    if (e.key === 'p' || e.key === 'P') { if (state.sheet) return; e.preventDefault(); cruiseToggle(); return; }
    if (CRUISE.on && !mine(e)) cruiseStop();
  }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) cruiseStop(); });
}
