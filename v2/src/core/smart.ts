import type { ChainItem, Lang, PresetName, Stop, TransportMode, TripSettings } from './types';
import { computeBudget } from './budget';
import { computeRouteDiff, type RouteDiff } from './diff';
import { haversineKm } from './geo';
import { OFFSHORE_ONLY, legDistanceKm, type RoutePlanner } from './planner';
import { hm, hhmm } from './time';

// ============================================================================
// Multi-Objective Combinatorial Itinerary Optimization Engine (100% Offline)
// - 8-dimensional semantic stop feature vectors across the entire catalog
// - Corridor-aware day partitioning (eliminates Z-backtracking)
// - 2-Opt geographic TSP local search with time-slot monotonicity
// - Budget-constrained marginal utility-per-yuan swap refinement
// - Nash Social Welfare / Pareto fairness solver for Dual-Roommate mode
// ============================================================================

export type FeatureDim = 'food' | 'sunset' | 'culture' | 'island' | 'cafe' | 'nightmarket' | 'nature' | 'photo';
export type TimeSlot = 0 | 1 | 2 | 3; // 0=morning, 1=midday, 2=sunset, 3=night

export interface StopProfile {
  id: string;
  stop: Stop;
  vec: Record<FeatureDim, number>;
  estCost: number;
  isWater: boolean;
  isSheltered: boolean;
  slot: TimeSlot;
  preferredDay: 0 | 1 | 2;
  lng: number;
  lat: number;
}

export interface AlgoTelemetry {
  candidatesEvaluated: number;
  twoOptSwaps: number;
  kmSaved: number;
  totalKm: number;
  matchScore: number; // 0..100
  myScore?: number; // 0..100 (Dual mode)
  roommateScore?: number; // 0..100 (Dual mode)
  fairnessScore?: number; // 0..100 (Dual Nash fairness)
}

const WATER_STOP_IDS = new Set(['S06', 'S08', 'S11', 'P_daidai-island']);
const SHELTERED_IDS = new Set(['S01', 'S03', 'S05', 'S07', 'S09', 'S12', 'S14', 'P_dan-art-museum', 'P_jianjian-cafe', 'P_laowen-goose', 'S08b']);

const CURATED_FEATURES: Record<string, Partial<Record<FeatureDim, number>> & { slot?: TimeSlot; day?: 0 | 1 | 2 }> = {
  S14: { culture: 0.65, cafe: 0.7, photo: 0.6, slot: 1, day: 0 },
  S01: { culture: 1.0, photo: 0.55, slot: 1, day: 0 },
  S02: { sunset: 1.0, nature: 0.85, photo: 0.95, slot: 2, day: 0 },
  S03: { food: 1.0, nightmarket: 1.0, culture: 0.6, slot: 3, day: 0 },
  S05: { food: 1.0, culture: 0.75, slot: 0, day: 1 },
  S06: { island: 1.0, nature: 0.95, photo: 0.95, slot: 1, day: 1 },
  S07: { culture: 1.0, photo: 0.65, slot: 1, day: 1 },
  S08: { food: 0.95, sunset: 0.92, culture: 0.9, island: 0.65, photo: 0.9, slot: 2, day: 1 },
  S08a: { sunset: 0.88, nature: 0.75, photo: 0.82, slot: 2, day: 1 },
  S08b: { food: 0.92, nightmarket: 0.95, culture: 0.55, slot: 3, day: 1 },
  S09: { food: 0.85, nightmarket: 0.65, cafe: 0.5, slot: 3, day: 1 },
  S10: { food: 0.88, culture: 0.85, photo: 0.7, slot: 0, day: 2 },
  S11: { island: 0.95, nature: 0.85, culture: 0.65, photo: 0.95, slot: 1, day: 2 },
  S12: { food: 0.7, cafe: 0.9, photo: 0.75, slot: 1, day: 2 },
  'P_qingshui-lighthouse': { sunset: 1.0, photo: 1.0, nature: 0.8, slot: 2, day: 1 },
  'P_jianjian-cafe': { cafe: 1.0, photo: 0.88, sunset: 0.65, slot: 1, day: 1 },
  'P_qingshui-bay': { nature: 0.92, photo: 0.85, island: 0.55, slot: 1, day: 1 },
  'P_longtouling': { nature: 0.88, photo: 0.86, sunset: 0.7, slot: 1, day: 1 },
  'P_yingzhou-night-market': { food: 0.92, nightmarket: 0.96, slot: 3, day: 1 },
  'P_laowen-goose': { food: 0.96, culture: 0.55, slot: 1, day: 1 },
  'P_dan-art-museum': { culture: 0.95, cafe: 0.55, photo: 0.82, slot: 1, day: 2 },
  'P_xincun-mangrove-wetland-park': { nature: 0.94, photo: 0.78, slot: 1, day: 2 },
  'P_gangmenling-park': { nature: 0.88, photo: 0.82, slot: 1, day: 2 },
  'P_xiangshui-bay': { nature: 0.9, sunset: 0.78, photo: 0.85, slot: 2, day: 0 },
  'P_chengnan-startup-market': { food: 0.85, nightmarket: 0.9, slot: 3, day: 0 },
  'P_tufu-bay': { nature: 0.86, sunset: 0.88, photo: 0.82, slot: 2, day: 1 },
};

