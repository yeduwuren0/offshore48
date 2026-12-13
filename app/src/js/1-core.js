// ---------------------------------------------------------------- core: data, time, chain, status, sun, palette, projection
const PORTABLE_DEMO = document.documentElement.hasAttribute('data-portable-demo');
const DEMO_MODE = PORTABLE_DEMO || document.documentElement.hasAttribute('data-demo') || new URLSearchParams(location.search).get('demo') === '1';
function _decodePoly(str) {
  const out = [];
  let idx = 0, x = 0, y = 0;
  while (idx < str.length) {
    let b, shift = 0, res = 0;
    do { b = str.charCodeAt(idx++) - 63; res |= (b & 31) << shift; shift += 5; } while (b >= 32);
    x += (res & 1) ? ~(res >> 1) : (res >> 1);
    shift = 0; res = 0;
    do { b = str.charCodeAt(idx++) - 63; res |= (b & 31) << shift; shift += 5; } while (b >= 32);
    y += (res & 1) ? ~(res >> 1) : (res >> 1);
    out.push([x / 1e5, y / 1e5]);
  }
  return out;
}
function _unpackGeo(raw) {
  if (!raw || !raw.enc) return raw;
  const decRing = (v) => typeof v === 'string' ? _decodePoly(v) : v;
  const decPolyList = (arr) => (arr || []).map((f) => ({ ...f, r: (f.r || []).map(decRing) }));
  const decLineList = (arr) => (arr || []).map((f) => ({ ...f, c: decRing(f.c) }));
  const dt = raw.detail || {};
  const detail = {
    ...dt,
    beaches: (dt.beaches || []).map(decRing),
    greens: (dt.greens || []).map(decRing),
    urban: (dt.urban || []).map(decRing),
    aqua: (dt.aqua || []).map(decRing),
    buildings: (dt.buildings || []).map(decRing),
    rivers: decLineList(dt.rivers),
    piers: decLineList(dt.piers),
    streets: decLineList(dt.streets),
    roadNames: decLineList(dt.roadNames),
  };
  return { bbox: raw.bbox, land: decPolyList(raw.land), water: decPolyList(raw.water), roads: decLineList(raw.roads), rail: decLineList(raw.rail), detail };
}
const R = window.ROUTE, G = _unpackGeo(window.GEO), POIS = window.POIS || [], M = R.meta;
const $ = (s) => document.querySelector(s);
const NS = 'http://www.w3.org/2000/svg';
function el(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pad = (n) => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const hm = (s) => { const [a, b] = s.split(':'); return +a * 60 + +b; };
let START = M.start, END = M.end, DAYS = [...M.day_labels];
const _BASE_START = M.start, _BASE_END = M.end;
const SUNRISE = hm(M.sun.sunrise), SUNSET = hm(M.sun.sunset); // baseline Friday constants
// one published value per day (USNO, cross-checked to the second); updated dynamically when departure date changes
const _BASE_SUN = (M.sun.days || [{ date: '', sunrise: M.sun.sunrise, sunset: M.sun.sunset }]).map((d) => ({ ...d }));
let SUN_DAYS = _BASE_SUN.map((d) => ({ ...d }));
const sunRiseOn = (d) => hm(SUN_DAYS[Math.min(d, SUN_DAYS.length - 1)].sunrise);
const sunSetOn = (d) => hm(SUN_DAYS[Math.min(d, SUN_DAYS.length - 1)].sunset);
const tod = (t) => ((Math.round(t) % 1440) + 1440) % 1440;
const hhmm = (t) => { const r = tod(t); return pad(Math.floor(r / 60)) + ':' + pad(r % 60); };
const dayOf = (t) => clamp(Math.floor(Math.round(t) / 1440), 0, 2);
const fmtT = (t) => DAYS[dayOf(t)] + ' ' + hhmm(t);
let DATES = [M.reference_weekend.fri, M.reference_weekend.sat, M.reference_weekend.sun].map((d) => d.slice(5).replace('-', '·'));
const _WEEK_CODES_UP = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];
const _WEEK_ISO = [7, 1, 2, 3, 4, 5, 6];
const money = (n) => n.toLocaleString('en-US');
const range = (a, b) => (a === b ? '¥' + money(a) : '¥' + money(a) + '–' + money(b));
const mobile = () => window.innerWidth <= 760;

