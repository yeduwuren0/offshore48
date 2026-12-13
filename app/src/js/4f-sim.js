// ---------------------------------------------------------------- domino delay simulator, sea-condition Plan B, stop toggling, mapbar
let _delayOpen = false;
let _labOpen = false;
let _toastTimer = null;

function computeBudget(ch = chain()) {
  const lean = { total: 0, by_cat: { transport: 0, food: 0, tickets: 0, lodging: 0 } };
  const comfort = { total: 0, by_cat: { transport: 0, food: 0, tickets: 0, lodging: 0 } };
  for (const it of ch) {
    if (it.type === 'leg') {
      lean.by_cat.transport += it.x.cost.min;
      comfort.by_cat.transport += it.x.cost.max;
    } else if (it.type === 'night') {
      lean.by_cat.lodging += it.x.cost.min;
      comfort.by_cat.lodging += it.x.cost.max;
    } else if (it.type === 'stop' && it.x.kind === 'stop' && !state.skipped.has(it.x.id)) {
      for (const c of it.x.costs || []) {
        const cat = c.category || 'tickets';
        const lVal = (c.optional || c.water) ? 0 : c.min;
        lean.by_cat[cat] = (lean.by_cat[cat] || 0) + lVal;
        comfort.by_cat[cat] = (comfort.by_cat[cat] || 0) + c.max;
      }
    }
  }
  for (const k of Object.keys(lean.by_cat)) {
    lean.total += lean.by_cat[k];
    comfort.total += comfort.by_cat[k];
  }
  return { lean, comfort };
}

function evalDelay(delayMin) {
  const d = Math.max(0, Math.round(delayMin || 0));
  const out = [];
  if (!d) return out;
  for (const it of chain()) {
    if (it.type !== 'stop') continue;
    const s = it.x;
    if (state.skipped.has(s.id)) continue;
    const effArr = s.arrive + d;
    if (s.kind === 'end') {
      if (effArr > END) {
        out.push({
          id: s.id, s, effArr, kind: 'overtime',
          zh: `预计 ${fmtT(effArr)} 回程（超出 48h 终点 ${effArr - END} 分）`,
          en: `Back at ${fmtT(effArr)} (${effArr - END} min past 48h)`,
        });
      }
      continue;
    }
    if (s.kind !== 'stop' || !s.hours) continue;
    const st = stopStatus(s, effArr);
    if (st.kind === 'closed' || st.kind === 'lastEntry') {
      out.push({
        id: s.id, s, effArr, kind: 'miss',
        zh: st.kind === 'lastEntry'
          ? `预计 ${hhmm(effArr)} 到达 · 已过停止入场（${hhmm(s.hours.last_entry)}）`
          : `预计 ${hhmm(effArr)} 到达 · 此时已闭馆/打烊`,
        en: st.kind === 'lastEntry'
          ? `Arrives ${hhmm(effArr)} · past last entry (${hhmm(s.hours.last_entry)})`
          : `Arrives ${hhmm(effArr)} · closed on arrival`,
      });
    } else if (s.view_sunset) {
      const sunS = dayOf(effArr) * 1440 + sunSetOn(dayOf(effArr));
      if (effArr > sunS + 5) {
        out.push({
          id: s.id, s, effArr, kind: 'sunset',
          zh: `预计 ${hhmm(effArr)} 到达 · 错过日落（${SUN_DAYS[dayOf(effArr)].sunset}）`,
          en: `Arrives ${hhmm(effArr)} · misses sunset (${SUN_DAYS[dayOf(effArr)].sunset})`,
        });
      }
    } else if (st.open && st.closeIn != null && st.closeIn <= 35) {
      out.push({
        id: s.id, s, effArr, kind: 'tight',
        zh: `预计 ${hhmm(effArr)} 到达 · 距打烊仅剩 ${Math.round(st.closeIn)} 分`,
        en: `Arrives ${hhmm(effArr)} · only ${Math.round(st.closeIn)} min before closing`,
      });
    }
  }
  return out;
}

