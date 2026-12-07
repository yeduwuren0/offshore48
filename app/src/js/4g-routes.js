// ---------------------------------------------------------------- multi-route presets, discoverable POIs, smart optimizer, ghost preview
const POI_CAT = {
  sight: 'coast', nature: 'coast',
  food: 'food', market: 'food', nightlife: 'food', cafe: 'fun',
  activity: 'fun', culture: 'fun', campus: 'fun',
};

function wgsToGcj(lng, lat) {
  const a = 6378245.0, ee = 0.006693421622965943, pi = Math.PI;
  let dLat = -100 + 2 * (lng - 105) + 3 * (lat - 35) + 0.2 * (lat - 35) ** 2 + 0.1 * (lng - 105) * (lat - 35) + 0.2 * Math.sqrt(Math.abs(lng - 105));
  dLat += (20 * Math.sin(6 * (lng - 105) * pi) + 20 * Math.sin(2 * (lng - 105) * pi)) * 2 / 3;
  dLat += (20 * Math.sin((lat - 35) * pi) + 40 * Math.sin((lat - 35) / 3 * pi)) * 2 / 3;
  dLat += (160 * Math.sin((lat - 35) / 12 * pi) + 320 * Math.sin((lat - 35) * pi / 30)) * 2 / 3;
  let dLng = 300 + (lng - 105) + 2 * (lat - 35) + 0.1 * (lng - 105) ** 2 + 0.1 * (lng - 105) * (lat - 35) + 0.1 * Math.sqrt(Math.abs(lng - 105));
  dLng += (20 * Math.sin(6 * (lng - 105) * pi) + 20 * Math.sin(2 * (lng - 105) * pi)) * 2 / 3;
  dLng += (20 * Math.sin((lng - 105) * pi) + 40 * Math.sin((lng - 105) / 3 * pi)) * 2 / 3;
  dLng += (150 * Math.sin((lng - 105) / 12 * pi) + 300 * Math.sin((lng - 105) / 30 * pi)) * 2 / 3;
  const rLat = lat / 180 * pi;
  let m = Math.sin(rLat); m = 1 - ee * m * m; const sm = Math.sqrt(m);
  dLat = (dLat * 180) / ((a * (1 - ee)) / (m * sm) * pi);
  dLng = (dLng * 180) / (a / sm * Math.cos(rLat) * pi);
  return { lat: +(lat + dLat).toFixed(6), lng: +(lng + dLng).toFixed(6) };
}

function parsePoiHours(str) {
  if (!str) return { display_zh: '开放时间待确认', display_en: 'Hours to confirm', intervals: [[480, 1320]], confidence: 'estimate', basis_user_zh: '未见公示时间，按常规白天至晚间估算', basis_user_en: 'Estimated daytime hours', closed_weekdays: [] };
  if (/24|全天/.test(str)) return { display_zh: str, display_en: 'Open 24h', intervals: [[0, 1440]], confidence: 'likely', basis_user_zh: '公开信息标明全天开放', basis_user_en: 'Open all day per public info', closed_weekdays: [] };
  const m = /(\d{1,2}):(\d{2})\s*[-–]\s*(\d{1,2}):(\d{2})/.exec(str);
  if (m) {
    const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4];
    return { display_zh: str, display_en: str, intervals: [[a, b > a ? b : 1440]], confidence: /约/.test(str) ? 'estimate' : 'likely', basis_user_zh: '按研究底稿公开营业时段', basis_user_en: 'From researched POI hours', closed_weekdays: [] };
  }
  return { display_zh: str, display_en: str, intervals: [[540, 1320]], confidence: 'estimate', basis_user_zh: str, basis_user_en: str, closed_weekdays: [] };
}