// ---------------------------------------------------------------- items and the two branches of Saturday evening
const stops = R.stops, legs = R.legs, nights = R.nights, altStops = R.alt_stops, altLegs = R.alt_legs;
const byId = {};
[...stops, ...nights, ...altStops, ...legs, ...altLegs].forEach((x) => (byId[x.id] = x));
const state = { t: START, lang: 'bi', coord: 'wgs84', tab: 'log', sheet: null, follow: false, touched: false, branch: 'main', preset: 'classic', customChain: null, poiFilter: 'all', selectedPoi: null, navFollow: true, dock: 'peek', tier: 'lean', tilt: false, tiltYaw: -4, delay: 0, notes: false, ruler: false, sound: false, skipped: new Set(), cruiseSpeed: 1, lens: false, lensMode: 'curtain', lensSplit: 0.52, lensX: null, lensY: null, lensR: 136, stamped: new Set(), basemap: 'sat', otaMode: false, otaT: 0, tideDate: '12-18', tideMeters: 0.80, studentFlip: null, studentTries: 0, depDate: '2026-12-18', depTime: '14:00', transport: 'taxi', party: 2, cardStopId: null, rmMe: 'sunset', rmMate: 'seasick', userLoc: null, scrollDay: null };
const TRANSPORT_MODES = {
  taxi:  { zh: '网约车',   en: 'Ride-hail',  shortZh: '打车', shortEn: 'Cab' },
  car:   { zh: '自驾租车', en: 'Rental car', shortZh: '自驾', shortEn: 'Car' },
  bus:   { zh: '县城公交', en: 'Local bus',  shortZh: '公交', shortEn: 'Bus' },
  ebike: { zh: '租电瓶车', en: 'E-bike',     shortZh: '电驴', shortEn: 'E-bike' },
};
// snapshot baseline timetable & transport/lodging specs for deterministic re-anchoring
const _ORIG_TIMING = {
  stops: stops.map((s) => ({ id: s.id, no: s.no, arrive: s.arrive, depart: s.depart })),
  altStops: altStops.map((s) => ({ id: s.id, no: s.no, arrive: s.arrive, depart: s.depart })),
  legs: legs.map((l) => ({ id: l.id, arrive: l.arrive, depart: l.depart, mode: l.mode, mode_zh: l.mode_zh, mode_en: l.mode_en, planned_min: l.planned_min, cost: { ...l.cost }, note_zh: l.note_zh, note_en: l.note_en })),
  altLegs: altLegs.map((l) => ({ id: l.id, arrive: l.arrive, depart: l.depart, mode: l.mode, mode_zh: l.mode_zh, mode_en: l.mode_en, planned_min: l.planned_min, cost: { ...l.cost }, note_zh: l.note_zh, note_en: l.note_en })),
  nights: nights.map((n) => ({ id: n.id, start: n.start, end: n.end, cost: { ...n.cost } })),
};
// the chain follows the main branch, or the alternate one when state.branch === 'alt'
function buildChain(branch) {
  const out = [];
  let cur = stops[0].id;
  for (let guard = 0; guard < 100; guard++) {
    const n = byId[cur];
    if (cur[0] === 'N') out.push({ type: 'night', x: n, a: n.start, b: n.end });
    else out.push({ type: n.kind === 'gate' ? 'gate' : 'stop', x: n, a: n.arrive, b: n.depart });
    let l;
    if (cur === 'S07' && branch === 'alt') l = altLegs.find((q) => q.from === cur);
    else if (cur === 'S08a' || cur === 'S08b') l = altLegs.find((q) => q.from === cur);
    else l = legs.find((q) => q.from === cur);
    if (!l) break;
    out.push({ type: 'leg', x: l, a: l.depart, b: l.arrive });
    cur = l.to;
  }
  return out;
}
const chains = { main: buildChain('main'), alt: buildChain('alt') };
const chain = () => state.customChain || chains[state.branch];
function itemAt(t) {
  const ch = chain();
  for (const it of ch) {
    if (it.a === it.b && Math.abs(t - it.a) < 0.5) return it;
    if (t >= it.a && t < it.b) return it;
  }
  return ch[ch.length - 1];
}
const numbered = (s) => s.kind === 'stop' || s.kind === 'origin' || s.kind === 'end';
const mapStops = () => chain().filter((c) => c.type === 'stop' || c.type === 'gate').map((c) => c.x).filter((s) => s.kind !== 'end');
const stopNo = (s) => (s.no == null ? '' : s.no);
const legInto = (id) => {
  const ch = chain();
  const hit = ch.find((c) => c.type === 'leg' && c.x.to === id);
  if (hit) return hit.x;
  return (state.branch === 'alt' ? [...altLegs, ...legs] : [...legs, ...altLegs]).find((l) => l.to === id && (state.branch === 'alt' || !altLegs.includes(l)));
};
const ll = (n) => [n.coord.wgs84.lng, n.coord.wgs84.lat];
const nameOf = (s) => (state.lang === 'en' ? s.card_title_en : s.card_title_zh);

