import type {
  ChainItem,
  HoursSpec,
  Lang,
  Leg,
  Night,
  PlanResult,
  PlanSuccess,
  Poi,
  PresetName,
  RouteData,
  Stop,
  TransportMode,
  TripSettings,
} from './types';
import { buildTripCalendar, clamp, dayOf, hhmm, hm, pad, type TripCalendar } from './time';
import { haversineKm, polylineKm, wgsToGcj } from './geo';
import { applyLegTransport, scaleNightForParty } from './budget';
import { isNonZhLang } from '../i18n/multilingual';
import type { RoadRouter } from './router';

export const OFFSHORE_ONLY = new Set([
  'P_shuangfan-shi',
  'P_daidai-island',
  'P_danjia-yuyue',
  'P_sea-salted-fish-cafe',
]);

export const LIGHTHOUSE_DAY_STOPS: [string[], string[], string[]] = [
  ['S14', 'P_xiangshui-bay', 'S03'],
  ['S05', 'P_qingshui-bay', 'P_longtouling', 'P_jianjian-cafe', 'P_qingshui-lighthouse', 'P_yingzhou-night-market'],
  ['S10', 'P_xincun-mangrove-wetland-park', 'P_gangmenling-park', 'S12'],
];

export const FOOD_DAY_STOPS: [string[], string[], string[]] = [
  ['S14', 'S01', 'P_chengnan-startup-market', 'S03'],
  ['S05', 'P_laowen-goose', 'S07', 'S08a', 'S08b', 'S09'],
  ['S10', 'P_xincun-mangrove-wetland-park', 'P_dan-art-museum', 'S12'],
];

// Match by identity, not coordinates. A cafe and a raft can share a reference pin.
const itineraryPois = new Map([
  ['lian-haigui-town', 'S14'], ['lingshui-ich-hall', 'S01'], ['lian-kayak-donglong', 'S02'],
  ['xincun-night-market', 'S08b'], ['bifenggang-dessert', 'S09'], ['xincun-fish-port', 'S10'],
]);
export const poiKey = (id: string): string => itineraryPois.get(id) ?? `P_${id}`;
export function canonicalStopId(id: string): string {
  return id.startsWith('P_') ? poiKey(id.slice(2)) : id;
}

export function parsePoiHours(str: string | null | undefined): HoursSpec {
  if (!str) {
    return {
      display_zh: '开放时间待确认',
      display_en: 'Hours to confirm',
      intervals: [[480, 1320]],
      confidence: 'estimate',
      basis_user_zh: '未见公示时间，按常规白天至晚间估算',
      basis_user_en: 'Estimated daytime hours',
      closed_weekdays: [],
    };
  }
  const spans = [...str.matchAll(/(\d{1,2}):(\d{2})\s*[-–—至]\s*(?:次日)?(\d{1,2}):(\d{2})/g)];
  if (spans.length) {
    const intervals: [number, number][] = spans.map((m) => {
      const a = Number(m[1]) * 60 + Number(m[2]);
      const b = Number(m[3]) * 60 + Number(m[4]);
      return [a, b > a ? b : b + 1440];
    });
    return {
      display_zh: str,
      display_en: str,
      intervals,
      confidence: /约/.test(str) ? 'estimate' : 'likely',
      basis_user_zh: '按研究底稿公开营业时段',
      basis_user_en: 'From researched POI hours',
      closed_weekdays: /周一常闭/.test(str) ? [1] : [],
    };
  }
  if (/24小时|全天/.test(str)) {
    return {
      display_zh: str,
      display_en: 'Open 24h',
      intervals: [[0, 1440]],
      confidence: 'likely',
      basis_user_zh: '公开信息标明全天开放',
      basis_user_en: 'Open all day per public info',
      closed_weekdays: [],
    };
  }
  return {
    display_zh: str,
    display_en: str,
    intervals: [[540, 1320]],
    confidence: 'estimate',
    basis_user_zh: str,
    basis_user_en: str,
    closed_weekdays: [],
  };
}

