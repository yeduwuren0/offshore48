import type { ChainItem, RouteData, Stop, VerifyItem } from './types';

export interface OpenFieldEntry {
  kindZh: string;
  kindEn: string;
  labelZh: string;
  labelEn: string;
  id: string;
}

export interface ChainVerification {
  firm: number;
  open: number;
  total: number;
  lineZh: string;
  lineEn: string;
  openFields: OpenFieldEntry[];
  checklist: VerifyItem[];
}

const isFirm = (c?: string): boolean => c === 'verified' || c === 'likely';

/**
 * Semantic stop/night/mode matcher for base verify_checklist items (C01..C15).
 * Decouples dynamic route filtering from legacy `refs` numbering quirks in data/checklist.py.
 */
function baseChecklistApplies(
  id: string,
  stopIds: ReadonlySet<string>,
  nightIds: ReadonlySet<string>,
  hasTaxiLeg: boolean,
  fallbackRefs: readonly string[]
): boolean {
  switch (id) {
    case 'C01': // Fenjiezhou ticketing & ferry
    case 'C14': // Fenjiezhou island lunch
    case 'C15': // Niuling pier location
      return stopIds.has('S06') || stopIds.has('G1') || stopIds.has('G2');
    case 'C02': // Tanka rafts return boat confirmation
      return stopIds.has('S08');
    case 'C03': // County town lodging N1
      return nightIds.has('N1');
    case 'C04': // Xincun lodging N2
      return nightIds.has('N2');
    case 'C05': // Lingshui ICH hall
      return stopIds.has('S01');
    case 'C06': // Hainan Tanka Museum
      return stopIds.has('S07');
    case 'C07': // Li'an Lagoon paddleboard
      return stopIds.has('S02');
    case 'C08': // Hu Shiguang suanfen
      return stopIds.has('S05');
    case 'C09': // Nanwan Monkey Island tickets & cableway
      return stopIds.has('S11') || stopIds.has('G3') || stopIds.has('G4');
    case 'C10': // Xincun night market & dessert shop
      return stopIds.has('S09') || stopIds.has('S08b');
    case 'C11': // Xincun dawn fish market
      return stopIds.has('S10');
    case 'C12': // Ride-hail fare estimates
      return hasTaxiLeg;
    case 'C13': // Vibes diner
      return stopIds.has('S12');
    default:
      return fallbackRefs.some((r) => stopIds.has(r) || nightIds.has(r));
  }
}

function buildExtraPoiVerifyItem(stop: Stop): VerifyItem | null {
  if (!stop.id.startsWith('P_')) return null;
  const openHours = Boolean(stop.hours && !isFirm(stop.hours.confidence));
  const openCost = (stop.costs || []).some((c) => !isFirm(c.confidence));
  const openPoi = !isFirm(stop.poi_confidence);
  if (!openHours && !openCost && !openPoi) return null;

  const needs: string[] = [];
  const needsEn: string[] = [];
  if (openHours) {
    needs.push('开放时段');
    needsEn.push('opening hours');
  }
  if (openCost) {
    needs.push('消费/门票');
    needsEn.push('cost/ticket');
  }
  if (!needs.length) {
    needs.push('现场营业与点位');
    needsEn.push('on-site status & pin');
  }

  return {
    id: `D_${stop.id}`,
    impact: stop.themes?.includes('sight') || stop.themes?.includes('activity') ? 'medium' : 'low',
    refs: [stop.id],
    item_zh: `${stop.card_title_zh}：核实${needs.join('与')}`,
    item_en: `${stop.card_title_en}: confirm ${needsEn.join(' & ')}`,
    how_zh: stop.guide_zh || `出发前在高德地图或大众点评核对「${stop.name_zh}」最新营业状态与费用。`,
    how_en: stop.guide_en || `Check Amap/Dianping before heading to ${stop.name_en} for latest hours and prices.`,
    channel_zh: '高德地图 / 大众点评 / 现场确认',
    channel_en: 'Amap / Dianping / On-site check',
  };
}

