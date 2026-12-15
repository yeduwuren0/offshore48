import { describe, it, expect } from 'vitest';
import { cruiseZoom } from '../../application/cruise';
import { buildCoastChart } from '../coastTrace';
import routeRaw from '../../generated/route.json';
import poisRaw from '../../generated/pois.json';
import geoRaw from '../../generated/geo.json';
import type { PackedGeo, Poi, RouteData, TripSettings } from '../types';
import { WaterIndex, unpackGeo } from '../geo';
import { RoadRouter } from '../router';
import { computeBudget } from '../budget';
import { FOOD_DAY_STOPS, LIGHTHOUSE_DAY_STOPS, OFFSHORE_ONLY, poiKey, RoutePlanner, getDayLists, legBearingAt, splitLegAt } from '../planner';
import { beijingNowParts, buildTripCalendar, nextEdge, openAt } from '../time';
import { FIXED_POI_CODES, SHARE_SCHEMA_VERSION, buildCanonicalShareUrl, encodePointId, parseUrlState, serializeUrlHash } from '../serialization';
import { TIDE_DEC_2026, buildShareSummary, getFerryStatuses, getTripFerries, getStampInfo, rulerEstimate } from '../studio';
import { getDiurnalState } from '../diurnal';
import { computeRouteDiff, formatBudgetDelta } from '../diff';
import { encodeQrMatrix, getQrCapacityInfo, QrCapacityError, QR_MAX_BYTES } from '../qr';
import { computeChainVerification } from '../verify';
import { matchDualRoommates, parseNaturalLanguageIntent, planFromNaturalLanguage, simulateWhatIf } from '../smart';
import {
  applyCustomDays,
  budget as stateBudget,
  editableDays as stateEditableDays,
  resolveScheduleConflict,
  resolveSeaBranchPlan,
  scheduleConflict,
  selectPresetAction,
  settings as stateSettings,
  updateSettings,
} from '../../application/state';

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
  it('matches Python data/route.json classic budget exact to the yuan (¥803–1,707)', () => {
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

  it('keeps itinerary and Explore pins aligned and preserves position accuracy', () => {
    expect(pois).toHaveLength(48);
    for (const p of pois) {
      expect(p.location_precision).toBeDefined();
      const stop = planner.getStop(poiKey(p.id))!;
      expect(stop.coord.precision).toBe(p.location_precision);
    }
    const waterPins = pois.filter(p => waterIndex.isWater(p.wgs84.lng, p.wgs84.lat));
    expect(waterPins.map(p => p.id).sort()).toEqual([
      'danjia-yuyue', 'lian-seagrass-reserve', 'qingshui-lighthouse', 'sea-salted-fish-cafe',
    ]);
    for (const [stop, poi] of [['S14', 'lian-haigui-town'], ['S02', 'lian-kayak-donglong']]) {
      expect(planner.getStop(stop)!.coord.wgs84).toMatchObject(planner.getStop('P_' + poi)!.coord.wgs84);
    }
    expect(planner.getStop('S12')!.coord.gcj02).toEqual({ lng: 110.020263, lat: 18.392448 });
    expect(planner.getStop('S02')!.coord.precision).toBe('approx');
    expect(planner.getStop('P_lingshui-museum')!.coord.wgs84.lng).toBeGreaterThan(
      planner.getStop('S01')!.coord.wgs84.lng + 0.01
    );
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
      const back = router.routeBetween(ll, s00, 'taxi');
      expect(back.routed).toBe(true);
      if (poiId === 'P_chiling-sunset-village') {
        expect(waterIndex.segmentCrossesWater(ll, back.coords[1])).toBe(false);
        expect(waterIndex.segmentCrossesWater(ll, res.coords[res.coords.length - 2])).toBe(false);
      }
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

  it('checks each Explore place on all three days and round-trips every eligible route', () => {
    const base = getDayLists(planner.buildBaseChain('main', DEFAULT_SETTINGS));
    const catalog = planner.getAllCatalogStops().map(s => s.id);
    const counts = { added: 0, duplicate: 0, boat: 0, schedule: 0 };
    for (const p of pois) {
      const id = poiKey(p.id);
      expect(catalog).toContain(id);
      for (const day of [0, 1, 2] as const) {
        const result = planner.insertStop(base, id, DEFAULT_SETTINGS, { day, lang: 'zh' });
        if (!result.ok) {
          expect(result.error, p.id).not.toMatch(/不存在|unknown stop/i);
          if (base.flat().includes(id)) {
            expect(result.error).toContain('已在行程');
            counts.duplicate++;
          } else if (OFFSHORE_ONLY.has(id)) {
            expect(result.error).toContain('约船');
            counts.boat++;
          } else {
            expect(result.error).toMatch(/^D[123] · /);
            counts.schedule++;
          }
          continue;
        }
        counts.added++;
        expect(result.days[day]).toContain(id);
        const hash = serializeUrlHash({
          ...DEFAULT_SETTINGS, days: result.days, lang: 'bi', basemap: 'chart', preset: 'custom',
          defaultDepDate: DEFAULT_SETTINGS.depDate, defaultDepTime: DEFAULT_SETTINGS.depTime,
          planner, tier: 'lean', tab: 'log', sheet: null,
        });
        expect(parseUrlState('', hash, planner).customDays).toEqual(result.days);
      }
    }
    expect(counts).toEqual({ added: 82, duplicate: 15, boat: 12, schedule: 35 });
  }, 20000);

  it('retains historical place IDs without offering a duplicate itinerary entry', () => {
    const old = parseUrlState('', '#preset=custom&route=pk_p17_S12&v=2', planner);
    expect(old.customDays).toEqual([['P_lian-haigui-town'], ['S08b'], ['S12']]);
    const ids = planner.getAllCatalogStops(new Set(old.customDays!.flat())).map(s => s.id);
    expect(ids).toContain('P_lian-haigui-town');
    expect(ids).not.toContain('S14');
    expect(planner.insertStop(old.customDays!, 'S14', DEFAULT_SETTINGS).ok).toBe(false);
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
    expect(sum).toContain('¥803–1707');
  });

  it('drives continuous diurnal lighting across dawn, noon, sunset, 18:08 rafts, night & starlight', () => {
    const dawn = getDiurnalState(6 * 60);
    expect(dawn.phase).toBe('dawn');
    expect(dawn.dawnIntensity).toBeGreaterThan(0.5);

    const noon = getDiurnalState(14 * 60);
    expect(noon.phase).toBe('midday');
    expect(noon.veilOpacity).toBe(0);
    expect(noon.raftLights).toBe(0);

    const sunset = getDiurnalState(17 * 60 + 30);
    expect(sunset.phase).toBe('golden');
    expect(sunset.goldenIntensity).toBeGreaterThan(0.5);

    const rafts = getDiurnalState(18 * 60 + 8);
    expect(rafts.phase).toBe('dusk');
    expect(rafts.raftLights).toBeGreaterThan(0.3);

    const night = getDiurnalState(22 * 60);
    expect(night.phase).toBe('night');
    expect(night.lighthouse).toBeGreaterThan(0.8);

    const stars = getDiurnalState(2 * 60);
    expect(stars.phase).toBe('midnight');
    expect(stars.stars).toBeGreaterThan(0.9);
  });

  it('computes accurate before/after route diff & dynamic ferry alerts when removing Fenjiezhou Island', () => {
    const beforeChain = planner.buildBaseChain('main', DEFAULT_SETTINGS);
    const days = getDayLists(beforeChain);
    const edited = planner.editStop(days, 'S06', 'del', DEFAULT_SETTINGS, 'zh');
    expect(edited.ok).toBe(true);
    if (!edited.ok) return;

    const diff = computeRouteDiff(beforeChain, edited.out);
    expect(diff.beforeStopCount).toBe(12);
    expect(diff.afterStopCount).toBe(11);
    expect(diff.removedStops.map((s) => s.id)).toContain('S06');
    expect(diff.deltaMin).toBeLessThan(0);
    expect(diff.deltaMax).toBeLessThan(0);
    expect(diff.ferryChanges.some((f) => f.id === 'S06' && f.before && !f.after)).toBe(true);
    expect(diff.removedLegs.length).toBeGreaterThan(0);
    expect(formatBudgetDelta(diff, 'zh')).toContain('下降');

    const activeIds = new Set(edited.days.flat());
    const ferries = getFerryStatuses(16 * 60, activeIds);
    expect(ferries.find((f) => f.id === 'fjz')?.inRoute).toBe(false);
  });

  it('runs all 5 What-If scenarios, offline NL planner, and dual-roommate matcher cleanly', () => {
    const baseChain = planner.buildBaseChain('main', DEFAULT_SETTINGS);
    const baseDays = getDayLists(baseChain);

    for (const id of ['oversleep', 'rainy', 'budget600', 'seasick', 'extra_sunset'] as const) {
      const prop = simulateWhatIf(id, planner, baseChain, baseDays, DEFAULT_SETTINGS, 'zh');
      expect(prop).not.toBeNull();
      if (!prop) continue;
      expect(prop.nextChain.length).toBeGreaterThan(0);
      if (id === 'rainy' || id === 'seasick') {
        expect(prop.diff.afterWaterLegs).toBe(0);
      }
    }

    const nlPrompt = '我们三个人，人均预算八百以内，不想太赶，想吃海鲜、看日落，最好不用坐船。';
    const intent = parseNaturalLanguageIntent(nlPrompt);
    expect(intent.party).toBe(3);
    expect(intent.maxBudget).toBe(800);
    expect(intent.pace).toBe('relaxed');
    expect(intent.noBoat).toBe(true);
    expect(intent.interests).toContain('seafood');
    expect(intent.interests).toContain('sunset');

    const nlRes = planFromNaturalLanguage(nlPrompt, planner, baseChain, DEFAULT_SETTINGS, 'zh');
    expect(nlRes).not.toBeNull();
    expect(nlRes?.nextSettings.party).toBe(3);
    expect(nlRes?.diff.afterWaterLegs).toBe(0);

    const dual = matchDualRoommates({
      myPrefs: ['food', 'sunset'],
      roommatePrefs: ['culture', 'island'],
      myBudget: 800,
      roommateBudget: 1000,
      planner,
      currentChain: baseChain,
      currentSettings: DEFAULT_SETTINGS,
      lang: 'zh',
    });
    expect(dual).not.toBeNull();
    expect(dual?.sharedBudget).toBe(800);
    expect(dual?.reasons.length).toBeGreaterThan(0);
  });

  it('generates valid per-route QR matrices, canonical public share URLs, and leg splits/bearings', () => {
    const shareUrl = buildCanonicalShareUrl('#preset=custom&pax=3&route=S14,S02,S03~S05,S08~S10,S12', 'http://127.0.0.1:4173/');
    expect(shareUrl.startsWith('https://yeduwuren0.github.io/offshore48/#')).toBe(true);
    expect(shareUrl).not.toContain('127.0.0.1');

    const qr = encodeQrMatrix(shareUrl);
    expect(qr.size).toBeGreaterThanOrEqual(21);
    expect(qr.modules.length).toBe(qr.size * qr.size);
    // Verify top-left 7x7 finder pattern outer ring & center 3x3 block
    expect(qr.modules[0]).toBe(1);
    expect(qr.modules[3 * qr.size + 3]).toBe(1);
    expect(qr.modules[1 * qr.size + 1]).toBe(0);
    let dark = 0;
    for (let i = 0; i < qr.modules.length; i++) dark += qr.modules[i];
    const ratio = dark / qr.modules.length;
    expect(ratio).toBeGreaterThan(0.3);
    expect(ratio).toBeLessThan(0.7);

    const baseChain = planner.buildBaseChain('main', DEFAULT_SETTINGS);
    const firstLeg = baseChain.find((c) => c.type === 'leg')!;
    if (firstLeg.type === 'leg') {
      const sp = splitLegAt(firstLeg.x, 0.5);
      expect(sp.passed.length).toBeGreaterThanOrEqual(2);
      expect(sp.remaining.length).toBeGreaterThanOrEqual(2);
      const brg = legBearingAt(firstLeg.x, 0.5);
      expect(Number.isFinite(brg)).toBe(true);
    }
  });

  it('dynamically syncs ferry cutoffs, verification checklist, and 3-way fish-raft budgets across routes', () => {
    // 1. Classic route (¥803–1,707): 31/60 fields, 29 open, 15 checklist items, no false Daidai ferry
    const classic = planner.presetPlan('classic', DEFAULT_SETTINGS, 'main');
    expect(classic.ok).toBe(true);
    if (!classic.ok) return;
    const classicVer = computeChainVerification(classic.out, route);
    expect(classicVer.firm).toBe(31);
    expect(classicVer.open).toBe(29);
    expect(classicVer.total).toBe(60);
    expect(classicVer.checklist).toHaveLength(15);
    const classicFerries = getFerryStatuses(16 * 60, new Set(classic.days.flat()));
    expect(classicFerries.find((f) => f.id === 'fjz')?.inRoute).toBe(true);
    expect(classicFerries.find((f) => f.id === 'monkey')?.inRoute).toBe(true);
    expect(classicFerries.find((f) => f.id === 'rafts')?.inRoute).toBe(true);
    expect(classicFerries.find((f) => f.id === 'daidai')?.inRoute).toBe(false);

    // 2. Tonight-on-shore branch (¥753–1,453): keeps Fenjiezhou (S06) & Monkey Island (S11), drops Tanka Rafts (S08)
    const tonightShore = planner.presetPlan('classic', DEFAULT_SETTINGS, 'alt');
    expect(tonightShore.ok).toBe(true);
    if (!tonightShore.ok) return;
    const tonightBud = computeBudget(tonightShore.out);
    expect(tonightBud.lean.total).toBe(753);
    expect(tonightBud.comfort.total).toBe(1453);
    const tonightIds = new Set(tonightShore.days.flat());
    expect(tonightIds.has('S06')).toBe(true);
    expect(tonightIds.has('S08')).toBe(false);
    expect(tonightIds.has('S08a')).toBe(true);
    expect(tonightIds.has('S08b')).toBe(true);
    const tonightVer = computeChainVerification(tonightShore.out, route);
    expect(tonightVer.checklist.some((c) => c.id === 'C02')).toBe(false);
    expect(tonightVer.checklist.some((c) => c.id === 'C01')).toBe(true);

    // 3. Shore Food (windy, ¥450–1,052) & Lighthouse (¥469–898): ZERO active offshore ferries & synced checklist
    const windy = planner.presetPlan('windy', DEFAULT_SETTINGS);
    const lighthouse = planner.presetPlan('lighthouse', DEFAULT_SETTINGS);
    expect(windy.ok && lighthouse.ok).toBe(true);
    if (!windy.ok || !lighthouse.ok) return;
    expect(computeBudget(windy.out).lean.total).toBe(450);
    expect(computeBudget(windy.out).comfort.total).toBe(1052);
    expect(computeBudget(lighthouse.out).lean.total).toBe(469);
    expect(computeBudget(lighthouse.out).comfort.total).toBe(898);
    for (const p of [windy, lighthouse]) {
      const ferries = getFerryStatuses(16 * 60, new Set(p.days.flat()));
      expect(ferries.filter((f) => f.inRoute)).toHaveLength(0);
      const ver = computeChainVerification(p.out, route);
      expect(ver.checklist.some((c) => c.id === 'C01' || c.id === 'C02' || c.id === 'C09')).toBe(false);
      expect(ver.total).not.toBe(classicVer.total);
    }

    // 4. URL serialization round-trip for tonight-shore (#b=alt), offline=1, present=1
    const parsed = parseUrlState('?offline=1&present=1', '#b=alt', planner);
    expect(parsed.offline).toBe(true);
    expect(parsed.present).toBe(true);
    expect(parsed.branch).toBe('alt');
    const hashWithOffline = serializeUrlHash({
      lang: 'bi',
      basemap: 'chart',
      preset: 'classic',
      branch: 'alt',
      days: classic.days,
      depDate: DEFAULT_SETTINGS.depDate,
      depTime: DEFAULT_SETTINGS.depTime,
      defaultDepDate: DEFAULT_SETTINGS.depDate,
      defaultDepTime: DEFAULT_SETTINGS.depTime,
      transport: 'taxi',
      party: 2,
      tier: 'lean',
      tab: 'log',
      sheet: null,
      offline: true,
    });
    expect(hashWithOffline).toContain('b=alt');
    expect(hashWithOffline).toContain('offline=1');

    // 5. Day-aware ferry cutoffs: FRI 19:00 must NOT falsely mark SAT Fenjiezhou or SUN Monkey Island as passed!
    const dayMap = new Map<string, number>([
      ['S06', 1],
      ['S08', 1],
      ['S11', 2],
    ]);
    const friEvening = getFerryStatuses(19 * 60, new Set(classic.days.flat()), dayMap);
    expect(friEvening.find((f) => f.id === 'fjz')?.passed).toBe(false);
    expect(friEvening.find((f) => f.id === 'monkey')?.passed).toBe(false);
    const satEvening = getFerryStatuses(1440 + 18 * 60 + 10, new Set(classic.days.flat()), dayMap);
    expect(satEvening.find((f) => f.id === 'fjz')?.passed).toBe(true);
    expect(satEvening.find((f) => f.id === 'monkey')?.passed).toBe(false);
  });

  it('separates past visit days, scheduled visits and the time left to the next action', () => {
    const chain = planner.buildBaseChain('main', DEFAULT_SETTINGS);
    const at = (d: number, hh: number, mm: number) => getTripFerries(d * 1440 + hh * 60 + mm, chain);
    const sunday = at(2, 9, 20);
    expect(sunday.map(f => [f.id, f.phase])).toEqual([
      ['fjz', 'previous'], ['rafts', 'previous'], ['monkey', 'visiting'],
    ]);
    expect(sunday[2]).toMatchObject({ scheduledDay: 2, start: 3405, end: 3570, leftMin: 450 });
    expect(at(2, 8, 40)[2]).toMatchObject({ phase: 'upcoming', actionIn: 5 });
    expect(at(2, 11, 30)[2].phase).toBe('finished');
    expect(at(0, 19, 0).every(f => f.phase === 'future')).toBe(true);
    expect(at(1, 13, 10)[0]).toMatchObject({ actionIn: 5, leftMin: 290, phase: 'upcoming' });
    expect(at(1, 13, 15)[0].phase).toBe('due');
    expect(at(1, 13, 16)[0].phase).toBe('finished');
    expect(at(1, 16, 59)[1]).toMatchObject({ phase: 'upcoming', actionIn: 1, end: 2590 });
    expect(at(1, 17, 0)[1]).toMatchObject({ phase: 'due', passed: false, actionIn: 0 });
    expect(at(1, 17, 1)[1]).toMatchObject({ phase: 'elapsed', passed: true });
    expect(at(1, 19, 11)[1].phase).toBe('finished');
    expect(getTripFerries(1530, planner.buildBaseChain('alt', DEFAULT_SETTINGS)).map(f => f.id)).toEqual(['fjz', 'monkey']);
  });

  it('uses rescheduled visit starts rather than the default day, gate or early arrival', () => {
    const monkey = planner.buildBaseChain('main', DEFAULT_SETTINGS).find(i => i.type === 'stop' && i.x.id === 'S11');
    if (!monkey || monkey.type !== 'stop') throw Error('Missing S11');
    const moved = { ...monkey, a: 1440 + 460, b: 1440 + 660, x: { ...monkey.x, visitStart: 1440 + 480 } };
    expect(getTripFerries(1440 + 470, [moved])[0]).toMatchObject({ phase: 'upcoming', scheduledDay: 1, actionIn: 10 });
    expect(getTripFerries(1440 + 480, [moved])[0].phase).toBe('visiting');
    expect(getTripFerries(2880, [moved])[0].phase).toBe('previous');
    expect(getTripFerries(1440, [])).toHaveLength(0);
  });

  it('routes every road/bus/ebike leg across all presets along OSM roads without cutting across lagoons', () => {
    const presets: Array<['classic' | 'lighthouse' | 'windy', 'main' | 'alt']> = [
      ['classic', 'main'],
      ['classic', 'alt'],
      ['lighthouse', 'main'],
      ['windy', 'main'],
    ];
    for (const [preset, branch] of presets) {
      for (const transport of ['taxi', 'car', 'bus', 'ebike'] as const) {
        const p = planner.presetPlan(preset, { ...DEFAULT_SETTINGS, transport }, branch);
        expect(p.ok).toBe(true);
        if (!p.ok) continue;
        for (const it of p.out) {
          if (it.type !== 'leg') continue;
          const l = it.x;
          if (l.mode === 'ferry' || l.mode === 'cable' || l.mode === 'walk') continue;
          // Every vehicular leg must be routed along OSM roads (never a 2-point straight-line lagoon shortcut)
          expect(l.routed).not.toBe(false);
          expect(l.coords.length).toBeGreaterThanOrEqual(3);
          for (let i = 1; i < l.coords.length; i++) {
            const segKm = Math.hypot(
              (l.coords[i][0] - l.coords[i - 1][0]) * 105,
              (l.coords[i][1] - l.coords[i - 1][1]) * 111
            );
            // No long (>2 km) segment may cut straight across lagoon/sea water
            if (segKm > 2.0) {
              expect(waterIndex.segmentCrossesWater(l.coords[i - 1], l.coords[i])).toBe(false);
            }
          }
        }
      }
    }
    // Specifically verify Classic + Bus routes S14 -> S02 around Li'an Lagoon (not a 5.3 km straight line across water)
    const busClassic = planner.presetPlan('classic', { ...DEFAULT_SETTINGS, transport: 'bus' }, 'main');
    expect(busClassic.ok).toBe(true);
    if (busClassic.ok) {
      const s14ToS02 = busClassic.out.find((c) => c.type === 'leg' && c.x.from === 'S14' && c.x.to === 'S02');
      expect(s14ToS02?.type).toBe('leg');
      if (s14ToS02?.type === 'leg') {
        expect(s14ToS02.x.routed).toBe(true);
        expect(s14ToS02.x.coords.length).toBeGreaterThan(20);
      }
    }
  });

  it('recalculates full arrival timeline when overriding a single leg to bus (14:00 -> 14:50)', () => {
    const p = planner.presetPlan(
      'classic',
      { ...DEFAULT_SETTINGS, legTransports: { 'S00->S14': 'bus' } },
      'main'
    );
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    assertPlanInvariants(p, { ...DEFAULT_SETTINGS, legTransports: { 'S00->S14': 'bus' } });
    const firstLeg = p.out.find((c) => c.type === 'leg' && c.x.from === 'S00' && c.x.to === 'S14');
    const s14 = p.out.find((c) => c.type === 'stop' && c.x.id === 'S14');
    expect(firstLeg?.type).toBe('leg');
    expect(s14?.type).toBe('stop');
    if (firstLeg?.type === 'leg' && s14?.type === 'stop') {
      expect(firstLeg.x.mode).toBe('bus');
      expect(firstLeg.x.planned_min).toBe(50);
      expect(firstLeg.x.depart).toBe(840);
      expect(firstLeg.x.arrive).toBe(890);
      expect(s14.x.arrive).toBe(890); // 14:50, NOT stale 14:20 (860)!
    }
  });

  it('compresses complex Lighthouse custom route + all per-leg overrides under QR limit and round-trips exact budget', () => {
    // Repro P0 #2: Lighthouse preset -> delete first stop (S14) -> override every road leg transport
    const customDays: [string[], string[], string[]] = [
      LIGHTHOUSE_DAY_STOPS[0].filter((id) => id !== 'S14'),
      LIGHTHOUSE_DAY_STOPS[1].slice(),
      LIGHTHOUSE_DAY_STOPS[2].slice(),
    ];
    const basePlan = planner.planRoute(customDays, DEFAULT_SETTINGS, 'zh');
    expect(basePlan.ok).toBe(true);
    if (!basePlan.ok) return;

    const modes = ['bus', 'car', 'ebike'] as const;
    const legTransports: Record<string, (typeof modes)[number]> = {};
    const activeLegKeys = new Set<string>();
    let idx = 0;
    for (const item of basePlan.out) {
      if (item.type !== 'leg') continue;
      const key = `${item.x.from}->${item.x.to}`;
      activeLegKeys.add(key);
      if (item.x.mode !== 'ferry' && item.x.mode !== 'cable' && item.x.mode !== 'walk') {
        const candMode = modes[idx++ % modes.length];
        const trialSettings: TripSettings = { ...DEFAULT_SETTINGS, legTransports: { ...legTransports, [key]: candMode } };
        if (planner.planRoute(customDays, trialSettings, 'zh').ok) {
          legTransports[key] = candMode;
        }
      }
    }
    expect(Object.keys(legTransports).length).toBeGreaterThanOrEqual(8);

    const fullSettings: TripSettings = { ...DEFAULT_SETTINGS, legTransports };
    const origPlan = planner.planRoute(customDays, fullSettings, 'zh');
    expect(origPlan.ok).toBe(true);
    if (!origPlan.ok) return;
    const origBudget = computeBudget(origPlan.out);

    const hash = serializeUrlHash({
      lang: 'bi',
      basemap: 'chart',
      preset: 'custom',
      branch: origPlan.branch,
      days: customDays,
      depDate: DEFAULT_SETTINGS.depDate,
      depTime: DEFAULT_SETTINGS.depTime,
      defaultDepDate: DEFAULT_SETTINGS.depDate,
      defaultDepTime: DEFAULT_SETTINGS.depTime,
      transport: DEFAULT_SETTINGS.transport,
      legTransports,
      activeLegKeys,
      planner,
      party: DEFAULT_SETTINGS.party,
      tier: 'lean',
      tab: 'log',
      sheet: null,
    });
    const shareUrl = buildCanonicalShareUrl(hash, 'http://127.0.0.1:4173/');
    // Compact URL must stay well below QR v16 586-byte ceiling (previously bloated to 676 B!)
    expect(shareUrl.length).toBeLessThan(350);
    expect(getQrCapacityInfo(shareUrl).ok).toBe(true);
    expect(() => encodeQrMatrix(shareUrl)).not.toThrow();

    // Round-trip parse & verify exact budget and all per-leg overrides match
    const parsed = parseUrlState('', new URL(shareUrl).hash, planner);
    expect(parsed.preset).toBe('custom');
    expect(parsed.customDays).toEqual(customDays);
    expect(parsed.legTransports).toEqual(legTransports);

    const restoredPlan = planner.planRoute(parsed.customDays!, { ...DEFAULT_SETTINGS, legTransports: parsed.legTransports }, 'zh');
    expect(restoredPlan.ok).toBe(true);
    if (!restoredPlan.ok) return;
    const restoredBudget = computeBudget(restoredPlan.out);
    expect(restoredBudget.lean.total).toBe(origBudget.lean.total);
    expect(restoredBudget.comfort.total).toBe(origBudget.comfort.total);

    // Backwards compatibility: legacy >320-char lt param must NOT be silently dropped
    const legacyLt = Object.entries(legTransports)
      .map(([k, v]) => `${k}:${v}`)
      .join(',');
    expect(legacyLt.length).toBeGreaterThan(200);
    const parsedLegacy = parseUrlState('', `#lt=${encodeURIComponent(legacyLt)}`, planner);
    expect(parsedLegacy.legTransports).toEqual(legTransports);

    // Oversized URL must throw QrCapacityError instead of silently truncating
    const tooLong = `${shareUrl}&pad=${'x'.repeat(QR_MAX_BYTES)}`;
    expect(getQrCapacityInfo(tooLong).ok).toBe(false);
    expect(() => encodeQrMatrix(tooLong)).toThrow(QrCapacityError);
  });

  it('preserves manually added Xincun Night Market (S08b) when clicking Keep Current Plan & toggling sea branch', () => {
    // Repro P0 #3: Classic route + manually add S08b on Day 2 -> ¥833–1,787
    const classicDays = getDayLists(planner.buildBaseChain('main', DEFAULT_SETTINGS));
    const inserted = planner.insertStop(classicDays, 'S08b', DEFAULT_SETTINGS, { day: 1, lang: 'zh' });
    expect(inserted.ok).toBe(true);
    if (!inserted.ok) return;
    const withNightMarketBudget = computeBudget(inserted.out);
    expect(withNightMarketBudget.lean.total).toBe(833);
    expect(withNightMarketBudget.comfort.total).toBe(1787);

    // Clicking "Keep Current Plan" (main) with empty autoAddedIds MUST preserve manual S08b!
    const keepMain = resolveSeaBranchPlan('main', inserted.days, 'custom', DEFAULT_SETTINGS, 'zh', new Set());
    expect(keepMain).not.toBeNull();
    expect(keepMain!.days[1]).toContain('S08');
    expect(keepMain!.days[1]).toContain('S08b');
    expect(computeBudget(keepMain!.out).lean.total).toBe(833);
    expect(computeBudget(keepMain!.out).comfort.total).toBe(1787);

    // Switching to "Ashore Tonight" auto-adds ONLY S08a (not S08b, which was already user-added)
    const toShore = resolveSeaBranchPlan('tonight_shore', inserted.days, 'custom', DEFAULT_SETTINGS, 'zh', new Set());
    expect(toShore).not.toBeNull();
    expect(toShore!.days[1]).toContain('S08a');
    expect(toShore!.days[1]).toContain('S08b');
    expect(toShore!.days[1]).not.toContain('S08');
    expect(toShore!.nextAutoAdded.has('S08a')).toBe(true);
    expect(toShore!.nextAutoAdded.has('S08b')).toBe(false);

    // Switching back to "Keep Current Plan" removes ONLY auto-added S08a, restores S08, and STILL keeps manual S08b!
    const backToMain = resolveSeaBranchPlan('main', toShore!.days, 'custom', DEFAULT_SETTINGS, 'zh', toShore!.nextAutoAdded);
    expect(backToMain).not.toBeNull();
    expect(backToMain!.days[1]).toContain('S08');
    expect(backToMain!.days[1]).toContain('S08b');
    expect(backToMain!.days[1]).not.toContain('S08a');
    expect(computeBudget(backToMain!.out).lean.total).toBe(833);
    expect(computeBudget(backToMain!.out).comfort.total).toBe(1787);

    // Share URL round-trip for custom Tonight Ashore MUST serialize b=alt & sa=S08a so fresh tabs can switch back to rafts!
    const shoreHash = serializeUrlHash({
      lang: 'bi',
      basemap: 'chart',
      preset: 'custom',
      branch: toShore!.nextBranch,
      days: toShore!.days,
      seaAutoAdded: toShore!.nextAutoAdded,
      depDate: DEFAULT_SETTINGS.depDate,
      depTime: DEFAULT_SETTINGS.depTime,
      defaultDepDate: DEFAULT_SETTINGS.depDate,
      defaultDepTime: DEFAULT_SETTINGS.depTime,
      transport: DEFAULT_SETTINGS.transport,
      planner,
      party: DEFAULT_SETTINGS.party,
      tier: 'lean',
      tab: 'log',
      sheet: null,
    });
    expect(shoreHash).toContain('b=alt');
    expect(shoreHash).toContain('sa=S08a');
    expect(shoreHash).toContain(`v=${SHARE_SCHEMA_VERSION}`);
    const parsedShore = parseUrlState('', shoreHash, planner);
    expect(parsedShore.branch).toBe('alt');
    expect(parsedShore.seaAutoAdded).toEqual(['S08a']);
    const restoredMain = resolveSeaBranchPlan(
      'main',
      parsedShore.customDays!,
      'custom',
      DEFAULT_SETTINGS,
      'zh',
      new Set(parsedShore.seaAutoAdded)
    );
    expect(restoredMain).not.toBeNull();
    expect(restoredMain!.days[1]).toContain('S08');
    expect(restoredMain!.days[1]).toContain('S08b');
    expect(computeBudget(restoredMain!.out).lean.total).toBe(833);
    expect(computeBudget(restoredMain!.out).comfort.total).toBe(1787);
  });

  it('widens the camera en route and returns to a close view for arrival', () => {
    const range = [0, 0.25, 0.5, 0.75, 1].map((p) => cruiseZoom(18, 'taxi', p));
    expect(range[0]).toEqual(range[4]);
    expect(range[0]).toBeGreaterThan(range[1]);
    expect(range[2]).toBeLessThan(range[3]);
    expect(cruiseZoom(1, 'ferry', 0.5)).toBeGreaterThan(range[2]);
  });

  it('keeps every journal visit selectable while grouping nearby piers into one caption', () => {
    const plan = planner.presetPlan('classic', DEFAULT_SETTINGS, 'main');
    if (!plan.ok) throw Error(plan.error);
    const chart = buildCoastChart(unpackedGeo, plan.out, 'bi');
    expect(chart.days.map(d => d.stops.length)).toEqual([4, 5, 3]);
    expect(chart.labels.find(l => l.title === '新村港')?.members.map(s => s.x.id)).toEqual(['S07', 'S08', 'S09', 'S10']);
    expect(chart.days[1].wet).toContain('M');
    expect(chart.days[2].wet).toContain('M');
    const branch = planner.presetPlan('classic', DEFAULT_SETTINGS, 'alt');
    if (!branch.ok) throw Error(branch.error);
    const shore = buildCoastChart(unpackedGeo, branch.out, 'zh');
    expect(shore.stops.some(s => s.x.id === 'S08')).toBe(false);
    expect(shore.stops.some(s => s.x.id === 'S08a')).toBe(true);
  });

  it('fits all routes and separates map captions in both languages', () => {
    for (const preset of ['classic', 'windy', 'lighthouse'] as const) {
      const plan = planner.presetPlan(preset, DEFAULT_SETTINGS);
      if (!plan.ok) throw Error(plan.error);
      for (const lang of ['en', 'zh'] as const) {
        const chart = buildCoastChart(unpackedGeo, plan.out, lang);
        if (preset === 'lighthouse') expect(chart.labels.some(l => l.anchor.x.id === 'P_qingshui-lighthouse')).toBe(true);
        expect(chart.days.flatMap(d => d.stops)).toEqual(chart.stops);
        for (const s of chart.stops) {
          expect(s.xPos).toBeGreaterThan(24);
          expect(s.xPos).toBeLessThan(496);
          expect(s.yPos).toBeGreaterThan(24);
          expect(s.yPos).toBeLessThan(496);
        }
        chart.labels.forEach((l, i) => {
          expect(l.members).toContain(l.anchor);
          expect(l.x - l.w / 2).toBeGreaterThan(0);
          expect(l.x + l.w / 2).toBeLessThan(520);
          for (const other of chart.labels.slice(0, i)) {
            expect(Math.abs(other.y - l.y) >= 36 || Math.abs(other.x - l.x) > (other.w + l.w) / 2).toBe(true);
          }
        });
      }
    }
  });

  it('keeps both manual shore stops when a v2 share omits the empty auto-added list', () => {
    const hash = '#preset=custom&route=S14.S01.S02.S03_S05.S06.S07.S08a.S08b.S09_S10.S11.S12&b=alt&v=2';
    const parsed = parseUrlState('', hash, planner);
    expect(parsed.seaAutoAdded).toEqual([]);
    const kept = resolveSeaBranchPlan('main', parsed.customDays!, 'custom', DEFAULT_SETTINGS, 'zh', new Set(parsed.seaAutoAdded));
    expect(kept?.days).toEqual(parsed.customDays);
    const budget = computeBudget(kept!.out);
    expect([budget.lean.total, budget.comfort.total]).toEqual([753, 1453]);
  });

  it('infers shore stops only for legacy links without an explicit list or a raft stop', () => {
    const hash = '#preset=custom&route=S14.S01.S02.S03_S05.S06.S07.S08a.S08b.S09_S10.S11.S12&b=alt';
    for (const version of ['', '&v=1']) {
      const parsed = parseUrlState('', hash + version, planner);
      expect(parsed.seaAutoAdded).toEqual(['S08a', 'S08b']);
      const main = resolveSeaBranchPlan('main', parsed.customDays!, 'custom', DEFAULT_SETTINGS, 'zh', new Set(parsed.seaAutoAdded));
      expect(main?.days[1]).toEqual(['S05', 'S06', 'S07', 'S08', 'S09']);
    }
    expect(parseUrlState('', hash + '&sa=S08a', planner).seaAutoAdded).toEqual(['S08a']);
    expect(parseUrlState('', hash.replace('S08a', 'S08'), planner).seaAutoAdded).toEqual([]);
  });

  it('resolves consecutive schedule conflicts progressively without looping (delete S06 + 20:00 dep)', () => {
    selectPresetAction('classic');
    const noFjz = stateEditableDays.value.map((d) => d.filter((id) => id !== 'S06')) as [string[], string[], string[]];
    expect(applyCustomDays(noFjz)).toBe(true);
    expect(updateSettings({ depTime: '20:00' })).toBe(false);
    expect(scheduleConflict.value).not.toBeNull();

    const seenStops = new Set<string>();
    let steps = 0;
    while (scheduleConflict.value && steps < 8) {
      const stopId = scheduleConflict.value.conflictStopId;
      expect(seenStops.has(stopId)).toBe(false); // NEVER loop back to an already-removed stop!
      seenStops.add(stopId);
      resolveScheduleConflict('remove');
      steps++;
    }
    expect(scheduleConflict.value).toBeNull();
    expect(steps).toBeGreaterThanOrEqual(2);
    expect(stateSettings.value.depTime).toBe('20:00');
    expect(stateEditableDays.value.flat()).not.toContain('S06');
    expect(stateBudget.value.lean.total).toBeGreaterThan(0);

    // Clean up module state for subsequent tests
    selectPresetAction('classic');
    updateSettings({ depTime: '14:00', depDate: DEFAULT_SETTINGS.depDate, transport: 'taxi', party: 2, legTransports: undefined });
  });

  it('keeps frozen POI short codes stable even when new alphabetically-earlier POIs are added', () => {
    // 1. All current POIs in pois.json must be frozen with unique codes
    const codes = new Set<string>();
    for (const p of pois) {
      const fullId = `P_${p.id}`;
      const code = FIXED_POI_CODES[fullId];
      expect(code, `Missing frozen code for ${fullId}`).toBeTruthy();
      expect(codes.has(code), `Duplicate frozen code ${code}`).toBe(false);
      codes.add(code);
    }
    expect(encodePointId('P_qingshui-lighthouse')).toBe('pw');
    expect(encodePointId('P_qingshui-bay')).toBe('pv');

    // 2. Simulate adding a future POI whose slug sorts BEFORE all existing POIs
    const futurePoi: Poi = {
      ...pois[0],
      id: '000-aaa-future-spot',
      name_zh: '未来新增景点',
      name_en: 'Future Coastal Spot',
    };
    const expandedPlanner = new RoutePlanner(route, [futurePoi, ...pois], router);
    expect(encodePointId('P_qingshui-lighthouse', expandedPlanner)).toBe('pw');
    expect(encodePointId('P_qingshui-bay', expandedPlanner)).toBe('pv');

    // Previously printed v2 QR URL must still decode to the EXACT SAME stops
    const printedHash = '#v=2&preset=custom&route=p13.S03_S05.pv.pw_S10.S12';
    const parsed = parseUrlState('', printedHash, expandedPlanner);
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.customDays).toEqual([
      ['P_xiangshui-bay', 'S03'],
      ['S05', 'P_qingshui-bay', 'P_qingshui-lighthouse'],
      ['S10', 'S12'],
    ]);

    // A route using the brand-new unmapped POI falls back to full ID without shifting any frozen codes
    const futureDays: [string[], string[], string[]] = [
      ['S14', 'P_000-aaa-future-spot', 'S03'],
      ['S05', 'P_qingshui-lighthouse', 'S08a', 'S08b'],
      ['S10', 'S12'],
    ];
    const futureHash = serializeUrlHash({
      lang: 'bi',
      basemap: 'chart',
      preset: 'custom',
      branch: 'alt',
      days: futureDays,
      depDate: DEFAULT_SETTINGS.depDate,
      depTime: DEFAULT_SETTINGS.depTime,
      defaultDepDate: DEFAULT_SETTINGS.depDate,
      defaultDepTime: DEFAULT_SETTINGS.depTime,
      transport: 'taxi',
      planner: expandedPlanner,
      party: 2,
      tier: 'lean',
      tab: 'log',
      sheet: null,
    });
    const parsedFuture = parseUrlState('', futureHash, expandedPlanner);
    expect(parsedFuture.schemaVersion).toBe(SHARE_SCHEMA_VERSION);
    expect(parsedFuture.seaAutoAdded).toEqual([]);
    expect(parsedFuture.customDays).toEqual(futureDays);
  });
});