function ensurePoiStop(p, noStr) {
  const id = 'P_' + p.id;
  if (byId[id]) { if (noStr != null) byId[id].no = noStr; return byId[id]; }
  const isFood = ['food', 'market', 'nightlife', 'cafe'].includes(p.category);
  const c = p.cost_cny_pp || { min: 0, max: 0, note: '' };
  const costs = (c.max > 0 || c.min > 0) ? [{
    category: isFood ? 'food' : 'tickets',
    label_zh: c.note || p.name_zh,
    label_en: p.name_en,
    min: c.min || 0,
    max: c.max || c.min || 0,
    confidence: p.confidence || 'estimate',
    basis_user_zh: c.note || '研究底稿公开参考价',
    basis_user_en: 'From researched POI data',
  }] : [];
  const s = {
    id, no: noStr || '★', kind: 'stop',
    name_zh: p.name_zh, name_en: p.name_en,
    card_title_zh: p.name_zh.length > 10 ? p.name_zh.slice(0, 9) : p.name_zh,
    card_title_en: p.name_en.length > 24 ? p.name_en.slice(0, 22) + '…' : p.name_en,
    address_zh: p.address_zh || '', address_en: p.address_zh || '',
    coord: { precision: 'area', wgs84: p.wgs84, gcj02: wgsToGcj(p.wgs84.lng, p.wgs84.lat), basis_user_zh: '研究底稿公开坐标（research/pois.json）', basis_user_en: 'Researched POI coordinates' },
    hours: parsePoiHours(p.opening_hours),
    view_sunset: p.best_time === 'sunset',
    one_liner_zh: p.one_liner_zh, one_liner_en: p.one_liner_en,
    guide_zh: p.intl_student_tip || p.one_liner_zh, guide_en: p.one_liner_en,
    roommate_en: p.one_liner_en,
    costs,
    sources: p.sources || [],
    poi_confidence: p.confidence || 'estimate',
    checked_at: '2026-11-30',
    themes: [p.category],
    arrive: START, depart: START + 60,
  };
  byId[id] = s;
  P[id] = project(p.wgs84.lng, p.wgs84.lat);
  buildOneMarker(s);
  return s;
}

const LIGHTHOUSE_DAY_STOPS = [
  ['P_qingshui-lighthouse', 'P_jianjian-cafe', 'P_longtouling', 'P_yingzhou-night-market'],
  ['P_xiangshui-bay', 'P_shuangfan-shi', 'P_hainan-ocean-paradise', 'S08', 'S09'],
  ['S10', 'S11', 'S12'],
];

function getEditableDayLists() {
  const days = [[], [], []];
  for (const it of chain()) {
    if (it.type === 'stop' && it.x.kind === 'stop') days[dayOf(it.a)].push(it.x.id);
  }
  return days;
}