function delayImpactFor(id) {
  if (!state.delay) return null;
  return evalDelay(state.delay).find((x) => x.id === id) || null;
}

function setDelay(m) {
  state.delay = clamp(Math.round(m || 0), 0, 120);
  renderMapbar();
  renderDelayPop();
  drawTimeline();
  lastDrawerKey = '';
  camKeyPrev = '';
  setT(state.t);
}

function toggleSkip(id) {
  if (!byId[id] || byId[id].kind !== 'stop') return;
  if (state.skipped.has(id)) state.skipped.delete(id);
  else state.skipped.add(id);
  if (typeof sndTick === 'function') sndTick();
  renderTop();
  drawTimeline();
  lastDrawerKey = '';
  camKeyPrev = '';
  setT(state.t);
  if (state.sheet) openSheetRefresh();
}

function resetSkips() {
  state.skipped.clear();
  renderTop();
  drawTimeline();
  lastDrawerKey = '';
  camKeyPrev = '';
  setT(state.t);
  if (state.sheet) openSheetRefresh();
}

function showMapToast(msg) {
  let elT = $('#maptoast');
  if (!elT) {
    elT = document.createElement('div');
    elT.id = 'maptoast';
    elT.setAttribute('role', 'status');
    wrap.appendChild(elT);
  }
  elT.textContent = msg;
  elT.classList.add('on');
  clearTimeout(_toastTimer);
  _toastTimer = setTimeout(() => elT.classList.remove('on'), 2600);
}

function renderDelayPop() {
  const pop = $('#delaypop');
  if (!pop) return;
  pop.hidden = !_delayOpen;
  if (!_delayOpen) return;
  const list = evalDelay(state.delay);
  const L = state.lang;
  const presets = [0, 30, 60, 90, 120];
  let rows = '';
  if (!state.delay) {
    rows = `<div class="dp-ok">${tx(['当前按原计划准点推进，所有站点均在营业窗口内。', 'On schedule: every stop lands inside its opening window.'])}</div>`;
  } else if (!list.length) {
    rows = `<div class="dp-ok">${tx([`整体晚点 +${state.delay} 分钟仍未触发闭馆冲突。`, `+${state.delay} min delay causes no closing conflict.`])}</div>`;
  } else {
    rows = `<ul class="dp-list">${list.map((it) =>
      `<li><button data-dp-go="${it.id}"><span class="dp-tag ${it.kind}">${esc(it.s.no || '00')}</span>` +
      `<span class="dp-txt"><b>${esc(L === 'en' ? it.s.card_title_en : it.s.card_title_zh)}</b><small>${esc(L === 'en' ? it.en : it.zh)}</small></span></button></li>`
    ).join('')}</ul>`;
  }
  pop.innerHTML =
    `<div class="dp-head"><span>${tx(['误点连锁推演', 'Domino Delay Sandbox'])}</span><b class="mono">+${state.delay} min</b><button class="dp-x" data-dp-close aria-label="close">×</button></div>` +
    `<div class="dp-presets">${presets.map((v) => `<button data-dp-val="${v}" class="${state.delay === v ? 'on' : ''}">${v ? `+${v}m` : tx(['准点', '0m'])}</button>`).join('')}</div>` +
    `<input id="dpRange" type="range" min="0" max="120" step="15" value="${state.delay}" aria-label="${tx(['晚点分钟数', 'Delay minutes'])}">` +
    rows;
}

let _exploreOpen = false;
function renderExplorePop() {
  const pop = $('#explorepop');
  if (!pop) return;
  pop.hidden = !_exploreOpen;
  if (!_exploreOpen) return;
  const pf = state.poiFilter;
  pop.innerHTML =
    `<button class="mb${pf === 'all' ? ' on' : ''}" data-poi-f="all">${tx(UI.poiAll)} (${POIS.length})</button>` +
    `<button class="mb${pf === 'coast' ? ' on' : ''}" data-poi-f="coast">${tx(UI.poiCoast)}</button>` +
    `<button class="mb${pf === 'food' ? ' on' : ''}" data-poi-f="food">${tx(UI.poiFood)}</button>` +
    `<button class="mb${pf === 'fun' ? ' on' : ''}" data-poi-f="fun">${tx(['人文乐园', 'Sights'])}</button>` +
    `<button class="mb${pf === 'off' ? ' on' : ''}" data-poi-f="off">${tx(UI.poiOff)}</button>`;
}