// ---------------------------------------------------------------- opening hours: three separate meanings
//   open       : the published or assumed window contains the time
//   closed     : the window does not contain the time
//   lastEntry  : the window contains it but the last-entry time has passed (park still open, no new visitors)
//   assumed    : the window is an estimate, so "open" is only "expected to be open"
function openAt(h, t) {
  for (const d of [Math.floor(t / 1440), Math.floor(t / 1440) - 1]) {
    if (d < 0 || d > 2) continue;
    const td = t - d * 1440;
    if ((h.closed_weekdays || []).includes(M.weekday_by_day[d])) continue;
    for (const [o, c] of h.intervals) if (o <= td && td < c) return true;
  }
  return false;
}
function _mergedOpenSpans(h) {
  const wk = M.weekday_by_day.join(',');
  if (h._wkKey === wk && h._mergedSpans) return h._mergedSpans;
  const closed = h.closed_weekdays || [];
  const raw = [];
  for (let d = 0; d <= 2; d++) {
    if (closed.includes(M.weekday_by_day[d])) continue;
    const base = d * 1440;
    for (const [o, c] of h.intervals) {
      const a = Math.max(0, o), b = Math.min(2880, c);
      if (b > a) raw.push([base + a, base + b]);
    }
  }
  raw.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const merged = [];
  for (const sp of raw) {
    const last = merged[merged.length - 1];
    if (last && sp[0] <= last[1]) {
      if (sp[1] > last[1]) last[1] = sp[1];
    } else {
      merged.push([sp[0], sp[1]]);
    }
  }
  h._wkKey = wk;
  h._mergedSpans = merged;
  return merged;
}
function nextEdge(h, t, wantOpen) {
  const u0 = Math.ceil(t), limit = t + 2 * 1440;
  if (u0 >= limit) return null;
  const spans = _mergedOpenSpans(h);
  if (wantOpen) {
    for (let i = 0; i < spans.length; i++) {
      const a = spans[i][0], b = spans[i][1];
      if (b <= u0) continue;
      const u = u0 > a ? u0 : Math.ceil(a);
      if (u >= limit) return null;
      if (u < b) return u;
    }
    return null;
  }
  let u = u0;
  for (let i = 0; i < spans.length; i++) {
    const a = spans[i][0], b = spans[i][1];
    if (b <= u) continue;
    if (a > u) return u < limit ? u : null;
    u = Math.ceil(b);
    if (u >= limit) return null;
  }
  return u < limit ? u : null;
}
function stopStatus(s, t) {
  if (!s.hours || s.kind === 'origin' || s.kind === 'end') return { kind: 'always', open: true };
  const h = s.hours, open = openAt(h, t), est = h.confidence === 'estimate';
  if (!open) return { kind: 'closed', open: false, est, next: nextEdge(h, t, true) };
  if (h.last_entry != null && tod(t) > h.last_entry) return { kind: 'lastEntry', open: false, est, until: nextEdge(h, t, false) };
  const close = nextEdge(h, t, false);
  const left = close == null ? null : Math.max(1, Math.round(close - t));
  const sub = h.sub && !openAt({ intervals: h.sub.intervals, closed_weekdays: [] }, t) ? h.sub : null;
  return { kind: est ? 'expected' : 'open', open: true, est, closeIn: left, soon: left != null && left <= 60, closeAt: close, sub };
}
const isAllDay = (s) => s.hours.intervals.length === 1 && s.hours.intervals[0][0] === 0 && s.hours.intervals[0][1] >= 1440;
// night-time lamps only for places that are really open now, are not "all day" places, and are food or market stops
const glowy = (s) => (s.themes.includes('food') || s.themes.includes('night_market')) && !isAllDay(s);