/**
 * Dynamically computes the verification checklist, open fields list, and firm/total confidence
 * counts for the user's currently active itinerary chain.
 * Matches data/build_route.py's exact field-counting rules on the classic route (31/60, 29 open, 15 tasks).
 */
export function computeChainVerification(chain: readonly ChainItem[], route: RouteData): ChainVerification {
  let firm = 0;
  let open = 0;
  const openFields: OpenFieldEntry[] = [];

  const stopIds = new Set<string>();
  const nightIds = new Set<string>();
  const seenPlaceIds = new Set<string>();
  const seenNightIds = new Set<string>();
  const extraPoiStops: Stop[] = [];
  let hasTaxiLeg = false;

  const track = (conf: string | undefined, entry: OpenFieldEntry) => {
    if (isFirm(conf)) {
      firm++;
    } else {
      open++;
      openFields.push(entry);
    }
  };

  for (const it of chain) {
    if (it.type === 'stop' || it.type === 'gate') {
      const s = it.x;
      stopIds.add(s.id);
      if (s.kind === 'stop') {
        if (s.id.startsWith('P_')) extraPoiStops.push(s);
        if (s.hours) {
          track(s.hours.confidence, {
            kindZh: '营业',
            kindEn: 'Hours',
            labelZh: s.card_title_zh,
            labelEn: s.card_title_en,
            id: s.id,
          });
        }
        for (const c of s.costs || []) {
          track(c.confidence, {
            kindZh: '开销',
            kindEn: 'Cost',
            labelZh: `${s.card_title_zh}·${c.label_zh}`,
            labelEn: `${s.card_title_en} · ${c.label_en}`,
            id: s.id,
          });
        }
      }
      if (s.coord && !seenPlaceIds.has(s.id)) {
        seenPlaceIds.add(s.id);
        track(s.coord.confidence, {
          kindZh: '位置',
          kindEn: 'Pin',
          labelZh: s.card_title_zh || s.name_zh,
          labelEn: s.card_title_en || s.name_en,
          id: s.id,
        });
      }
    } else if (it.type === 'leg') {
      const l = it.x;
      if (l.mode === 'taxi') hasTaxiLeg = true;
      if (l.mode !== 'walk' && l.cost) {
        track(l.cost.confidence, {
          kindZh: '路费',
          kindEn: 'Fare',
          labelZh: `${l.from}→${l.to}`,
          labelEn: `${l.from}→${l.to}`,
          id: l.to,
        });
      }
    } else if (it.type === 'night') {
      const n = it.x;
      nightIds.add(n.id);
      if (!seenNightIds.has(n.id)) {
        seenNightIds.add(n.id);
        if (n.coord) {
          track(n.coord.confidence, {
            kindZh: '位置',
            kindEn: 'Pin',
            labelZh: n.name_zh,
            labelEn: n.name_en,
            id: n.id,
          });
        }
        if (n.cost) {
          track(n.cost.confidence, {
            kindZh: '住宿',
            kindEn: 'Lodging',
            labelZh: n.name_zh,
            labelEn: n.name_en,
            id: n.id,
          });
        }
      }
    }
  }

  const baseItems = route.verify_checklist.filter((item) =>
    baseChecklistApplies(item.id, stopIds, nightIds, hasTaxiLeg, item.refs || [])
  );

  const extraItems: VerifyItem[] = [];
  const seenExtra = new Set<string>();
  for (const s of extraPoiStops) {
    if (seenExtra.has(s.id)) continue;
    seenExtra.add(s.id);
    const v = buildExtraPoiVerifyItem(s);
    if (v) extraItems.push(v);
  }

  const total = firm + open;
  return {
    firm,
    open,
    total,
    lineZh: `${firm} 项有依据 · ${open} 项待核字段`,
    lineEn: `${firm} sourced fields · ${open} to verify`,
    openFields,
    checklist: [...baseItems, ...extraItems],
  };
}