function makeRoadLeg(id, a, b, dep) {
  const verified = [...legs, ...altLegs].find((l) => l.from === a.id && l.to === b.id);
  if (verified) {
    return Object.assign({}, verified, { id, depart: dep, arrive: dep + verified.planned_min, streets: verified.streets || matchRoadNames(verified.coords) });
  }
  const sameSpot = haversineKm(...ll(a), ...ll(b)) < 0.7;
  const mode = sameSpot ? 'walk' : (a.id === 'S07' && b.id === 'S08') || (a.id === 'S08' && b.id === 'S09') ? 'ferry' : 'taxi';
  const r = routeBetween(ll(a), ll(b), mode);
  const mins = mode === 'walk' ? Math.max(5, Math.round((r.km / 4.5) * 60)) : mode === 'ferry' ? 20 : Math.max(8, Math.round((r.km / 38) * 60) + 5);
  const cMin = mode === 'walk' ? 0 : mode === 'ferry' ? 0 : Math.max(5, Math.round((r.km * 2.0) / 2));
  const cMax = mode === 'walk' ? 0 : mode === 'ferry' ? 40 : Math.max(8, Math.round((r.km * 3.2) / 2));
  const stTxt = r.streets && r.streets.length ? `沿 ${r.streets.join(' → ')}，` : '';
  const outLeg = {
    id, from: a.id, to: b.id, mode,
    mode_zh: mode === 'walk' ? '步行' : mode === 'ferry' ? '渡船' : '网约车',
    mode_en: mode === 'walk' ? 'Walk' : mode === 'ferry' ? 'Ferry' : 'Ride-hail',
    depart: dep, arrive: dep + mins, planned_min: mins, coords: r.coords, streets: r.streets || [],
    cost: {
      min: cMin, max: cMax, confidence: 'estimate',
      basis_user_zh: mode === 'walk' ? `步行约 ${r.km.toFixed(1)} 公里` : `按真实路网计算约 ${r.km.toFixed(1)} 公里，网约车 2.0–3.2 元/公里（两人均摊）`,
      basis_user_en: mode === 'walk' ? `Walk ~${r.km.toFixed(1)} km` : `Road distance ~${r.km.toFixed(1)} km, ride-hail ¥2.0–3.2/km split by two`,
    },
    note_zh: r.routed ? `${stTxt}沿 OSM 真实路网规划约 ${r.km.toFixed(1)} 公里。` : `直线估算约 ${r.km.toFixed(1)} 公里。`,
    note_en: r.routed ? `${r.streets && r.streets.length ? 'Via ' + r.streets.join(' → ') + ' · ' : ''}OSM road route (~${r.km.toFixed(1)} km).` : `Straight-line estimate (~${r.km.toFixed(1)} km).`,
    sources: [{ title: 'OpenStreetMap 路网计算', url: 'https://www.openstreetmap.org/', accessed: '2026-11-30' }],
  };
  if (typeof applyLegTransport === 'function' && mode === 'taxi') {
    applyLegTransport(outLeg, {
      mode: 'taxi', mode_zh: outLeg.mode_zh, mode_en: outLeg.mode_en,
      planned_min: mins, cost: { ...outLeg.cost }, note_zh: outLeg.note_zh, note_en: outLeg.note_en,
    }, state.transport, state.party);
  }
  return outLeg;
}