export function makePoiStop(p: Poi): Stop {
  const id = `P_${p.id}`;
  const isFood = ['food', 'market', 'nightlife', 'cafe'].includes(p.category);
  const c = p.cost_cny_pp || { min: 0, max: 0, note: '' };
  const costs =
    c.max > 0 || c.min > 0
      ? [
          {
            category: (isFood ? 'food' : 'tickets') as 'food' | 'tickets',
            label_zh: c.note || p.name_zh,
            label_en: p.name_en,
            min: c.min || 0,
            max: c.max || c.min || 0,
            confidence: p.confidence || 'estimate',
            basis_user_zh: c.note || '研究底稿公开参考价',
            basis_user_en: 'From researched POI data',
          },
        ]
      : [];
  const minStay = p.visit_minutes?.min || 45;
  return {
    id,
    no: '★',
    kind: 'stop',
    name_zh: p.name_zh,
    name_en: p.name_en,
    card_title_zh: p.name_zh.length > 10 ? p.name_zh.slice(0, 9) : p.name_zh,
    card_title_en: p.name_en.length > 24 ? `${p.name_en.slice(0, 22)}…` : p.name_en,
    address_zh: p.address_zh || '',
    address_en: p.address_zh || '',
    coord: {
      precision: p.location_precision || 'area',
      confidence: p.location_precision === 'exact' ? 'likely' : 'estimate',
      wgs84: p.wgs84,
      gcj02: wgsToGcj(p.wgs84.lng, p.wgs84.lat),
      basis_user_zh: p.address_zh || p.name_zh,
      basis_user_en: p.name_en,
    },
    hours: parsePoiHours(p.opening_hours),
    view_sunset: p.best_time === 'sunset',
    one_liner_zh: p.one_liner_zh,
    one_liner_en: p.one_liner_en,
    guide_zh: p.intl_student_tip || p.one_liner_zh,
    guide_en: p.one_liner_en,
    roommate_en: p.one_liner_en,
    costs,
    sources: p.sources || [],
    poi_confidence: p.confidence || 'estimate',
    checked_at: '2026-11-30',
    themes: [p.category],
    arrive: 840,
    depart: 900,
    minStay,
  };
}

export function itemAt(chain: readonly ChainItem[], t: number): ChainItem {
  for (const it of chain) {
    if (it.a === it.b && Math.abs(t - it.a) < 0.5) return it;
    if (t >= it.a && t < it.b) return it;
  }
  return chain[chain.length - 1];
}

export function getDayLists(chain: readonly ChainItem[]): [string[], string[], string[]] {
  const days: [string[], string[], string[]] = [[], [], []];
  for (const it of chain) {
    if (it.type === 'stop' && it.x.kind === 'stop') {
      days[dayOf(it.a)].push(it.x.id);
    }
  }
  return days;
}

export function legProgress(l: Leg, t: number): number {
  return t >= l.arrive ? 1 : t <= l.depart ? 0 : (t - l.depart) / Math.max(1e-6, l.arrive - l.depart);
}

export function legCoordAt(l: Leg, p: number): [number, number] {
  const pts = l.coords;
  if (!pts.length) return [110.0, 18.42];
  if (pts.length === 1) return pts[0];
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = haversineKm(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    segs.push(d);
    total += d;
  }
  if (total < 1e-6) return pts[0];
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

/** Compass bearing in degrees [0, 360) along the leg at progress p in [0, 1]. */
export function legBearingAt(l: Leg, p: number): number {
  const pts = l.coords;
  if (pts.length < 2) return 0;
  const p1 = clamp(p, 0, 0.985);
  const p2 = clamp(p1 + 0.015, 0.015, 1);
  const a = legCoordAt(l, p1);
  const b = legCoordAt(l, p2);
  const dx = (b[0] - a[0]) * Math.cos((((a[1] + b[1]) / 2) * Math.PI) / 180);
  const dy = b[1] - a[1];
  if (Math.abs(dx) < 1e-8 && Math.abs(dy) < 1e-8) return 0;
  return (Math.atan2(dx, dy) * 180) / Math.PI;
}

/** Split a leg polyline at progress p in [0,1] into travelled (solid) & remaining (dashed) segments. */
export function splitLegAt(l: Leg, p: number): { passed: [number, number][]; remaining: [number, number][] } {
  const pts = l.coords;
  if (pts.length < 2) return { passed: [], remaining: [] };
  const clamped = clamp(p, 0, 1);
  if (clamped <= 0.001) return { passed: [], remaining: pts };
  if (clamped >= 0.999) return { passed: pts, remaining: [] };
  const segs: number[] = [];
  let total = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = haversineKm(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    segs.push(d);
    total += d;
  }
  if (total < 1e-6) return { passed: pts, remaining: [] };
  let target = clamped * total;
  const passed: [number, number][] = [pts[0]];
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i] || i === segs.length - 1) {
      const u = segs[i] > 1e-6 ? target / segs[i] : 0;
      const mid: [number, number] = [
        pts[i][0] + (pts[i + 1][0] - pts[i][0]) * u,
        pts[i][1] + (pts[i + 1][1] - pts[i][1]) * u,
      ];
      passed.push(mid);
      const remaining: [number, number][] = [mid, ...pts.slice(i + 1)];
      return { passed, remaining };
    }
    target -= segs[i];
    passed.push(pts[i + 1]);
  }
  return { passed: pts, remaining: [] };
}

