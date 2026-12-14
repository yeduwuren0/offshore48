import type { Lang } from '../core/types';
import { isNonZhLang, translatePair } from './multilingual';

export function tx(lang: Lang, pair: readonly [string, string]): string {
  return translatePair(lang, pair, false);
}

/** Compact label for controls that already render a stacked English micro-subtitle in 'bi' mode. */
export function txShort(lang: Lang, pair: readonly [string, string]): string {
  return translatePair(lang, pair, true);
}

/** Full inline bilingual string when lang === 'bi' ("中文 · English"), else localized single language. */
export function txBi(lang: Lang, pair: readonly [string, string]): string {
  return translatePair(lang, pair, false);
}

/** Secondary English line shown strictly in bilingual ('bi') mode. */
export function biSub(lang: Lang, en: string | undefined | null): string | null {
  return lang === 'bi' && en ? en : null;
}

/** Pick localized text from a zh/en pair: zh & bi use Chinese, en/ja/ko/fr use English. */
export function pickText(lang: Lang, zh: string, en: string): string {
  return isNonZhLang(lang) ? en || zh : zh || en;
}

export function money(n: number): string {
  return Math.round(n).toLocaleString('en-US');
}

export function range(a: number, b: number): string {
  return a === b ? `¥${money(a)}` : `¥${money(a)}–${money(b)}`;
}

export const COPY = {
  brandZh: '离岸48小时',
  brandEn: 'Offshore 48 Hours',
  routeClassic: ['经典山海', 'Classic Coast'] as const,
  routeLight: ['灯塔慢游', 'Lighthouse'] as const,
  routeWindy: ['岸上吃货', 'Shore Food'] as const,
  routeCustom: ['自定义行程', 'Custom Plan'] as const,
  bmChart: ['海图', 'Chart'] as const,
  bmSat: ['卫星', 'Satellite'] as const,
  bmTopo: ['地形', 'Topo'] as const,
  tabStop: ['当前站', 'This stop'] as const,
  tabLog: ['全程航程', 'Full log'] as const,
  costBtn: ['花费', 'Budget'] as const,
  checkBtn: ['行前核实', 'Checklist'] as const,
  passBtn: ['船票 / 明信片', 'Pass & Card'] as const,
  photosBtn: ['实景图', 'Photos'] as const,
  editBtn: ['＋ 编辑行程', '+ Edit route'] as const,
  cruiseStart: ['启航巡航', 'Cruise 48h'] as const,
  cruisePause: ['暂停巡航', 'Pause'] as const,
  locateBtn: ['定位', 'Locate'] as const,
  fitBtn: ['全景', 'Fit'] as const,
  browseBtn: ['自由看图', 'Explore map'] as const,
  sailBtn: ['启航看全程', 'Sail the 48h'] as const,
  stopsUnit: ['站', 'stops'] as const,
  perPerson: ['人均', 'pp'] as const,
  lean: ['轻装', 'Lean'] as const,
  comfort: ['舒适', 'Comfort'] as const,
  undo: ['撤销', 'Undo'] as const,
  close: ['关闭', 'Close'] as const,
  offlineReady: ['可离线使用', 'Offline ready'] as const,
};