function buildCustomChain(dayLists, presetName) {
  if (typeof clearPreview === 'function') clearPreview();
  while (customLegs.length) {
    const old = customLegs.pop();
    if (legEls[old.id]) { legEls[old.id].g.remove(); delete legEls[old.id]; }
    if (byId[old.id] === old) delete byId[old.id];
  }
  const out = [];
  let legSeq = 1, stopNoSeq = 1;
  const cloneStop = (sid) => {
    let orig = byId[sid];
    if (!orig && sid.startsWith('P_')) {
      const p = POIS.find((x) => 'P_' + x.id === sid);
      if (p) orig = ensurePoiStop(p);
    }
    if (!orig) return null;
    if (orig.kind === 'origin' || orig.kind === 'end') return Object.assign({}, orig);
    const s = Object.assign({}, orig, { no: pad(stopNoSeq++) });
    byId[s.id] = s;
    if (!mkEls[s.id]) buildOneMarker(s); else mkEls[s.id].s = s;
    return s;
  };
  const s0 = cloneStop('S00');
  out.push({ type: 'stop', x: s0, a: START, b: START });
  let cur = s0, t = START;
  const dayStart = [START, 1440 + 510, 2880 + 450];
  const dayLimit = [1440 - 200, 1440 + 1230, END - 45];
  const nIds = ['N1', 'N2'];

  for (let d = 0; d < 3; d++) {
    t = Math.max(t, dayStart[d]);
    const list = dayLists[d] || [];
    for (const sid of list) {
      const nxt = cloneStop(sid);
      if (!nxt) continue;
      const l = makeRoadLeg('CL_' + (legSeq++), cur, nxt, t);
      customLegs.push(l);
      byId[l.id] = l;
      buildOneLeg(l);
      out.push({ type: 'leg', x: l, a: l.depart, b: l.arrive });
      t = l.arrive;
      const origStay = (byId[sid] && byId[sid].depart && byId[sid].arrive) ? (byId[sid].depart - byId[sid].arrive) : 65;
      const stay = clamp(origStay, 35, 110);
      nxt.arrive = t;
      nxt.depart = Math.min(dayLimit[d], t + stay);
      if (nxt.depart <= nxt.arrive) nxt.depart = nxt.arrive + 30;
      out.push({ type: 'stop', x: nxt, a: nxt.arrive, b: nxt.depart });
      t = nxt.depart;
      cur = nxt;
    }
    if (d < 2) {
      const n = Object.assign({}, byId[nIds[d]]);
      const l = makeRoadLeg('CL_' + (legSeq++), cur, n, t);
      customLegs.push(l);
      byId[l.id] = l;
      buildOneLeg(l);
      out.push({ type: 'leg', x: l, a: l.depart, b: l.arrive });
      t = l.arrive;
      n.start = t;
      n.end = dayStart[d + 1] - 20;
      out.push({ type: 'night', x: n, a: n.start, b: n.end });
      t = n.end;
      cur = n;
    }
  }
  const sEnd = cloneStop('S13');
  const lEnd = makeRoadLeg('CL_' + (legSeq++), cur, sEnd, t);
  lEnd.arrive = Math.max(lEnd.arrive, END);
  customLegs.push(lEnd);
  byId[lEnd.id] = lEnd;
  buildOneLeg(lEnd);
  out.push({ type: 'leg', x: lEnd, a: lEnd.depart, b: lEnd.arrive });
  sEnd.arrive = lEnd.arrive; sEnd.depart = lEnd.arrive;
  out.push({ type: 'stop', x: sEnd, a: sEnd.arrive, b: sEnd.arrive });

  state.customChain = out;
  state.preset = presetName || 'custom';
  SEGS = segsOf(); UTOT = SEGS.reduce((s, g) => s + g.w, 0);
  state.t = clamp(state.t, START, out[out.length - 1].b);
  posCache = null; camKeyPrev = '';
  drawTimeline();
  renderTop();
  if (typeof renderMapbar === 'function') renderMapbar();
  lastDrawerKey = '';
  setT(state.t);
  if (state.sheet) openSheetRefresh();
}

function selectPreset(name) {
  if (typeof cruiseStop === 'function') cruiseStop();
  clearPreview();
  state.selectedPoi = null;
  if (name === 'classic' || name === 'windy') {
    state.customChain = null;
    state.preset = name;
    state.skipped.clear();
    for (const s of [...stops, ...altStops]) { byId[s.id] = s; if (mkEls[s.id]) mkEls[s.id].s = s; }
    posCache = null; camKeyPrev = '';
    setBranch(name === 'windy' ? 'alt' : 'main');
    setT(START);
    tweenCam(fitAll(), 650);
    showMapToast(name === 'windy' ? tx(['已切换至岸上吃货线（零渡船风险）', 'Switched to Shoreline Food Route']) : tx(['已切换至经典山海 48 小时主线', 'Switched to Classic Bay 48h Route']));
    return;
  }
  if (name === 'lighthouse') {
    state.skipped.clear();
    state.branch = 'main';
    buildCustomChain(LIGHTHOUSE_DAY_STOPS, 'lighthouse');
    setT(START);
    tweenCam(fitAll(), 650);
    showMapToast(tx(['已按真实路网生成「灯塔看海慢游线」（清水湾灯塔 + 龙头岭 + 香水湾 + 渔排）', 'Built Lighthouse Coast Route along real OSM roads']));
  }
}