export class RoutePlanner {
  readonly route: RouteData;
  readonly pois: Poi[];
  readonly router: RoadRouter;
  readonly points = new Map<string, Stop | Night>();
  readonly stayMap = new Map<string, number>();
  private readonly baseLegs: Leg[];
  private readonly baseAltLegs: Leg[];
  private readonly baseLegsByPair = new Map<string, Leg>();
  private readonly legCache = new Map<string, Leg>();

  constructor(route: RouteData, pois: Poi[], router: RoadRouter) {
    this.route = route;
    this.pois = pois;
    this.router = router;

    for (const s of [...route.stops, ...route.alt_stops]) {
      this.points.set(s.id, s);
      this.stayMap.set(s.id, s.depart - s.arrive);
    }
    for (const n of route.nights) {
      this.points.set(n.id, n);
    }
    for (const p of pois) {
      if (poiKey(p.id) === 'S08b') continue;
      const s = makePoiStop(p);
      this.points.set(s.id, s);
      const minStay = s.minStay || 45;
      this.stayMap.set(s.id, Math.min(p.visit_minutes?.max || 90, Math.round(minStay * 1.3)));
    }
    // Snap pre-baked road/walk legs onto the 4m HD OSM road network while preserving verified times & fares
    const snapBaseLeg = (l: Leg): Leg => {
      if (l.mode === 'ferry' || l.mode === 'cable') return l;
      const a = this.points.get(l.from);
      const b = this.points.get(l.to);
      if (!a || !b) return l;
      const r = this.router.routeBetween(this.coordOf(a), this.coordOf(b), l.mode);
      if (r.routed && r.coords.length >= 3) {
        // Keep short verified campus/town footpaths when the road graph would force a vehicular detour
        if (l.mode === 'walk' && r.km > polylineKm(l.coords) * 1.8 + 0.5) return l;
        return {
          ...l,
          coords: r.coords,
          streets: l.streets?.length ? l.streets : r.streets,
          routed: true,
        };
      }
      return l;
    };
    this.baseLegs = route.legs.map(snapBaseLeg);
    this.baseAltLegs = route.alt_legs.map(snapBaseLeg);
    for (const l of [...this.baseLegs, ...this.baseAltLegs]) {
      const key = `${l.from}->${l.to}`;
      if (!this.baseLegsByPair.has(key)) this.baseLegsByPair.set(key, l);
    }
  }

  getStop(id: string): Stop | undefined {
    const x = this.points.get(id);
    return x && 'kind' in x ? x : undefined;
  }

  getAllCatalogStops(active?: ReadonlySet<string>): Stop[] {
    const out: Stop[] = [];
    // Keep older P_ records available for replay and editing of existing links.
    const legacy = new Set(Array.from(active ?? []).filter(id => canonicalStopId(id) !== id).map(canonicalStopId));
    for (const x of this.points.values()) {
      if (!('kind' in x) || x.kind !== 'stop') continue;
      if (active?.has(x.id) || (canonicalStopId(x.id) === x.id && !legacy.has(x.id))) out.push(x);
    }
    return out;
  }