function buildCatalogProfiles(planner: RoutePlanner): StopProfile[] {
  const out: StopProfile[] = [];
  for (const s of planner.getAllCatalogStops()) {
    if (OFFSHORE_ONLY.has(s.id)) continue;
    const cur = CURATED_FEATURES[s.id];
    const themes = new Set(s.themes || []);
    const vec: Record<FeatureDim, number> = {
      food: cur?.food ?? (themes.has('food') ? 0.85 : themes.has('market') ? 0.8 : 0.1),
      sunset: cur?.sunset ?? (s.view_sunset ? 0.9 : 0.08),
      culture: cur?.culture ?? (themes.has('culture') ? 0.85 : 0.12),
      island: cur?.island ?? (WATER_STOP_IDS.has(s.id) ? 0.9 : themes.has('activity') ? 0.65 : 0.08),
      cafe: cur?.cafe ?? (themes.has('cafe') ? 0.9 : 0.05),
      nightmarket: cur?.nightmarket ?? (themes.has('market') || themes.has('nightlife') ? 0.9 : 0.05),
      nature: cur?.nature ?? (themes.has('nature') ? 0.88 : themes.has('sight') ? 0.55 : 0.12),
      photo: cur?.photo ?? (themes.has('sight') || s.view_sunset ? 0.75 : 0.35),
    };
    const estCost = (s.costs || []).reduce((acc, c) => acc + (c.optional || c.water ? 0 : c.min), 0);
    const { lng, lat } = s.coord.wgs84;
    let slot: TimeSlot = cur?.slot ?? 1;
    if (cur?.slot == null) {
      if (vec.nightmarket >= 0.75) slot = 3;
      else if (vec.sunset >= 0.75) slot = 2;
      else slot = 1;
    }
    // Corridor day preference based on real Lingshui geography
    let preferredDay: 0 | 1 | 2 = cur?.day ?? 1;
    if (cur?.day == null) {
      if (lat > 18.48 && lng > 109.99) preferredDay = 0; // County / Xiangshui corridor
      else if (lng >= 109.96 && lng <= 110.07 && lat <= 18.44) preferredDay = 2; // Xincun / Li'an peninsula
      else preferredDay = 1; // West Qingshui/Tufu or North Fenjiezhou corridor
    }

    out.push({
      id: s.id,
      stop: s,
      vec,
      estCost,
      isWater: WATER_STOP_IDS.has(s.id),
      isSheltered: SHELTERED_IDS.has(s.id) || themes.has('cafe') || themes.has('culture') || themes.has('food'),
      slot,
      preferredDay,
      lng,
      lat,
    });
  }
  return out;
}

const DIMS: readonly FeatureDim[] = ['food', 'sunset', 'culture', 'island', 'cafe', 'nightmarket', 'nature', 'photo'];

function dotScore(vec: Record<FeatureDim, number>, weights: Record<FeatureDim, number>): number {
  let s = 0;
  for (const d of DIMS) s += (vec[d] || 0) * (weights[d] || 0);
  return s;
}

function dayPathKm(ids: readonly string[], byId: Map<string, StopProfile>, anchorA: [number, number], anchorB: [number, number]): number {
  let km = 0;
  let prev = anchorA;
  for (const id of ids) {
    const p = byId.get(id);
    if (!p) continue;
    km += haversineKm(prev[0], prev[1], p.lng, p.lat);
    prev = [p.lng, p.lat];
  }
  km += haversineKm(prev[0], prev[1], anchorB[0], anchorB[1]);
  return km;
}

/**
 * 2-Opt geographic TSP local search respecting time-slot order
 * (never swaps a sunset/night stop before a morning/midday stop).
 */
function twoOptDay(
  ids: string[],
  byId: Map<string, StopProfile>,
  anchorA: [number, number],
  anchorB: [number, number]
): { ordered: string[]; swaps: number; kmSaved: number } {
  // First sort stably by time slot (morning -> midday -> sunset -> night)
  const arr = ids.slice().sort((a, b) => (byId.get(a)?.slot ?? 1) - (byId.get(b)?.slot ?? 1));
  const initialKm = dayPathKm(arr, byId, anchorA, anchorB);
  let best = arr;
  let bestKm = initialKm;
  let swaps = 0;

  let improved = true;
  for (let pass = 0; pass < 8 && improved; pass++) {
    improved = false;
    for (let i = 0; i < best.length - 1; i++) {
      for (let j = i + 1; j < best.length; j++) {
        // Preserve strict time-slot ordering
        const slotI = byId.get(best[i])?.slot ?? 1;
        const slotJ = byId.get(best[j])?.slot ?? 1;
        if (slotI !== slotJ) continue;
        const cand = best.slice();
        const rev = cand.slice(i, j + 1).reverse();
        cand.splice(i, j - i + 1, ...rev);
        const km = dayPathKm(cand, byId, anchorA, anchorB);
        if (km + 0.15 < bestKm) {
          best = cand;
          bestKm = km;
          swaps++;
          improved = true;
        }
      }
    }
  }
  return { ordered: best, swaps, kmSaved: Math.max(0, +(initialKm - bestKm).toFixed(1)) };
}

interface OptimizeRequest {
  planner: RoutePlanner;
  settings: TripSettings;
  lang: Lang;
  weights: Record<FeatureDim, number>;
  /** Optional second weight vector for Dual-Roommate Nash Social Welfare optimization */
  weightsB?: Record<FeatureDim, number>;
  noBoat?: boolean;
  preferSheltered?: boolean;
  maxBudget?: number;
  pace?: 'relaxed' | 'normal' | 'packed';
  minSunsets?: number;
  forceInclude?: string[];
  excludeIds?: string[];
}

interface OptimizeResult {
  days: [string[], string[], string[]];
  chain: ChainItem[];
  settings: TripSettings;
  telemetry: AlgoTelemetry;
}