// Smart minimal-detour insertion across the 3 days
function addPoiToRoute(poiId, replaceStopId) {
  const p = POIS.find((x) => x.id === poiId);
  if (!p) return;
  const s = ensurePoiStop(p);
  const days = getEditableDayLists();
  if (replaceStopId) {
    let rep = false;
    for (const list of days) {
      const idx = list.indexOf(replaceStopId);
      if (idx >= 0) { list[idx] = s.id; rep = true; break; }
    }
    if (!rep) days[0].push(s.id);
  } else {
    const anchors = [['S00', 'N1'], ['N1', 'N2'], ['N2', 'S13']];
    let bestD = 0, bestI = days[0].length, bestCost = Infinity;
    const pLL = ll(s);
    for (let d = 0; d < 3; d++) {
      const seq = [anchors[d][0], ...days[d], anchors[d][1]];
      for (let i = 0; i < seq.length - 1; i++) {
        const a = byId[seq[i]], b = byId[seq[i + 1]];
        if (!a || !b) continue;
        const aLL = ll(a), bLL = ll(b);
        const detour = haversineKm(...aLL, ...pLL) + haversineKm(...pLL, ...bLL) - haversineKm(...aLL, ...bLL);
        if (detour < bestCost) { bestCost = detour; bestD = d; bestI = i; }
      }
    }
    days[bestD].splice(bestI, 0, s.id);
  }
  state.selectedPoi = null;
  buildCustomChain(days, 'custom');
  goStop(s.id, true);
  showMapToast(tx([`已智能插入顺路位置：${p.name_zh}（重算路网完成）`, `Inserted ${p.name_en} at minimal detour`]));
}

function editCustomStop(stopId, op) {
  const days = getEditableDayLists();
  for (let d = 0; d < 3; d++) {
    const idx = days[d].indexOf(stopId);
    if (idx < 0) continue;
    if (op === 'del') days[d].splice(idx, 1);
    else if (op === 'up' && idx > 0) { const t = days[d][idx - 1]; days[d][idx - 1] = days[d][idx]; days[d][idx] = t; }
    else if (op === 'dn' && idx < days[d].length - 1) { const t = days[d][idx + 1]; days[d][idx + 1] = days[d][idx]; days[d][idx] = t; }
    break;
  }
  buildCustomChain(days, 'custom');
}

// 1-click 2-opt geographic optimization per day
function optimizeCustomRoute() {
  const days = getEditableDayLists();
  const anchors = [['S00', 'N1'], ['N1', 'N2'], ['N2', 'S13']];
  const pathDist = (aId, seq, bId) => {
    const full = [aId, ...seq, bId].filter((id) => byId[id]);
    let sum = 0;
    for (let i = 1; i < full.length; i++) sum += haversineKm(...ll(byId[full[i - 1]]), ...ll(byId[full[i]]));
    return sum;
  };
  let beforeKm = 0, afterKm = 0;
  const optDays = days.map((list, d) => {
    const aId = anchors[d][0], bId = anchors[d][1];
    beforeKm += pathDist(aId, list, bId);
    if (list.length <= 2) { afterKm += pathDist(aId, list, bId); return list; }
    // Nearest neighbor + 2-opt
    const rem = [...list], curList = [];
    let last = byId[aId];
    while (rem.length) {
      let bi = 0, bd = Infinity;
      for (let i = 0; i < rem.length; i++) {
        const dist = haversineKm(...ll(last), ...ll(byId[rem[i]]));
        if (dist < bd) { bd = dist; bi = i; }
      }
      const pick = rem.splice(bi, 1)[0];
      curList.push(pick);
      last = byId[pick];
    }
    let improved = true;
    while (improved) {
      improved = false;
      for (let i = 0; i < curList.length - 1; i++) {
        for (let j = i + 1; j < curList.length; j++) {
          const cand = [...curList.slice(0, i), ...curList.slice(i, j + 1).reverse(), ...curList.slice(j + 1)];
          if (pathDist(aId, cand, bId) + 0.05 < pathDist(aId, curList, bId)) {
            curList.splice(0, curList.length, ...cand);
            improved = true;
          }
        }
      }
    }
    const dBefore = pathDist(aId, list, bId), dAfter = pathDist(aId, curList, bId);
    if (dAfter + 0.2 < dBefore) { afterKm += dAfter; return curList; }
    afterKm += dBefore;
    return list;
  });
  const saved = beforeKm - afterKm;
  if (saved > 0.3) {
    buildCustomChain(optDays, 'custom');
    showMapToast(tx([`已智能顺路重排：减少绕路约 ${saved.toFixed(1)} km`, `Optimized: saved ~${saved.toFixed(1)} km of detour`]));
  } else {
    showMapToast(tx(['当前站点顺序已是顺路最优', 'Current stop order is already optimal']));
  }
}