  private coordOf(x: Stop | Night): [number, number] {
    return [x.coord.wgs84.lng, x.coord.wgs84.lat];
  }

  private legTransportFor(aId: string, bId: string, settings: TripSettings): TransportMode {
    return settings.legTransports?.[`${aId}->${bId}`] ?? settings.transport;
  }

  private makeLeg(a: Stop | Night, b: Stop | Night, dep: number, num: number, settings: TripSettings): Leg {
    const aId = 'link' in a && a.link ? a.link : a.id;
    const bId = 'link' in b && b.link ? b.link : b.id;
    const effTransport = this.legTransportFor(aId, bId, settings);
    const cacheKey = `${aId}/${bId}/${effTransport}/${settings.party}`;
    let cached = this.legCache.get(cacheKey);
    if (cached) {
      this.legCache.delete(cacheKey);
      this.legCache.set(cacheKey, cached);
    } else {
      const aRef = this.points.get(aId) ?? a;
      const bRef = this.points.get(bId) ?? b;
      const verified = this.baseLegsByPair.get(`${aRef.id}->${bRef.id}`);
      if (verified) {
        const scaled = applyLegTransport(verified, effTransport, settings.party);
        cached = {
          ...scaled,
          streets: verified.streets?.length ? verified.streets : this.router.matchRoadNames(verified.coords),
          routed: true,
        };
      } else {
        const llA = this.coordOf(aRef), llB = this.coordOf(bRef);
        const sameSpot = haversineKm(llA[0], llA[1], llB[0], llB[1]) < 0.7;
        const mode: Leg['mode'] = sameSpot
          ? 'walk'
          : (aRef.id === 'S07' && bRef.id === 'S08') || (aRef.id === 'S08' && bRef.id === 'S09')
            ? 'ferry'
            : 'taxi';
        const r = this.router.routeBetween(llA, llB, mode);
        const mins =
          mode === 'walk'
            ? Math.max(5, Math.round((r.km / 4.5) * 60))
            : mode === 'ferry'
              ? 20
              : Math.max(8, Math.round((r.km / 38) * 60) + 5);
        const cMin = mode === 'walk' || mode === 'ferry' ? 0 : Math.max(5, Math.round((r.km * 2.0) / 2));
        const cMax = mode === 'walk' ? 0 : mode === 'ferry' ? 40 : Math.max(8, Math.round((r.km * 3.2) / 2));
        const baseLeg: Leg = {
          id: '',
          from: aRef.id,
          to: bRef.id,
          mode,
          mode_zh: mode === 'walk' ? '步行' : mode === 'ferry' ? '渡船' : '网约车',
          mode_en: mode === 'walk' ? 'Walk' : mode === 'ferry' ? 'Ferry' : 'Ride-hail',
          depart: 0,
          arrive: mins,
          planned_min: mins,
          coords: r.coords,
          streets: r.streets,
          routed: r.routed,
          cost: {
            min: cMin,
            max: cMax,
            confidence: 'estimate',
            basis_user_zh:
              mode === 'walk'
                ? `步行约 ${r.km.toFixed(1)} 公里`
                : `${r.routed ? '按路网计算' : '直线估算'}约 ${r.km.toFixed(1)} 公里，网约车 2.0–3.2 元/公里（两人均摊）`,
            basis_user_en:
              mode === 'walk'
                ? `Walk ~${r.km.toFixed(1)} km`
                : `${r.routed ? 'Road' : 'Straight-line'} distance ~${r.km.toFixed(1)} km, ride-hail ¥2.0–3.2/km split by two`,
          },
          note_zh: r.routed
            ? `${r.streets.length ? `沿 ${r.streets.join(' → ')}，` : ''}沿 OSM 真实路网规划约 ${r.km.toFixed(1)} 公里。`
            : `直线估算约 ${r.km.toFixed(1)} 公里。`,
          note_en: r.routed
            ? `${r.streets.length ? `Via ${r.streets.join(' → ')} · ` : ''}OSM road route (~${r.km.toFixed(1)} km).`
            : `Straight-line estimate (~${r.km.toFixed(1)} km).`,
        };
        cached = mode === 'taxi' ? applyLegTransport(baseLeg, effTransport, settings.party, r.km) : baseLeg;
      }
      if (this.legCache.size >= 500) {
        const oldest = this.legCache.keys().next().value;
        if (oldest) this.legCache.delete(oldest);
      }
      this.legCache.set(cacheKey, cached);
    }
    return {
      ...cached,
      cost: { ...cached.cost },
      id: `CL_${num}`,
      from: a.id,
      to: b.id,
      depart: dep,
      arrive: dep + cached.planned_min,
    };
  }

