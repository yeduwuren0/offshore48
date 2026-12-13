// ---------------------------------------------------------------- app state: time, steps, docking, sheets, hash, init
let lastFocus = null, lastDrawerTab = '', lastDrawerKey = '', _lastUiKey = '';
function setT(t, transit = false) {
  state.t = clamp(t, START, END);
  if (state.sound && !transit && !filmOpen) syncAmbience();
  applyPalette(state.t);
  if (typeof markCvDirty === 'function') markCvDirty();
  drawCursor();
  // Cruise updates camera and marker positions together later in this frame.
  if (!CRUISE.on && !(transit && camAnim)) requestOverlay();
  // A long jump can cross most of the weekend in under a second.
  // Keep time and position live, then build just the destination card.
  if (transit) {
    _inTransit = true;
    updateClock();
    return;
  }
  if (_inTransit) camKeyPrev = '';
  _inTransit = false;
  // While scrubbing keep the cursor live and defer rebuilding the whole drawer
  // until a brief pause or pointer release.
  if (tlDrag && tlDrag.moved && !tlDrag.preview) {
    if (tlDrag.timer) clearTimeout(tlDrag.timer);
    tlDrag.timer = setTimeout(() => {
      if (!tlDrag) return;
      tlDrag.preview = true; setT(state.t); tlDrag.preview = false;
    }, 95);
    return;
  }
  const it = itemAt(state.t), f = focusItem(), st = f.hours ? stopStatus(f, state.t) : { kind: '' };
  const uiKey = Math.round(state.t) + '|' + it.type + '|' + it.x.id + '|' + state.lang;
  const cruising = typeof CRUISE !== 'undefined' && CRUISE.on;
  if (!cruising || uiKey !== _lastUiKey) {
    _lastUiKey = uiKey;
    updateClock();
    if (typeof renderStoryFork === 'function') renderStoryFork();
    if (typeof renderStoryBar === 'function') renderStoryBar();
    if (typeof renderFerryDock === 'function') renderFerryDock();
  }
  // structure key: item, tab, language, coordinates, status kind. Progress and countdown are updated in place, never by re-render.
  const key = [f.id, it.type, state.tab, state.lang, state.coord, st.kind, !!st.soon, state.branch, state.preset, state.selectedPoi || '', state.tier, state.delay, state.skipped.size, state.depDate, state.depTime, state.transport, state.party, state.stamped ? state.stamped.size : 0].join('|');
  if (key !== lastDrawerKey) { lastDrawerKey = key; renderDrawer(); }
  else patchLive(it, f);
  writeHash();
}
function patchLive(it, f) {
  const pct = $('#enroutePct');
  if (pct && it.type === 'leg') pct.textContent = Math.round(legProgress(it.x, state.t) * 100) + '%';
  const chip = $('#statusChip');
  if (chip && f.hours) { const h = statusChip(f); if (chip.dataset.h !== h) { chip.innerHTML = h; chip.dataset.h = h; } }
}
let tAnim = null, _inTransit = false;
function stopTimeAnim() {
  if (tAnim) cancelAnimationFrame(tAnim);
  tAnim = null;
  if (_inTransit) setT(state.t);
  if (typeof _studioTimer !== 'undefined' && _studioTimer) { clearTimeout(_studioTimer); _studioTimer = 0; }
}
function animateT(target, ms) {
  stopTimeAnim();
  const from = state.t, t0 = performance.now(), dur = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms;
  const step = (now) => {
    const u = dur ? clamp((now - t0) / dur, 0, 1) : 1, e = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
    if (u < 1) {
      setT(from + (target - from) * e, dur <= 1500 && Math.abs(target - from) > 120);
      tAnim = requestAnimationFrame(step);
    } else {
      tAnim = null;
      setT(target);
    }
  };
  tAnim = requestAnimationFrame(step);
}
function setBranch(b) {
  if (state.branch === b) return;
  if (state.customChain) {
    const days=getEditableDayLists(), list=days.find(row=>row.includes(b==='alt'?'S08':'S08a'));
    if (!list) return openRouteEditor(1);
    const i=list.indexOf(b==='alt'?'S08':'S08a');
    if (b==='alt') list.splice(i,1,'S08a','S08b');
    else { list.splice(i,1,'S08'); if (list.includes('S08b')) list.splice(list.indexOf('S08b'),1); }
    commitRoute(planRoute(days));
    return;
  }
  state.branch = b; SEGS = segsOf(); UTOT = SEGS.reduce((s, g) => s + g.w, 0);
  drawTimeline(); lastDrawerKey = ''; camKeyPrev = ''; renderTop();
  if (typeof renderMapbar === 'function') renderMapbar();
  setT(state.t);
  if (state.sheet) openSheetRefresh();
  renderLaunchDock();
}
// the branch follows the stop being jumped to; alternate-only stops switch to the alternate plan
function goStop(id, camToo) {
  touch();
  state.scrollDay = null;
  if (typeof stopVoice === 'function') stopVoice();
  const s = byId[id];
  if (!s) return;
  if (!state.customChain && s.branch && s.branch.role === 'alternate') setBranch('alt');
  else if (!state.customChain && s.branch && s.branch.role === 'main') setBranch('main');
  state.tab = 'stop'; state.follow = true;
  const target = s.kind === 'origin' ? START : (s.visitStart ?? s.arrive);
  animateT(target, Math.min(1500, 500 + Math.abs(target - state.t) * 1.2));
  if (camToo !== false) tweenCam(s.kind === 'origin' || s.kind === 'end' ? fitAll() : focusCam(id), 700);
  if (mobile() && state.dock === 'peek') setDock('half');
}
function goNight(id) {
  const n = byId[id];
  if (!n || n.start == null) return;
  touch(); state.tab = 'stop';
  animateT(n.start + 30, 900); tweenCam(focusCam(id), 700);
  if (mobile() && state.dock === 'peek') setDock('half');
}
function goLeg(id) {
  const l = byId[id];
  if (!l || l.depart == null || l.arrive == null) return;
  touch(); state.tab = 'stop'; state.follow = true;
  if (altLegs.includes(l)) setBranch('alt'); else if (!state.customChain && l.branch) setBranch('main');
  animateT(l.depart + (l.arrive - l.depart) * 0.5, 900);
  tweenCam(camFor(boundsOf([l.from, l.to].filter((x) => P[x])), mobile() ? { l: 50, r: 50, t: 50, b: 60 } : { l: 140, r: 180, t: 120, b: 120 }, 40), 700);
}
function step(dir) {
  const t = state.t, list = chain().map((c) => c.x).filter((x) => x.kind === 'stop' || x.kind === 'end' || x.kind === 'origin');
  const target = dir > 0 ? list.find((s) => (s.visitStart ?? s.arrive) > t + 0.5) : [...list].reverse().find((s) => (s.visitStart ?? s.arrive) < t - 0.5);
  if (target) goStop(target.id);
}
function touch() { if (state.touched) return; state.touched = true; $('#launch').classList.add('gone'); $('#launch').inert = true; if (mobile()) { sizeMap(); drawTimeline(); camKeyPrev = ''; applyCam(); } }

