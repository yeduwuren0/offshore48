import type { BudgetResult, ChainItem, Lang, Stop, TripSettings } from './types';
import { isNonZhLang } from '../i18n/multilingual';
import { dayOf, hhmm } from './time';

export interface TideDay {
  type: string;
  typeEn: string;
  range: number;
  low: string;
  ok: true | 'marginal' | false;
  noteZh?: string;
  noteEn?: string;
}

export const TIDE_DEC_2026: Record<string, TideDay> = {
  '12-01': { type: '小潮', typeEn: 'Neap', range: 0.82, low: '13:00', ok: false },
  '12-02': { type: '小潮', typeEn: 'Neap', range: 0.82, low: '13:00', ok: false },
  '12-03': { type: '小潮', typeEn: 'Neap', range: 0.75, low: '12:30', ok: false },
  '12-04': { type: '小潮', typeEn: 'Neap', range: 0.7, low: '12:00', ok: false },
  '12-05': { type: '小潮最小', typeEn: 'Min Neap', range: 0.65, low: '12:00', ok: false },
  '12-06': { type: '转大潮', typeEn: 'Rising Tide', range: 1.1, low: '08:00', ok: 'marginal' },
  '12-07': { type: '大潮', typeEn: 'Spring Tide', range: 1.25, low: '07:30', ok: true },
  '12-08': { type: '大潮', typeEn: 'Spring Tide', range: 1.33, low: '07:00', ok: true },
  '12-09': { type: '大潮', typeEn: 'Spring Tide', range: 1.42, low: '07:00', ok: true, noteZh: '冬月初一·本旬最佳', noteEn: 'Best early-Dec tide window' },
  '12-10': { type: '大潮', typeEn: 'Spring Tide', range: 1.38, low: '08:00', ok: true },
  '12-11': { type: '大潮', typeEn: 'Spring Tide', range: 1.3, low: '09:00', ok: true },
  '12-12': { type: '中潮', typeEn: 'Moderate', range: 1.15, low: '10:00', ok: 'marginal' },
  '12-13': { type: '中潮', typeEn: 'Moderate', range: 1.07, low: '11:00', ok: false },
  '12-14': { type: '中潮', typeEn: 'Moderate', range: 1.05, low: '11:00', ok: false },
  '12-15': { type: '中潮', typeEn: 'Moderate', range: 1.07, low: '11:00', ok: false },
  '12-16': { type: '小潮', typeEn: 'Neap', range: 0.9, low: '12:00', ok: false },
  '12-17': { type: '小潮', typeEn: 'Neap', range: 0.85, low: '12:30', ok: false },
  '12-18': { type: '小潮', typeEn: 'Neap', range: 0.8, low: '13:00', ok: false, noteZh: '行程周五日', noteEn: 'Trip Day 1 (FRI)' },
  '12-19': { type: '转大潮', typeEn: 'Rising Tide', range: 1.05, low: '12:00', ok: 'marginal', noteZh: '行程周六日', noteEn: 'Trip Day 2 (SAT)' },
  '12-20': { type: '大潮', typeEn: 'Spring Tide', range: 1.25, low: '09:00', ok: true, noteZh: '行程周日·大潮转旺', noteEn: 'Trip Day 3 (SUN) · Spring starts' },
  '12-21': { type: '大潮', typeEn: 'Spring Tide', range: 1.35, low: '07:30', ok: true },
  '12-22': { type: '大潮', typeEn: 'Spring Tide', range: 1.45, low: '06:30', ok: true },
  '12-23': { type: '大潮最大', typeEn: 'Max Spring', range: 1.55, low: '06:00', ok: true, noteZh: '冬月十五·全月最大潮', noteEn: 'Month max spring tide' },
  '12-24': { type: '大潮', typeEn: 'Spring Tide', range: 1.5, low: '07:00', ok: true },
  '12-25': { type: '大潮', typeEn: 'Spring Tide', range: 1.4, low: '08:00', ok: true },
  '12-26': { type: '中潮', typeEn: 'Moderate', range: 1.2, low: '09:00', ok: 'marginal' },
  '12-27': { type: '中潮', typeEn: 'Moderate', range: 1.1, low: '10:00', ok: false },
  '12-28': { type: '小潮', typeEn: 'Neap', range: 0.9, low: '11:30', ok: false },
  '12-29': { type: '中潮', typeEn: 'Moderate', range: 1.16, low: '11:00', ok: false },
  '12-30': { type: '小潮', typeEn: 'Neap', range: 0.88, low: '12:00', ok: false },
  '12-31': { type: '小潮', typeEn: 'Neap', range: 0.84, low: '12:30', ok: false },
};