function renderMapbar() {
  const bar = $('#mapbar'), rail = $('#toolrail');
  const misses = state.delay ? evalDelay(state.delay).filter((x) => x.kind === 'miss' || x.kind === 'sunset').length : 0;
  const delayLbl = state.delay ? `+${state.delay}m${misses ? ` (${misses}!)` : ''}` : tx(UI.delayBtn);
  const p = state.preset;
  const icoM = (d) => `<svg class="mb-i" viewBox="0 0 16 16" aria-hidden="true">${d}</svg>`;
  const gSplit = icoM('<rect x="2" y="3" width="12" height="10" rx="1.5"/><line x1="8" y1="2" x2="8" y2="14"/>');
  const gPin   = icoM('<circle cx="8" cy="7" r="2.2"/><path d="M8 14s4.2-3.8 4.2-7a4.2 4.2 0 1 0-8.4 0c0 3.2 4.2 7 4.2 7z"/>');
  const gCard  = icoM('<rect x="2" y="3" width="12" height="10" rx="1.2"/><circle cx="6" cy="7" r="1.2"/><path d="M3.5 11.5l3-3 2.5 2.5 2-2 2 2.5"/>');
  const gMap   = icoM('<polygon points="2,4 6,2.5 10,4 14,2.5 14,12 10,13.5 6,12 2,13.5"/>');
  const gCal   = icoM('<rect x="2.5" y="3.5" width="11" height="10" rx="1.2"/><line x1="2.5" y1="6.8" x2="13.5" y2="6.8"/><line x1="5.5" y1="2" x2="5.5" y2="4.5"/><line x1="10.5" y1="2" x2="10.5" y2="4.5"/>');
  const gFerry = icoM('<path d="M2.5 11l1.5-4h8l1.5 4M5 7V4.5h6V7M2 13c1.5.8 3 .8 4.5 0s3-.8 4.5 0 3 .8 3 0"/>');
  const bm = state.basemap || 'sat';
  const customDep = state.depDate !== '2026-12-18' || state.depTime !== '14:00' || state.transport !== 'taxi' || state.party !== 2;
  const tmObj = typeof TRANSPORT_MODES !== 'undefined' ? (TRANSPORT_MODES[state.transport] || TRANSPORT_MODES.taxi) : { shortZh: '打车', shortEn: 'Cab' };
  const depBtnTxt = `${DATES[0]} ${state.depTime} · ${tx([tmObj.shortZh, tmObj.shortEn])}${state.party !== 2 ? ' ' + state.party + tx(['人', 'p']) : ''}`;
  if (typeof document !== 'undefined' && document.body) document.body.dataset.bm = bm;
  if (typeof updateBasemapAttrib === 'function') updateBasemapAttrib();
  if (bar) {
    bar.innerHTML =
      `<button id="mbEdit" class="mb">＋ ${tx(['编辑行程','Edit trip'])}</button>` +
      `<div class="mb-seg route-seg" role="group" aria-label="${tx(['选择路线', 'Select route'])}">` +
        `<button id="prClassic" class="mb${p === 'classic' ? ' on' : ''}" data-set-preset="classic">${tx(UI.routeClassic)}</button>` +
        `<button id="prLight" class="mb${p === 'lighthouse' ? ' on' : ''}" data-set-preset="lighthouse">${tx(UI.routeLight)}</button>` +
        `<button id="mbBranch" class="mb${p === 'windy' ? ' on alt' : ''}" data-set-preset="windy">${tx(UI.routeWindy)}</button>` +
        (p === 'custom' ? `<span class="mb-tag">${tx(UI.routeCustom)}</span>` : '') +
      `</div>` +
      `<div class="mb-seg bm-seg" id="mbBasemap" role="group" aria-label="${tx(['底图切换', 'Basemap'])}">` +
        `<button class="mb${bm === 'sat' ? ' on' : ''}" data-bm="sat">${tx(['卫星', 'Sat'])}</button>` +
        `<button class="mb${bm === 'chart' ? ' on' : ''}" data-bm="chart" title="${tx(['手绘航海风格地图（突出海岸、岛屿与航线）', 'Hand-drawn nautical chart (coast, islands & sea routes)'])}">${tx(['海图', 'Chart'])}</button>` +
        `<button class="mb${bm === 'topo' ? ' on' : ''}" data-bm="topo">${tx(['地形', 'Topo'])}</button>` +
      `</div>` +
      `<button id="navPlay" class="mb navcta${typeof CRUISE !== 'undefined' && CRUISE.on ? ' on' : ''}">${typeof CRUISE !== 'undefined' && CRUISE.on ? '⏸ ' + tx(UI.pause) : '▶ ' + tx(UI.navPlay)}</button>` +
      `<button id="mbDep" class="mb${(typeof _depOpen !== 'undefined' && _depOpen) || customDep ? ' on' : ''}" aria-expanded="${typeof _depOpen !== 'undefined' && _depOpen}">${gCal}${esc(depBtnTxt)}</button>` +
      `<button id="mbFerry" class="mb${typeof _ferryOpen !== 'undefined' && _ferryOpen ? ' on' : ''}" aria-pressed="${typeof _ferryOpen !== 'undefined' && _ferryOpen}">${gFerry}${tx(UI.ferryBtn)}</button>` +
      `<button id="mbExplore" class="mb${_exploreOpen || state.poiFilter !== 'off' ? ' on' : ''}" aria-expanded="${_exploreOpen}">${gPin}${tx(UI.poiAll)} ▾</button>`;
  }
  if (rail) {
    rail.innerHTML =
      `<div class="lab-tray"${_labOpen ? '' : ' hidden'}>` +
      `<button id="mbLoc" class="mb${state.userLoc ? ' on' : ''}" aria-pressed="${!!state.userLoc}" title="${tx(['定位我在哪（不在陵水时自动切换新村码头演示）', 'Locate me (falls back to Xincun Pier demo outside Lingshui)'])}">📍 ${tx(['我在现场', 'Locate'])}</button>` +
      `<button id="mbTide" class="mb${state.sheet === 'tide' ? ' on' : ''}">${tx(UI.tideBtn)}</button>` +
        `<button id="mbLens" class="mb${state.lens ? ' on' : ''}" aria-pressed="${state.lens}">${gSplit}${tx(UI.lensBtn)}</button>` +
        `<button id="mbTilt" class="mb${state.tilt ? ' on' : ''}" aria-pressed="${state.tilt}">${tx(UI.tilt25d)}</button>` +
        `<button id="mbDelay" class="mb${state.delay || _delayOpen ? ' on' : ''}${misses ? ' warn' : ''}" aria-expanded="${_delayOpen}">${esc(delayLbl)}</button>` +
        `<button id="mbNotes" class="mb${state.notes ? ' on' : ''}" aria-pressed="${state.notes}">${tx(UI.notesBtn)}</button>` +
        `<button id="mbRuler" class="mb${state.ruler ? ' on' : ''}" aria-pressed="${state.ruler}">${tx(UI.rulerBtn)}</button>` +
        `<button id="mbSound" class="mb${state.sound ? ' on' : ''}" aria-pressed="${state.sound}">${tx(UI.soundBtn)}</button>` +
      `</div>` +
      `<button id="mbFilm" class="mb">▶ ${tx(['沉浸短片', 'Film'])}</button>` +
      `<button id="mbSnap" class="mb">${gCard}${tx(UI.snapBtn)}</button>` +
      `<button id="labToggle" class="mb${_labOpen ? ' on' : ''}" aria-expanded="${_labOpen}">⚙ ${tx(['地图工具', 'Map Tools'])}</button>`;
  }
  renderExplorePop();
  if (typeof syncFloatingTops === 'function') syncFloatingTops();
}