// ---------------------------------------------------------------- drawer render, with scroll and open details kept across re-renders (m1)
function renderDrawer() {
  const dr = $('#drawer'), f = focusItem();
  const open = [...dr.querySelectorAll('details[open]')].map((d) => d.querySelector('summary').textContent.trim().slice(0, 30));
  const tags = [...dr.querySelectorAll('[data-tag][aria-expanded=true]')].length;
  const keep = lastFocus === f.id && state.tab !== 'log' ? dr.scrollTop : state.tab === 'log' ? dr.scrollTop : 0;
  const anim = lastFocus !== null && (lastFocus !== f.id || lastDrawerTab !== state.tab);
  const tabs = `<div class="tabs" role="tablist"><button role="tab" data-tab="stop" class="${state.tab === 'stop' ? 'on' : ''}">${tx(UI.tabStop)}</button><button role="tab" data-tab="log" class="${state.tab === 'log' ? 'on' : ''}">${tx(UI.tabLog)}</button></div>`;
  const body = state.tab === 'log' ? logView() : (state.selectedPoi && typeof poiDetailView === 'function') ? poiDetailView(state.selectedPoi) : f.id[0] === 'N' ? nightView(f) : stopView(f);
  dr.innerHTML = (mobile() ? '<div id="grab" aria-hidden="true"></div>' : '') + tabs + `<div class="dw${anim ? ' dw-in' : ''}">${body}</div>`;
  if (typeof refreshScenicCanvas === 'function') refreshScenicCanvas();
  if (lastFocus === f.id || state.tab === 'log') {
    dr.querySelectorAll('details').forEach((d) => { if (open.includes(d.querySelector('summary').textContent.trim().slice(0, 30))) d.open = true; });
    if (tags) dr.querySelectorAll('[data-tag]').forEach((b) => { b.setAttribute('aria-expanded', 'true'); b.nextElementSibling.hidden = false; });
  }
  dr.scrollTop = keep;
  lastFocus = f.id;
  lastDrawerTab = state.tab;
}
function focusDayOnMap(d) {
  state.scrollDay = d;
  const ids = new Set();
  for (const it of chain()) {
    if (it.type === 'leg') {
      if (dayOf(it.x.depart) === d) {
        if (P[it.x.from]) ids.add(it.x.from);
        if (P[it.x.to]) ids.add(it.x.to);
      }
    } else if (dayOf(it.a) === d && P[it.x.id]) {
      ids.add(it.x.id);
    }
  }
  const arr = [...ids];
  if (arr.length && typeof camFor === 'function' && typeof boundsOf === 'function') {
    const pad = mobile() ? { l: 36, r: 36, t: 80, b: 100 } : { l: 90, r: 80, t: 90, b: 110 };
    tweenCam(camFor(boundsOf(arr), pad, 24), 550);
  }
  document.querySelectorAll('#drawer .day[data-day]').forEach((elD) => {
    elD.classList.toggle('active-day', +elD.dataset.day === d);
  });
  if (typeof requestOverlay === 'function') requestOverlay();
}

