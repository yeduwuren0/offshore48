// ---------------------------------------------------------------- Split Curtain, Brass Portal Lens, Ocean Sonar, Story Fork, Stamps, Live Postcard
const STAMP_CODES = {
  S00: ["LI'AN CAMPUS", '黎安启航'],
  S01: ['LI BROCADE', '黎苗非遗'],
  S02: ["LI'AN LAGOON", '玻璃潟湖'],
  S03: ['NIGHT BAZAAR', '滨河夜市'],
  S06: ['ISLAND GATE', '分界洲岛'],
  S07: ['TANKA MUSEUM', '疍家博物'],
  S08: ['TANKA RAFTS', '海上渔排'],
  S11: ['NANWAN CABLE', '南湾猴岛'],
  S13: ['SAFE RETURN', '归航黎安'],
};

let _lensDrag = null;
let _sonarTimer = 0;
let _forkDismissed = false;

function _lensPos(w, h) {
  const r = clamp(state.lensR || 136, 92, Math.min(220, Math.min(w, h) * 0.36));
  const lx = state.lensX == null ? w * 0.35 : clamp(state.lensX, r + 24, w - r - 24);
  const ly = state.lensY == null ? h * 0.48 : clamp(state.lensY, r + 48, h - r - 76);
  return { x: lx, y: ly, r };
}
function _splitX(w) {
  return clamp(Math.round(w * (state.lensSplit == null ? 0.52 : state.lensSplit)), 68, Math.max(80, w - 68));
}

function toggleLens(force) {
  state.lens = force != null ? !!force : !state.lens;
  if (state.lens) {
    if (!state.lensMode) state.lensMode = 'curtain';
    const r = clamp(state.lensR || 136, 92, Math.min(220, Math.min(W, H) * 0.36));
    const f = typeof focusItem === 'function' ? focusItem() : null;
    const pt = f && P[f.id] ? screen(P[f.id]) : [W * 0.35, H * 0.48];
    state.lensX = clamp(pt[0], r + 24, W - r - 24);
    state.lensY = clamp(pt[1], r + 48, H - r - 76);
  }
  renderLensHud();
  renderStoryBar();
  renderStoryFork();
  if (typeof renderFerryDock === 'function') renderFerryDock();
  if (typeof renderMapbar === 'function') renderMapbar();
  if (typeof markCvDirty === 'function') markCvDirty();
}

function setLensMode(m) {
  state.lensMode = m === 'culture' ? 'culture' : m === 'night' ? 'night' : 'curtain';
  renderLensHud();
  if (typeof markCvDirty === 'function') markCvDirty();
}

function renderLensHud() {
  const ui = $('#lensui');
  if (!ui) return;
  ui.hidden = !state.lens;
  if (!state.lens) return;
  const sun = sunAt(state.t);
  const m = state.lensMode || 'curtain';
  const altHint = m === 'culture'
    ? tx(['汇率 1 USD ≈ ¥7.25 · 室友注记', '1 USD ≈ ¥7.25 · Roommate Lens'])
    : (sun.alt >= 2 ? tx(['左右拖动拉帘对比昼夜灯光', 'Drag divider to compare Day vs 19:40 Night']) : tx(['对比 17:45 暮色海岸', 'Compare 17:45 Sunset']));
  ui.innerHTML =
    `<button class="lu-m${m === 'curtain' ? ' on' : ''}" data-lmode="curtain">${tx(UI.lensCurtain)}</button>` +
    `<button class="lu-m${m === 'night' ? ' on' : ''}" data-lmode="night">${tx(UI.lensNight)}</button>` +
    `<button class="lu-m${m === 'culture' ? ' on' : ''}" data-lmode="culture">${tx(UI.lensCulture)}</button>` +
    (m !== 'curtain' ? `<span class="lu-sep"></span><button class="lu-s" data-lsz="-24" aria-label="Smaller">−</button><button class="lu-s" data-lsz="24" aria-label="Larger">+</button>` : '') +
    `<span class="lu-tip">${esc(altHint)}</span>` +
    `<button class="lu-x" data-lclose aria-label="Close portal">×</button>`;
}

function bindLens() {
  const ui = $('#lensui');
  if (ui) {
    ui.addEventListener('click', (e) => {
      e.stopPropagation();
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.lmode) { setLensMode(b.dataset.lmode); if (typeof sndTick === 'function') sndTick(); }
      else if (b.dataset.lsz) { state.lensR = clamp((state.lensR || 136) + +b.dataset.lsz, 92, 220); markCvDirty(); }
      else if ('lclose' in b.dataset) { toggleLens(false); }
    });
  }
  const sb = $('#stampbar');
  if (sb) {
    sb.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-open-postcard]')) { openPostcardSheet(); return; }
      const jmp = e.target.closest('[data-stamp-jump]');
      if (jmp && typeof goStop === 'function') { goStop(jmp.dataset.stampJump, true); return; }
      if (e.target.closest('[data-stamp-clear]')) {
        state.stamped.clear();
        renderStampBar();
        lastDrawerKey = '';
        if (typeof renderDrawer === 'function') renderDrawer();
        if (typeof sndTick === 'function') sndTick();
        if (typeof showMapToast === 'function') showMapToast(tx(['已清空全部航海印章', 'All port stamps cleared']));
      }
    });
  }
  const sf = $('#storyfork');
  if (sf) {
    sf.addEventListener('click', (e) => {
      e.stopPropagation();
      const dl = e.target.closest('[data-sf-delay]');
      if (dl && typeof setDelay === 'function') { setDelay(+dl.dataset.sfDelay); renderStoryFork(); if (typeof sndTick === 'function') sndTick(); return; }
      const br = e.target.closest('[data-sf-branch]');
      if (br) { setBranch(br.dataset.sfBranch); renderStoryFork(); if (typeof sndTick === 'function') sndTick(); return; }
      const pr = e.target.closest('[data-sf-preset]');
      if (pr && typeof selectPreset === 'function') { selectPreset(pr.dataset.sfPreset); renderStoryFork(); if (typeof sndTick === 'function') sndTick(); return; }
      if (e.target.closest('[data-sf-close]')) { _forkDismissed = true; sf.hidden = true; }
    });
  }
  const sbar = $('#storybar');
  if (sbar) {
    sbar.addEventListener('click', (e) => {
      e.stopPropagation();
      const btn = e.target.closest('[data-story]');
      if (btn) goStoryChapter(btn.dataset.story);
    });
  }
}