  buildBaseChain(branch: 'main' | 'alt', settings: TripSettings): ChainItem[] {
    const cal = buildTripCalendar(settings.depDate, settings.depTime, this.route.meta);
    const delta = cal.start - this.route.meta.start;
    const stopById = new Map<string, Stop>();
    for (const s of [...this.route.stops, ...this.route.alt_stops]) {
      const cp: Stop = { ...s };
      if (cp.kind === 'end') {
        cp.arrive = cal.end;
        cp.depart = cal.end;
      } else if (cp.arrive < 1440) {
        cp.arrive += delta;
        cp.depart += delta;
      }
      stopById.set(cp.id, cp);
    }
    const nightById = new Map<string, Night>();
    for (const n of this.route.nights) {
      nightById.set(n.id, scaleNightForParty(n, settings.party));
    }
    const scaleLeg = (l: Leg) => {
      const tr = this.legTransportFor(l.from, l.to, settings);
      const cp = applyLegTransport(l, tr, settings.party);
      if (cp.depart < 1440) {
        cp.depart += delta;
        cp.arrive += delta;
      }
      if (cp.to === 'S13') cp.arrive = cal.end;
      return cp;
    };
    const mainLegs = this.baseLegs.map(scaleLeg);
    const altLegs = this.baseAltLegs.map(scaleLeg);
    const lToN1 = mainLegs.find((l) => l.to === 'N1');
    const n1 = nightById.get('N1');
    if (n1 && lToN1) n1.start = Math.min(n1.end - 60, lToN1.arrive);

    const out: ChainItem[] = [];
    let cur = this.route.stops[0].id;
    for (let guard = 0; guard < 100; guard++) {
      if (cur.startsWith('N')) {
        const n = nightById.get(cur)!;
        out.push({ type: 'night', x: n, a: n.start, b: n.end });
      } else {
        const s = stopById.get(cur)!;
        out.push({ type: s.kind === 'gate' ? 'gate' : 'stop', x: s, a: s.arrive, b: s.depart });
      }
      const leg =
        cur === 'S07' && branch === 'alt'
          ? altLegs.find((q) => q.from === cur)
          : cur === 'S08a' || cur === 'S08b'
            ? altLegs.find((q) => q.from === cur)
            : mainLegs.find((q) => q.from === cur);
      if (!leg) break;
      out.push({ type: 'leg', x: leg, a: leg.depart, b: leg.arrive });
      cur = leg.to;
    }
    return out;
  }

  routeWindow(s: Stop, d: 0 | 1 | 2, cal: TripCalendar): [number, number][] {
    const h = s.hours;
    if (h?.closed_weekdays?.includes(cal.weekdays[d])) return [];
    let spans: [number, number][] = h?.intervals || [[0, 1440]];
    const wd = cal.weekdays[d] >= 6;
    if (s.id === 'P_hainan-ocean-paradise') spans = [spans[wd ? 1 : 0] || spans[0]];
    if (s.id === 'P_dongdongyuan-studio') spans = [spans[wd ? 0 : 1] || spans[0]];
    if (s.id === 'P_diaoluoshan') spans = [spans[0]];
    if (s.id === 'P_xincun-mangrove-wetland-park') spans = [[420, 1080]];
    if (['P_xiangshui-bay', 'P_longtouling', 'P_qingshui-bay', 'P_tufu-bay', 'P_gangmenling-park'].includes(s.id)) {
      spans = [[390, hm(cal.sunDays[d].sunset) + 35]];
    }
    if (s.id === 'S10') spans = [[300, 660]];
    return spans;
  }