const SUN_DEC_2026: readonly [string, string, string][] = [
  ['12-01', '06:55', '18:02'],
  ['12-05', '06:58', '18:03'],
  ['12-09', '07:00', '18:03'],
  ['12-13', '07:02', '18:05'],
  ['12-17', '07:04', '18:06'],
  ['12-21', '07:06', '18:08'],
  ['12-25', '07:08', '18:10'],
  ['12-31', '07:11', '18:14'],
];

export function sunForDec(dk: string): { sunrise: string; sunset: string } {
  let hit = SUN_DEC_2026[0];
  for (const r of SUN_DEC_2026) {
    if (dk >= r[0]) hit = r;
  }
  return { sunrise: hit[1], sunset: hit[2] };
}

export interface FerryCutoff {
  id: 'monkey' | 'daidai' | 'fjz' | 'rafts';
  stopIds: readonly string[];
  shortZh: string;
  shortEn: string;
  nameZh: string;
  nameEn: string;
  cutMin: number;
  cutStr: string;
  leftMin: number;
  passed: boolean;
  inRoute: boolean;
  scheduledDay?: number;
}

const FERRY_BASE = [
  { id: 'monkey' as const, stopIds: ['S11', 'G3', 'G4'] as const, shortZh: '猴岛', shortEn: 'Monkey', nameZh: '南湾猴岛', nameEn: 'Monkey Island', cutMin: 16 * 60 + 50, cutStr: '16:50' },
  { id: 'daidai' as const, stopIds: ['P_daidai-island'] as const, shortZh: '呆呆', shortEn: 'Daidai', nameZh: '呆呆岛', nameEn: 'Daidai Island', cutMin: 17 * 60, cutStr: '17:00' },
  { id: 'rafts' as const, stopIds: ['S08'] as const, shortZh: '渔排', shortEn: 'Rafts', nameZh: '疍家渔排', nameEn: 'Tanka rafts', cutMin: 17 * 60, cutStr: '17:00' },
  { id: 'fjz' as const, stopIds: ['S06', 'G1', 'G2'] as const, shortZh: '分界洲', shortEn: 'FJZ', nameZh: '分界洲岛', nameEn: 'Fenjiezhou', cutMin: 18 * 60, cutStr: '18:00' },
];

export function getFerryStatuses(
  tMinutes: number,
  activeStopIds?: ReadonlySet<string>,
  stopDayMap?: ReadonlyMap<string, number>
): FerryCutoff[] {
  const rounded = Math.round(tMinutes);
  const tod = ((rounded % 1440) + 1440) % 1440;
  return FERRY_BASE.map((r) => {
    const inRoute = !activeStopIds || r.stopIds.some((id) => activeStopIds.has(id));
    let scheduledDay: number | undefined;
    if (stopDayMap && inRoute) {
      for (const id of r.stopIds) {
        const d = stopDayMap.get(id);
        if (d != null && (scheduledDay == null || d < scheduledDay)) scheduledDay = d;
      }
    }
    const leftMin = scheduledDay != null ? scheduledDay * 1440 + r.cutMin - rounded : r.cutMin - tod;
    const passed = inRoute && leftMin < 0;
    return {
      ...r,
      leftMin,
      passed,
      inRoute,
      scheduledDay,
    };
  });
}

export type TripFerry = FerryCutoff & {
  scheduledDay: number;
  start: number;
  end: number;
  actionIn: number;
  phase: 'previous' | 'future' | 'upcoming' | 'visiting' | 'due' | 'elapsed' | 'finished' | 'review';
};

/** Calendar times are relative to trip day 1, just like the map's clock.
 * A plan is not evidence of boarding, admission, or a confirmed reservation. */
export function getTripFerries(t: number, chain: readonly ChainItem[]): TripFerry[] {
  const stops = new Map<string, Extract<ChainItem, { type: 'stop' }>>();
  const days = new Map<string, number>();
  for (const item of chain) {
    if (item.type !== 'stop' || item.x.kind !== 'stop') continue;
    stops.set(item.x.id, item);
    days.set(item.x.id, dayOf(item.a));
  }
  const now = Math.round(t);
  const today = dayOf(now);
  const rows: TripFerry[] = [];
  for (const f of getFerryStatuses(now, new Set(stops.keys()), days)) {
    const stop = stops.get(f.stopIds[0]);
    if (!stop || f.scheduledDay == null) continue;
    const start = stop.x.visitStart ?? stop.a;
    const end = stop.b;
    const cutoff = f.scheduledDay * 1440 + f.cutMin;
    // Entry, planned departure and reconfirming a return boat are distinct events.
    const actionAt = f.id === 'monkey' ? start : f.id === 'rafts' ? cutoff : end;
    const conflict = f.id === 'monkey' ? start >= cutoff : f.id !== 'rafts' && end > cutoff;
    let phase: TripFerry['phase'];
    if (f.scheduledDay < today) phase = 'previous';
    else if (now > end || (now === end && f.id === 'monkey')) phase = 'finished';
    else if (conflict) phase = 'review';
    else if (f.scheduledDay > today) phase = 'future';
    else if (f.id === 'monkey' && now >= start) phase = 'visiting';
    else if (now === actionAt) phase = 'due';
    else if (now > actionAt) phase = 'elapsed';
    else phase = 'upcoming';
    rows.push({ ...f, scheduledDay: f.scheduledDay, start, end, phase, actionIn: actionAt - now });
  }
  return rows.sort((a, b) => a.scheduledDay - b.scheduledDay || a.start - b.start);
}

