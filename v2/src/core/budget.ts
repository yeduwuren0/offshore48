import type { BudgetResult, ChainItem, Leg, Night, TransportMode } from './types';
import { clamp } from './time';
import { polylineKm } from './geo';

export const TRANSPORT_MODES: Record<TransportMode, { zh: string; en: string; shortZh: string; shortEn: string }> = {
  taxi: { zh: '网约车', en: 'Ride-hail', shortZh: '打车', shortEn: 'Cab' },
  car: { zh: '自驾租车', en: 'Rental car', shortZh: '自驾', shortEn: 'Car' },
  bus: { zh: '县城公交', en: 'Local bus', shortZh: '公交', shortEn: 'Bus' },
  ebike: { zh: '租电瓶车', en: 'E-bike', shortZh: '电驴', shortEn: 'E-bike' },
};

export function computeBudget(chain: readonly ChainItem[], skipped: ReadonlySet<string> = new Set()): BudgetResult {
  const lean = { total: 0, by_cat: { transport: 0, food: 0, tickets: 0, lodging: 0 } };
  const comfort = { total: 0, by_cat: { transport: 0, food: 0, tickets: 0, lodging: 0 } };
  for (const it of chain) {
    if (it.type === 'leg') {
      lean.by_cat.transport += it.x.cost.min;
      comfort.by_cat.transport += it.x.cost.max;
    } else if (it.type === 'night') {
      lean.by_cat.lodging += it.x.cost.min;
      comfort.by_cat.lodging += it.x.cost.max;
    } else if (it.type === 'stop' && it.x.kind === 'stop' && !skipped.has(it.x.id)) {
      for (const c of it.x.costs || []) {
        const cat = c.category || 'tickets';
        const lVal = c.optional || c.water ? 0 : c.min;
        lean.by_cat[cat] += lVal;
        comfort.by_cat[cat] += c.max;
      }
    }
  }
  for (const k of ['transport', 'food', 'tickets', 'lodging'] as const) {
    lean.total += lean.by_cat[k];
    comfort.total += comfort.by_cat[k];
  }
  return { lean, comfort };
}

export function scaleNightForParty(orig: Night, party: number): Night {
  const pax = clamp(Math.round(party || 2), 1, 8);
  const nScale = pax === 1 ? 2 : pax === 3 ? 4 / 3 : 1;
  return {
    ...orig,
    cost: {
      ...orig.cost,
      min: Math.round(orig.cost.min * nScale),
      max: Math.round(orig.cost.max * nScale),
    },
  };
}

export function applyLegTransport(orig: Leg, mode: TransportMode, party: number, fallbackKm?: number): Leg {
  if (orig.mode !== 'taxi') return { ...orig, cost: { ...orig.cost } };
  const pax = clamp(Math.round(party || 2), 1, 8);
  const scale = 2 / pax;
  const out: Leg = { ...orig, cost: { ...orig.cost }, _ebikeFallback: false };

  if (mode === 'taxi') {
    if (pax !== 2) {
      out.cost = {
        ...orig.cost,
        min: orig.cost.min ? Math.max(3, Math.round(orig.cost.min * scale)) : 0,
        max: orig.cost.max ? Math.max(4, Math.round(orig.cost.max * scale)) : 0,
        confidence: 'estimate',
        basis_user_zh: `${orig.cost.basis_user_zh || ''}（当前按 ${pax} 人均摊换算）`,
        basis_user_en: `${orig.cost.basis_user_en || ''} (adjusted for ${pax} ${pax === 1 ? 'rider' : 'riders'})`,
      };
    }
    return out;
  }

  if (mode === 'car') {
    out.mode = 'car';
    out.mode_zh = TRANSPORT_MODES.car.zh;
    out.mode_en = TRANSPORT_MODES.car.en;
    out.planned_min = Math.max(5, Math.round((orig.planned_min - 4) * 0.88));
    out.cost = {
      ...orig.cost,
      min: Math.max(6, Math.round(28 / pax)),
      max: Math.max(10, Math.round(42 / pax)),
      confidence: 'estimate',
      basis_user_zh: `自驾两日经济型租车+油费与景区停车（约 ¥280–420/车均摊至各车程，${pax}人AA）`,
      basis_user_en: `Economy 48h car rental + fuel + parking split by ${pax} (~¥28–42/leg total)`,
    };
    return out;
  }

  if (mode === 'bus') {
    out.mode = 'bus';
    out.mode_zh = TRANSPORT_MODES.bus.zh;
    out.mode_en = TRANSPORT_MODES.bus.en;
    out.planned_min = Math.round(orig.planned_min * 1.75 + 15);
    out.cost = {
      ...orig.cost,
      min: 2,
      max: 6,
      confidence: 'estimate',
      basis_user_zh: '陵水9路/88路及县乡公交票价约 ¥2–6/人（含候车接驳；9路末班17:00、88路末班19:10）',
      basis_user_en: 'Lingshui Bus 9 / 88 fare ¥2–6/pp incl. wait (Bus 9 ends 17:00, Bus 88 ends 19:10)',
    };
    return out;
  }

  // ebike
  const km = fallbackKm ?? polylineKm(orig.coords);
  if (km <= 16) {
    const bikes = Math.ceil(pax / 2);
    out.mode = 'ebike';
    out.mode_zh = TRANSPORT_MODES.ebike.zh;
    out.mode_en = TRANSPORT_MODES.ebike.en;
    out.planned_min = Math.round(orig.planned_min * 1.35);
    out.cost = {
      ...orig.cost,
      min: Math.max(4, Math.round((10 * bikes) / pax)),
      max: Math.max(7, Math.round((15 * bikes) / pax)),
      confidence: 'estimate',
      basis_user_zh: `黎安/新村租电动车日均约 ¥70–100/辆（需 ${bikes} 辆共 ${pax} 人均摊，本段约 ${km.toFixed(1)} km）`,
      basis_user_en: `Local e-bike rental ~¥70–100/day (${bikes} bike(s) split by ${pax}, ~${km.toFixed(1)} km leg)`,
    };
  } else {
    out.mode = 'taxi';
    out.mode_zh = '网约车（超续航段）';
    out.mode_en = 'Ride-hail (>16km)';
    out._ebikeFallback = true;
    out.cost = {
      ...orig.cost,
      min: orig.cost.min ? Math.max(3, Math.round(orig.cost.min * scale)) : 0,
      max: orig.cost.max ? Math.max(4, Math.round(orig.cost.max * scale)) : 0,
      confidence: 'estimate',
      basis_user_zh: `该段约 ${km.toFixed(0)} km 超过电动车安全往返续航，自动保留网约车（${pax}人AA）`,
      basis_user_en: `This ~${km.toFixed(0)} km leg exceeds e-bike range; safely kept as ride-hail (split by ${pax})`,
    };
  }
  return out;
}