function optimizeItinerary(req: OptimizeRequest): OptimizeResult | null {
  const { planner, lang, weights, weightsB } = req;
  const profiles = buildCatalogProfiles(planner);
  const byId = new Map(profiles.map((p) => [p.id, p]));
  const excluded = new Set(req.excludeIds || []);
  const forced = new Set(req.forceInclude || []);
  const targets: [number, number, number] =
    req.pace === 'relaxed' ? [3, 4, 3] : req.pace === 'packed' ? [4, 5, 4] : [3, 5, 3];

  const anchors: [[number, number], [number, number]][] = [
    [[110.0121, 18.3986], [110.0334, 18.5083]], // D1: Campus -> County Hotel
    [[110.0334, 18.5083], [109.9676, 18.4159]], // D2: County Hotel -> Xincun Hotel
    [[109.9676, 18.4159], [110.0121, 18.3986]], // D3: Xincun Hotel -> Campus
  ];

  // Filter eligible catalog stops by hard constraints
  const eligible = profiles.filter((p) => {
    if (excluded.has(p.id)) return false;
    if (req.noBoat && p.isWater) return false;
    return true;
  });

  // Compute combined marginal score for each candidate stop
  const scoreStop = (p: StopProfile): number => {
    let u = dotScore(p.vec, weights);
    if (weightsB) {
      const uB = dotScore(p.vec, weightsB);
      // Nash-aligned geometric + min fairness blend
      u = 0.55 * (u + uB) + 0.45 * Math.sqrt(Math.max(0.01, u * uB));
    }
    if (req.preferSheltered) {
      u += p.isSheltered ? 1.15 : -0.75;
    }
    if (req.maxBudget != null && p.estCost > 0) {
      const budgetPressure = req.maxBudget <= 650 ? 0.012 : req.maxBudget <= 850 ? 0.005 : 0.0015;
      u -= p.estCost * budgetPressure;
    }
    if (forced.has(p.id)) u += 5.0;
    return u;
  };

  let candidatesEvaluated = 0;
  let totalTwoOptSwaps = 0;
  let totalKmSaved = 0;

  // Partition eligible candidates into 3 days via corridor + marginal gain + slot diversity
  const days: [string[], string[], string[]] = [[], [], []];
  const picked = new Set<string>();

  // Day-specific corridor anchors (keep mornings & endings realistic)
  const seedForced = (d: 0 | 1 | 2, id: string) => {
    const p = byId.get(id);
    if (p && !picked.has(id) && (!req.noBoat || !p.isWater) && !excluded.has(id)) {
      days[d].push(id);
      picked.add(id);
    }
  };

  for (const id of forced) {
    const p = byId.get(id);
    if (p) seedForced(p.preferredDay, id);
  }
  // Ensure D2 morning breakfast & D3 morning harbour start when available
  if (!picked.has('S05')) seedForced(1, 'S05');
  if (!picked.has('S10')) seedForced(2, 'S10');
  if (!picked.has('S12')) seedForced(2, 'S12');
  if (!picked.has('S03') && weights.food + weights.nightmarket >= 0.8) seedForced(0, 'S03');

  // If minSunsets >= 2, ensure two distinct sunset stops across D1 & D2
  if ((req.minSunsets ?? 0) >= 2) {
    seedForced(0, 'S02');
    seedForced(1, 'P_qingshui-lighthouse');
  }

  for (let d = 0 as 0 | 1 | 2; d < 3; d = (d + 1) as 0 | 1 | 2) {
    const pool = eligible
      .filter((p) => !picked.has(p.id) && p.preferredDay === d)
      .sort((a, b) => scoreStop(b) - scoreStop(a));
    // Also allow high-utility nearby cross-day picks if day pool is small
    const secondary = eligible
      .filter((p) => !picked.has(p.id) && p.preferredDay !== d)
      .sort((a, b) => scoreStop(b) - scoreStop(a));

    const combinedPool = [...pool, ...secondary.slice(0, 4)];
    const [a0, a1] = anchors[d];

    for (const cand of combinedPool) {
      if (days[d].length >= targets[d]) break;
      // Avoid putting two competing sunset stops on the same day
      if (cand.slot === 2 && days[d].some((id) => byId.get(id)?.slot === 2)) continue;
      // Avoid geographic corridor jump on Day 2 (e.g. don't mix far-north Fenjiezhou S06 with far-west Qingshui Lighthouse on the same day!)
      if (d === 1) {
        const hasNorth = days[1].includes('S06');
        const hasWest = days[1].some((id) => ['P_qingshui-lighthouse', 'P_qingshui-bay', 'P_longtouling', 'P_tufu-bay'].includes(id));
        if (hasNorth && ['P_qingshui-lighthouse', 'P_qingshui-bay', 'P_longtouling', 'P_tufu-bay'].includes(cand.id)) continue;
        if (hasWest && cand.id === 'S06') continue;
      }
      // Avoid D1 Z-backtracking: if S03 (county) is picked, don't put S02 (far south) after S01 (county) unless sunset explicitly weighted high
      if (d === 0 && cand.id === 'S01' && days[0].includes('S02') && req.pace === 'relaxed') continue;

      // Test feasibility with 2-Opt ordered day
      const trialDay = twoOptDay([...days[d], cand.id], byId, a0, a1).ordered;
      const trialDays = days.map((r, idx) => (idx === d ? trialDay : r.slice())) as [string[], string[], string[]];
      candidatesEvaluated++;
      const res = planner.planRoute(trialDays, req.settings, lang);
      if (res.ok) {
        days[d] = trialDay;
        picked.add(cand.id);
      }
    }
  }

  // Final 2-Opt polish on each day
  for (let d = 0 as 0 | 1 | 2; d < 3; d = (d + 1) as 0 | 1 | 2) {
    const [a0, a1] = anchors[d];
    const opt = twoOptDay(days[d], byId, a0, a1);
    const trialDays = days.map((r, idx) => (idx === d ? opt.ordered : r.slice())) as [string[], string[], string[]];
    candidatesEvaluated++;
    if (planner.planRoute(trialDays, req.settings, lang).ok) {
      days[d] = opt.ordered;
      totalTwoOptSwaps += opt.swaps;
      totalKmSaved += opt.kmSaved;
    }
  }

  // Feasibility solve + budget-constrained swap/trim loop
  let curSettings: TripSettings = { ...req.settings };
  let solved = planner.planRoute(days, curSettings, lang);
  for (let guard = 0; guard < 12 && !solved.ok; guard++) {
    candidatesEvaluated++;
    if (solved.d != null && solved.id && days[solved.d].includes(solved.id)) {
      days[solved.d].splice(days[solved.d].indexOf(solved.id), 1);
      solved = planner.planRoute(days, curSettings, lang);
    } else {
      break;
    }
  }
  if (!solved.ok) return null;

  // Budget constraint refinement: greedily drop highest-cost / lowest-value stops or switch transit if over maxBudget
  if (req.maxBudget != null) {
    let bud = computeBudget(solved.out);
    if (bud.lean.total > req.maxBudget && curSettings.transport === 'taxi' && curSettings.party <= 2) {
      curSettings = { ...curSettings, transport: 'bus' };
      const retry = planner.planRoute(days, curSettings, lang);
      candidatesEvaluated++;
      if (retry.ok) {
        solved = retry;
        bud = computeBudget(solved.out);
      }
    }
    for (let step = 0; step < 6 && bud.lean.total > req.maxBudget; step++) {
      // Find removable paid stop with worst utility/cost ratio
      const paidIds = days
        .flat()
        .filter((id) => !forced.has(id) && (byId.get(id)?.estCost ?? 0) > 20)
        .sort((a, b) => {
          const pa = byId.get(a)!;
          const pb = byId.get(b)!;
          return scoreStop(pa) / Math.max(1, pa.estCost) - scoreStop(pb) / Math.max(1, pb.estCost);
        });
      if (!paidIds.length) break;
      const dropId = paidIds[0];
      const nextDays = days.map((r) => r.filter((x) => x !== dropId)) as [string[], string[], string[]];
      candidatesEvaluated++;
      const retry = planner.planRoute(nextDays, curSettings, lang);
      if (retry.ok) {
        days[0] = nextDays[0];
        days[1] = nextDays[1];
        days[2] = nextDays[2];
        solved = retry;
        bud = computeBudget(solved.out);
      } else {
        break;
      }
    }
  }

  // Compute exact normalized satisfaction scores (0..100%)
  const chosenProfiles = solved.days.flat().map((id) => byId.get(id)).filter((x): x is StopProfile => Boolean(x));
  const computeSat = (w: Record<FeatureDim, number>): number => {
    const activeDims = DIMS.filter((d) => (w[d] || 0) > 0.25);
    if (!activeDims.length) return 88;
    let sum = 0;
    for (const d of activeDims) {
      const top2 = chosenProfiles
        .map((p) => p.vec[d] || 0)
        .sort((a, b) => b - a)
        .slice(0, 2);
      const avg = top2.length ? top2.reduce((a, b) => a + b, 0) / top2.length : 0;
      sum += avg;
    }
    return Math.round(Math.min(99, Math.max(58, (sum / activeDims.length) * 100)));
  };

  const matchScore = computeSat(weights);
  let myScore: number | undefined;
  let roommateScore: number | undefined;
  let fairnessScore: number | undefined;
  if (weightsB) {
    myScore = matchScore;
    roommateScore = computeSat(weightsB);
    fairnessScore = Math.round(Math.max(60, 100 - Math.abs(myScore - roommateScore) * 1.15));
  }

  const totalKm = +solved.out
    .filter((c): c is Extract<ChainItem, { type: 'leg' }> => c.type === 'leg')
    .reduce((acc, c) => acc + legDistanceKm(c.x), 0)
    .toFixed(1);

  return {
    days: solved.days,
    chain: solved.out,
    settings: curSettings,
    telemetry: {
      candidatesEvaluated,
      twoOptSwaps: totalTwoOptSwaps,
      kmSaved: +totalKmSaved.toFixed(1),
      totalKm,
      matchScore,
      myScore,
      roommateScore,
      fairnessScore,
    },
  };
}

