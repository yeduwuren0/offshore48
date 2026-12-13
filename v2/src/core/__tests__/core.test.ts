import { describe, it, expect } from 'vitest';
import routeRaw from '../../generated/route.json';
import poisRaw from '../../generated/pois.json';
import geoRaw from '../../generated/geo.json';
import type { PackedGeo, Poi, RouteData, TripSettings } from '../types';
import { WaterIndex, unpackGeo } from '../geo';
import { RoadRouter } from '../router';
import { computeBudget } from '../budget';
import { FOOD_DAY_STOPS, LIGHTHOUSE_DAY_STOPS, OFFSHORE_ONLY, RoutePlanner, getDayLists } from '../planner';
import { beijingNowParts, buildTripCalendar, nextEdge, openAt } from '../time';
import { parseUrlState } from '../serialization';
import { TIDE_DEC_2026, buildShareSummary, getFerryStatuses, getStampInfo, rulerEstimate } from '../studio';

const route = routeRaw as unknown as RouteData;
const pois = poisRaw as unknown as Poi[];
const unpackedGeo = unpackGeo(geoRaw as unknown as PackedGeo);
const waterIndex = new WaterIndex(unpackedGeo);
const router = new RoadRouter(unpackedGeo, waterIndex);
const planner = new RoutePlanner(route, pois, router);

const DEFAULT_SETTINGS: TripSettings = {
  depDate: '2026-12-18',
  depTime: '14:00',
  transport: 'taxi',
  party: 2,
};

function assertPlanInvariants(p: ReturnType<RoutePlanner['planRoute']>, settings: TripSettings) {
  expect(p.ok).toBe(true);
  if (!p.ok) return;
  const cal = buildTripCalendar(settings.depDate, settings.depTime, route.meta);
  const ch = p.out;
  expect(ch.length).toBeGreaterThan(0);
  const ids = ch.map((c) => c.x.id);
  for (let i = 0; i < ch.length; i++) {
    const c = ch[i];
    expect(c.a).toBeLessThanOrEqual(c.b);
    expect(c.a).toBe(i === 0 ? cal.start : ch[i - 1].b);
    if (c.type === 'leg') {
      expect(c.b - c.a).toBe(c.x.planned_min);
      expect(c.x.from).toBe(ch[i - 1].x.id);
      expect(c.x.to).toBe(ch[i + 1].x.id);
    }
    if (c.type === 'stop' && c.x.kind === 'stop') {
      const d = Math.floor(c.a / 1440) as 0 | 1 | 2;
      const vs = (c.x.visitStart ?? c.a) % 1440;
      const ve = c.b % 1440 || 1440;
      const okWin = planner.routeWindow(c.x, d, cal).some(([u, v]) => u <= vs && v >= ve);
      expect(okWin).toBe(true);
    }
  }
  expect(ch[ch.length - 1].b).toBe(cal.end);
  const iS06 = ids.indexOf('S06');
  if (iS06 >= 0) {
    expect(ids.indexOf('G1')).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('G1')).toBeLessThan(iS06);
    expect(ids.indexOf('G2')).toBeGreaterThan(iS06);
  }
  const iS11 = ids.indexOf('S11');
  if (iS11 >= 0) {
    expect(ids.indexOf('G3')).toBeGreaterThanOrEqual(0);
    expect(ids.indexOf('G3')).toBeLessThan(iS11);
    expect(ids.indexOf('G4')).toBeGreaterThan(iS11);
  }
  const bud = computeBudget(ch);
  expect(bud.lean.total).toBeGreaterThanOrEqual(0);
  expect(bud.lean.total).toBeLessThanOrEqual(bud.comfort.total);
  for (const cat of ['transport', 'food', 'tickets', 'lodging'] as const) {
    expect(bud.lean.by_cat[cat]).toBeGreaterThanOrEqual(0);
    expect(bud.lean.by_cat[cat]).toBeLessThanOrEqual(bud.comfort.by_cat[cat]);
  }
}