  private routeSequence(ids: readonly string[]): Stop[] {
    const seq: Stop[] = [];
    const landing = (link: string, id: string) => {
      const ref = this.getStop(link)!;
      seq.push({
        ...ref,
        link,
        id,
        kind: 'gate',
        name_zh: '新村港岸上接驳',
        name_en: 'Xincun shore transfer',
        card_title_zh: '岸上接驳',
        card_title_en: 'Shore transfer',
        hours: parsePoiHours(null),
        themes: ['transit'],
        one_liner_zh: '换乘时间为估算，请提前与船家确认。',
        one_liner_en: 'Allow time for a transfer. Confirm with the boat operator.',
        costs: [],
        no: '',
      });
    };
    ids.forEach((id, i) => {
      if (id === 'S08' && ids[i - 1] !== 'S07') landing('S07', 'GX1');
      if (id === 'S06' || id === 'S11') seq.push(this.getStop(id === 'S06' ? 'G1' : 'G3')!);
      seq.push(this.getStop(id)!);
      if (id === 'S06' || id === 'S11') seq.push(this.getStop(id === 'S06' ? 'G2' : 'G4')!);
      if (id === 'S08' && ids[i + 1] !== 'S09') landing('S09', 'GX2');
    });
    return seq;
  }

  planRoute(days: [string[], string[], string[]], settings: TripSettings, lang: Lang = 'bi'): PlanResult {
    const tx = (p: [string, string]) => (isNonZhLang(lang) ? p[1] : p[0]);
    const stopName = (id: string) => {
      const x = this.points.get(id);
      return !x ? id : isNonZhLang(lang) ? x.name_en : x.name_zh;
    };
    const ids = days.flat();
    if (
      days.length !== 3 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => this.getStop(id)?.kind !== 'stop')
    ) {
      return { ok: false, error: tx(['景点重复或不存在', 'Duplicate or unknown stop']) };
    }
    if (ids.some((id) => OFFSHORE_ONLY.has(id))) {
      return {
        ok: false,
        error: tx([
          '该点需另约船，建议改选有往返接驳的疍家渔排或分界洲岛',
          'Boat transfer unconfirmed. Try Tanka rafts or Fenjiezhou instead.',
        ]),
      };
    }

    const cal = buildTripCalendar(settings.depDate, settings.depTime, this.route.meta);
    const originRef = this.getStop('S00')!;
    const origin: Stop = { ...originRef, arrive: cal.start, depart: cal.start };
    const starts = [cal.start, 1930, 3290];
    if (!days[1].includes('S06') && (days[1].includes('P_qingshui-lighthouse') || days[1].includes('P_laowen-goose'))) {
      starts[1] += 65;
    }
    if (days[2].includes('P_xincun-mangrove-wetland-park') && !days[2].includes('S11')) {
      starts[2] += 55;
    }

    const out: ChainItem[] = [{ type: 'stop', x: origin, a: cal.start, b: cal.start }];
    let travel = 0;
    let idle = 0;
    let no = 0;