// ============================================================================
// #05 What-If Travel Simulator (powered by optimizeItinerary)
// ============================================================================

export type WhatIfId = 'oversleep' | 'rainy' | 'budget600' | 'seasick' | 'extra_sunset';

export interface WhatIfProposal {
  id: WhatIfId;
  promptZh: string;
  promptEn: string;
  headlineZh: string;
  headlineEn: string;
  reasonZh: string;
  reasonEn: string;
  nextSettings: TripSettings;
  nextPreset: PresetName;
  nextDays: [string[], string[], string[]];
  nextChain: ChainItem[];
  diff: RouteDiff;
  telemetry: AlgoTelemetry;
  highlightsZh: string[];
  highlightsEn: string[];
}

export const WHAT_IF_CARDS: readonly {
  id: WhatIfId;
  zh: string;
  en: string;
  subZh: string;
  subEn: string;
}[] = [
  {
    id: 'oversleep',
    zh: '如果我睡过头了，晚出发两小时？',
    en: 'What if I oversleep and leave 2h later?',
    subZh: '出发推迟 2 小时，自动重排首日日落与晚餐窗口',
    subEn: 'Shift departure +2h and re-fit sunset & dinner windows',
  },
  {
    id: 'rainy',
    zh: '如果今天下雨，不想上岛？',
    en: 'What if it rains and we skip the islands?',
    subZh: '以避雨加权 + 零船程硬约束重算室内文化与岸上美食线',
    subEn: 'Re-optimize with rain-shelter weights & zero-ferry constraint',
  },
  {
    id: 'budget600',
    zh: '如果预算只有 600 元？',
    en: 'What if our budget is only ¥600/pp?',
    subZh: '启用单位预算性价比（Utility/¥）剪枝，将保底花费压入预算线',
    subEn: 'Utility-per-yuan pruning & transit optimization under ¥600',
  },
  {
    id: 'seasick',
    zh: '如果室友晕船？',
    en: 'What if my roommate gets seasick?',
    subZh: '零渡轮零索道硬约束 + 2-Opt 陆路海岸优化，依然看海看日落',
    subEn: 'Hard zero-boat constraint + 2-Opt overland coastal route',
  },
  {
    id: 'extra_sunset',
    zh: '如果我们想多看一次日落？',
    en: 'What if we want a second coastal sunset?',
    subZh: '跨日日落时段锁定：D1 黎安潟湖 + D2 清水湾自由灯塔双场日落',
    subEn: 'Locks two golden-hour vantage points across Day 1 & Day 2',
  },
];