// ---------------------------------------------------------------- the sun: declination by date, local solar noon from the published sunrise/sunset
let DOY = [352, 353, 354]; // updated dynamically with departure date
function _doyOf(dt) {
  const jan1 = Date.UTC(dt.getUTCFullYear(), 0, 1);
  return Math.floor((dt.getTime() - jan1) / 86400000) + 1;
}
function solarForDate(isoStr, dt) {
  const baseHit = _BASE_SUN.find((d) => d.date === isoStr);
  if (baseHit) return { ...baseHit };
  const doy = _doyOf(dt);
  const lat = (M.sun.lat || 18.4) * Math.PI / 180;
  const lng = M.sun.lng || 110.0;
  const gamma = (2 * Math.PI / 365) * (doy - 1);
  const eqTime = 229.18 * (0.000075 + 0.001868 * Math.cos(gamma) - 0.032077 * Math.sin(gamma) - 0.014615 * Math.cos(2 * gamma) - 0.040849 * Math.sin(2 * gamma));
  const decl = 0.006918 - 0.399912 * Math.cos(gamma) + 0.070257 * Math.sin(gamma) - 0.006758 * Math.cos(2 * gamma) + 0.000907 * Math.sin(2 * gamma) - 0.002697 * Math.cos(3 * gamma) + 0.00148 * Math.sin(3 * gamma);
  const ha = Math.acos(clamp(Math.cos(90.833 * Math.PI / 180) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl), -1, 1)) * 180 / Math.PI;
  const riseMin = Math.round(720 - 4 * (lng + ha) - eqTime + 480);
  const setMin = Math.round(720 - 4 * (lng - ha) - eqTime + 480);
  const fmtM = (m) => pad(Math.floor(clamp(m, 0, 1439) / 60)) + ':' + pad(clamp(m, 0, 1439) % 60);
  return { date: isoStr, sunrise: fmtM(riseMin), sunset: fmtM(setMin) };
}
function applyLegTransport(l, orig, mode, party) {
  if (!l || !orig) return;
  l._ebikeFallback = false;
  if (orig.mode !== 'taxi') return;
  const pax = clamp(Math.round(party || 2), 1, 8);
  const scale = 2 / pax;
  if (mode === 'taxi') {
    l.mode = 'taxi';
    l.mode_zh = orig.mode_zh;
    l.mode_en = orig.mode_en;
    l.planned_min = orig.planned_min;
    if (pax === 2) {
      l.cost = { ...orig.cost };
    } else {
      l.cost = {
        ...orig.cost,
        min: orig.cost.min ? Math.max(3, Math.round(orig.cost.min * scale)) : 0,
        max: orig.cost.max ? Math.max(4, Math.round(orig.cost.max * scale)) : 0,
        confidence: 'estimate',
        basis_user_zh: `${orig.cost.basis_user_zh || ''}（当前按 ${pax} 人均摊换算）`,
        basis_user_en: `${orig.cost.basis_user_en || ''} (adjusted for ${pax} ${pax === 1 ? 'rider' : 'riders'})`,
      };
    }
    return;
  }
  if (mode === 'car') {
    l.mode = 'car';
    l.mode_zh = TRANSPORT_MODES.car.zh;
    l.mode_en = TRANSPORT_MODES.car.en;
    l.planned_min = Math.max(5, Math.round((orig.planned_min - 4) * 0.88));
    l.cost = {
      ...orig.cost,
      min: Math.max(6, Math.round(28 / pax)),
      max: Math.max(10, Math.round(42 / pax)),
      confidence: 'estimate',
      basis_user_zh: `自驾两日经济型租车+油费与景区停车（约 ¥280–420/车均摊至各车程，${pax}人AA）`,
      basis_user_en: `Economy 48h car rental + fuel + parking split by ${pax} (~¥28–42/leg total)`,
    };
    return;
  }
  if (mode === 'bus') {
    l.mode = 'bus';
    l.mode_zh = TRANSPORT_MODES.bus.zh;
    l.mode_en = TRANSPORT_MODES.bus.en;
    l.planned_min = Math.round(orig.planned_min * 1.75 + 15);
    l.cost = {
      ...orig.cost,
      min: 2,
      max: 6,
      confidence: 'estimate',
      basis_user_zh: '陵水9路/88路及县乡公交票价约 ¥2–6/人（含候车接驳；9路末班17:00、88路末班19:10）',
      basis_user_en: 'Lingshui Bus 9 / 88 fare ¥2–6/pp incl. wait (Bus 9 ends 17:00, Bus 88 ends 19:10)',
    };
    return;
  }
  if (mode === 'ebike') {
    let km = typeof legDistanceKm === 'function' ? legDistanceKm(l) : 0;
    if (!km && byId[l.from] && byId[l.to]) {
      km = haversineKm(...ll(byId[l.from]), ...ll(byId[l.to])) * 1.25;
    }
    if (km <= 16) {
      const bikes = Math.ceil(pax / 2);
      l.mode = 'ebike';
      l.mode_zh = TRANSPORT_MODES.ebike.zh;
      l.mode_en = TRANSPORT_MODES.ebike.en;
      l.planned_min = Math.round(orig.planned_min * 1.35);
      l.cost = {
        ...orig.cost,
        min: Math.max(4, Math.round((10 * bikes) / pax)),
        max: Math.max(7, Math.round((15 * bikes) / pax)),
        confidence: 'estimate',
        basis_user_zh: `黎安/新村租电动车日均约 ¥70–100/辆（需 ${bikes} 辆共 ${pax} 人均摊，本段约 ${km.toFixed(1)} km）`,
        basis_user_en: `Local e-bike rental ~¥70–100/day (${bikes} bike(s) split by ${pax}, ~${km.toFixed(1)} km leg)`,
      };
    } else {
      l.mode = 'taxi';
      l.mode_zh = '网约车（超续航段）';
      l.mode_en = 'Ride-hail (>16km)';
      l.planned_min = orig.planned_min;
      l._ebikeFallback = true;
      l.cost = {
        ...orig.cost,
        min: orig.cost.min ? Math.max(3, Math.round(orig.cost.min * scale)) : 0,
        max: orig.cost.max ? Math.max(4, Math.round(orig.cost.max * scale)) : 0,
        confidence: 'estimate',
        basis_user_zh: `该段约 ${km.toFixed(0)} km 超过电动车安全往返续航，自动保留网约车（${pax}人AA）`,
        basis_user_en: `This ~${km.toFixed(0)} km leg exceeds e-bike range; safely kept as ride-hail (split by ${pax})`,
      };
    }
  }
}
function evalScheduleAlerts() {
  const out = [];
  let ebikeFallbacks = 0;
  for (const it of chain()) {
    if (it.type === 'leg') {
      const l = it.x;
      if (l._ebikeFallback) ebikeFallbacks++;
      if (state.transport === 'bus' && l.mode === 'bus') {
        const dm = tod(l.depart);
        const isLianBus9 = (l.from === 'S00' || l.to === 'S00' || l.from === 'S02' || l.to === 'S02');
        const cut = isLianBus9 ? hm('17:00') : hm('19:10');
        const routeNo = isLianBus9 ? '9路(17:00停运)' : '88路(19:10停运)';
        if (dm >= cut) {
          const fn = byId[l.from] ? (byId[l.from].card_title_zh || byId[l.from].name_zh) : l.from;
          const tn = byId[l.to] ? (byId[l.to].card_title_zh || byId[l.to].name_zh) : l.to;
          out.push({
            id: l.id, kind: 'bus',
            zh: `末班公交预警：${fn}→${tn} (${hhmm(l.depart)}) 晚于 ${routeNo}，需打车接驳`,
            en: `Late bus gap: ${byId[l.from] ? byId[l.from].card_title_en : l.from} (${hhmm(l.depart)}) past last bus; backup cab needed`,
          });
        }
      }
      continue;
    }
    if (it.type !== 'stop') continue;
    const s = it.x;
    if (s.kind !== 'stop' || state.skipped.has(s.id) || !s.hours) continue;
    const st = stopStatus(s, s.visitStart ?? s.arrive);
    if (st.kind === 'closed' || st.kind === 'lastEntry') {
      const wd = M.weekday_by_day[dayOf(s.arrive)];
      const monClosed = (s.hours.closed_weekdays || []).includes(wd);
      out.push({
        id: s.id, kind: 'closed',
        zh: `${s.card_title_zh}：${monClosed ? '所选日程撞上固定闭馆日' : `${hhmm(s.arrive)} 到达未在营业时间内`}`,
        en: `${s.card_title_en}: ${monClosed ? 'hits weekday closure' : `arrives ${hhmm(s.arrive)} outside hours`}`,
      });
    } else if (s.view_sunset) {
      const d = dayOf(s.arrive), sunS = d * 1440 + sunSetOn(d);
      if (s.arrive > sunS + 5) {
        out.push({
          id: s.id, kind: 'sunset',
          zh: `${s.card_title_zh}：${hhmm(s.arrive)} 到达，错过日落（${SUN_DAYS[d].sunset}）`,
          en: `${s.card_title_en}: arrives ${hhmm(s.arrive)}, misses sunset (${SUN_DAYS[d].sunset})`,
        });
      }
    }
  }
  if (state.transport === 'ebike' && ebikeFallbacks > 0) {
    out.push({
      id: 'ebike_guard', kind: 'ebike',
      zh: `电瓶车续航保护：${ebikeFallbacks} 段超 16 km 长途已自动保留网约车`,
      en: `E-bike range guard: ${ebikeFallbacks} leg(s) >16 km kept on ride-hail`,
    });
  }
  return out;
}
function setTransport(mode, opts) {
  if (!TRANSPORT_MODES[mode]) return;
  const previous = state.transport;
  state.transport = mode;
  if (applyDeparture(state.depDate, state.depTime, { previous, keepT: true, silent: opts && opts.silent })===false) return;
  if (!opts || !opts.silent) {
    if (typeof sndTick === 'function') sndTick();
    if (typeof showMapToast === 'function' && typeof computeBudget === 'function') {
      const b = computeBudget(), alerts = evalScheduleAlerts();
      const tm = TRANSPORT_MODES[mode];
      const msg = tx([`已切换「${tm.zh}」(${state.party}人) · 轻装 ¥${b.lean.total}/人`, `${tm.en} (${state.party}p) · Lean ¥${b.lean.total}/pp`]) +
        (alerts.length ? ` · ⚠ ${alerts.length}` : '');
      showMapToast(msg);
    }
  }
}
function setParty(n, opts) {
  const pax = clamp(Math.round(+n || 2), 1, 8);
  state.party = pax;
  applyDeparture(state.depDate, state.depTime, { keepT: true, silent: opts && opts.silent });
  if (!opts || !opts.silent) {
    if (typeof sndTick === 'function') sndTick();
    if (typeof showMapToast === 'function' && typeof computeBudget === 'function') {
      const b = computeBudget();
      showMapToast(tx([`同行人数已设为 ${pax} 人 · 轻装 ¥${b.lean.total}/人`, `Party size: ${pax} · Lean ¥${b.lean.total}/pp`]));
    }
  }
}
function applyDeparture(dateStr, timeStr, opts) {
  const savedDays = opts?.saved || (state.preset==='custom' ? getEditableDayLists() : null);
  restoreRoutePoints();
  state.customChain=null;
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  const d0 = dm ? new Date(Date.UTC(+dm[1], +dm[2] - 1, +dm[3])) : new Date(Date.UTC(2026, 11, 18));
  const iso0 = `${d0.getUTCFullYear()}-${pad(d0.getUTCMonth() + 1)}-${pad(d0.getUTCDate())}`;
  const tm = /^(\d{1,2}):(\d{2})$/.exec(String(timeStr || '').trim());
  const depMin = tm ? clamp(+tm[1] * 60 + +tm[2], 360, 1200) : _BASE_START;
  const cleanTime = `${pad(Math.floor(depMin / 60))}:${pad(depMin % 60)}`;
  const prevDate = state.depDate, prevTime = state.depTime;
  state.depDate = iso0;
  state.depTime = cleanTime;

  const wdIdx = d0.getUTCDay();
  DAYS = [0, 1, 2].map((k) => _WEEK_CODES_UP[(wdIdx + k) % 7]);
  M.weekday_by_day = [0, 1, 2].map((k) => _WEEK_ISO[(wdIdx + k) % 7]);
  DATES = []; DOY = []; SUN_DAYS = [];
  for (let k = 0; k < 3; k++) {
    const dk = new Date(d0.getTime() + k * 86400000);
    const ik = `${dk.getUTCFullYear()}-${pad(dk.getUTCMonth() + 1)}-${pad(dk.getUTCDate())}`;
    DATES.push(ik.slice(5).replace('-', '·'));
    DOY.push(_doyOf(dk));
    SUN_DAYS.push(solarForDate(ik, dk));
  }
  if (typeof TIDE_DEC_2026 !== 'undefined') {
    const tKey = iso0.slice(5);
    if (TIDE_DEC_2026[tKey]) {
      state.tideDate = tKey;
      state.tideMeters = TIDE_DEC_2026[tKey].range;
    }
  }

  const delta = depMin - _BASE_START;
  START = depMin;
  END = Math.max(START + 2880, _BASE_END);
  if (typeof clearDepOptLegs === 'function') clearDepOptLegs();

  // Restore immutable baseline timing & specs before shifting/re-scaling
  _ORIG_TIMING.stops.forEach((o, i) => { stops[i].no = o.no; stops[i].arrive = o.arrive; stops[i].depart = o.depart; });
  _ORIG_TIMING.altStops.forEach((o, i) => { altStops[i].no = o.no; altStops[i].arrive = o.arrive; altStops[i].depart = o.depart; });
  const restoreLegs = (list, snap) => snap.forEach((o, i) => {
    const l = list[i];
    l.arrive = o.arrive; l.depart = o.depart;
    l.mode = o.mode; l.mode_zh = o.mode_zh; l.mode_en = o.mode_en;
    l.planned_min = o.planned_min; l.cost = { ...o.cost };
    l.note_zh = o.note_zh; l.note_en = o.note_en;
    applyLegTransport(l, o, state.transport, state.party);
  });
  restoreLegs(legs, _ORIG_TIMING.legs);
  restoreLegs(altLegs, _ORIG_TIMING.altLegs);
  _ORIG_TIMING.nights.forEach((o, i) => {
    nights[i].start = o.start; nights[i].end = o.end;
    const nScale = state.party === 1 ? 2 : state.party === 3 ? (4 / 3) : 1;
    nights[i].cost = {
      ...o.cost,
      min: Math.round(o.cost.min * nScale),
      max: Math.round(o.cost.max * nScale),
    };
  });

  for (const s of stops) {
    if (s.kind === 'end') { s.arrive = END; s.depart = END; continue; }
    if (s.arrive < 1440) { s.arrive += delta; s.depart += delta; }
  }
  let n1Start = _ORIG_TIMING.nights[0].start;
  for (const l of legs) {
    if (l.depart < 1440) {
      l.depart += delta; l.arrive += delta;
      if (l.to === 'N1') n1Start = l.arrive;
    }
    if (l.to === 'S13') l.arrive = END;
  }
  nights[0].start = Math.min(nights[0].end - 60, n1Start);

  chains.main = buildChain('main');
  chains.alt = buildChain('alt');
  let depOptMsg = '';
  if (depMin !== _BASE_START || M.weekday_by_day[0] === 1) {
    const optRes = optimizeDay1Chains(depMin);
    if (optRes?.changed && !opts?.silent && state.preset==='classic') depOptMsg=tx([optRes.zh,optRes.en]);
  }
  const result = savedDays ? planRoute(savedDays) : presetPlan(state.preset,state.branch);
  if (result.error && !opts?.rollback) {
    state.transport = opts?.previous || state.transport;
    applyDeparture(prevDate,prevTime,{rollback:true,saved:savedDays,keepT:true});
    showMapToast(result.error);
    return false;
  }
  if (result.out) {
    installRoute(result,state.preset);
    if (result.omitted?.length) depOptMsg=tx(['时段不合已略过 ','Skipped due to hours '])+result.omitted.join('、');
  }
  if (!opts?.rollback) routeHistory.length=0;
  if (typeof SEGS !== 'undefined') {
    SEGS = segsOf();
    UTOT = SEGS.reduce((s, g) => s + g.w, 0);
  }
  posCache = null;
  const trk = $('#track');
  if (trk) { trk.setAttribute('aria-valuemin', START); trk.setAttribute('aria-valuemax', END); }
  lastPal = '';
  camKeyPrev = '';
  lastDrawerKey = '';
  if (!opts || !opts.silent) {
    if (typeof drawTimeline === 'function') drawTimeline();
    if (typeof renderTop === 'function') renderTop();
    if (typeof renderLaunch === 'function') renderLaunch();
    if (typeof renderMapbar === 'function') renderMapbar();
    if (typeof renderFerryDock === 'function') renderFerryDock();
    if (typeof renderDepPop === 'function') renderDepPop();
    setT((opts && opts.keepT) ? state.t : START);
    if (state.sheet && typeof openSheetRefresh === 'function') openSheetRefresh();
    if (depOptMsg && typeof showMapToast === 'function') showMapToast(depOptMsg);
  }
}
function sunAt(t) {
  const lat = M.sun.lat * Math.PI / 180, d = dayOf(t);
  const decl = -23.44 * Math.cos((2 * Math.PI / 365) * (DOY[d] + 10)) * Math.PI / 180;
  const noon = (sunRiseOn(d) + sunSetOn(d)) / 2; // local solar noon, calibrated on the published times, in minutes
  const H = ((tod(t) - noon) / 4) * Math.PI / 180; // hour angle: 4 minutes per degree
  const sinAlt = Math.sin(lat) * Math.sin(decl) + Math.cos(lat) * Math.cos(decl) * Math.cos(H);
  const alt = Math.asin(sinAlt);
  const az = Math.atan2(-Math.sin(H) * Math.cos(decl), Math.sin(decl) * Math.cos(lat) - Math.cos(decl) * Math.sin(lat) * Math.cos(H));
  return { alt: alt * 180 / Math.PI, az: ((az * 180 / Math.PI) + 360) % 360 };
}
const SUNSET_AZ = sunAt(SUNSET).az;
const SUNRISE_AZ = sunAt(SUNRISE).az;