// Live hover ghost-route preview when hovering route tabs
const _ghostCache = {};
function previewPreset(name) {
  gGhost.textContent = '';
  const card = $('#ghostcard');
  if (name === state.preset || mobile() || (typeof CRUISE !== 'undefined' && CRUISE.on)) { if (card) card.hidden = true; return; }
  if (!_ghostCache[name]) {
    if (name === 'classic') {
      _ghostCache[name] = { title: UI.routeClassic, stops: 12, price: '¥807–1,713', coordsList: legs.map((l) => l.coords) };
    } else if (name === 'windy') {
      const ch = chains.alt;
      _ghostCache[name] = { title: UI.routeWindy, stops: 13, price: '¥757–1,459', coordsList: ch.filter((c) => c.type === 'leg').map((c) => c.x.coords) };
    } else if (name === 'lighthouse') {
      const pts = ['S00', ...LIGHTHOUSE_DAY_STOPS.flat(), 'S13'].map((id) => {
        if (byId[id]) return ll(byId[id]);
        const p = POIS.find((x) => 'P_' + x.id === id);
        return p ? [p.wgs84.lng, p.wgs84.lat] : null;
      }).filter(Boolean);
      const segs = [];
      for (let i = 1; i < pts.length; i++) segs.push(routeBetween(pts[i - 1], pts[i], 'taxi').coords);
      _ghostCache[name] = { title: UI.routeLight, stops: 12, price: '¥882–1,544', coordsList: segs };
    }
  }
  const g = _ghostCache[name];
  if (!g) return;
  for (const pts of g.coordsList) {
    const d = 'M' + pts.map(([lng, lat]) => screen(project(lng, lat)).map((v) => v.toFixed(1)).join(' ')).join('L');
    el('path', { class: 'ghost-line', d }, gGhost);
  }
  if (card) {
    card.hidden = false;
    card.textContent = `${tx(g.title)} · ${g.stops} ${tx(UI.stops)} · ${g.price} · ${tx(['点击切换路线', 'Click to switch'])}`;
  }
}
function clearPreview() {
  gGhost.textContent = '';
  const card = $('#ghostcard');
  if (card) card.hidden = true;
}

const CAT_GLYPH = {
  coast: '<path d="M-3 2.5C-1.5 1 1.5 4 3 2.5M0 -3.5L2 0.5H-2Z"/>',
  food: '<path d="M-3 -1H3C3 1.8 1.5 3 0 3C-1.5 3 -3 1.8 -3 -1ZM-1.5 -3V-1M1.5 -3V-1"/>',
  fun: '<path d="M0 -3.3L1 -1L3.4 -0.7L1.6 1L2 3.4L0 2.2L-2 3.4L-1.6 1L-3.4 -0.7L-1 -1Z"/>',
};