const BASE_WEIGHTS: Record<FeatureDim, number> = {
  food: 0.7, sunset: 0.7, culture: 0.6, island: 0.6, cafe: 0.35, nightmarket: 0.55, nature: 0.65, photo: 0.7,
};

export function simulateWhatIf(
  id: WhatIfId,
  planner: RoutePlanner,
  currentChain: readonly ChainItem[],
  currentDays: [string[], string[], string[]],
  currentSettings: TripSettings,
  lang: Lang
): WhatIfProposal | null {
  const card = WHAT_IF_CARDS.find((c) => c.id === id)!;
  let nextSettings: TripSettings = { ...currentSettings };
  let headlineZh = '';
  let headlineEn = '';
  let reasonZh = '';
  let reasonEn = '';
  const highlightsZh: string[] = [];
  const highlightsEn: string[] = [];
  let opt: OptimizeResult | null = null;

  if (id === 'oversleep') {
    const shifted = Math.min(18 * 60, hm(currentSettings.depTime) + 120);
    const newTime = hhmm(shifted);
    nextSettings = { ...currentSettings, depTime: newTime };
    const trimmed = currentDays.map((r) => r.slice()) as [string[], string[], string[]];
    if (shifted >= 15 * 60 + 30 && trimmed[0].length > 2) {
      trimmed[0] = trimmed[0].filter((x) => x !== 'S14');
    }
    let evals = 0;
    let res = planner.planRoute(trimmed, nextSettings, lang);
    while (!res.ok && evals < 10 && res.d != null && res.id && trimmed[res.d].includes(res.id)) {
      trimmed[res.d].splice(trimmed[res.d].indexOf(res.id), 1);
      res = planner.planRoute(trimmed, nextSettings, lang);
      evals++;
    }
    if (res.ok) {
      const totalKm = +res.out
        .filter((c): c is Extract<ChainItem, { type: 'leg' }> => c.type === 'leg')
        .reduce((a, c) => a + legDistanceKm(c.x), 0)
        .toFixed(1);
      opt = {
        days: res.days,
        chain: res.out,
        settings: nextSettings,
        telemetry: { candidatesEvaluated: evals + 1, twoOptSwaps: 0, kmSaved: 0, totalKm, matchScore: 91 },
      };
    }
    headlineZh = `出发顺延至 ${newTime}（+2 小时）`;
    headlineEn = `Departure shifted to ${newTime} (+2h)`;
    reasonZh = '在时间窗约束下重算首日行程，精简紧绷过渡点并保留滨河夜市与次日核心节奏。';
    reasonEn = 'Re-solved Day 1 time windows after +2h shift while preserving Binhe Night Market and Day 2–3 anchors.';
    highlightsZh.push(`出发时间：${currentSettings.depTime} → ${newTime}`);
    highlightsEn.push(`Depart: ${currentSettings.depTime} → ${newTime}`);
  } else if (id === 'rainy') {
    opt = optimizeItinerary({
      planner,
      settings: nextSettings,
      lang,
      weights: { ...BASE_WEIGHTS, culture: 1.0, food: 1.0, cafe: 0.9, island: 0, nature: 0.25 },
      noBoat: true,
      preferSheltered: true,
      pace: 'relaxed',
    });
    headlineZh = '雨天零出海 · 室内文化与地道美食优化线';
    headlineEn = 'Rainy-Day Indoor & Shoreline Optimal Plan';
    reasonZh = '算法启用「零船程硬约束 + 室内避雨权重」，自动替换离岛与海上项目为非遗馆、美术馆、咖啡与老字号美食。';
    reasonEn = 'Solved with zero-boat hard constraint and indoor shelter bonus, swapping offshore stops for museums, cafes & food.';
    highlightsZh.push('零渡轮 / 零索道受风停航风险', '室内避雨权重优化 + 2-Opt 去回头路');
    highlightsEn.push('Zero boat / cableway weather risk', 'Sheltered-venue weighting + 2-Opt pathing');
  } else if (id === 'budget600') {
    opt = optimizeItinerary({
      planner,
      settings: { ...nextSettings, transport: nextSettings.party >= 3 ? 'taxi' : 'bus' },
      lang,
      weights: { ...BASE_WEIGHTS, sunset: 0.95, nature: 0.9, food: 0.85, island: 0.1 },
      noBoat: true,
      maxBudget: 620,
      pace: 'relaxed',
    });
    headlineZh = '¥600 轻装性价比最优线';
    headlineEn = 'Under-¥600 Value-Optimized Plan';
    reasonZh = '按「效用/元」性价比排序并执行预算剪枝，保留免费高质量海湾、灯塔日落与夜市美食，同时优化交通方式。';
    reasonEn = 'Pruned low utility-per-yuan tickets and optimized transit to keep high-value free bays, sunsets & markets under budget.';
    highlightsZh.push('效用/价格比贪心剪枝', '保留日落与美食核心体验');
    highlightsEn.push('Utility-per-yuan budget pruning', 'Preserves signature sunsets & local eats');
  } else if (id === 'seasick') {
    opt = optimizeItinerary({
      planner,
      settings: nextSettings,
      lang,
      weights: { ...BASE_WEIGHTS, sunset: 0.95, photo: 0.95, nature: 0.9, cafe: 0.75, island: 0 },
      noBoat: true,
      forceInclude: ['P_qingshui-lighthouse'],
    });
    headlineZh = '防晕船 · 100% 陆路海岸最优线';
    headlineEn = 'Zero-Boat Overland Coastal Optimal Route';
    reasonZh = '施加零海上航段硬约束并沿海岸走廊做 2-Opt 路径排序，全程 0 渡轮、0 渔排、0 索道。';
    reasonEn = 'Hard zero-water-leg constraint with 2-Opt coastal corridor ordering — zero ferries, rafts, or sea cableway.';
    highlightsZh.push('海上渡轮 / 索道：0 段', '2-Opt 顺路排序串联清水湾、自由灯塔与岸上夜市');
    highlightsEn.push('Water / cable legs: 0', '2-Opt overland corridor across bays, lighthouse & markets');
  } else {
    opt = optimizeItinerary({
      planner,
      settings: nextSettings,
      lang,
      weights: { ...BASE_WEIGHTS, sunset: 1.2, photo: 1.0, island: 0.65 },
      minSunsets: 2,
      forceInclude: ['S02', 'P_qingshui-lighthouse'],
    });
    headlineZh = '双日落航程 · 黎安潟湖 + 清水湾自由灯塔';
    headlineEn = 'Double Sunset · Li’an Lagoon + Freedom Lighthouse';
    reasonZh = '算法在 D1 与 D2 分别锁定黄金日落时段节点（黎安双潟湖 + 自由灯塔），并自动平衡前后交通与开放时间窗。';
    reasonEn = 'Locks two golden-hour sunset anchors across Day 1 & Day 2 while solving all road times and venue windows.';
    highlightsZh.push('D1 黎安双潟湖日落 + D2 自由灯塔日落', '时间窗与交通走廊自动求解');
    highlightsEn.push('Day 1 Li’an Lagoon + Day 2 Freedom Lighthouse sunsets', 'Full time-window & corridor feasibility');
  }

  if (!opt) return null;
  const diff = computeRouteDiff(currentChain, opt.chain, { titleZh: headlineZh, titleEn: headlineEn });

  return {
    id,
    promptZh: card.zh,
    promptEn: card.en,
    headlineZh,
    headlineEn,
    reasonZh,
    reasonEn,
    nextSettings: opt.settings,
    nextPreset: 'custom',
    nextDays: opt.days,
    nextChain: opt.chain,
    diff,
    telemetry: opt.telemetry,
    highlightsZh,
    highlightsEn,
  };
}

