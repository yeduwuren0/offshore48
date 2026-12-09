// ---------------------------------------------------------------- multi-route presets, discoverable POIs, smart optimizer, ghost preview
const POI_CAT = {
  sight: 'coast', nature: 'coast',
  food: 'food', market: 'food', nightlife: 'food', cafe: 'fun',
  activity: 'fun', culture: 'fun', campus: 'fun', transit: 'fun', utility: 'fun',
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

function clearDepOptLegs() {
  for (let i = customLegs.length - 1; i >= 0; i--) {
    const l = customLegs[i];
    if (!l.id || !l.id.startsWith('D1_')) continue;
    customLegs.splice(i, 1);
    if (legEls[l.id]) { legEls[l.id].g.remove(); delete legEls[l.id]; }
    if (byId[l.id] === l) delete byId[l.id];
  }
}

function optimizeDay1Chains(depMin) {
  clearDepOptLegs();
  const D1_POOL = ['S14', 'S01', 'S02', 'S03'];
  if (!D1_POOL.every((id) => byId[id]) || !byId.S00 || !byId.N1) return { changed: false };
  const BASE_STAY = { S14: 60, S01: 55, S02: 75, S03: 80 };
  const sunSet = typeof sunSetOn === 'function' ? sunSetOn(0) : 1086;
  const isMon = !!(M.weekday_by_day && M.weekday_by_day[0] === 1);

  const estLegMin = (aId, bId) => {
    const v = legs.find((l) => l.from === aId && l.to === bId);
    if (v && v.planned_min) return v.planned_min;
    const km = haversineKm(...ll(byId[aId]), ...ll(byId[bId])) * 1.28;
    const baseTaxi = Math.max(8, Math.round((km / 38) * 60) + 5);
    if (state.transport === 'car') return Math.max(5, Math.round((baseTaxi - 4) * 0.88));
    if (state.transport === 'bus') return Math.round(baseTaxi * 1.75 + 15);
    if (state.transport === 'ebike' && km <= 16) return Math.round(baseTaxi * 1.35);
    return baseTaxi;
  };

  const simSeq = (seq) => {
    const times = [];
    let cur = 'S00', t = depMin, kmSum = 0;
    for (let i = 0; i < seq.length; i++) {
      const sid = seq[i], st = byId[sid];
      const lm = estLegMin(cur, sid);
      kmSum += haversineKm(...ll(byId[cur]), ...ll(st));
      let arr = t + lm;
      if (sid === 'S02' && depMin <= sunSet - 20 && arr < sunSet - 55 && times.length > 0) {
        const prev = times[times.length - 1];
        const shift = (sunSet - 50) - arr;
        const prevMaxDep = prev.id === 'S01' ? Math.min(1020, prev.arr + 120) : 1320;
        if (prev.dep + shift <= prevMaxDep) { prev.dep += shift; arr += shift; }
        else return null;
      }
      if (sid === 'S03' && arr < 1095 && times.length > 0) {
        const prev = times[times.length - 1];
        const shift = 1095 - arr;
        const prevMaxDep = prev.id === 'S01' ? Math.min(1020, prev.arr + 120) : 1320;
        if (prev.dep + shift <= prevMaxDep) { prev.dep += shift; arr += shift; }
      }
      let dep = arr + (BASE_STAY[sid] || 60);
      if (sid === 'S01') {
        if (isMon || arr < 540 || arr >= 980) return null;
        dep = Math.min(dep, 1020);
      }
      if (sid === 'S02') {
        if (arr > sunSet + 5) return null;
        if (depMin <= sunSet - 20 && dep < sunSet + 12) dep = Math.max(dep, sunSet + 15);
      }
      if (sid === 'S03' && arr < 1080) return null;
      if (dep > 1340) dep = Math.max(arr + 35, 1340);
      times.push({ id: sid, arr, dep });
      t = dep;
      cur = sid;
    }
    const n1Arr = t + estLegMin(cur, 'N1');
    kmSum += haversineKm(...ll(byId[cur]), ...ll(byId.N1));
    let score = 0;
    let hasS03 = false;
    for (const item of times) {
      if (item.id === 'S01') score += 108 + (depMin <= 720 && times[0].id === 'S01' ? 12 : 0);
      if (item.id === 'S02') score += (item.arr <= sunSet - 10 && item.dep >= sunSet) ? 140 : 85;
      if (item.id === 'S03') { hasS03 = true; score += 120; }
      if (item.id === 'S14') score += 82 + (item.arr < sunSet - 15 ? 15 : 0);
    }
    if (seq.join(',') === 'S14,S01,S02,S03') score += 6;
    score -= kmSum * 1.1;
    if (n1Arr > 1350) score -= (n1Arr - 1350) * 1.5;
    if (!hasS03 && depMin <= 1140) score -= 50;
    return { seq, score };
  };

  // Generate all non-empty permutations of subsets of D1_POOL
  let best = null;
  const used = new Array(D1_POOL.length).fill(false);
  const path = [];
  const search = () => {
    if (path.length > 0) {
      const res = simSeq([...path]);
      if (res && (!best || res.score > best.score)) best = res;
    }
    if (path.length === D1_POOL.length) return;
    for (let i = 0; i < D1_POOL.length; i++) {
      if (used[i]) continue;
      used[i] = true;
      path.push(D1_POOL[i]);
      search();
      path.pop();
      used[i] = false;
    }
  };
  search();
  if (!best) return { changed: false };

  // Materialize winning Day-1 chain with exact OSM road legs
  const s0 = byId.S00;
  s0.arrive = depMin;
  s0.depart = depMin;
  const d1Items = [{ type: 'stop', x: s0, a: depMin, b: depMin }];
  let cur = s0, t = depMin, seqNo = 1;
  for (let i = 0; i < best.seq.length; i++) {
    const sid = best.seq[i], nxt = byId[sid];
    const l = makeRoadLeg('D1_' + seqNo++, cur, nxt, t);
    customLegs.push(l);
    byId[l.id] = l;
    buildOneLeg(l);
    let arr = l.arrive;

    if (sid === 'S02' && depMin <= sunSet - 20 && arr < sunSet - 55 && d1Items.length >= 2) {
      const prevSt = d1Items[d1Items.length - 1];
      const shift = (sunSet - 50) - arr;
      const prevMaxDep = prevSt.x.id === 'S01' ? Math.min(1020, prevSt.a + 120) : 1320;
      const clampedShift = Math.max(0, Math.min(shift, prevMaxDep - prevSt.b));
      prevSt.b += clampedShift; prevSt.x.depart += clampedShift;
      l.depart += clampedShift; l.arrive += clampedShift;
      arr += clampedShift;
    }
    if (sid === 'S03' && arr < 1095 && d1Items.length >= 2) {
      const prevSt = d1Items[d1Items.length - 1];
      const shift = 1095 - arr;
      const prevMaxDep = prevSt.x.id === 'S01' ? Math.min(1020, prevSt.a + 120) : 1320;
      const clampedShift = Math.max(0, Math.min(shift, prevMaxDep - prevSt.b));
      prevSt.b += clampedShift; prevSt.x.depart += clampedShift;
      l.depart += clampedShift; l.arrive += clampedShift;
      arr += clampedShift;
    }

    let dep = arr + (BASE_STAY[sid] || 60);
    if (sid === 'S01') dep = Math.min(dep, 1020);
    if (sid === 'S02' && depMin <= sunSet - 20 && dep < sunSet + 12) dep = Math.max(dep, sunSet + 15);
    if (dep > 1340) dep = Math.max(arr + 35, 1340);

    nxt.arrive = arr;
    nxt.depart = dep;
    d1Items.push({ type: 'leg', x: l, a: l.depart, b: l.arrive });
    d1Items.push({ type: 'stop', x: nxt, a: arr, b: dep });
    t = dep;
    cur = nxt;
  }

  const n1 = byId.N1;
  const lToN1 = makeRoadLeg('D1_' + seqNo++, cur, n1, t);
  customLegs.push(lToN1);
  byId[lToN1.id] = lToN1;
  buildOneLeg(lToN1);
  d1Items.push({ type: 'leg', x: lToN1, a: lToN1.depart, b: lToN1.arrive });
  n1.start = Math.min(n1.end - 60, lToN1.arrive);

  const spliceChain = (ch) => {
    const n1Idx = ch.findIndex((it) => it.type === 'night' && it.x.id === 'N1');
    if (n1Idx < 0) return ch;
    const tail = ch.slice(n1Idx);
    tail[0].a = n1.start;
    const res = [...d1Items, ...tail];
    delete res._liveSet;
    return res;
  };
  chains.main = spliceChain(chains.main);
  chains.alt = spliceChain(chains.alt);

  // Renumber stops sequentially (01..N) matching active Day-1 order
  let noSeq = 1;
  for (const it of chains.main) {
    if (it.type === 'stop' && it.x.kind === 'stop') it.x.no = pad(noSeq++);
  }
  const n7 = byId.S07 && byId.S07.no ? (+byId.S07.no + 1) : 8;
  if (byId.S08a) byId.S08a.no = n7 + 'a';
  if (byId.S08b) byId.S08b.no = n7 + 'b';

  const origSeq = 'S14,S01,S02,S03';
  const curSeq = best.seq.join(',');
  const skipped = D1_POOL.filter((id) => !best.seq.includes(id));
  const changed = curSeq !== origSeq || skipped.length > 0;
  const zhNames = best.seq.map((id) => (byId[id].card_title_zh || byId[id].name_zh).split('（')[0]);
  const enNames = best.seq.map((id) => byId[id].card_title_en || byId[id].name_en);
  const skipNoteZh = skipped.includes('S01') ? (isMon ? '（避开周一闭馆的非遗馆）' : '（避开将闭馆的非遗馆）') : skipped.includes('S02') ? '（已过日落改逛夜景）' : '';
  const skipNoteEn = skipped.includes('S01') ? ' (skips closed heritage hall)' : skipped.includes('S02') ? ' (past sunset, night focus)' : '';
  return {
    changed,
    seq: best.seq,
    skipped,
    zh: `已按 ${hhmm(depMin)} 出发规划首日最优路线${skipNoteZh}：${zhNames.join(' → ')}`,
    en: `Day 1 optimized for ${hhmm(depMin)}${skipNoteEn}: ${enNames.join(' → ')}`,
  };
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
    state.branch = name === 'windy' ? 'alt' : 'main';
    if (typeof applyDeparture === 'function' && (state.depTime !== '14:00' || (M.weekday_by_day && M.weekday_by_day[0] === 1))) {
      applyDeparture(state.depDate, state.depTime, { keepT: false, silent: true });
      drawTimeline(); renderTop();
      if (typeof renderMapbar === 'function') renderMapbar();
    } else {
      SEGS = segsOf(); UTOT = SEGS.reduce((s, g) => s + g.w, 0);
      drawTimeline(); lastDrawerKey = ''; camKeyPrev = ''; renderTop();
      if (typeof renderMapbar === 'function') renderMapbar();
      if (typeof renderLaunchDock === 'function') renderLaunchDock();
    }
    setT(START);
    tweenCam(fitAll(), 650);
    const B = typeof computeBudget === 'function' ? computeBudget() : { lean: M.tiers.lean };
    const lean = B.lean.total;
    const diff = lean - M.tiers.lean.total;
    const deltaZh = diff === 0 ? '持平' : (diff < 0 ? '省 ¥' + Math.abs(diff) : '增 ¥' + diff);
    const deltaEn = diff === 0 ? 'same' : (diff < 0 ? 'save ¥' + Math.abs(diff) : '+¥' + diff);
    showMapToast(name === 'windy'
      ? tx([`岸上吃货：少去出海渔排，改逛新村岸上夜市与海鲜摊（不受风浪停航影响）· 人均 ¥${money(lean)}（较经典${deltaZh}）`, `Shoreline Food: skips offshore rafts for Xincun night market (wind-proof) · ¥${money(lean)}/pp (${deltaEn})`])
      : tx([`经典山海：12 站全线（分界洲岛 + 疍家渔排 + 猴岛索道）· 轻装人均 ¥${money(lean)}`, `Classic Bay: full 12 stops (Fenjiezhou + Tanka rafts + Monkey Is.) · Lean ¥${money(lean)}/pp`]));
    return;
  }
  if (name === 'lighthouse') {
    state.skipped.clear();
    state.branch = 'main';
    buildCustomChain(LIGHTHOUSE_DAY_STOPS, 'lighthouse');
    setT(START);
    tweenCam(fitAll(), 650);
    const B = typeof computeBudget === 'function' ? computeBudget() : { lean: M.tiers.lean };
    const lean = B.lean.total;
    const diff = lean - M.tiers.lean.total;
    const deltaZh = diff === 0 ? '持平' : (diff < 0 ? '省 ¥' + Math.abs(diff) : '增 ¥' + diff);
    const deltaEn = diff === 0 ? 'same' : (diff < 0 ? 'save ¥' + Math.abs(diff) : '+¥' + diff);
    showMapToast(tx([`灯塔慢游：少去分界洲/猴岛，多看清水湾自由灯塔 + 龙头岭 + 香水湾 · 人均 ¥${money(lean)}（较经典${deltaZh}）`, `Lighthouse Coast: trades islands for Clearwater Lighthouse, Longtouling & Xiangshui Bay · ¥${money(lean)}/pp (${deltaEn})`]));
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