const _epoiNodes = {};
function _getEpoiNode(p, cat) {
  if (_epoiNodes[p.id]) return _epoiNodes[p.id];
  const g = el('g', {
    class: 'epoi cat-' + cat, tabindex: 0, role: 'button', 'aria-label': p.name_zh + ' ' + p.name_en,
  }, gExplore);
  el('circle', { class: 'ep-hit', r: 13 }, g);
  const pin = el('g', { class: 'ep-pin' }, g);
  const fx = el('g', { class: 'ep-fx' }, pin);
  el('circle', { class: 'ep-ring', r: 10.5 }, fx);
  el('circle', { class: 'ep-bg', r: 6.5 }, fx);
  const gl = el('g', { class: 'ep-ico' }, fx);
  gl.innerHTML = CAT_GLYPH[cat] || CAT_GLYPH.fun;
  const lbl = el('text', { class: 'ep-lbl', x: 9, y: 3.5 }, g);
  g.addEventListener('pointerenter', (e) => {
    const c = p.cost_cny_pp || { min: 0, max: 0 };
    const pr = c.max === 0 ? tx(['免费', 'Free']) : `¥${c.min || 0}${c.max > c.min ? '–' + c.max : ''}`;
    const hrs = p.opening_hours ? ` · ${p.opening_hours}` : '';
    tip.innerHTML =
      `<div class="tip-h"><span class="tip-no">✦</span><b>${esc(state.lang === 'en' ? p.name_en : p.name_zh)}</b></div>` +
      `<div class="tip-meta mono">${esc(pr + hrs)}</div>` +
      `<div class="tip-act">${esc(tx(['点击查看或加入路线', 'Click to inspect / add']))}</div>`;
    tip.style.display = 'block';
    moveTip(e);
  });
  g.addEventListener('pointermove', moveTip);
  g.addEventListener('pointerleave', () => { tip.style.display = 'none'; });
  g.addEventListener('click', (e) => {
    e.stopPropagation();
    tip.style.display = 'none';
    touch();
    state.selectedPoi = p.id;
    state.tab = 'stop';
    lastDrawerKey = ''; camKeyPrev = '';
    renderDrawer();
    requestOverlay();
    tweenCam(clampCam({ cx: project(p.wgs84.lng, p.wgs84.lat)[0], cy: project(p.wgs84.lng, p.wgs84.lat)[1], s: Math.max(cam.s, 4.8) }), 500);
  });
  _epoiNodes[p.id] = { g, pin, lbl, cat };
  return _epoiNodes[p.id];
}

function drawExplorePois(pos) {
  if (!POIS.length || state.poiFilter === 'off') {
    for (const k in _epoiNodes) _epoiNodes[k].g.style.display = 'none';
    return;
  }
  const activeIds = new Set(chain().map((c) => c.x.id));
  const poiS = clamp(Math.pow(Math.max(0.6, cam.s) / 4.0, 0.36), 0.60, 1.45);
  const epFs = clamp(9.0 + Math.log2(Math.max(0.85, cam.s)) * 1.1, 8.8, 13.5);
  svgOverlay.style.setProperty('--ep-fs', epFs.toFixed(1) + 'px');
  const showLabel = cam.s >= 2.6;
  const taken = [];
  for (const id in pos) if (pos[id]) taken.push([pos[id][0] - 20, pos[id][1] - 18, pos[id][0] + 20, pos[id][1] + 18]);

  for (const p of POIS) {
    const cat = POI_CAT[p.category] || 'fun';
    const node = _getEpoiNode(p, cat);
    if (activeIds.has('P_' + p.id) || (state.poiFilter !== 'all' && state.poiFilter !== cat)) {
      node.g.style.display = 'none';
      continue;
    }
    const prj = p._proj || (p._proj = project(p.wgs84.lng, p.wgs84.lat));
    const [sx, sy] = screen(prj);
    if (!Number.isFinite(sx) || !Number.isFinite(sy) || sx < -20 || sx > W + 20 || sy < -20 || sy > H + 20) {
      node.g.style.display = 'none';
      continue;
    }
    let nearMain = false;
    for (const id in pos) if (pos[id] && Math.hypot(pos[id][0] - sx, pos[id][1] - sy) < 16) { nearMain = true; break; }
    if (nearMain) { node.g.style.display = 'none'; continue; }

    const sel = state.selectedPoi === p.id;
    node.g.style.display = '';
    node.g.classList.toggle('sel', sel);
    node.g.setAttribute('transform', `translate(${sx.toFixed(1)} ${sy.toFixed(1)})`);
    if (node.pin) node.pin.setAttribute('transform', `scale(${(sel ? poiS * 1.18 : poiS).toFixed(3)})`);
    const lx = Math.round(9 * poiS + 2);
    node.lbl.setAttribute('x', lx);
    let showTxt = '';
    if (showLabel || sel) {
      const txt = state.lang === 'en' ? p.name_en.split('(')[0].trim() : p.name_zh.split('（')[0];
      const box = [sx + lx, sy - 7, sx + lx + 5 + txt.length * 10, sy + 7];
      if (sel || !taken.some((b) => ov2(box, b) > 0)) {
        taken.push(box);
        showTxt = txt;
      }
    }
    if (node.lbl.textContent !== showTxt) node.lbl.textContent = showTxt;
  }
}