export function fmtCountdown(leftMin: number, lang: Lang): string {
  const en = isNonZhLang(lang);
  if (leftMin < 0) return en ? 'Past reference time' : '已过参考时点';
  if (leftMin === 0) return en ? 'Now' : '现在';
  const h = Math.floor(leftMin / 60);
  const m = leftMin % 60;
  return [h ? h + (en ? 'h' : '小时') : '', m ? m + (en ? 'm' : '分钟') : ''].filter(Boolean).join(en ? ' ' : '');
}

export const STUDENT_SAVINGS = {
  min: 90,
  max: 115,
  detailZh: '分界洲估算省 ¥56–81 · 猴岛成人参考 ¥154 / 官网学生价 ¥120（外籍学生证资格须窗口核验，保底预算默认不扣除）',
  detailEn: 'Est. Fenjiezhou ¥56–81 + Monkey Island ¥34 (¥154→¥120). Foreign student-ID eligibility is unverified; excluded from base budget.',
};

export const STAMP_CODES: Record<string, [string, string]> = {
  S01: ['LI AN CAMPUS', '黎安启航'],
  S02: ['LAGOON DUSK', '潟湖日落'],
  S03: ['BINHE NIGHT', '滨河夜潮'],
  S04: ['SOUR NOODLE', '陵水酸粉'],
  S05: ['HSR GATE', '东线高铁'],
  S06: ['LAT 18 N REEF', '北纬18°'],
  S07: ['NIULING CAPE', '牛岭海风'],
  S08: ['TANKA RAFTS', '疍家渔排'],
  S09: ['XINCUN DAWN', '新村渔港'],
  S10: ['MONKEY ISLE', '南湾猴岛'],
  S11: ['SEA CABLEWAY', '跨海索道'],
  S12: ['COCONUT ISLE', '椰子小岛'],
};

export function getStampInfo(stop: Stop): [string, string] {
  if (STAMP_CODES[stop.id]) return STAMP_CODES[stop.id];
  const en = (stop.card_title_en || stop.name_en || stop.id)
    .replace(/[^A-Za-z0-9 &]/g, '')
    .toUpperCase()
    .slice(0, 14) || 'PORT CHECK';
  const zhRaw = (stop.card_title_zh || stop.name_zh || stop.id).replace(/·.*/, '').trim();
  const zh = zhRaw.length > 4 ? zhRaw.slice(-4) : zhRaw;
  return [en, zh];
}

export interface StoryChapter {
  id: string;
  no: string;
  zh: string;
  en: string;
  stopId: string;
  subtitleZh: string;
  subtitleEn: string;
  zoom: number;
}

export const STORY_CHAPTERS: readonly StoryChapter[] = [
  { id: 'ch1', no: 'Ⅰ', zh: '黎安潟湖', en: 'Lagoon', stopId: 'S02', subtitleZh: '从校园出发，在双潟湖交界处迎接第一场南中国海日落。', subtitleEn: 'Leave campus and meet the first South China Sea sunset at Li’an Lagoon.', zoom: 13.6 },
  { id: 'ch2', no: 'Ⅱ', zh: '县城夜潮', en: 'Night', stopId: 'S03', subtitleZh: '滨河夜市灯火亮起，一碗陵水酸粉开启周末味觉坐标。', subtitleEn: 'Binhe Night Market lights up — Lingshui sour rice noodles set the weekend tone.', zoom: 14.2 },
  { id: 'ch3', no: 'Ⅲ', zh: '北纬18°', en: 'Reef', stopId: 'S06', subtitleZh: '跨过牛岭气候分界线，登分界洲岛看玻璃海与 18:00 前返航窗口。', subtitleEn: 'Cross the Niuling climate ridge to Fenjiezhou Island — mind the 18:00 return boat.', zoom: 14.5 },
  { id: 'ch4', no: 'Ⅳ', zh: '渔排抉择', en: 'Rafts', stopId: 'S08', subtitleZh: '傍晚在新村港登海上渔排，或在风浪天一键改切岸上夜市。', subtitleEn: 'Board the floating Tanka rafts at dusk, or switch to shoreline eats on windy days.', zoom: 14.2 },
  { id: 'ch5', no: 'Ⅴ', zh: '凌空跨海', en: 'Cableway', stopId: 'S11', subtitleZh: '乘跨海索道俯瞰新村千排渔船，再沿海岸收官返回黎安。', subtitleEn: 'Glide above Xincun’s floating village by cableway before looping back to campus.', zoom: 14.0 },
];