function bindSim() {
  const bar = $('#mapbar'), rail = $('#toolrail'), exp = $('#explorepop'), pop = $('#delaypop');
  const handleToolClick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    e.stopPropagation();
    touch();
    if (b.dataset.setPreset && typeof selectPreset === 'function') {
      _exploreOpen = false;
      selectPreset(b.dataset.setPreset);
      if (typeof sndTick === 'function') sndTick();
    } else if (b.dataset.poiF) {
      state.poiFilter = b.dataset.poiF;
      _exploreOpen = false;
      renderMapbar();
      camKeyPrev = '';
      requestOverlay();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.dataset.bm) {
      state.basemap = b.dataset.bm;
      if (document.body) document.body.dataset.bm = state.basemap;
      if (typeof updateBasemapAttrib === 'function') updateBasemapAttrib();
      if (typeof markCvDirty === 'function') markCvDirty(true);
      renderMapbar();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'mbExplore') {
      _exploreOpen = !_exploreOpen;
      if (_exploreOpen && typeof _depOpen !== 'undefined') _depOpen = false;
      renderMapbar();
      if (typeof renderFerryDock === 'function') renderFerryDock();
      if (typeof renderDepPop === 'function') renderDepPop();
    } else if (b.id === 'mbDep') {
      if (typeof toggleDepPop === 'function') toggleDepPop();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'navPlay') {
      _exploreOpen = false;
      if (typeof cruiseToggle === 'function') cruiseToggle();
      renderMapbar();
    } else if (b.id === 'mbFerry') {
      if (typeof toggleFerryDock === 'function') toggleFerryDock();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'mbLoc') {
      if (typeof toggleLocateMe === 'function') toggleLocateMe();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'mbTide') {
      openSheet('tide');
      renderMapbar();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'mbLens') {
      if (typeof toggleLens === 'function') toggleLens();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'labToggle') {
      _labOpen = !_labOpen;
      renderMapbar();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'mbSnap') {
      if (typeof openPostcardSheet === 'function') openPostcardSheet();
    } else if (b.id === 'mbTilt') { setTilt(!state.tilt); if (typeof sndTick === 'function') sndTick(); }
    else if (b.id === 'mbDelay') { _delayOpen = !_delayOpen; renderMapbar(); renderDelayPop(); }
    else if (b.id === 'mbNotes') {
      state.notes = !state.notes;
      renderMapbar();
      camKeyPrev = '';
      requestOverlay();
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'mbRuler') {
      setRulerMode(!state.ruler);
      if (typeof sndTick === 'function') sndTick();
    } else if (b.id === 'mbEdit') { _exploreOpen=false; _depOpen=false; _delayOpen=false; renderMapbar(); renderDepPop(); openRouteEditor();
    } else if (b.id === 'mbFilm') {
      startFilm();
    } else if (b.id === 'mbSound') {
      if (typeof toggleSound === 'function') toggleSound();
      renderMapbar();
    }
  };
  if (bar) {
    bar.addEventListener('click', handleToolClick);
    bar.addEventListener('pointerover', (e) => {
      const b = e.target.closest('[data-set-preset]');
      if (b && typeof previewPreset === 'function') previewPreset(b.dataset.setPreset);
    });
    bar.addEventListener('pointerleave', () => { if (typeof clearPreview === 'function') clearPreview(); });
  }
  if (rail) rail.addEventListener('click', handleToolClick);
  if (exp) exp.addEventListener('click', handleToolClick);
  if (pop) {
    pop.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-dp-close]')) { _delayOpen = false; renderMapbar(); renderDelayPop(); return; }
      const pv = e.target.closest('[data-dp-val]');
      if (pv) { setDelay(+pv.dataset.dpVal); if (typeof sndTick === 'function') sndTick(); return; }
      const go = e.target.closest('[data-dp-go]');
      if (go) { goStop(go.dataset.dpGo, true); }
    });
    pop.addEventListener('input', (e) => {
      if (e.target.id === 'dpRange') setDelay(+e.target.value);
    });
  }
}