function portalPointerDown(e) {
  if (!state.lens) return false;
  const rect = wrap.getBoundingClientRect();
  const px = e.clientX - rect.left, py = e.clientY - rect.top;
  if ((state.lensMode || 'curtain') === 'curtain') {
    const sx = _splitX(W);
    if (Math.abs(px - sx) <= 28) {
      _lensDrag = { kind: 'curtain', id: e.pointerId, dx: px - sx };
      wrap.setPointerCapture(e.pointerId);
      return true;
    }
    return false;
  }
  const L = _lensPos(W, H);
  if (Math.hypot(px - L.x, py - L.y) <= L.r + 8) {
    _lensDrag = { kind: 'circle', id: e.pointerId, dx: px - L.x, dy: py - L.y };
    wrap.setPointerCapture(e.pointerId);
    return true;
  }
  return false;
}
function portalPointerMove(e) {
  if (!_lensDrag || _lensDrag.id !== e.pointerId) return false;
  const rect = wrap.getBoundingClientRect();
  if (_lensDrag.kind === 'curtain') {
    const sx = clamp(e.clientX - rect.left - _lensDrag.dx, 68, Math.max(80, W - 68));
    state.lensSplit = sx / Math.max(1, W);
    markCvDirty();
    return true;
  }
  const px = e.clientX - rect.left - _lensDrag.dx;
  const py = e.clientY - rect.top - _lensDrag.dy;
  const L = _lensPos(W, H);
  state.lensX = clamp(px, L.r + 24, W - L.r - 24);
  state.lensY = clamp(py, L.r + 48, H - L.r - 76);
  markCvDirty();
  return true;
}
function portalPointerUp() { _lensDrag = null; }