describe('Offshore 48h v2 Core Domain', () => {
  it('matches Python data/route.json classic budget exact to the yuan (¥803–1,705)', () => {
    const ch = planner.buildBaseChain('main', DEFAULT_SETTINGS);
    const jsBud = computeBudget(ch);
    const pySum = route.cost_summary;
    expect(jsBud.lean.total).toBe(pySum.total.min);
    expect(jsBud.comfort.total).toBe(pySum.total.max);
    for (const cat of ['transport', 'food', 'tickets', 'lodging'] as const) {
      expect(jsBud.lean.by_cat[cat]).toBe(pySum.categories[cat].min);
      expect(jsBud.comfort.by_cat[cat]).toBe(pySum.categories[cat].max);
    }
  });

  it('decodes Polyline GEO cleanly and classifies lagoon vs land accurately', () => {
    expect(unpackedGeo.land.length).toBeGreaterThan(10);
    expect(unpackedGeo.roads.length).toBeGreaterThan(100);
    // Open sea south of Lingshui is water; Lingshui county center is land
    expect(waterIndex.isWater(110.15, 18.30)).toBe(true);
    expect(waterIndex.isWater(110.036, 18.506)).toBe(false);
    // Xincun lagoon interior is water
    expect(waterIndex.isWater(109.997, 18.414)).toBe(true);
  });

  it('reaches western POIs (Tufu Bay, Chiling, Fengguo Waterfall) over real OSM roads', () => {
    const campus = planner.getStop('S00')!;
    const s00: [number, number] = [campus.coord.wgs84.lng, campus.coord.wgs84.lat];
    for (const poiId of ['P_tufu-bay', 'P_chiling-sunset-village', 'P_fengguo-waterfall']) {
      const stop = planner.getStop(poiId)!;
      expect(stop).toBeDefined();
      const ll: [number, number] = [stop.coord.wgs84.lng, stop.coord.wgs84.lat];
      const snap = router.nearestNode(ll[0], ll[1], 4.0);
      expect(snap.id).toBeGreaterThanOrEqual(0);
      // Tufu Bay & Chiling are coastal towns (< 1 km to road); Fengguo Waterfall is a mountain trailhead (~3 km from park road)
      expect(snap.km).toBeLessThan(poiId === 'P_fengguo-waterfall' ? 3.2 : 1.0);
      const res = router.routeBetween(s00, ll, 'taxi');
      expect(res.routed).toBe(true);
      expect(res.coords.length).toBeGreaterThan(4);
    }
  });

  it('produces valid schedules for all 3 presets (no ferry/cable on lighthouse & windy)', () => {
    for (const name of ['classic', 'lighthouse', 'windy'] as const) {
      const p = planner.presetPlan(name, DEFAULT_SETTINGS);
      assertPlanInvariants(p, DEFAULT_SETTINGS);
      if (p.ok && name !== 'classic') {
        const waterLegs = p.out.filter((c) => c.type === 'leg' && ['ferry', 'cable'].includes(c.x.mode));
        expect(waterLegs).toHaveLength(0);
      }
    }
  });

  it('rejects all 6 adversarial URL route hashes', () => {
    const malicious = [
      `#preset=custom&route=${'S01,'.repeat(200)}~~`,
      '#preset=custom&route=S01~S02',
      '#preset=custom&route=FAKE_STOP~~',
      '#preset=custom&route=S01,S01~~',
      '#preset=custom&route=P_shuangfan-shi~~',
      `#preset=custom&route=${['S01','S02','S03','S05','S06','S07','S08','S09','S10','S11','S12','S14','S08a'].join(',')}~~`,
    ];
    for (const h of malicious) {
      const parsed = parseUrlState('', h, planner);
      expect(parsed.customDays).toBeUndefined();
      expect(parsed.preset).toBeUndefined();
    }
    // Rejects invalid tab & invalid dep
    const badTab = parseUrlState('', '#tab=evil&dep=2099-99-99T99:99', planner);
    expect(badTab.tab).toBeUndefined();
    expect(badTab.hasValidDep).toBe(false);
  });

  it('matches O(2880) brute-force nextEdge oracle across 2,000 fractional/edge cases', () => {
    const weekdays = route.meta.weekday_by_day;
    const oracle = (h: NonNullable<RouteData['stops'][0]['hours']>, t: number, wantOpen: boolean) => {
      for (let u = Math.ceil(t); u < t + 2 * 1440; u += 1) {
        if (openAt(h, u, weekdays) === wantOpen) return u;
      }
      return null;
    };
    const timed = route.stops.filter((s) => s.hours);
    for (let i = 0; i < 2000; i++) {
      const s = timed[i % timed.length];
      const t = -120 + ((i * 73.5) % 4800);
      const wantOpen = (i & 1) === 0;
      expect(nextEdge(s.hours!, t, wantOpen, weekdays)).toBe(oracle(s.hours!, t, wantOpen));
    }
  });

  it('passes 150-iteration deterministic randomized planner fuzzing', () => {
    let seed = 20261218;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pool = planner
      .getAllCatalogStops()
      .filter((s) => !OFFSHORE_ONLY.has(s.id))
      .map((s) => s.id);
    let current = getDayLists(planner.buildBaseChain('main', DEFAULT_SETTINGS));
    let accepted = 0;
    for (let step = 0; step < 150; step++) {
      const trial = current.map((r) => r.slice()) as [string[], string[], string[]];
      const op = Math.floor(rnd() * 4);
      const d = Math.floor(rnd() * 3) as 0 | 1 | 2;
      const flat = trial.flat();
      if (op === 0 && trial[d].length > 1) {
        trial[d].splice(Math.floor(rnd() * trial[d].length), 1);
      } else if (op === 1) {
        const unused = pool.filter((id) => !flat.includes(id));
        if (unused.length) {
          trial[d].splice(Math.floor(rnd() * (trial[d].length + 1)), 0, unused[Math.floor(rnd() * unused.length)]);
        }
      } else if (op === 2 && trial[d].length >= 2) {
        const i = Math.floor(rnd() * (trial[d].length - 1));
        [trial[d][i], trial[d][i + 1]] = [trial[d][i + 1], trial[d][i]];
      } else if (op === 3 && trial[d].length > 1) {
        const dst = ((d + 1 + Math.floor(rnd() * 2)) % 3) as 0 | 1 | 2;
        const [moved] = trial[d].splice(Math.floor(rnd() * trial[d].length), 1);
        trial[dst].splice(Math.floor(rnd() * (trial[dst].length + 1)), 0, moved);
      }
      const p = planner.planRoute(trial, DEFAULT_SETTINGS);
      if (p.ok) {
        assertPlanInvariants(p, DEFAULT_SETTINGS);
        current = trial;
        accepted++;
      }
      if (step === 50) current = LIGHTHOUSE_DAY_STOPS.map((r) => r.slice()) as [string[], string[], string[]];
      if (step === 100) current = FOOD_DAY_STOPS.map((r) => r.slice()) as [string[], string[], string[]];
    }
    expect(accepted).toBeGreaterThanOrEqual(40);
  });

  it('computes Beijing time accurately regardless of host timezone', () => {
    const dt = new Date('2026-12-18T07:30:00Z'); // 15:30 Asia/Shanghai
    const bj = beijingNowParts(dt);
    expect(bj.iso).toBe('2026-12-18');
    expect(bj.minutes).toBe(15 * 60 + 30);
  });

  it('computes ferry cutoffs, Dec tide calendar, ruler estimates, stamps, and share summaries', () => {
    expect(Object.keys(TIDE_DEC_2026)).toHaveLength(31);
    const fBefore = getFerryStatuses(16 * 60);
    expect(fBefore.every((f) => !f.passed)).toBe(true);
    const fAfter = getFerryStatuses(18 * 60 + 10);
    expect(fAfter.every((f) => f.passed)).toBe(true);
    expect(rulerEstimate(5.0, 'zh')).toContain('5.00 km');
    expect(getStampInfo(planner.getStop('S06')!)[1]).toBe('北纬18°');
    const ch = planner.buildBaseChain('main', DEFAULT_SETTINGS);
    const sum = buildShareSummary({
      chain: ch,
      budget: computeBudget(ch),
      settings: DEFAULT_SETTINGS,
      dates: ['12/18', '12/19', '12/20'],
      lang: 'zh',
      studentPreview: false,
      url: 'https://example.test/#demo',
    });
    expect(sum).toContain('¥803–1705');
  });
});