    for (let d = 0 as 0 | 1 | 2; d < 3; d = (d + 1) as 0 | 1 | 2) {
      const seq = this.routeSequence(days[d]);
      const finishRef = this.points.get(['N1', 'N2', 'S13'][d])!;
      const finish = 'start' in finishRef ? scaleNightForParty(finishRef, settings.party) : finishRef;
      const base = d * 1440;
      const limit = d === 2 ? cal.end : base + 1380;
      const begin = starts[d];
      const sunsetMin = hm(cal.sunDays[d].sunset);

      const dayPlan = (compact: number):
        | { ok: true; items: ChainItem[]; number: number; cost: number; wait: number; compact: number }
        | { ok: false; error: string; d: number; id: string } => {
        let t = begin;
        let prev: Stop | Night = out[out.length - 1].x as Stop | Night;
        let cost = 0;
        let wait = 0;
        let number = no;
        const items: ChainItem[] = [];

        for (const ref of [...seq, finish]) {
          const leg = this.makeLeg(prev, ref, t, out.length + items.length, settings);
          items.push({ type: 'leg', x: leg, a: t, b: leg.arrive });
          cost += leg.planned_min;
          t = leg.arrive;
          if (ref === finish) break;

          const s: Stop = { ...(ref as Stop) };
          const gate = s.kind === 'gate';
          const id = s.id;
          const overrides: Record<string, number> = {
            S07: days[d].includes('P_laowen-goose') ? 100 : 0,
            S08a: days[d].includes('P_laowen-goose') ? 150 : 0,
            'P_qingshui-lighthouse': 60,
            'P_jianjian-cafe': 80,
            'P_qingshui-bay': 150,
          };
          const normal = overrides[id] || this.stayMap.get(id) || 5;
          const minimum = gate ? normal : s.minStay || Math.max(25, Math.round(normal * 0.65));
          const stay = Math.round(normal - (normal - minimum) * compact);
          const windows = this.routeWindow(s, d, cal);
          const prefers: Record<string, number> = {
            'P_qingshui-lighthouse': sunsetMin - 43,
            S02: sunsetMin - 65,
            S08: 960,
            S08b: 1080,
            'P_laowen-goose': 660,
          };
          const prefer = prefers[id] || 0;
          const win = windows.find(([a, b]) => {
            const st = Math.max(t - base, a, Math.round(prefer * (1 - compact)));
            return st + stay <= b && st <= (s.hours?.last_entry ?? 1440);
          });
          if (!win) {
            return {
              ok: false,
              error: `D${d + 1} · ${stopName(id)} · ${tx(
                windows.length
                  ? ['赶不上开放时段，试试提前或换一天', 'Outside visiting hours. Move earlier or change days.']
                  : ['当日闭馆，换一天试试', 'Closed that day']
              )}`,
              d,
              id,
            };
          }
          s.arrive = t;
          s.visitStart = Math.max(t, base + win[0], base + Math.round(prefer * (1 - compact)));
          wait += s.visitStart - t;
          s.depart = s.visitStart + stay;
          if (!gate) s.no = pad(++number);
          items.push({ type: gate ? 'gate' : 'stop', x: s, a: t, b: s.depart });
          t = s.depart;
          prev = s;
        }
        if (t > limit) {
          const lastId = days[d][days[d].length - 1] || finish.id;
          return {
            ok: false,
            error: `D${d + 1} · ${stopName(lastId)} · ${tx([
              `超出${hhmm(limit)}约 ${t - limit} 分钟，试试换一天`,
              `Over by ${t - limit} min. Try another day.`,
            ])}`,
            d,
            id: lastId,
          };
        }
        if (d < 2) {
          const end = starts[d + 1];
          const night: Night = { ...(finish as Night), start: t, end };
          items.push({ type: 'night', x: night, a: t, b: end });
        } else {
          const endStop: Stop = { ...(finish as Stop), arrive: t, depart: cal.end };
          items.push({ type: 'stop', x: endStop, a: t, b: cal.end });
        }
        return { ok: true, items, number, cost, wait, compact };
      };

      let dayRes: ReturnType<typeof dayPlan> = { ok: false, error: 'Unreachable', d, id: '' };
      for (const k of [0, 0.25, 0.5, 0.75, 1]) {
        dayRes = dayPlan(k);
        if (dayRes.ok) break;
      }
      if (!dayRes.ok) return dayRes;
      out.push(...dayRes.items);
      no = dayRes.number;
      travel += dayRes.cost;
      idle += dayRes.wait + dayRes.compact * 80;
    }