function poiDetailView(pid) {
  const p = POIS.find((x) => x.id === pid);
  if (!p) return '';
  const L = state.lang, c = p.cost_cny_pp || { min: 0, max: 0, note: '' };
  const inRoute = chain().some((it) => it.x.id === 'P_' + p.id);
  const f = focusItem();
  const canReplace = f && f.kind === 'stop' && !inRoute;
  const priceTxt = c.max === 0 ? tx(['免费', 'Free']) : (c.min === c.max ? '¥' + c.min : `¥${c.min}–${c.max}`);
  const srcs = (p.sources || []).map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a> · ${esc(x.accessed)}</li>`).join('');
  return `<div class="poi-card">` +
    `<div class="when"><span class="chip">${tx(['可探索地标', 'Discoverable POI'])}</span>${badge(p.confidence || 'estimate')}</div>` +
    `<div class="st-head" style="margin-top:8px"><div class="st-no" style="font-size:34px;min-width:40px">✦</div><div class="st-name">${L !== 'en' ? `<h2>${esc(p.name_zh)}</h2>` : ''}${L !== 'zh' ? `<div class="en-t">${esc(p.name_en)}</div>` : ''}</div></div>` +
    `<div class="poi-actions">` +
      (inRoute ? `<span class="chip open">${tx(UI.inCurrentRoute)}</span>` : `<button class="btn pri" data-poi-add="${esc(p.id)}">${tx(UI.addToRoute)}</button>`) +
      (canReplace ? `<button class="btn" data-poi-rep="${esc(p.id)}">${tx(UI.replaceStop)} (${esc(f.no || '')})</button>` : '') +
    `</div>` +
    `<div class="cards"><div class="card"><div class="k">${ico('coin')}${tx(['参考花费', 'Cost'])}</div><div class="v">${priceTxt}</div><div class="s">${esc(c.note || '—')}</div></div>` +
    `<div class="card"><div class="k">${ico('pin')}${tx(['开放时段', 'Hours'])}</div><div class="v small">${esc(p.opening_hours || tx(['待确认', 'TBC']))}</div></div>` +
    `<div class="card"><div class="k">${ico('pin')}WGS84</div><div class="v small">${p.wgs84.lat.toFixed(4)}°N<br>${p.wgs84.lng.toFixed(4)}°E</div></div></div>` +
    (p.one_liner_zh ? `<p class="one">${esc(p.one_liner_zh)}</p>` : '') +
    (p.one_liner_en ? `<p class="one en">${esc(p.one_liner_en)}</p>` : '') +
    (p.intl_student_tip ? sec(tx(UI.guide), `<p class="guide">${esc(p.intl_student_tip)}</p>`) : '') +
    (srcs ? `<div class="foot"><ul class="srcs">${srcs}</ul></div>` : '') +
    `</div>`;
}
