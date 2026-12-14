import type { ChainItem, Lang, Leg } from './types';
import { isNonZhLang } from '../i18n/multilingual';
import { computeBudget } from './budget';
import { legDistanceKm } from './planner';

export interface RouteDiffFerryChange {
  id: string;
  labelZh: string;
  labelEn: string;
  before: boolean;
  after: boolean;
}

export interface RouteDiff {
  id: number;
  titleZh: string;
  titleEn: string;
  removedStops: { id: string; zh: string; en: string }[];
  addedStops: { id: string; zh: string; en: string }[];
  beforeStopCount: number;
  afterStopCount: number;
  beforeBudget: [number, number];
  afterBudget: [number, number];
  deltaMin: number;
  deltaMax: number;
  beforeKm: number;
  afterKm: number;
  beforeWaterLegs: number;
  afterWaterLegs: number;
  ferryChanges: RouteDiffFerryChange[];
  removedLegs: Leg[];
}

const FERRY_CHECKLIST: readonly { stopId: string; labelZh: string; labelEn: string }[] = [
  { stopId: 'S06', labelZh: '分界洲岛往返船程', labelEn: 'Fenjiezhou round-trip ferry' },
  { stopId: 'S08', labelZh: '新村港疍家渔排渡船', labelEn: 'Tanka Rafts harbour ferry' },
  { stopId: 'S11', labelZh: '南湾猴岛跨海索道', labelEn: 'Monkey Island sea cableway' },
];

function extractStops(chain: readonly ChainItem[]) {
  return chain
    .filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop')
    .map((c) => c.x);
}

function extractLegs(chain: readonly ChainItem[]): Leg[] {
  return chain.filter((c): c is Extract<ChainItem, { type: 'leg' }> => c.type === 'leg').map((c) => c.x);
}

let diffSeq = 1;

export function computeRouteDiff(
  beforeChain: readonly ChainItem[],
  afterChain: readonly ChainItem[],
  opts?: { titleZh?: string; titleEn?: string; skipped?: ReadonlySet<string> }
): RouteDiff {
  const bStops = extractStops(beforeChain);
  const aStops = extractStops(afterChain);
  const bSet = new Set(bStops.map((s) => s.id));
  const aSet = new Set(aStops.map((s) => s.id));

  const removedStops = bStops
    .filter((s) => !aSet.has(s.id))
    .map((s) => ({ id: s.id, zh: s.card_title_zh, en: s.card_title_en }));
  const addedStops = aStops
    .filter((s) => !bSet.has(s.id))
    .map((s) => ({ id: s.id, zh: s.card_title_zh, en: s.card_title_en }));

  const bBud = computeBudget(beforeChain, opts?.skipped);
  const aBud = computeBudget(afterChain, opts?.skipped);
  const beforeBudget: [number, number] = [bBud.lean.total, bBud.comfort.total];
  const afterBudget: [number, number] = [aBud.lean.total, aBud.comfort.total];

  const bLegs = extractLegs(beforeChain);
  const aLegs = extractLegs(afterChain);
  const aPairSet = new Set(aLegs.map((l) => `${l.from}->${l.to}`));
  const removedLegs = bLegs.filter((l) => !aPairSet.has(`${l.from}->${l.to}`));

  const beforeKm = +bLegs.reduce((sum, l) => sum + legDistanceKm(l), 0).toFixed(1);
  const afterKm = +aLegs.reduce((sum, l) => sum + legDistanceKm(l), 0).toFixed(1);
  const beforeWaterLegs = bLegs.filter((l) => l.mode === 'ferry' || l.mode === 'cable').length;
  const afterWaterLegs = aLegs.filter((l) => l.mode === 'ferry' || l.mode === 'cable').length;

  const ferryChanges: RouteDiffFerryChange[] = FERRY_CHECKLIST.map((f) => ({
    id: f.stopId,
    labelZh: f.labelZh,
    labelEn: f.labelEn,
    before: bSet.has(f.stopId),
    after: aSet.has(f.stopId),
  })).filter((f) => f.before !== f.after);

  return {
    id: diffSeq++,
    titleZh: opts?.titleZh || '行程已重新规划',
    titleEn: opts?.titleEn || 'Itinerary Replanned',
    removedStops,
    addedStops,
    beforeStopCount: bStops.length,
    afterStopCount: aStops.length,
    beforeBudget,
    afterBudget,
    deltaMin: afterBudget[0] - beforeBudget[0],
    deltaMax: afterBudget[1] - beforeBudget[1],
    beforeKm,
    afterKm,
    beforeWaterLegs,
    afterWaterLegs,
    ferryChanges,
    removedLegs,
  };
}

export function formatBudgetDelta(diff: RouteDiff, lang: Lang): string {
  const dLo = diff.deltaMin;
  const dHi = diff.deltaMax;
  if (dLo === 0 && dHi === 0) {
    return isNonZhLang(lang) ? 'Per-person budget unchanged' : '人均预算基本保持不变';
  }
  if (dLo <= 0 && dHi <= 0) {
    const a = Math.abs(dLo);
    const b = Math.abs(dHi);
    const lo = Math.min(a, b);
    const hi = Math.max(a, b);
    const span = lo === hi ? `¥${lo}` : `¥${lo}–${hi}`;
    return isNonZhLang(lang) ? `Est. per-person budget drops by ${span}` : `预计人均预算下降 ${span}`;
  }
  if (dLo >= 0 && dHi >= 0) {
    const lo = Math.min(dLo, dHi);
    const hi = Math.max(dLo, dHi);
    const span = lo === hi ? `¥${lo}` : `¥${lo}–${hi}`;
    return isNonZhLang(lang) ? `Est. per-person budget increases by ${span}` : `预计人均预算增加 ${span}`;
  }
  const sLo = dLo >= 0 ? `+¥${dLo}` : `-¥${Math.abs(dLo)}`;
  const sHi = dHi >= 0 ? `+¥${dHi}` : `-¥${Math.abs(dHi)}`;
  return isNonZhLang(lang) ? `Est. budget shift: ${sLo} to ${sHi}` : `预计人均预算变化 ${sLo} / ${sHi}`;
}