// ---------------------------------------------------------------- daylight palette
const PAL = {
  noon: { land: '#FAF6EE', shallow: '#8AE0DC', deep: '#4AA8BE', coast: '#2C7F95', ink: '#102530', ink2: '#46616E', rule: '#DCD4C4', accent: '#E04F33', teal: '#0E7C7B', note: '#F7EBD2', warm: '#D98A1C', paper: '#FCFBF7', roads: '#D5CBB8', geo: '#286A7D', cta: '#C83E24', onaccent: '#FFFFFF' },
  dawn: { land: '#F3F4EF', shallow: '#96DFD8', deep: '#4E9EB4', coast: '#3A8296', ink: '#102530', ink2: '#47616D', rule: '#D1DAD5', accent: '#E04F33', teal: '#0E7C7B', note: '#F2E8D0', warm: '#D98A1C', paper: '#F8FAF7', roads: '#C7D1CA', geo: '#2D6C7E', cta: '#C83E24', onaccent: '#FFFFFF' },
  golden: { land: '#FBF0E0', shallow: '#F2B888', deep: '#C46F5A', coast: '#9E4C3E', ink: '#281812', ink2: '#754E3E', rule: '#E5CAB2', accent: '#C8432B', teal: '#147A76', note: '#F5DFC0', warm: '#D48018', paper: '#FDF4E8', roads: '#DFC2A6', geo: '#8C4E2B', cta: '#C8432B', onaccent: '#FFFFFF' },
  night: { land: '#10202D', shallow: '#144459', deep: '#071420', coast: '#2B8FA3', ink: '#EDF2F4', ink2: '#94B4C4', rule: '#1D3748', accent: '#FF6B4A', teal: '#3CD3C3', note: '#182C3B', warm: '#FFC457', paper: '#0E1C28', roads: '#1E3A4C', geo: '#73B6CA', cta: '#FF6B4A', onaccent: '#071420' },
};
const KEYS = Object.keys(PAL.noon);
const FRAMES = [[0, 'night'], [SUNRISE - 55, 'night'], [SUNRISE, 'dawn'], [SUNRISE + 100, 'noon'], [SUNSET - 95, 'noon'], [SUNSET - 25, 'golden'], [SUNSET + 8, 'golden'], [SUNSET + 50, 'night'], [1440, 'night']];
const framesFor = (d) => { const R = sunRiseOn(d), S = sunSetOn(d); return [[0, 'night'], [R - 55, 'night'], [R, 'dawn'], [R + 100, 'noon'], [S - 95, 'noon'], [S - 25, 'golden'], [S + 8, 'golden'], [S + 50, 'night'], [1440, 'night']]; };
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const PALRGB = {};
for (const k in PAL) { PALRGB[k] = {}; for (const c of KEYS) PALRGB[k][c] = hex(PAL[k][c]); }
const smooth = (a, b, x) => { const u = clamp((x - a) / (b - a), 0, 1); return u * u * (3 - 2 * u); };
function paletteAt(t) {
  const m = tod(t) + (t - Math.round(t));
  const FR = framesFor(dayOf(t));
  let i = 0;
  while (i < FR.length - 2 && m >= FR[i + 1][0]) i++;
  const [a, pa] = FR[i], [b, pb] = FR[i + 1];
  const f = smooth(0, 1, (m - a) / (b - a));
  const flip = (pa === 'night') !== (pb === 'night');
  const out = {};
  for (const c of KEYS) {
    const g = flip && (c === 'ink' || c === 'ink2') ? smooth(0.4, 0.62, f) : f;
    const A = PALRGB[pa][c], B = PALRGB[pb][c];
    out[c] = 'rgb(' + A.map((v, j) => Math.round(v + (B[j] - v) * g)).join(',') + ')';
  }
  out.dark = (pa === 'night' ? 1 - f : 0) + (pb === 'night' ? f : 0);
  out.gold = (pa === 'golden' ? 1 - f : 0) + (pb === 'golden' ? f : 0);
  return out;
}
function phaseName(t) {
  const m = tod(t), d = dayOf(t), R = sunRiseOn(d), S = sunSetOn(d);
  if (m < R - 40 || m >= S + 40) return ['夜航', 'Night'];
  if (m < R + 90) return ['晨雾', 'Dawn'];
  if (m < S - 60) return ['白天', 'Day'];
  return ['落日', 'Golden hour'];
}
let lastPal = '';
function applyPalette(t) {
  const p = paletteAt(t);
  const key = KEYS.map((k) => p[k]).join() + '|' + p.gold.toFixed(3) + '|' + p.dark.toFixed(3);
  if (key === lastPal) return p;
  lastPal = key;
  const st = document.documentElement.style;
  // Keep foreground and paper together while the sea and sky fade through twilight.
  const ui = p.dark > 0 ? (p.dark >= .5 ? PAL.night : (p.gold ? PAL.golden : PAL.dawn)) : p;
  for (const k of KEYS) st.setProperty('--' + k, ['shallow','deep','coast','roads'].includes(k) ? p[k] : ui[k]);
  st.setProperty('--gold', p.gold.toFixed(3));
  st.setProperty('--dark', p.dark.toFixed(3));
  document.documentElement.dataset.dark = p.dark > 0.5 ? '1' : '0';
  return p;
}