function bindDrawer() {
  const dr = $('#drawer');
  dr.addEventListener('click', (e) => {
    if (e.target.closest('[data-reply]')) {
      pcNote.place='S07';openPostcardSheet();$('#pcText')?.focus();return;
    }
    const link = e.target.closest('[data-look]');
    if (link) {const p=POIS.find(item=>item.id===link.dataset.look);if (p) showExtraPlace(p);return;}
    if (e.target.closest('[data-back-place]')) {
      state.selectedPoi=null; lastDrawerKey='';setT(state.t);
      tweenCam(focusCam(focusItem().id),460);return;
    }
    const re=e.target.closest('[data-edit-day]');
    if(re) { openRouteEditor(+re.dataset.editDay,re.dataset.after); return; }
    if(e.target.closest('[data-route-undo]')) { undoRoute(); return; }
    const fd = e.target.closest('[data-focus-day]');
    if (fd) { touch(); focusDayOnMap(+fd.dataset.focusDay); return; }
    const tb = e.target.closest('[data-tab]');
    if (tb) { state.tab = tb.dataset.tab; if (state.tab !== 'log') state.scrollDay = null; lastDrawerKey = ''; setT(state.t); return; }
    const cs = e.target.closest('[data-cs]');
    if (cs) { state.coord = cs.dataset.cs; lastDrawerKey = ''; setT(state.t); return; }
    const tg = e.target.closest('[data-tag]');
    if (tg) { const o = tg.getAttribute('aria-expanded') !== 'true'; tg.setAttribute('aria-expanded', o); tg.nextElementSibling.hidden = !o; return; }
    const sk = e.target.closest('[data-skip]');
    if (sk && typeof toggleSkip === 'function') { toggleSkip(sk.dataset.skip); return; }
    const smp = e.target.closest('[data-stamp]');
    if (smp) {
      if (typeof toggleStamp === 'function') toggleStamp(smp.dataset.stamp);
      else if (typeof stampStop === 'function') stampStop(smp.dataset.stamp, false);
      return;
    }
    const trp = e.target.closest('[data-set-transport]');
    if (trp && typeof setTransport === 'function') { setTransport(trp.dataset.setTransport); return; }
    const pax = e.target.closest('[data-set-party]');
    if (pax && typeof setParty === 'function') { setParty(+pax.dataset.setParty); return; }
    const dcb = e.target.closest('[data-driver-card]');
    if (dcb) { state.cardStopId = dcb.dataset.driverCard; openSheet('card'); return; }
    const vc = e.target.closest('[data-voice]');
    if (vc && typeof speakStop === 'function') {
      const [sid, vlang] = vc.dataset.voice.split(':');
      speakStop(sid, vlang);
      lastDrawerKey = ''; renderDrawer();
      return;
    }
    if (e.target.closest('[data-reset-skip]') && typeof resetSkips === 'function') { resetSkips(); return; }
    const br = e.target.closest('[data-branch]');
    if (br) { setBranch(br.dataset.branch); return; }
    const padd = e.target.closest('[data-poi-add]');
    if (padd && typeof addPoiToRoute === 'function') { addPoiToRoute(padd.dataset.poiAdd, null); return; }
    const prep = e.target.closest('[data-poi-rep]');
    if (prep && typeof addPoiToRoute === 'function') { addPoiToRoute(prep.dataset.poiRep, focusItem().id); return; }
    const ed = e.target.closest('[data-ed]');
    if (ed && typeof editCustomStop === 'function') { const [sid, op] = ed.dataset.ed.split(':'); editCustomStop(sid, op); return; }
    const pr = e.target.closest('[data-preset]');
    if (pr && typeof selectPreset === 'function') { selectPreset(pr.dataset.preset); return; }
    if (e.target.closest('[data-opt-route]') && typeof optimizeCustomRoute === 'function') { optimizeCustomRoute(); return; }
    const st = e.target.closest('[data-studio]');
    if (st) {
      if (st.dataset.studio === 'ota' && typeof runOtaReplay === 'function') runOtaReplay();
      else if (st.dataset.studio === 'night' && typeof runNightfallTheater === 'function') runNightfallTheater();
      else if (st.dataset.studio === 'tide') openSheet('tide');
      else if (st.dataset.studio === 'dep' && typeof toggleDepPop === 'function') toggleDepPop(true);
      return;
    }
    const go = e.target.closest('[data-go]');
    if (go) { state.selectedPoi = null; const id = go.dataset.go; if (id[0] === 'N') goNight(id); else if (byId[id]?.from) goLeg(id); else goStop(id); }
  });
  let scrollRaf = 0;
  dr.addEventListener('scroll', () => {
    if (scrollRaf) return;
    scrollRaf = requestAnimationFrame(() => {
      scrollRaf = 0;
      if (state.tab !== 'log' || state.sheet || (typeof CRUISE !== 'undefined' && CRUISE.on) || mobile()) return;
      if (dr.scrollTop < 36) {
        if (state.scrollDay !== null) {
          state.scrollDay = null;
          dr.querySelectorAll('.day[data-day]').forEach((elD) => elD.classList.remove('active-day'));
          if (typeof requestOverlay === 'function') requestOverlay();
          if (typeof fitAll === 'function') tweenCam(fitAll(), 500);
        }
        return;
      }
      const triggerY = dr.getBoundingClientRect().top + dr.clientHeight * 0.30;
      const secs = [...dr.querySelectorAll('.day[data-day]')];
      if (!secs.length) return;
      let bestDay = +secs[0].dataset.day;
      for (const secEl of secs) {
        if (secEl.getBoundingClientRect().top <= triggerY) bestDay = +secEl.dataset.day;
      }
      if (bestDay !== state.scrollDay) focusDayOnMap(bestDay);
    });
  }, { passive: true });
}
// ---------------------------------------------------------------- sheets (cost / checklist / pass), focus management (M7)
let sheetOpener = null;
function canvasToBlobUrl(canvas) {
  return new Promise((resolve) => {
    if (canvas && typeof canvas.toBlob === 'function' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      try {
        canvas.toBlob((blob) => {
          if (blob) resolve({ url: URL.createObjectURL(blob), isBlob: true });
          else resolve({ url: canvas.toDataURL('image/png'), isBlob: false });
        }, 'image/png');
        return;
      } catch (_) {}
    }
    resolve({ url: canvas.toDataURL('image/png'), isBlob: false });
  });
}
function _revokeIfBlob(url) {
  if (typeof url === 'string' && url.startsWith('blob:') && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
    try { URL.revokeObjectURL(url); } catch (_) {}
  }
}
function saveOrShowPng(dataUrl, filename, hintZh, hintEn) {
  const isWxOrMob = /MicroMessenger|iPhone|iPad|Android|Mobile/i.test(navigator.userAgent || '') || mobile();
  if (!isWxOrMob) {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (typeof dataUrl === 'string' && dataUrl.startsWith('blob:')) setTimeout(() => _revokeIfBlob(dataUrl), 60000);
    return;
  }
  let pop = document.getElementById('imgSavePop');
  if (pop) { _revokeIfBlob(pop.dataset.blobUrl); pop.remove(); }
  pop = document.createElement('div');
  pop.id = 'imgSavePop';
  if (typeof dataUrl === 'string' && dataUrl.startsWith('blob:')) pop.dataset.blobUrl = dataUrl;
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-modal', 'true');
  const tip = tx([hintZh || '长按上方图片即可保存到手机相册', hintEn || 'Long-press image above to save to Photos']);
  pop.innerHTML = `<div class="isp-card">` +
    `<button type="button" class="isp-x" aria-label="close">×</button>` +
    `<img src="${dataUrl}" alt="${esc(filename)}">` +
    `<p class="isp-tip">${esc(tip)}</p>` +
    `<a class="btn isp-dl" href="${dataUrl}" download="${esc(filename)}">${tx(['尝试直接下载 PNG', 'Try Direct Download'])}</a>` +
  `</div>`;
  pop.addEventListener('click', (ev) => {
    if (ev.target === pop || ev.target.closest('.isp-x')) {
      const u = pop.dataset.blobUrl;
      pop.remove();
      if (u) setTimeout(() => _revokeIfBlob(u), 2000);
    }
  });
  document.body.appendChild(pop);
}
window.saveOrShowPng = saveOrShowPng;