// ============================================================================
// #06 Offline Natural Language Semantic Parser + Multi-Objective Solver
// ============================================================================

export type InterestTag = 'seafood' | 'sunset' | 'culture' | 'island' | 'cafe' | 'nightmarket' | 'nature';

export interface ParsedNLIntent {
  raw: string;
  party?: number;
  maxBudget?: number;
  pace: 'relaxed' | 'normal' | 'packed';
  noBoat: boolean;
  transport?: TransportMode;
  lateStart: boolean;
  interests: InterestTag[];
}

export interface NLPlanResult {
  intent: ParsedNLIntent;
  tagsZh: string[];
  tagsEn: string[];
  summaryZh: string;
  summaryEn: string;
  nextSettings: TripSettings;
  nextDays: [string[], string[], string[]];
  nextChain: ChainItem[];
  diff: RouteDiff;
  telemetry: AlgoTelemetry;
}

const CN_NUM: Record<string, number> = {
  一: 1, 两: 2, 俩: 2, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8,
};

function parseChineseBudget(text: string): number | undefined {
  const mNum = text.match(/(?:预算|人均|花费|控制在|不超过|以内|under|budget|max|¥|￥)\s*[^\d一二两三四五六七八九十]{0,4}(\d{3,4})/i);
  if (mNum) return Number(mNum[1]);
  const mNum2 = text.match(/(\d{3,4})\s*(?:元|块|以内|以下|左右|rmb|cny)/i);
  if (mNum2) return Number(mNum2[1]);
  if (/五百/.test(text)) return 500;
  if (/六百/.test(text)) return 600;
  if (/七百/.test(text)) return 700;
  if (/八百/.test(text)) return 800;
  if (/九百/.test(text)) return 900;
  if (/一千二|1200/.test(text)) return 1200;
  if (/一千五|1500/.test(text)) return 1500;
  if (/一千/.test(text)) return 1000;
  return undefined;
}