export interface RoommateNote {
  id: string;
  coord: [number, number];
  zh: string;
  en: string;
  minZ: number;
}

export const ROOMMATE_NOTES: readonly RoommateNote[] = [
  { id: 'rn-fjz', coord: [110.205, 18.583], zh: '📌 18:00前离岛，别信22:00旧攻略', en: '📌 Leave by 18:00 — ignore old 22:00 guides', minZ: 11.4 },
  { id: 'rn-daidai', coord: [109.985, 18.382], zh: '📌 呆呆岛末班船 17:00，日落去清水湾', en: '📌 Daidai last boat 17:00; sunset at Qingshui', minZ: 11.5 },
  { id: 'rn-raft', coord: [109.978, 18.414], zh: '📌 渔排海鲜按斤称，下单前先确认总价', en: '📌 Confirm seafood total before cooking', minZ: 12.0 },
  { id: 'rn-light', coord: [109.874, 18.404], zh: '📌 找自由灯塔直接导航「渐见咖啡厅」', en: '📌 Navigate to "Jianjian Cafe" for Lighthouse', minZ: 11.4 },
  { id: 'rn-seagrass', coord: [110.049, 18.426], zh: '📌 岭仔海草保护区仅大潮低潮可看，只看不踩', en: '📌 Seagrass reserve: spring low tide only, look only', minZ: 12.2 },
];

export const POI_CATEGORIES: Record<string, { zh: string; en: string; color: string; icon: string }> = {
  sight: { zh: '景点', en: 'Sight', color: '#c84b2c', icon: '★' },
  nature: { zh: '自然', en: 'Nature', color: '#2b7a4b', icon: '♣' },
  food: { zh: '美食', en: 'Food', color: '#d97706', icon: '🍜' },
  cafe: { zh: '咖啡/手作', en: 'Cafe', color: '#8b5e34', icon: '☕' },
  market: { zh: '夜市', en: 'Market', color: '#b45309', icon: '🏮' },
  nightlife: { zh: '夜游', en: 'Night', color: '#7c3aed', icon: '🌙' },
  activity: { zh: '玩海', en: 'Activity', color: '#0284c7', icon: '🏄' },
  culture: { zh: '文化', en: 'Culture', color: '#6d28d9', icon: '🏛' },
  transit: { zh: '交通', en: 'Transit', color: '#0f766e', icon: '🚄' },
  utility: { zh: '补给/急诊', en: 'Utility', color: '#dc2626', icon: '➕' },
};

export function buildShareSummary(opts: {
  chain: readonly ChainItem[];
  budget: BudgetResult;
  settings: TripSettings;
  dates: readonly string[];
  lang: Lang;
  studentPreview: boolean;
  url: string;
}): string {
  const { chain, budget, settings, dates, lang, studentPreview, url } = opts;
  const stops = chain.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop');
  const lo = Math.max(0, budget.lean.total - (studentPreview ? STUDENT_SAVINGS.max : 0));
  const hi = Math.max(lo, budget.comfort.total - (studentPreview ? STUDENT_SAVINGS.min : 0));
  const head =
    isNonZhLang(lang)
      ? `Offshore 48 Hours (${dates[0]}–${dates[2]}, ${settings.depTime}, ${settings.party}p) · Est. ¥${lo}–${hi}/pp${studentPreview ? ' (incl. est. student discount)' : ''}`
      : `《离岸48小时》陵水行程（${dates[0]}–${dates[2]} · ${settings.depTime}出发 · ${settings.party}人）· 人均 ¥${lo}–${hi}${studentPreview ? '（含估算学生证优惠）' : ''}`;
  const lines = stops.map((c) => {
    const s = c.x;
    const nm = isNonZhLang(lang) ? s.card_title_en : s.card_title_zh;
    return `${s.no || '·'} ${hhmm(s.visitStart ?? s.arrive)} ${nm}`;
  });
  return `${head}\n${lines.join('\n')}\n${url}`;
}

export function rulerEstimate(km: number, lang: Lang): string {
  const driveMin = Math.max(3, Math.round((km * 1.28) / 0.65)); // ~39 km/h coastal road avg with 1.28 detour
  const walkMin = Math.max(1, Math.round((km * 1.15) / 0.075)); // ~4.5 km/h
  if (isNonZhLang(lang)) {
    return `${km.toFixed(2)} km straight · ~${driveMin} min drive / ~${walkMin} min walk`;
  }
  return `直线 ${km.toFixed(2)} km · 车程约 ${driveMin} 分 / 步行约 ${walkMin} 分`;
}