function _setSheetBackdropInert(on) {
  for (const sel of ['#top', '#drawer', '#tl']) {
    const node = $(sel);
    if (node) node.inert = !!on;
  }
}

function openSheet(which) {
  const sh = $('#sheet');
  if (state.sheet === which) which = null;
  state.sheet = which;
  if (!which || which !== 'card') sh.classList.remove('dcard-big');
  if (!which) {
    if (typeof stopVoice === 'function') stopVoice();
    sh.hidden = true; sh.innerHTML = ''; document.body.classList.remove('sheet-open');
    _setSheetBackdropInert(false); renderTop(); if (typeof renderMapbar === 'function') renderMapbar(); writeHash();
    if (sheetOpener && document.contains(sheetOpener)) sheetOpener.focus();
    sheetOpener = null; return;
  }
  touch();
  sheetOpener = sheetOpener || document.activeElement;
  sh.hidden = false;
  sh.innerHTML = which === 'cost' ? costSheet()
    : which === 'check' ? checkSheet()
    : which === 'tide' && typeof tideSheet === 'function' ? tideSheet()
    : which === 'postcard' ? postcardSheet()
    : which === 'photos' && typeof photoSheet === 'function' ? photoSheet()
    : which === 'card' && typeof driverCardSheet === 'function' ? driverCardSheet(state.cardStopId)
    : passSheet();
  sh.scrollTop = 0; sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-labelledby', 'sheetTitle'); sh.tabIndex = -1;
  document.body.classList.add('sheet-open');
  _setSheetBackdropInert(true);
  renderTop(); writeHash();
  (sh.querySelector('.x') || sh).focus();
}
function bindSheet() {
  $('#sheet').addEventListener('click', (e) => {
    if (e.target.closest('[data-close]')) { openSheet(state.sheet); return; }
    const ck = e.target.closest('[data-chk]');
    if (ck) {
      const id = ck.dataset.chk;
      if (ck.checked) ticked.add(id); else ticked.delete(id);
      const row = ck.closest('.chk'); if (row) row.classList.toggle('done', ck.checked);
      const pr = $('#sheet .chkprog'); if (pr) pr.outerHTML = chkProgress();
      return;
    }
    const tr = e.target.closest('[data-tier]');
    if (tr) { state.tier = tr.dataset.tier; const sc = $('#sheet').scrollTop; openSheetRefresh(); $('#sheet').scrollTop = sc; return; }
    const lg = e.target.closest('[data-leg]');
    if (lg) { const id = lg.dataset.leg; openSheet(state.sheet); goLeg(id); return; }
    const go = e.target.closest('[data-go]');
    if (go) {
      const id = go.dataset.go;
      openSheet(state.sheet);
      const target = byId[id];
      if (!target) return;
      if (target.kind && !target.from && id[0] !== 'N') goStop(id);
      else if (id[0] === 'N') goNight(id);
      else goLeg(id);
      return;
    }
    if (e.target.closest('[data-pc-dl]')) {
      const pc = document.getElementById('pcCanvas');
      if (pc) {
        const fname = `offshore48-${fmtT(state.t).replace(/[^A-Za-z0-9]/g, '_')}.png`;
        canvasToBlobUrl(pc).then(({ url }) => {
          saveOrShowPng(url, fname, '长按上方明信片即可保存到手机相册', 'Long-press postcard above to save');
        });
      }
      return;
    }
    if (e.target.closest('[data-pc-stamp-all]') && typeof stampStop === 'function') {
      for (const it of chain()) {
        if (it.type === 'stop' && STAMP_CODES[it.x.id] && it.x.arrive <= state.t) stampStop(it.x.id, true);
      }
      renderPostcardCanvas();
      return;
    }
    const td = e.target.closest('[data-tide-d]');
    if (td) {
      state.tideDate = td.dataset.tideD;
      if (typeof TIDE_DEC_2026 !== 'undefined' && TIDE_DEC_2026[state.tideDate]) state.tideMeters = TIDE_DEC_2026[state.tideDate].range;
      const sc = $('#sheet').scrollTop; openSheetRefresh(); $('#sheet').scrollTop = sc;
      if (typeof sndTick === 'function') sndTick();
      return;
    }
    if (e.target.closest('[data-stu-flip]')) {
      state.studentTries = (state.studentTries || 0) + 1;
      state.studentFlip = state.studentTries % 2 === 1 ? 'refused' : 'win';
      const sc = $('#sheet').scrollTop; openSheetRefresh(); $('#sheet').scrollTop = sc;
      if (typeof sndBell === 'function') sndBell();
      return;
    }
    if (e.target.closest('[data-dcard-big]')) {
      const sh = $('#sheet');
      sh.classList.toggle('dcard-big');
      const btn = sh.querySelector('[data-dcard-big]');
      if (btn) btn.textContent = sh.classList.contains('dcard-big') ? tx(['标准字号', 'Normal']) : tx(['放大递卡', 'Large Text']);
      return;
    }
    const csb = e.target.closest('[data-card-stop]');
    if (csb) { state.cardStopId = csb.dataset.cardStop; openSheetRefresh(); $('#sheet').scrollTop = 0; return; }
    const spk = e.target.closest('[data-speak-zh]');
    if (spk && typeof speakPhraseZh === 'function') { speakPhraseZh(spk.dataset.speakZh, spk); return; }
    if (window.passClick && window.passClick(e)) return;
  });
  $('#sheet').addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { e.stopPropagation(); openSheet(state.sheet); }
    if (e.key === 'Tab') {
      const f = [...$('#sheet').querySelectorAll('button,a,[tabindex="0"],summary,input,select')].filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      const first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
  $('#btnCost').onclick = () => openSheet('cost');
  $('#btnCheck') && ($('#btnCheck').onclick = () => openSheet('check'));
}
function openSheetRefresh() {
  const w = state.sheet;
  if (!w) return;
  const sh = $('#sheet');
  sh.innerHTML = w === 'cost' ? costSheet()
    : w === 'check' ? checkSheet()
    : w === 'tide' && typeof tideSheet === 'function' ? tideSheet()
    : w === 'postcard' ? postcardSheet()
    : w === 'photos' && typeof photoSheet === 'function' ? photoSheet()
    : w === 'card' && typeof driverCardSheet === 'function' ? driverCardSheet(state.cardStopId)
    : passSheet();
  if (w === 'postcard' && typeof renderPostcardCanvas === 'function') renderPostcardCanvas();
  if (w === 'pass' && typeof paintPassPreview === 'function') paintPassPreview();
}
// ---------------------------------------------------------------- launch card (Boarding Pass Stub)
function renderLaunch() {
  const L = state.lang;
  const depHint = typeof depSummaryLine === 'function' ? depSummaryLine() : { warn: 0, text: `${DAYS[0]} ${DATES[0]} ${state.depTime}` };
  const B = typeof computeBudget === 'function' ? computeBudget() : { lean: { total: M.tiers.lean.total } };
  const timeOpts = typeof depTimeOptionsHtml === 'function'
    ? depTimeOptionsHtml(state.depTime)
    : `<option value="${state.depTime}" selected>${state.depTime}</option>`;
  const modes = ['taxi', 'car', 'bus', 'ebike'];
  const paxList = [1, 2, 4];
  const trBtns = modes.map((k) => {
    const m = typeof TRANSPORT_MODES !== 'undefined' ? TRANSPORT_MODES[k] : { shortZh: k, shortEn: k };
    return `<button type="button" class="${state.transport === k ? 'on' : ''}" data-bp-tr="${k}">${tx([m.shortZh, m.shortEn])}</button>`;
  }).join('');
  const paxBtns = paxList.map((n) => `<button type="button" class="${state.party === n ? 'on' : ''}" data-bp-pax="${n}">${n}${tx(['人', 'p'])}</button>`).join('');
  const editing = document.querySelector(".plan-options")?.open;
  $('#launch').innerHTML =
    `<div class="bp-band mono"><span>LI’AN &nbsp; / &nbsp; LINGSHUI</span><b>LA 048</b></div>` +
    `<div class="journey"><div class="island-title">${tx(['离岸48小时','Offshore 48 Hours'])}</div>
      <div class="post-en">${L==='bi'?'Offshore 48 Hours':tx(['陵水海岸旅行地图','A weekend in Lingshui'])}</div>
      <p>${tx(['这周末，带国际室友去新村港。','A weekend in Xincun Harbour.'])}<br>${tx(['周六在渔排吃饭，周日从缆车上找它。','Dine on a raft. Spot it from the cable car the next morning.'])}</p>
      <div class="sail-data mono">${DAYS[0]} ${state.depTime} &nbsp;→&nbsp; ${DAYS[2]} ${hhmm(END)}</div>
      <div class="sail-cost">${stops.filter(s=>s.kind==='stop').length}${tx([' 站，2 晚',' stops, 2 nights'])} &nbsp; / &nbsp; ${tx(['人均约 ','Est. '])}¥${money(B.lean.total)}${tx([' 起','+ per person'])}</div>
    </div>` +
    `<details class="plan-options"><summary>${tx(['调整出发时间和交通','Edit trip settings'])}<span class="mono">${DATES[0]} &nbsp; ${state.party}${tx([' 人',' pax'])}</span></summary><div class="bp-dep">` +
      `<div class="bp-dep-row">` +
        `<label><span>${tx(['出发日期', 'Date'])}</span><input type="date" id="bpDepDate" value="${state.depDate}"></label>` +
        `<label><span>${tx(['时刻', 'Time'])}</span><select id="bpDepTime">${timeOpts}</select></label>` +
      `</div>` +
      `<div class="bp-dep-chips">` +
        ['09:00', '11:00', '14:00', '16:00'].map((tm) => `<button type="button" class="${state.depTime === tm ? 'on' : ''}" data-bp-tm="${tm}">${tm}</button>`).join('') +
        `<span class="bp-dep-st${depHint.warn ? ' warn' : ''}">${esc(depHint.text)}</span>` +
      `</div>` +
      `<div class="bp-tr-row"><div class="bp-tr-g">${trBtns}</div><div class="bp-pax-g">${paxBtns}</div></div>` +
    `</div>` +
    `</details><div class="bp-teasers"><button type="button" id="cinemaStart">${tx(['▶ 42秒短片','▶ 42s film'])}</button><button type="button" data-bp-go="ota">${tx(['看末班船对照','Ferry times'])}</button><button type="button" data-bp-go="tide">${tx(['查潮汐','Tides'])}</button></div>` +
    `<div class="bp-perf" id="bpStub" role="button" tabindex="0" aria-label="${tx(['点按或下拉船票存根启航', 'Drag down or press Enter to tear boarding stub'])}">` +
      `<span class="mono">✂ ${tx(['撕下船票启航   TEAR TO SAIL', 'TEAR STUB TO DEPART · LA-01'])}</span>` +
    `</div>` +
    `<div class="row"><button class="btn pri" id="sail">${tx(UI.sail)}</button><button class="btn" id="browse">${tx(UI.browse)}</button></div>` +
    `<div class="hint">${esc(tx(UI.cruiseHint))}</div>`;
  if (editing) $('.plan-options').open = true;
  const bd = $('#bpDepDate'), bt = $('#bpDepTime');
  if (bd) bd.onchange = (e) => { e.stopPropagation(); applyDeparture(bd.value, bt ? bt.value : state.depTime); };
  if (bt) bt.onchange = (e) => { e.stopPropagation(); applyDeparture(bd ? bd.value : state.depDate, bt.value); };
  $('#launch').querySelectorAll('[data-bp-tm]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); applyDeparture(state.depDate, b.dataset.bpTm); };
  });
  $('#launch').querySelectorAll('[data-bp-tr]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); if (typeof setTransport === 'function') setTransport(b.dataset.bpTr); };
  });
  $('#launch').querySelectorAll('[data-bp-pax]').forEach((b) => {
    b.onclick = (e) => { e.stopPropagation(); if (typeof setParty === 'function') setParty(+b.dataset.bpPax); };
  });
  $('#cinemaStart').onclick = () => startFilm();
  $('#sail').onclick = () => { touch(); cruiseStart(); };
  $('#browse').onclick = () => { touch(); state.tab = 'log'; lastDrawerKey = ''; setT(state.t); tweenCam(fitAll()); };
  $('#launch').querySelectorAll('[data-bp-go]').forEach((b) => {
    b.onclick = (e) => {
      e.stopPropagation();
      touch();
      const g = b.dataset.bpGo;
      if (g === 'ota' && typeof runOtaReplay === 'function') runOtaReplay();
      else if (g === 'night' && typeof runNightfallTheater === 'function') runNightfallTheater();
      else if (g === 'tide') openSheet('tide');
    };
  });
  if (typeof wireBoardingStub === 'function') wireBoardingStub();
}
function renderLaunchDock() {}
// ---------------------------------------------------------------- language: re-render, keeping semantic state
function setLang(l) {
  if (typeof stopVoice === 'function') stopVoice();
  const sc = $('#drawer').scrollTop, sh = state.sheet && $('#sheet').scrollTop;
  state.lang = l;
  renderTop(); renderLaunch(); drawTimeline();
  if (typeof updateBasemapAttrib === 'function') updateBasemapAttrib();
  if (typeof renderMapbar === 'function') renderMapbar();
  if (typeof renderDelayPop === 'function') renderDelayPop();
  if (typeof renderFerryDock === 'function') renderFerryDock();
  if (typeof renderDepPop === 'function') renderDepPop();
  if (typeof renderLensHud === 'function') renderLensHud();
  if (typeof renderStampBar === 'function') renderStampBar();
  lastDrawerKey = ''; camKeyPrev = ''; setT(state.t); $('#drawer').scrollTop = sc;
  if (state.sheet) { openSheetRefresh(); $('#sheet').scrollTop = sh; }
}
// ---------------------------------------------------------------- hash state
let hashLock = true, hashTimer = null;
function parseT(v) {
  if (/^\d+$/.test(v)) return +v;
  const m = /^(SUN|MON|TUE|WED|THU|FRI|SAT)-?(\d\d):?(\d\d)$/i.exec(v);
  if (!m) return null;
  const d = DAYS.indexOf(m[1].toUpperCase());
  return d >= 0 ? d * 1440 + +m[2] * 60 + +m[3] : null;
}
function writeHash() {
  if (hashLock || !state.touched) return;
  clearTimeout(hashTimer);
  hashTimer = setTimeout(() => {
    const q = new URLSearchParams();
    q.set('t', fmtT(state.t).replace(' ', '-'));
    if (state.depDate !== '2026-12-18' || state.depTime !== '14:00') q.set('dep', state.depDate + 'T' + state.depTime);
    if (state.transport !== 'taxi') q.set('tr', state.transport);
    if (state.party !== 2) q.set('pax', String(state.party));
    if (state.lang !== 'bi') q.set('l', state.lang);
    if (state.sheet && state.sheet !== 'card') q.set('p', state.sheet);
    if (state.branch === 'alt') q.set('b', 'alt');
    if (state.preset!=='classic') q.set('preset',state.preset);
    if (state.preset==='custom') q.set('route',getEditableDayLists().map(list=>list.join(',')).join('~'));
    history.replaceState(null, '', '#' + q.toString());
  }, 250);
}