    const branch: 'main' | 'alt' = ids.includes('S08a') && !ids.includes('S08') ? 'alt' : 'main';
    return { ok: true, out, days, travel, score: travel + idle * 0.45, branch };
  }

  presetPlan(name: Exclude<PresetName, 'custom'>, settings: TripSettings, branch: 'main' | 'alt' = 'main', lang: Lang = 'bi'): PlanResult {
    const cal = buildTripCalendar(settings.depDate, settings.depTime, this.route.meta);
    const hasLegOverride = Boolean(settings.legTransports && Object.keys(settings.legTransports).length > 0);
    if (
      name === 'classic' &&
      settings.transport === 'taxi' &&
      !hasLegOverride &&
      cal.weekdays[1] !== 1 &&
      cal.weekdays[0] !== 1 &&
      cal.start === this.route.meta.start
    ) {
      const out = this.buildBaseChain(branch, settings);
      return { ok: true, out, days: getDayLists(out), travel: 0, score: 0, branch, omitted: [] };
    }
    const baseChain = name === 'classic' ? this.buildBaseChain(branch, settings) : null;
    const days: [string[], string[], string[]] =
      name === 'windy'
        ? (FOOD_DAY_STOPS.map((r) => r.slice()) as [string[], string[], string[]])
        : name === 'lighthouse'
          ? (LIGHTHOUSE_DAY_STOPS.map((r) => r.slice()) as [string[], string[], string[]])
          : getDayLists(baseChain!);

    const omitted: string[] = [];
    for (let guard = 0; guard < 24; guard++) {
      const p = this.planRoute(days, settings, lang);
      if (p.ok) return { ...p, omitted };
      if (p.d == null || !p.id || !days[p.d].includes(p.id)) return p;
      const pt = this.points.get(p.id);
      omitted.push(pt ? (isNonZhLang(lang) ? pt.name_en : pt.name_zh) : p.id);
      days[p.d].splice(days[p.d].indexOf(p.id), 1);
    }
    return { ok: false, error: 'Unable to schedule preset' };
  }

  insertStop(
    currentDays: [string[], string[], string[]],
    id: string,
    settings: TripSettings,
    opts: { day?: 0 | 1 | 2; after?: string; move?: boolean; lang?: Lang } = {}
  ): PlanResult {
    const lang = opts.lang ?? 'bi';
    const days = currentDays.map((r) => r.slice()) as [string[], string[], string[]];
    if (opts.move) {
      const src = days.find((r) => r.includes(id));
      if (!src || (opts.day != null && src === days[opts.day])) {
        return { ok: false, error: isNonZhLang(lang) ? 'Already on that day' : '该景点已在该日行程中' };
      }
      src.splice(src.indexOf(id), 1);
    }
    if (days.flat().some(existing => canonicalStopId(existing) === canonicalStopId(id))) {
      return { ok: false, error: isNonZhLang(lang) ? 'Already included' : '该景点已在行程中' };
    }
    let best: PlanSuccess | null = null;
    let reason = '';
    for (let k = 0 as 0 | 1 | 2; k < 3; k = (k + 1) as 0 | 1 | 2) {
      if (opts.day != null && k !== opts.day) continue;
      const list = days[k];
      for (let i = 0; i <= list.length; i++) {
        if (opts.after && (opts.after === 'first' ? i !== 0 : list[i - 1] !== opts.after)) continue;
        const trial = days.map((r) => r.slice()) as [string[], string[], string[]];
        trial[k].splice(i, 0, id);
        const p = this.planRoute(trial, settings, lang);
        if (!p.ok) {
          if (!reason || p.id === id) reason = p.error;
          continue;
        }
        if (!best || p.score < best.score) best = p;
      }
    }
    return best ?? { ok: false, error: reason || (isNonZhLang(lang) ? 'Choose another position' : '调整插入位置后再试') };
  }

  editStop(
    currentDays: [string[], string[], string[]],
    id: string,
    op: 'up' | 'down' | 'del',
    settings: TripSettings,
    lang: Lang = 'bi'
  ): PlanResult {
    const days = currentDays.map((r) => r.slice()) as [string[], string[], string[]];
    const d = days.findIndex((r) => r.includes(id));
    if (d < 0) return { ok: false, error: 'Stop not in itinerary' };
    const list = days[d];
    const i = list.indexOf(id);
    if (op === 'del') {
      list.splice(i, 1);
    } else {
      const j = i + (op === 'up' ? -1 : 1);
      if (j < 0 || j >= list.length) return { ok: false, error: 'Already at boundary' };
      [list[i], list[j]] = [list[j], list[i]];
    }
    return this.planRoute(days, settings, lang);
  }
}

export function legDistanceKm(l: Leg): number {
  return polylineKm(l.coords);
}