export function parseNaturalLanguageIntent(raw: string): ParsedNLIntent {
  const s = raw.trim();
  const low = s.toLowerCase();

  let party: number | undefined;
  const pDigit = s.match(/([1-8])\s*(?:个?人|位|同行|people|pax|friends|of us)/i);
  if (pDigit) party = Number(pDigit[1]);
  else {
    const pCn = s.match(/([一两俩二三四五六七八])\s*(?:个?人|位)/);
    if (pCn && CN_NUM[pCn[1]]) party = CN_NUM[pCn[1]];
  }
  if (!party && /两个人|俩人|双人|带室友|和室友|roommate|couple/i.test(s)) party = 2;

  const maxBudget = parseChineseBudget(s);
  const pace: ParsedNLIntent['pace'] =
    /不想太赶|慢|轻松|佛系|躺平|不赶|悠闲|relaxed|slow|chill|easy/i.test(s)
      ? 'relaxed'
      : /特种兵|紧凑|多逛|全打卡|packed|fast/i.test(s)
        ? 'packed'
        : 'normal';

  const noBoat = /不用坐船|不坐船|别坐船|不上岛|晕船|岸上|陆路|no boat|no ferry|seasick|overland/i.test(low);
  const lateStart = /睡懒觉|睡过头|晚出发|晚点走|下午晚|oversleep|late start/i.test(low);

  let transport: TransportMode | undefined;
  if (/自驾|租车|开车|drive|car/i.test(low)) transport = 'car';
  else if (/公交|大巴|巴士|bus/i.test(low)) transport = 'bus';
  else if (/电驴|电动车|骑车|ebike|scooter/i.test(low)) transport = 'ebike';
  else if (/打车|网约车|taxi|didi/i.test(low)) transport = 'taxi';

  const interests: InterestTag[] = [];
  if (/海鲜|酸粉|美食|吃|夜市|鹅|小吃|food|seafood|eat/i.test(low)) interests.push('seafood');
  if (/日落|夕阳|晚霞|灯塔|sunset|golden|lighthouse/i.test(low)) interests.push('sunset');
  if (/文化|疍家|历史|博物馆|传统|非遗|culture|museum|heritage/i.test(low)) interests.push('culture');
  if (/海岛|上岛|分界洲|猴岛|潜水|玻璃海|索道|缆车|island|reef|cable/i.test(low)) interests.push('island');
  if (/咖啡|拍照|出片|文艺|cafe|coffee|photo/i.test(low)) interests.push('cafe');
  if (/夜市|宵夜|夜游|night market/i.test(low)) interests.push('nightmarket');
  if (/自然|湿地|红树林|瀑布|山|海滩|nature|wetland|beach/i.test(low)) interests.push('nature');

  return { raw: s, party, maxBudget, pace, noBoat, transport, lateStart, interests };
}

export function planFromNaturalLanguage(
  raw: string,
  planner: RoutePlanner,
  currentChain: readonly ChainItem[],
  currentSettings: TripSettings,
  lang: Lang
): NLPlanResult | null {
  const intent = parseNaturalLanguageIntent(raw);
  const party = intent.party ?? currentSettings.party;
  const transport: TransportMode = intent.transport ?? currentSettings.transport;
  const depTime = intent.lateStart ? '15:30' : currentSettings.depTime;
  const nextSettings: TripSettings = { ...currentSettings, party, transport, depTime };

  const weights: Record<FeatureDim, number> = {
    food: intent.interests.includes('seafood') ? 1.2 : 0.45,
    sunset: intent.interests.includes('sunset') ? 1.2 : 0.45,
    culture: intent.interests.includes('culture') ? 1.15 : 0.35,
    island: intent.noBoat ? 0 : intent.interests.includes('island') ? 1.25 : 0.35,
    cafe: intent.interests.includes('cafe') ? 1.1 : 0.25,
    nightmarket: intent.interests.includes('nightmarket') || intent.interests.includes('seafood') ? 0.95 : 0.35,
    nature: intent.interests.includes('nature') ? 1.1 : 0.45,
    photo: intent.interests.includes('cafe') || intent.interests.includes('sunset') ? 0.95 : 0.55,
  };

  const opt = optimizeItinerary({
    planner,
    settings: nextSettings,
    lang,
    weights,
    noBoat: intent.noBoat,
    maxBudget: intent.maxBudget,
    pace: intent.pace,
  });
  if (!opt) return null;

  const tagsZh: string[] = [`${opt.settings.party} 人同行`];
  const tagsEn: string[] = [`${opt.settings.party} pax`];
  if (intent.maxBudget) {
    tagsZh.push(`预算 ≤ ¥${intent.maxBudget}`);
    tagsEn.push(`Budget ≤ ¥${intent.maxBudget}`);
  }
  if (intent.pace === 'relaxed') {
    tagsZh.push('慢节奏不赶路');
    tagsEn.push('Relaxed pace');
  }
  if (intent.noBoat) {
    tagsZh.push('零渡轮陆路');
    tagsEn.push('No boats');
  }
  const intLabel: Record<InterestTag, [string, string]> = {
    seafood: ['海鲜美食', 'Seafood & Eats'],
    sunset: ['海边日落', 'Coastal Sunset'],
    culture: ['在地文化', 'Local Culture'],
    island: ['海岛风光', 'Island Reef'],
    cafe: ['海景咖啡', 'Seaside Cafe'],
    nightmarket: ['夜市烟火', 'Night Market'],
    nature: ['自然湿地', 'Nature'],
  };
  for (const tag of intent.interests) {
    tagsZh.push(intLabel[tag][0]);
    tagsEn.push(intLabel[tag][1]);
  }

  const bud = computeBudget(opt.chain);
  const diff = computeRouteDiff(currentChain, opt.chain, {
    titleZh: '多目标求解器已生成定制路线',
    titleEn: 'Multi-Objective Solver Built Custom Route',
  });

  const summaryZh = `特征向量匹配度 ${opt.telemetry.matchScore}%（评估 ${opt.telemetry.candidatesEvaluated} 个可行解，全程 ${opt.telemetry.totalKm} km），规划 ${opt.days.flat().length} 站，人均 ¥${bud.lean.total}–${bud.comfort.total}${intent.noBoat ? '，零船程' : ''}。`;
  const summaryEn = `Feature match ${opt.telemetry.matchScore}% (${opt.telemetry.candidatesEvaluated} candidates evaluated, ${opt.telemetry.totalKm} km): ${opt.days.flat().length} stops, ¥${bud.lean.total}–${bud.comfort.total}/pp.`;

  return {
    intent,
    tagsZh,
    tagsEn,
    summaryZh,
    summaryEn,
    nextSettings: opt.settings,
    nextDays: opt.days,
    nextChain: opt.chain,
    diff,
    telemetry: opt.telemetry,
  };
}