// ---------------------------------------------------------------- projection: the one function every coordinate goes through
const [LNG0, LAT_S, LNG_E, LAT1] = G.bbox;
const KX = Math.cos((18.5 * Math.PI) / 180) * 1000, KY = 1000;
function project(lng, lat) { return [(lng - LNG0) * KX, (LAT1 - lat) * KY]; }
function unproject(mx, my) { return [LNG0 + mx / KX, LAT1 - my / KY]; }
const KM_PER_UNIT = 111.32 / KY;
function haversineKm(lng1, lat1, lng2, lat2) {
  const R = 6371.0088, toR = Math.PI / 180;
  const dLat = (lat2 - lat1) * toR, dLng = (lng2 - lng1) * toR;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * toR) * Math.cos(lat2 * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}
function bearingDeg(lng1, lat1, lng2, lat2) {
  const toR = Math.PI / 180, f1 = lat1 * toR, f2 = lat2 * toR, dl = (lng2 - lng1) * toR;
  const y = Math.sin(dl) * Math.cos(f2), x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
  return ((Math.atan2(y, x) * 180 / Math.PI) + 360) % 360;
}
function legDistanceKm(l) {
  if (!l || !l.coords || l.coords.length < 2) return 0;
  if (l._kmCoords === l.coords && l._km != null) return l._km;
  let sum = 0;
  for (let i = 1; i < l.coords.length; i++) sum += haversineKm(l.coords[i - 1][0], l.coords[i - 1][1], l.coords[i][0], l.coords[i][1]);
  l._kmCoords = l.coords;
  return (l._km = sum);
}
function dm(v, pos, neg) {
  const a = Math.abs(v);
  const totalTenths = Math.round(a * 600);
  const d = Math.floor(totalTenths / 600);
  const m = (totalTenths % 600) / 10;
  return d + '°' + m.toFixed(1).padStart(4, '0') + '′' + (v >= 0 ? pos : neg);
}
