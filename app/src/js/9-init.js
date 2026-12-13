// ---------------------------------------------------------------- init
function layout() { sizeMap(); drawTimeline(); camKeyPrev = ''; applyCam(); }
function init() {
  buildWorld(); buildGeoLabels(); buildLegs(); buildMarkers(); buildCompass();
  bindMap(); bindTimeline(); bindDrawer(); bindSheet(); bindDock(); bindCruise();
  if (typeof bindCompass === 'function') bindCompass();
  if (typeof bindSim === 'function') bindSim();
  if (typeof bindRuler === 'function') bindRuler();
  if (typeof bindPhotos === 'function') bindPhotos();
  if (typeof bindLens === 'function') bindLens();
  if (typeof bindStudio === 'function') bindStudio();
  if (typeof renderStampBar === 'function') renderStampBar();
  if (document.body) document.body.dataset.bm = state.basemap || 'sat';
  if (typeof updateBasemapAttrib === 'function') updateBasemapAttrib();
  if (typeof startCanvasLoop === 'function') startCanvasLoop();
  document.querySelectorAll('#langSeg button').forEach((b) => (b.onclick = () => setLang(b.dataset.l)));
  $('#prev').onclick = () => step(-1); $('#next').onclick = () => step(1);
  const clk = $('#clock');
  if (clk) {
    const openDep = (e) => { e.stopPropagation(); touch(); if (typeof toggleDepPop === 'function') toggleDepPop(true); };
    clk.onclick = openDep;
    clk.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDep(e); } };
  }
  // arrow keys & Escape popovers while focus is on the map area or body
  window.addEventListener('keydown', (e) => {
    const t = e.target;
    if ($('#routeEditor')?.open) return;
    if (e.key === 'Escape') {
      if (state.sheet) { openSheet(state.sheet); return; }
      if (typeof _delayOpen !== 'undefined' && _delayOpen) { _delayOpen = false; if (typeof renderMapbar === 'function') renderMapbar(); if (typeof renderDelayPop === 'function') renderDelayPop(); return; }
      if (typeof _exploreOpen !== 'undefined' && _exploreOpen) { _exploreOpen = false; if (typeof renderMapbar === 'function') renderMapbar(); if (typeof renderFerryDock === 'function') renderFerryDock(); return; }
      if (typeof _ferryOpen !== 'undefined' && _ferryOpen && typeof toggleFerryDock === 'function') { toggleFerryDock(false); return; }
      if (typeof _depOpen !== 'undefined' && _depOpen && typeof toggleDepPop === 'function') { toggleDepPop(false); return; }
      if (state.lens && typeof toggleLens === 'function') { toggleLens(false); return; }
    }
    if (state.sheet || (t.closest && t.closest('input,textarea,select,[role=slider],#sheet,[role=dialog]'))) return;
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
  });
  const h = new URLSearchParams(location.hash.slice(1));
  if (['zh', 'en', 'bi'].includes(h.get('l'))) state.lang = h.get('l');
  if (h.get('b') === 'alt') state.branch = 'alt';
  if (h.get('tr') && typeof TRANSPORT_MODES !== 'undefined' && TRANSPORT_MODES[h.get('tr')]) state.transport = h.get('tr');
  if (h.get('pax') && /^[1-8]$/.test(h.get('pax'))) state.party = +h.get('pax');
  if (h.get('dep') || state.transport !== 'taxi' || state.party !== 2) {
    const dp = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(h.get('dep') || '');
    if (typeof applyDeparture === 'function') applyDeparture(dp ? dp[1] : state.depDate, dp ? dp[2] : state.depTime, { silent: true });
  }
  restoreRouteHash(h);
  const dockQ = h.get('dock'); if (['peek', 'half', 'full'].includes(dockQ)) state.dock = dockQ;
  let t = START;
  const q = new URLSearchParams(location.search);
  const liveParam = !PORTABLE_DEMO && (q.get('live') === '1' || h.get('live') === '1');
  const nowDt = new Date();
  const todayIso = `${nowDt.getFullYear()}-${pad(nowDt.getMonth() + 1)}-${pad(nowDt.getDate())}`;
  const tripStart = new Date(state.depDate + 'T00:00:00Z');
  const tripDates = [0, 1, 2].map((k) => {
    const d = new Date(tripStart.getTime() + k * 86400000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
  });
  const liveDayIdx = tripDates.indexOf(todayIso);
  const isLiveToday = !h.get('t') && !h.get('s') && (liveParam || (!DEMO_MODE && liveDayIdx >= 0));
  if (isLiveToday) {
    const dIdx = liveDayIdx >= 0 ? liveDayIdx : 1;
    const nowMin = nowDt.getHours() * 60 + nowDt.getMinutes();
    t = clamp(dIdx * 1440 + nowMin, START, END);
    state.touched = true;
    state.tab = 'stop';
  }
  if (h.get('s') && byId[h.get('s')]) { const x = byId[h.get('s')]; t = x.arrive != null ? x.arrive : x.start + 30; state.tab = 'stop'; }
  if (h.get('t') && parseT(h.get('t')) != null) { t = parseT(h.get('t')); state.tab = 'stop'; }
  if (h.get('tab')) state.tab = h.get('tab');
  if (h.get('tier') === 'comfort') state.tier = 'comfort';
  if (h.get('t') || h.get('s') || h.get('p') || h.get('dep')) state.touched = true;
  if (['cost', 'check', 'pass', 'tide', 'postcard', 'photos'].includes(h.get('p'))) state.touched = true;
  renderTop(); renderLaunch();
  if (typeof renderMapbar === 'function') renderMapbar();
  if (state.touched) { $('#launch').classList.add('gone'); $('#launch').inert = true; }
  setDock(state.dock, true); sizeMap();
  state.t = t; SEGS = segsOf(); UTOT = SEGS.reduce((s, g) => s + g.w, 0);
  applyPalette(t); drawTimeline();
  const f = focusItem().id;
  if ((h.get('s') || h.get('cam') === 'follow' || isLiveToday) && h.get('cam') !== 'fit' && f !== 'S00' && f !== 'S13') { state.follow = true; setCam(focusCam(f)); } else setCam(fitAll());
  lastDrawerKey = ''; setT(t);
  if (isLiveToday && typeof showMapToast === 'function') {
    const m = nowDt.getHours() * 60 + nowDt.getMinutes();
    const nearFerry = dayOf(t) === 1 && m >= 16 * 60 + 30 && m <= 18 * 60 + 5;
    showMapToast(nearFerry
      ? tx(['⏰ 分界洲离岛按 18:00 保守安排。当天末班及开航情况请查景区公告。', '⏰ Plan to leave Fenjiezhou by 18:00. Check the park notice for today’s last boat and service status.'])
      : tx([`📍 当天实时模式：已定位至 ${fmtT(t)}`, `📍 Live Trip-Day Mode active: ${fmtT(t)}`]));
  }
  if (['cost', 'check', 'pass', 'tide', 'postcard', 'photos'].includes(h.get('p'))) { openSheet(h.get('p')); if (h.get('p') === 'pass') paintPassPreview(); if (h.get('p') === 'postcard' && typeof renderPostcardCanvas === 'function') renderPostcardCanvas(); }
  hashLock = false;
  let rz = null;
  window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { setDock(state.dock, true); layout(); if (!state.follow) setCam(fitAll()); if (typeof syncFloatingTops === 'function') syncFloatingTops(); }, 80); });
  document.fonts && document.fonts.ready.then(() => { drawTimeline(); camKeyPrev = ''; requestOverlay(); });
}
if (DEMO_MODE) {
  window.addEventListener('keydown', (event) => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.target.closest('input,select,textarea')) return;
    if (event.key === 'Home') {
      event.preventDefault(); history.replaceState(null, '', location.pathname + location.search); location.reload();
    }
  });
}
const _openSheet = openSheet;
openSheet = function (w) { _openSheet(w); if (state.sheet === 'pass') paintPassPreview(); };
init();