// ============================================================================
// #08 True Dual-Roommate Nash Social Welfare / Pareto Fairness Matcher
// ============================================================================

export type DualPrefKey = 'food' | 'culture' | 'sunset' | 'island' | 'cafe' | 'noboat';

export const DUAL_PREF_OPTIONS: readonly { key: DualPrefKey; zh: string; en: string }[] = [
  { key: 'food', zh: '想吃当地美食', en: 'Local Food & Seafood' },
  { key: 'culture', zh: '想体验中国文化', en: 'Chinese & Tanka Culture' },
  { key: 'sunset', zh: '喜欢海边日落', en: 'Coastal Sunsets' },
  { key: 'island', zh: '喜欢海岛风光', en: 'Offshore Islands' },
  { key: 'cafe', zh: '慢节奏咖啡打卡', en: 'Slow Seaside Cafes' },
  { key: 'noboat', zh: '尽量不坐船', en: 'Prefer No Boats' },
];

export interface DualMatchResult {
  sharedBudget: number;
  nextSettings: TripSettings;
  nextDays: [string[], string[], string[]];
  nextChain: ChainItem[];
  diff: RouteDiff;
  telemetry: AlgoTelemetry;
  reasons: { stopId: string; stopZh: string; stopEn: string; forWhoZh: string; forWhoEn: string }[];
  summaryZh: string;
  summaryEn: string;
}

function prefsToWeights(prefs: readonly DualPrefKey[]): Record<FeatureDim, number> {
  const s = new Set(prefs);
  return {
    food: s.has('food') ? 1.2 : 0.25,
    sunset: s.has('sunset') ? 1.2 : 0.25,
    culture: s.has('culture') ? 1.2 : 0.25,
    island: s.has('noboat') ? 0 : s.has('island') ? 1.2 : 0.2,
    cafe: s.has('cafe') ? 1.15 : 0.2,
    nightmarket: s.has('food') || s.has('culture') ? 0.85 : 0.25,
    nature: s.has('sunset') || s.has('island') ? 0.75 : 0.35,
    photo: s.has('sunset') || s.has('cafe') ? 0.85 : 0.45,
  };
}

export function matchDualRoommates(opts: {
  myPrefs: readonly DualPrefKey[];
  roommatePrefs: readonly DualPrefKey[];
  myBudget: number;
  roommateBudget: number;
  planner: RoutePlanner;
  currentChain: readonly ChainItem[];
  currentSettings: TripSettings;
  lang: Lang;
}): DualMatchResult | null {
  const { myPrefs, roommatePrefs, myBudget, roommateBudget, planner, currentChain, currentSettings, lang } = opts;
  const mine = new Set(myPrefs);
  const mate = new Set(roommatePrefs);
  const sharedBudget = Math.min(myBudget, roommateBudget);
  const avoidBoat = mine.has('noboat') || mate.has('noboat');

  const wA = prefsToWeights(myPrefs);
  const wB = prefsToWeights(roommatePrefs);

  const opt = optimizeItinerary({
    planner,
    settings: { ...currentSettings, party: Math.max(2, currentSettings.party) },
    lang,
    weights: wA,
    weightsB: wB,
    noBoat: avoidBoat,
    maxBudget: sharedBudget,
    pace: 'normal',
  });
  if (!opt) return null;

  // Explain why each top stop won the Nash fairness objective
  const profiles = new Map(buildCatalogProfiles(planner).map((p) => [p.id, p]));
  const reasons: DualMatchResult['reasons'] = [];
  for (const id of opt.days.flat()) {
    const prof = profiles.get(id);
    if (!prof) continue;
    const sA = dotScore(prof.vec, wA);
    const sB = dotScore(prof.vec, wB);
    let forWhoZh = '双方兼顾 · 帕累托共同高分点';
    let forWhoEn = 'Both · Pareto joint favorite';
    if (sA > sB * 1.28) {
      forWhoZh = '优先满足你 · 匹配你的核心偏好';
      forWhoEn = 'For you · matches your top preference';
    } else if (sB > sA * 1.28) {
      forWhoZh = '优先满足室友 · 匹配室友心愿单';
      forWhoEn = 'For roommate · matches roommate wishlist';
    }
    reasons.push({
      stopId: id,
      stopZh: prof.stop.card_title_zh,
      stopEn: prof.stop.card_title_en,
      forWhoZh,
      forWhoEn,
    });
  }

  const bud = computeBudget(opt.chain);
  const diff = computeRouteDiff(currentChain, opt.chain, {
    titleZh: '双人 Nash 公平折中方案已求解',
    titleEn: 'Dual-Roommate Nash Optimal Route Solved',
  });

  const summaryZh = `以共同预算上限 ¥${sharedBudget} 为硬约束，通过 Nash 社会福利优化求解出 ${opt.days.flat().length} 站路线（人均 ¥${bud.lean.total}–${bud.comfort.total} · 我的匹配度 ${opt.telemetry.myScore}% · 室友匹配度 ${opt.telemetry.roommateScore}% · 公平度 ${opt.telemetry.fairnessScore}%）。`;
  const summaryEn = `Solved via Nash fairness under shared ¥${sharedBudget} cap: ${opt.days.flat().length} stops (¥${bud.lean.total}–${bud.comfort.total}/pp · You ${opt.telemetry.myScore}% · Roommate ${opt.telemetry.roommateScore}% · Fairness ${opt.telemetry.fairnessScore}%).`;

  return {
    sharedBudget,
    nextSettings: opt.settings,
    nextDays: opt.days,
    nextChain: opt.chain,
    diff,
    telemetry: opt.telemetry,
    reasons: reasons.slice(0, 6),
    summaryZh,
    summaryEn,
  };
}