function _roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function _drawPortalRouteAndPins(ctx, tPeek, peekPal, culture, filterFn) {
  const isNightPeek = peekPal.dark > 0.45 && !culture;
  const ch = chain();
  ctx.save();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = culture ? '#A8482B' : (isNightPeek ? '#FFC457' : '#0E7C7B');
  for (const it of ch) {
    if (it.type !== 'leg' || !it.x.coords || it.x.coords.length < 2) continue;
    ctx.beginPath();
    it.x.coords.forEach((pt, idx) => {
      const [sx, sy] = screen(project(pt[0], pt[1]));
      if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();
  }
  ctx.restore();

  const nodes = [];
  for (const it of ch) {
    if (it.type === 'stop' && it.x.kind !== 'end' && P[it.x.id]) {
      const [sx, sy] = screen(P[it.x.id]);
      if (filterFn(sx, sy)) nodes.push({ kind: 'stop', item: it.x, sx, sy });
    }
  }
  if (culture) {
    for (const p of POIS) {
      const [sx, sy] = screen(project(p.wgs84.lng, p.wgs84.lat));
      if (filterFn(sx, sy) && !nodes.some((n) => Math.hypot(n.sx - sx, n.sy - sy) < 28)) {
        nodes.push({ kind: 'poi', item: p, sx, sy });
      }
    }
  }

  for (const n of nodes.slice(0, 8)) {
    if (culture) {
      const s = n.item;
      let eng = '', usdTxt = '';
      if (n.kind === 'stop') {
        const rm = (s.roommate_en || s.one_liner_en || s.name_en || '').split(/[.!]/)[0].trim();
        eng = rm.length > 34 ? rm.slice(0, 32) + '…' : rm;
        const tot = (s.costs || []).reduce((a, c) => a + (c.min || 0), 0);
        usdTxt = tot > 0 ? `¥${tot} ≈ $${(tot / 7.25).toFixed(0)}` : 'Free';
      } else {
        const nm = s.name_en.split('(')[0].trim();
        eng = nm.length > 26 ? nm.slice(0, 24) + '…' : nm;
        const c = s.cost_cny_pp || { min: 0, max: 0 };
        usdTxt = c.max === 0 ? 'Free' : `¥${c.min} ≈ $${(c.min / 7.25).toFixed(0)}`;
      }
      ctx.beginPath(); ctx.arc(n.sx, n.sy, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#A8482B'; ctx.fill();
      ctx.strokeStyle = '#FFF9EE'; ctx.lineWidth = 1.6; ctx.stroke();
      const boxW = clamp(Math.max(eng.length * 6.2, 86), 88, 196);
      const bx = n.sx - boxW / 2, by = n.sy + 9;
      ctx.fillStyle = 'rgba(28, 21, 16, 0.90)';
      _roundRect(ctx, bx, by, boxW, 28, 4); ctx.fill();
      ctx.fillStyle = '#F7DFB2'; ctx.font = '600 9.5px monospace'; ctx.fillText(usdTxt, bx + 6, by + 11);
      ctx.fillStyle = '#FAF3E7'; ctx.font = '10px sans-serif'; ctx.fillText(eng, bx + 6, by + 23);
    } else {
      let isOpen = true, pillTxt = '';
      if (n.kind === 'stop') {
        const st = n.item.hours ? stopStatus(n.item, tPeek) : { open: true };
        isOpen = st.open !== false;
        const nm = state.lang === 'en' ? n.item.card_title_en : n.item.card_title_zh;
        pillTxt = `${nm.slice(0, 8)} · ${isOpen ? (isNightPeek ? tx(['夜景营业', 'Open night']) : tx(['顺光营业', 'Open'])) : tx(['已打烊', 'Closed'])}`;
      } else {
        pillTxt = n.item.name_zh.slice(0, 8);
      }
      if (isOpen && isNightPeek) {
        const lg = ctx.createRadialGradient(n.sx, n.sy, 2, n.sx, n.sy, 24);
        lg.addColorStop(0, 'rgba(255, 196, 87, 0.72)');
        lg.addColorStop(1, 'rgba(255, 196, 87, 0)');
        ctx.fillStyle = lg;
        ctx.beginPath(); ctx.arc(n.sx, n.sy, 24, 0, Math.PI * 2); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(n.sx, n.sy, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = isOpen ? '#FFC457' : '#6A7E8B'; ctx.fill();
      const bw = Math.min(138, pillTxt.length * 8.5 + 14), bx = n.sx - bw / 2;
      ctx.fillStyle = isNightPeek ? 'rgba(9, 22, 34, 0.90)' : 'rgba(255, 250, 240, 0.92)';
      _roundRect(ctx, bx, n.sy + 8, bw, 17, 3); ctx.fill();
      ctx.fillStyle = isNightPeek ? (isOpen ? '#F9EAC4' : '#9EB3C0') : '#162834';
      ctx.font = '10px sans-serif'; ctx.fillText(pillTxt, bx + 6, n.sy + 20);
    }
  }
}

function drawPortalOverlay(ctx, w, h, now, wavePhase) {
  const sun = sunAt(state.t);
  const m = state.lensMode || 'curtain';
  const culture = m === 'culture';
  const tPeek = culture ? state.t : (sun.alt >= 2 ? 1440 + hm('19:40') : 1440 + hm('17:45'));
  const peekPal = paletteAt(tPeek);
  const ab = _ensureSlotCache(_cvState.altSlot, peekPal, tPeek, w, h, { tone: culture ? 'culture' : 'normal' });

  if (m === 'curtain') {
    const sx = _splitX(w);
    ctx.save();
    ctx.beginPath(); ctx.rect(sx, 0, w - sx, h); ctx.clip();
    ctx.drawImage(_cvState.altSlot.cv, ab.dx, ab.dy, ab.dw, ab.dh);
    drawDynamicAtmosphere(ctx, peekPal, tPeek, w, h, now, wavePhase, false);
    _drawPortalRouteAndPins(ctx, tPeek, peekPal, false, (px) => px >= sx + 10 && px <= w - 20);
    ctx.restore();

    // Vertical gleaming brass split divider + central circular ⇄ drag knob
    ctx.save();
    ctx.fillStyle = 'rgba(7, 20, 32, 0.22)';
    ctx.fillRect(sx - 4, 0, 4, h);
    ctx.strokeStyle = '#E6C27A';
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, h); ctx.stroke();

    const hy = Math.round(h * 0.46);
    ctx.beginPath(); ctx.arc(sx, hy + 2, 22, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(0,0,0,0.32)'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, hy, 21, 0, Math.PI * 2);
    ctx.fillStyle = '#122432'; ctx.fill();
    ctx.strokeStyle = '#E6C27A'; ctx.lineWidth = 2.4; ctx.stroke();
    ctx.fillStyle = '#F7E7C4'; ctx.font = '700 15px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('⇄', sx, hy + 5.5);

    // Dual comparison pills tucked cleanly below #mapbar
    const leftLbl = fmtT(state.t);
    const rightLbl = sun.alt >= 2 ? 'SAT 19:40 NIGHT' : 'SAT 17:45 SUNSET';
    ctx.fillStyle = 'rgba(14, 28, 40, 0.90)';
    _roundRect(ctx, sx - 96, 66, 86, 20, 10); ctx.fill();
    _roundRect(ctx, sx + 10, 66, 114, 20, 10); ctx.fill();
    ctx.strokeStyle = '#C99B48'; ctx.lineWidth = 1;
    _roundRect(ctx, sx - 96, 66, 86, 20, 10); ctx.stroke();
    _roundRect(ctx, sx + 10, 66, 114, 20, 10); ctx.stroke();
    ctx.fillStyle = '#F7E7C4'; ctx.font = '600 10px monospace';
    ctx.fillText(leftLbl, sx - 53, 79.5);
    ctx.fillText(rightLbl, sx + 67, 79.5);
    ctx.textAlign = 'left';
    ctx.restore();
    return;
  }

  // Circular Brass Magic Portal Lens ('night' or 'culture')
  const L = _lensPos(w, h);
  ctx.save();
  ctx.beginPath(); ctx.arc(L.x, L.y + 4, L.r + 3, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(10, 18, 26, 0.30)'; ctx.fill();

  ctx.save();
  ctx.beginPath(); ctx.arc(L.x, L.y, L.r, 0, Math.PI * 2); ctx.clip();
  ctx.drawImage(_cvState.altSlot.cv, ab.dx, ab.dy, ab.dw, ab.dh);
  drawDynamicAtmosphere(ctx, peekPal, tPeek, w, h, now, wavePhase, culture);
  _drawPortalRouteAndPins(ctx, tPeek, peekPal, culture, (px, py) => Math.hypot(px - L.x, py - L.y) <= L.r - 12);

  const vig = ctx.createRadialGradient(L.x, L.y, L.r * 0.62, L.x, L.y, L.r);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(14, 24, 32, 0.28)');
  ctx.fillStyle = vig; ctx.fillRect(L.x - L.r, L.y - L.r, L.r * 2, L.r * 2);
  ctx.beginPath(); ctx.arc(L.x, L.y - L.r * 0.25, L.r * 0.88, Math.PI * 1.15, Math.PI * 1.85);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.restore();

  ctx.beginPath(); ctx.arc(L.x, L.y, L.r + 2.2, 0, Math.PI * 2);
  ctx.strokeStyle = '#9C7434'; ctx.lineWidth = 4.4; ctx.stroke();
  ctx.beginPath(); ctx.arc(L.x, L.y, L.r, 0, Math.PI * 2);
  ctx.strokeStyle = '#E6C27A'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2, r0 = i % 6 === 0 ? L.r - 4 : L.r - 2;
    ctx.moveTo(L.x + Math.cos(a) * r0, L.y + Math.sin(a) * r0);
    ctx.lineTo(L.x + Math.cos(a) * (L.r + 3), L.y + Math.sin(a) * (L.r + 3));
  }
  ctx.strokeStyle = 'rgba(250, 232, 188, 0.75)'; ctx.lineWidth = 1; ctx.stroke();

  const hdr = culture ? 'ROOMMATE LENS · 文化/汇率镜' : (peekPal.dark > 0.45 ? '19:40 NIGHT PORTAL · 夜潮镜' : '17:45 GOLDEN HOUR · 暮色镜');
  const hw = 188;
  ctx.fillStyle = 'rgba(18, 28, 36, 0.92)';
  _roundRect(ctx, L.x - hw / 2, L.y - L.r - 18, hw, 18, 9); ctx.fill();
  ctx.strokeStyle = '#C99B48'; ctx.lineWidth = 1.2; ctx.stroke();
  ctx.fillStyle = '#F7E7C4'; ctx.font = '600 9.5px monospace'; ctx.textAlign = 'center';
  ctx.fillText(hdr, L.x, L.y - L.r - 6);
  ctx.textAlign = 'left';
  ctx.restore();
}

// ---------------------------------------------------------------- Ocean Sonar Ping (click sea only to probe hydrography & nearest port)
function emitSonarPing(sx, sy) {
  const [mx, my] = toMap(sx, sy);
  if (typeof isWaterAt === 'function' && !isWaterAt(mx, my)) return;
  if (typeof emitWaterRipple === 'function') emitWaterRipple(sx, sy, true);
  if (typeof sndTick === 'function') sndTick();
  const [lng, lat] = unproject(mx, my);
  let zoneZh = '南海近海航道 · 东北季风洋流', zoneEn = 'South China Sea · Coastal Channel';
  if (lng >= 109.95 && lng <= 110.01 && lat >= 18.39 && lat <= 18.435) {
    zoneZh = '新村潟湖 · 静水潮汐内湾'; zoneEn = 'Xincun Lagoon · Sheltered Tidal Bay';
  } else if (lng >= 110.01 && lng <= 110.075 && lat >= 18.392 && lat <= 18.445) {
    zoneZh = "黎安潟湖 · 8.48km² 玻璃浅湾"; zoneEn = "Li'an Lagoon · Glassy 8.48 km² Bay";
  } else if (lat >= 18.54) {
    zoneZh = '分界洲珊瑚海峡 · 礁石浪区'; zoneEn = 'Fenjiezhou Strait · Coral & Reef Channel';
  }
  let best = null, minD = Infinity;
  for (const it of chain()) {
    if (it.type !== 'stop' || !it.x.coord) continue;
    const [slng, slat] = ll(it.x);
    const d = haversineKm(lat, lng, slat, slng);
    if (d < minD) { minD = d; best = it.x; }
  }
  const pop = $('#sonarpop');
  if (!pop) return;
  const nearTxt = best ? `${tx(['最近站点', 'Nearest'])}: ${esc(state.lang === 'en' ? best.card_title_en : best.card_title_zh)} (${minD.toFixed(1)} km)` : '';
  pop.innerHTML =
    `<span class="sp-dot"></span>` +
    `<span class="sp-body"><b>${tx([zoneZh, zoneEn])}</b><small class="mono">${dm(lat, 'N', 'S')} · ${dm(lng, 'E', 'W')} ${nearTxt ? '· ' + nearTxt : ''}</small></span>`;
  pop.hidden = false;
  pop.classList.add('on');
  clearTimeout(_sonarTimer);
  _sonarTimer = setTimeout(() => { pop.classList.remove('on'); setTimeout(() => { if (!pop.classList.contains('on')) pop.hidden = true; }, 240); }, 2800);
}

// ---------------------------------------------------------------- Interactive 3-Day Live Trip Choice Card
let _lastForkKey = '', _lastStoryBarKey = '';
function renderStoryFork() {
  const sf = $('#storyfork');
  if (!sf) return;
  const cruising = typeof CRUISE !== 'undefined' && CRUISE.on;
  const popOpen = (typeof _depOpen !== 'undefined' && _depOpen) || (typeof _ferryOpen !== 'undefined' && _ferryOpen);
  if (state.customChain || _forkDismissed || !state.touched || state.sheet || state.lens || cruising || popOpen) {
    sf.hidden = true;
    _lastForkKey = 'hidden';
    return;
  }
  const d = dayOf(state.t);
  const key = [d, state.delay >= 60 ? 60 : 0, state.branch, state.preset, state.lang].join('|');
  if (!sf.hidden && key === _lastForkKey) return;
  _lastForkKey = key;
  let hTitle = '', hDesc = '', b1 = '', b2 = '';
  if (d === 0) {
    hTitle = `🌅 ${tx(['周五 · 出发节奏抉择', 'Friday · Departure Timing'])}`;
    hDesc  = tx(['黎安潟湖日落约 18:07，模拟晚出门对日落与夜市的影响：', 'Li\'an sunset is ~18:07. Test how +60 min delay ripples:']);
    b1     = `<button class="${state.delay === 0 ? 'on' : ''}" data-sf-delay="0">${tx(['准点 14:00', 'On time'])}</button>`;
    b2     = `<button class="alt ${state.delay >= 60 ? 'on' : ''}" data-sf-delay="60">${tx(['晚出门 +60 分', '+60 min late'])}</button>`;
  } else if (d === 1) {
    hTitle = `⛵ ${tx(['周六 · 海况备选支线', 'Saturday · Sea-State Fork'])}`;
    hDesc  = tx(['新村港疍家渔排需乘船出海，大风停航时一键切换岸上夜市备选：', 'Tanka rafts are offshore. Switch live to shoreline eats if windy:']);
    b1     = `<button class="${state.branch === 'main' ? 'on' : ''}" data-sf-branch="main">${tx(UI.seaCalm)}</button>`;
    b2     = `<button class="alt ${state.branch === 'alt' ? 'on' : ''}" data-sf-branch="alt">${tx(UI.seaWind)}</button>`;
  } else {
    hTitle = `🚠 ${tx(['周日 · 环岛收官路线', 'Sunday · Finale Route'])}`;
    hDesc  = tx(['最后半天可在跨海索道经典线与海岸灯塔慢游线间实时重绘：', 'Switch live between classic cableway & slow lighthouse coast loop:']);
    b1     = `<button class="${state.preset === 'classic' ? 'on' : ''}" data-sf-preset="classic">${tx(['经典·跨海缆车', 'Classic Bay'])}</button>`;
    b2     = `<button class="alt ${state.preset === 'lighthouse' ? 'on' : ''}" data-sf-preset="lighthouse">${tx(['慢游·海岸灯塔', 'Lighthouse'])}</button>`;
  }
  sf.hidden = false;
  sf.innerHTML =
    `<div class="sf-h"><span>${hTitle}</span><button data-sf-close aria-label="dismiss">×</button></div>` +
    `<p class="sf-p">${hDesc}</p>` +
    `<div class="sf-btns">${b1}${b2}</div>`;
}

// ---------------------------------------------------------------- 5-Chapter Cinematic Storyboard Director
const STORY_CHAPTERS = [
  { id: 'ch1', no: 'Ⅰ', zh: '黎安潟湖', en: 'Lagoon',   stop: 'S02', t: hm('17:20'),         zoom: 5.2, tilt: false },
  { id: 'ch2', no: 'Ⅱ', zh: '县城夜潮', en: 'Night',    stop: 'S03', t: hm('19:35'),         zoom: 4.8, tilt: false },
  { id: 'ch3', no: 'Ⅲ', zh: '北纬18°',  en: 'Reef',     stop: 'S06', t: 1440 + hm('11:15'), zoom: 4.6, tilt: false },
  { id: 'ch4', no: 'Ⅳ', zh: '渔排抉择', en: 'Rafts',    stop: 'S08', t: 1440 + hm('17:20'), zoom: 5.0, tilt: false },
  { id: 'ch5', no: 'Ⅴ', zh: '凌空跨海', en: 'Cableway', stop: 'S11', t: 2880 + hm('10:05'), zoom: 5.4, tilt: true  },
];
let _activeChapter = null;

function goStoryChapter(chId) {
  const ch = STORY_CHAPTERS.find((c) => c.id === chId);
  if (!ch) return;
  touch();
  if (typeof cruiseStop === 'function') cruiseStop();
  _activeChapter = ch.id;
  state.tab = 'stop';
  state.selectedPoi = null;
  if (ch.id === 'ch4') _forkDismissed = false;
  if (typeof setTilt === 'function') setTilt(ch.tilt);
  animateT(ch.t, 480);
  const pt = P[ch.stop] || (byId[ch.stop] ? project(...ll(byId[ch.stop])) : null);
  if (pt) {
    state.follow = false;
    tweenCam(clampCam({ cx: pt[0], cy: pt[1], s: ch.zoom }), 650);
  }
  if (typeof sndBell === 'function') sndBell();
  renderStoryBar();
}

function renderStoryBar() {
  const bar = $('#storybar');
  if (!bar) return;
  const cruising = typeof CRUISE !== 'undefined' && CRUISE.on;
  const show = state.touched && !state.lens && !state.sheet && !cruising;
  if (!show) { bar.hidden = true; _lastStoryBarKey = 'hidden'; return; }
  const curStopId = (typeof focusItem === 'function' && focusItem()) ? focusItem().id : '';
  const key = [_activeChapter || '', curStopId, state.lang].join('|');
  if (!bar.hidden && key === _lastStoryBarKey) return;
  _lastStoryBarKey = key;
  bar.hidden = false;
  bar.innerHTML = STORY_CHAPTERS.filter(ch => chain().some(it=>it.x.id===ch.stop)).map((ch) => {
    const on = _activeChapter === ch.id || (!_activeChapter && curStopId === ch.stop);
    return `<button class="${on ? 'on' : ''}" data-story="${ch.id}"><b>${ch.no}</b><span>${esc(state.lang === 'en' ? ch.en : ch.zh)}</span></button>`;
  }).join('');
}

// ---------------------------------------------------------------- Vintage Port Ink Stamps
function stampInfoFor(id) {
  if (STAMP_CODES[id]) return STAMP_CODES[id];
  const st = byId[id];
  if (!st) return null;
  const en = (st.card_title_en || st.name_en || id).replace(/[^A-Za-z0-9 &]/g, '').toUpperCase().slice(0, 13) || 'PORT CHECK';
  const zhRaw = (st.card_title_zh || st.name_zh || id).replace(/·.*/, '').trim();
  const zh = zhRaw.length > 4 ? zhRaw.slice(-4) : zhRaw;
  return [en, zh];
}

function stampStop(id, silent) {
  if (!id || (!byId[id] && !STAMP_CODES[id])) return false;
  if (state.stamped.has(id)) return false;
  state.stamped.add(id);
  renderStampBar();
  lastDrawerKey = '';
  if (typeof setT === 'function') setT(state.t);
  else if (typeof renderDrawer === 'function') renderDrawer();
  if (!silent) {
    if (typeof sndBell === 'function') sndBell();
    _flashInkStamp(id);
  }
  return true;
}
function toggleStamp(id) {
  if (!id || (!byId[id] && !STAMP_CODES[id])) return false;
  if (state.stamped.has(id)) {
    state.stamped.delete(id);
    renderStampBar();
    lastDrawerKey = '';
    if (typeof renderDrawer === 'function') renderDrawer();
    if (typeof sndTick === 'function') sndTick();
    if (typeof showMapToast === 'function') {
      const s = byId[id];
      showMapToast(tx([`已取消「${s ? (s.card_title_zh || s.name_zh) : id}」盖章`, `Stamp removed: ${s ? (s.card_title_en || s.name_en) : id}`]));
    }
    return false;
  }
  return stampStop(id, false);
}

function _flashInkStamp(id) {
  const info = stampInfoFor(id);
  if (!info) return;
  let fx = $('#stampfx');
  if (!fx) {
    fx = document.createElement('div');
    fx.id = 'stampfx';
    fx.setAttribute('aria-hidden', 'true');
    wrap.appendChild(fx);
  }
  fx.innerHTML = `<div class="st-ring"><small>${esc(info[0])}</small><b>${esc(info[1])}</b><span>★ OFFSHORE 48 ★</span></div>`;
  fx.classList.remove('pop');
  void fx.offsetWidth;
  fx.classList.add('pop');
}

function renderStampBar() {
  const sb = $('#stampbar');
  if (!sb) return;
  const n = [...state.stamped].filter(id => STAMP_CODES[id]).length;
  sb.hidden = !state.stamped.size;
  if (!state.stamped.size) { sb.innerHTML = ''; return; }
  const tot = Math.max(n, chain().filter(c=>STAMP_CODES[c.x.id]).length);
  const dots = [...state.stamped].slice(-6).map((id) => {
    const inf = stampInfoFor(id);
    const lbl = inf ? inf[1] : id;
    return `<button type="button" class="sb-seal" data-stamp-jump="${esc(id)}" title="${esc(lbl + ' · ' + tx(['点击定位该站', 'Jump to stop']))}">★</button>`;
  }).join('');
  sb.innerHTML =
    `<span class="sb-lbl">${tx(UI.stampsLbl)} <b>${n}/${tot}</b></span>` +
    `<span class="sb-dots">${dots}</span>` +
    `<button type="button" class="sb-go" data-open-postcard>${tx(UI.snapBtn)}</button>` +
    `<button type="button" class="sb-clr" data-stamp-clear title="${tx(['清空全部印章', 'Clear all stamps'])}" aria-label="${tx(['清空全部印章', 'Clear all stamps'])}">×</button>`;
}

// ---------------------------------------------------------------- Instant Offline 1200x1500 Live Map Postcard
function _drawInkSeal(ctx, x, y, r, titleEn, titleZh, rot, col) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rot);
  ctx.strokeStyle = col;
  ctx.fillStyle = col;
  ctx.globalAlpha = 0.84;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
  ctx.lineWidth = 1.4;
  ctx.setLineDash([4, 2]);
  ctx.beginPath(); ctx.arc(0, 0, r - 6, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  ctx.textAlign = 'center';
  ctx.font = '700 10px monospace';
  ctx.fillText(titleEn.slice(0, 12), 0, -9);
  ctx.font = '700 16px serif';
  ctx.fillText(titleZh.slice(0, 4), 0, 10);
  ctx.font = '600 8.5px monospace';
  ctx.fillText('18°25′N · 110°E', 0, 25);
  ctx.restore();
}

// Personal notes live only in memory. No URL or local-storage persistence.
const pcNote = {place:'', message:''};
function postcardSheet() {
  const choices = chain().filter(it=>it.type==='stop' && it.x.kind==='stop' && !state.skipped.has(it.x.id)).map(it=>it.x);
  if (!choices.some(s=>s.id===pcNote.place)) pcNote.place='';
  const places = choices.map(s=>`<option value="${esc(s.id)}"${pcNote.place===s.id?' selected':''}>${esc(state.lang==='en'?s.name_en:s.name_zh)}</option>`).join('');
  return `<div class="sh-head"><h2 id="sheetTitle">${tx(['航海明信片', 'Voyage postcard'])}</h2>` +
    `<button class="x" data-close aria-label="close">×</button></div>` +
    `<div class="pc-wrap">` +
      `<div class="pc-personal"><label>${tx(['我最喜欢的一站','My favourite stop'])}<select id="pcPlace"><option value="">${tx(['当前一站','Current stop'])}</option>${places}</select></label>` +
      `<label>${tx(['写给室友','To my roommate'])}<input type="text" maxlength="58" autocomplete="off" id="pcText" value="${esc(pcNote.message)}" placeholder="${tx(['下次，换你带我去你的家乡。','Next time, show me your hometown.'])}"></label></div>` +
      `<canvas id="pcCanvas" width="1200" height="1500"></canvas>` +
      `<div class="pc-actions">` +
        `<button class="btn pri" data-pc-dl>${tx(['保存 1200×1500 高清明信片 PNG', 'Download 1200×1500 PNG Postcard'])}</button>` +
        `<button class="btn" data-pc-stamp-all>${tx(['加盖当前已途经港口印章', 'Stamp Stops Reached So Far'])}</button>` +
      `</div>` +
    `</div>`;
}

function renderPostcardCanvas() {
  const pc = document.getElementById('pcCanvas');
  if (!pc) return;
  const ctx = pc.getContext('2d');
  const Wp = 1200, Hp = 1500;
  const pal = paletteAt(state.t);

  ctx.fillStyle = '#F7F1E4';
  ctx.fillRect(0, 0, Wp, Hp);
  ctx.strokeStyle = '#D7CCB7';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, Wp - 40, Hp - 40);

  const vx = 50, vy = 50, vw = 1100, vh = 920;
  ctx.save();
  ctx.beginPath(); ctx.rect(vx, vy, vw, vh); ctx.clip();
  ctx.translate(vx, vy);
  const snapCam = { cx: cam.cx, cy: cam.cy, s: cam.s * (vw / Math.max(320, W)) };
  if (state.t >= END || pcNote.place) {
    const [x0,y0,x1,y1] = boundsOf(chain().filter(it => it.type !== 'leg').map(it => it.x.id).filter(id => P[id]));
    snapCam.cx = (x0+x1)/2; snapCam.cy = (y0+y1)/2;
    snapCam.s = Math.min((vw-138)/Math.max(1,x1-x0),(vh-135)/Math.max(1,y1-y0));
  }
  drawBaseScene(ctx, pal, state.t, { w: vw, h: vh, cam: snapCam, now: performance.now(), wavePhase: _cvState.wavePhase, offlineOnly: true });

  const ch = chain();
  const sProject = (lng, lat) => {
    const p = project(lng, lat);
    return [(p[0] - snapCam.cx) * snapCam.s + vw / 2, (p[1] - snapCam.cy) * snapCam.s + vh / 2];
  };
  for (const it of ch) {
    if (it.type !== 'leg' || !it.x.coords || it.x.coords.length < 2) continue;
    ctx.beginPath();
    it.x.coords.forEach((pt, idx) => {
      const [sx, sy] = sProject(pt[0], pt[1]);
      if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.strokeStyle = it.x.mode === 'ferry' || it.x.mode === 'cable' ? '#0E7C7B' : '#C83E24';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  for (const it of ch) {
    if (it.type !== 'stop' || it.x.kind === 'end' || state.skipped.has(it.x.id)) continue;
    const [sx, sy] = sProject(...ll(it.x));
    if (it.x.id === pcNote.place) {
      ctx.beginPath(); ctx.arc(sx,sy,22,0,Math.PI*2);
      ctx.fillStyle='#E3F68E'; ctx.fill();
      ctx.strokeStyle='#113440'; ctx.lineWidth=3; ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(sx, sy, 11, 0, Math.PI * 2);
    ctx.fillStyle = '#F7F1E4'; ctx.fill();
    ctx.strokeStyle = '#182834'; ctx.lineWidth = 3; ctx.stroke();
    if (it.x.no) {
      ctx.fillStyle = '#182834'; ctx.font = '700 11px monospace'; ctx.textAlign = 'center';
      ctx.fillText(it.x.no, sx, sy + 4);
    }
  }
  ctx.textAlign = 'left';

  if (state.lens) {
    const sun = sunAt(state.t), m = state.lensMode || 'curtain', culture = m === 'culture';
    const tPeek = culture ? state.t : (sun.alt >= 2 ? 1440 + hm('19:40') : 1440 + hm('17:45'));
    const scaleFactor = vw / Math.max(320, W);
    if (m === 'curtain') {
      const sx = _splitX(W) * scaleFactor;
      ctx.save();
      ctx.beginPath(); ctx.rect(sx, 0, vw - sx, vh); ctx.clip();
      drawBaseScene(ctx, paletteAt(tPeek), tPeek, { w: vw, h: vh, cam: snapCam, now: performance.now(), wavePhase: _cvState.wavePhase, offlineOnly: true });
      ctx.restore();
      ctx.strokeStyle = '#E6C27A'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(sx, 0); ctx.lineTo(sx, vh); ctx.stroke();
    } else {
      const L = _lensPos(W, H);
      const Lx = L.x * scaleFactor, Ly = L.y * scaleFactor, Lr = L.r * scaleFactor;
      ctx.save();
      ctx.beginPath(); ctx.arc(Lx, Ly, Lr, 0, Math.PI * 2); ctx.clip();
      drawBaseScene(ctx, paletteAt(tPeek), tPeek, { w: vw, h: vh, cam: snapCam, now: performance.now(), wavePhase: _cvState.wavePhase, tone: culture ? 'culture' : 'normal', offlineOnly: true });
      ctx.restore();
      ctx.beginPath(); ctx.arc(Lx, Ly, Lr, 0, Math.PI * 2);
      ctx.strokeStyle = '#C99B48'; ctx.lineWidth = 5; ctx.stroke();
    }
  }

  const curIt = typeof itemAt === 'function' ? itemAt(state.t) : null;
  const posM = (curIt && curIt.type === 'leg' && typeof where === 'function') ? { p: project(...where()) } : null;
  if (posM) {
    const [bx, by] = [(posM.p[0] - snapCam.cx) * snapCam.s + vw / 2, (posM.p[1] - snapCam.cy) * snapCam.s + vh / 2];
    ctx.beginPath(); ctx.arc(bx, by, 16, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(185, 67, 38, 0.30)'; ctx.fill();
    ctx.beginPath(); ctx.arc(bx, by, 9, 0, Math.PI * 2);
    ctx.fillStyle = '#B94326'; ctx.fill();
    ctx.strokeStyle = '#FFF'; ctx.lineWidth = 2.5; ctx.stroke();
  }
  ctx.restore();

  ctx.strokeStyle = '#1E2D38';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(vx, vy, vw, vh);

  const [cLng, cLat] = unproject(snapCam.cx, snapCam.cy);
  const sun = sunAt(state.t);
  const f = chain().find(it=>it.x.id===pcNote.place)?.x || focusItem();
  ctx.fillStyle = '#162834';
  ctx.font = '700 44px serif';
  ctx.fillText('离岸 48 小时 · OFFSHORE 48', 54, 1052);
  ctx.fillStyle = '#536874';
  ctx.font = '500 22px monospace';
  ctx.fillText(`${fmtT(state.t)}   ·   ${dm(cLat, 'N', 'S')}  ${dm(cLng, 'E', 'W')}   ·   ☀ SUN ${Math.round(sun.alt)}° AZ ${Math.round(sun.az)}°`, 56, 1094);

  ctx.strokeStyle = '#CFC3AE'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(54, 1118); ctx.lineTo(1146, 1118); ctx.stroke();

  const stopTitle = f ? `${f.name_zh || ''} · ${f.name_en || ''}` : 'Hainan Lingshui Chart';
  ctx.fillStyle = '#A8482B';
  ctx.font = '600 24px sans-serif';
  ctx.fillText(pcNote.place ? '★  '+stopTitle : f && f.id === 'S13' ? '回到黎安  /  Back on campus in Li’an' : stopTitle, 56, 1162, 1080);

  const quote = pcNote.message.trim() || tx(['下次，换你带我去你的家乡。','Next time, show me your hometown.']);
  ctx.fillStyle = '#2A3A44';
  ctx.font = 'italic 31px Georgia,serif';
  const lines=[''];
  for (const char of '“'+quote+'”') {
    if (ctx.measureText(lines[0]+char).width>1060 && lines.length===1) lines.push('');
    lines[lines.length-1]+=char;
  }
  lines.forEach((l,i)=>ctx.fillText(l,56,1205+38*i,1080));
  const bud = computeBudget();
  const routeNm = ({windy:'Shoreline',lighthouse:'Lighthouse',custom:'Custom route'})[state.preset] || (state.branch==='alt'?'Shore dinner':'Classic Bay');
  const stampTot = ch.filter(c=>STAMP_CODES[c.x.id]).length;
  ctx.fillStyle = '#5E6E78';
  ctx.font = '500 20px monospace';
  const n = ch.filter(it=>it.type==='stop' && it.x.kind==='stop' && !state.skipped.has(it.x.id)).length;
  ctx.fillText(`${routeNm.toUpperCase()} · ${n} STOPS · ${state.party} PAX · EST. ¥${money(bud.lean.total)}–${money(bud.comfort.total)}/pp · SEALS ${[...state.stamped].filter(id=>STAMP_CODES[id]).length}/${stampTot}`,56,1425,1080);

  ctx.fillStyle = '#526874';
  ctx.font = '17px monospace';
  ctx.fillText(state.basemap==='sat' ? 'Imagery © Microsoft Bing Aerial · OpenStreetMap contributors · Illustrated offshore waters' : 'Map © OpenStreetMap contributors · Esri',56,1463,1080);
  const stamps = [...state.stamped];
  const baseX = 1090;
  stamps.filter(id => STAMP_CODES[id]).concat(stamps.filter(id => !STAMP_CODES[id])).slice(0,9).reverse().forEach((id, idx) => {
    const inf = stampInfoFor(id);
    if (!inf) return;
    const cx = baseX - idx * 123, cy = 1326 + (idx % 2 ? -12 : 10);
    const rot = ((idx % 3) - 1) * 0.14;
    _drawInkSeal(ctx, cx, cy, 48, inf[0], inf[1], rot, idx % 2 ? '#B23A24' : '#0E7C7B');
  });
}

document.getElementById('sheet').addEventListener('input', e=>{
  if (e.target.id==='pcText') pcNote.message=e.target.value;
  else if(e.target.id==='pcPlace') pcNote.place=e.target.value;
  else return;
  renderPostcardCanvas();
});
function openPostcardSheet() {
  openSheet('postcard');
  setTimeout(renderPostcardCanvas, 20);
}
