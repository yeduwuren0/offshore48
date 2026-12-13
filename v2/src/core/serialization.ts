import type { BasemapMode, BudgetTier, Lang, PresetName, TransportMode } from './types';
import { isValidDepDateTime } from './time';
import { OFFSHORE_ONLY, type RoutePlanner } from './planner';

export const MAX_ROUTE_HASH_LEN = 480;
export const MAX_STOPS_PER_DAY = 12;
export const MAX_ROUTE_STOPS = 24;

export interface ParsedUrlState {
  lang?: Lang;
  basemap?: BasemapMode;
  transport?: TransportMode;
  party?: number;
  depDate?: string;
  depTime?: string;
  hasValidDep: boolean;
  preset?: PresetName;
  customDays?: [string[], string[], string[]];
  tier?: BudgetTier;
  tab?: 'log' | 'stop';
  stopId?: string;
  timeStr?: string;
  sheet?: 'cost' | 'check' | 'pass' | 'postcard' | 'photos';
  demo: boolean;
  live: boolean;
  offline: boolean;
}

export function parseUrlState(search: string, hash: string, planner: RoutePlanner): ParsedUrlState {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const h = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const out: ParsedUrlState = {
    hasValidDep: false,
    demo: q.get('demo') === '1' || h.get('demo') === '1',
    live: q.get('live') === '1' || h.get('live') === '1',
    offline: q.get('offline') === '1' || h.get('offline') === '1',
  };

  const l = h.get('l');
  if (l === 'zh' || l === 'en' || l === 'bi') out.lang = l;

  const bm = h.get('bm');
  if (bm === 'chart' || bm === 'sat' || bm === 'topo') out.basemap = bm;

  const tr = h.get('tr');
  if (tr === 'taxi' || tr === 'car' || tr === 'bus' || tr === 'ebike') out.transport = tr;

  const pax = h.get('pax');
  if (pax && /^[1-8]$/.test(pax)) out.party = Number(pax);

  const depRaw = h.get('dep') || '';
  const dp = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})$/.exec(depRaw);
  if (dp && isValidDepDateTime(dp[1], dp[2])) {
    out.depDate = dp[1];
    out.depTime = dp[2];
    out.hasValidDep = true;
  }

  const tier = h.get('tier');
  if (tier === 'lean' || tier === 'comfort') out.tier = tier;

  const tab = h.get('tab');
  if (tab === 'log' || tab === 'stop') out.tab = tab;

  const s = h.get('s');
  if (s && planner.points.has(s)) out.stopId = s;

  const t = h.get('t');
  if (t) out.timeStr = t;

  const p = h.get('p');
  if (p === 'cost' || p === 'check' || p === 'pass' || p === 'postcard' || p === 'photos') out.sheet = p;

  const preset = h.get('preset');
  if (preset === 'windy' || preset === 'lighthouse' || preset === 'classic') {
    out.preset = preset;
  } else if (preset === 'custom') {
    const raw = h.get('route') || '';
    if (raw && raw.length <= MAX_ROUTE_HASH_LEN) {
      const parts = raw.split('~');
      if (parts.length === 3) {
        const days = parts.map((x) => (x ? x.split(',').filter(Boolean) : [])) as [string[], string[], string[]];
        const flat = days.flat();
        const valid =
          !days.some((d) => d.length > MAX_STOPS_PER_DAY) &&
          flat.length <= MAX_ROUTE_STOPS &&
          new Set(flat).size === flat.length &&
          !flat.some((id) => planner.getStop(id)?.kind !== 'stop' || OFFSHORE_ONLY.has(id));
        if (valid) {
          out.preset = 'custom';
          out.customDays = days;
        }
      }
    }
  }
  return out;
}

export function serializeUrlHash(params: {
  lang: Lang;
  basemap: BasemapMode;
  preset: PresetName;
  days: [string[], string[], string[]];
  depDate: string;
  depTime: string;
  defaultDepDate: string;
  defaultDepTime: string;
  transport: TransportMode;
  party: number;
  tier: BudgetTier;
  tab: 'log' | 'stop';
  sheet: string | null;
}): string {
  const h = new URLSearchParams();
  if (params.lang !== 'bi') h.set('l', params.lang);
  if (params.basemap !== 'chart') h.set('bm', params.basemap);
  if (params.transport !== 'taxi') h.set('tr', params.transport);
  if (params.party !== 2) h.set('pax', String(params.party));
  if (params.depDate !== params.defaultDepDate || params.depTime !== params.defaultDepTime) {
    h.set('dep', `${params.depDate}T${params.depTime}`);
  }
  if (params.preset !== 'classic') {
    h.set('preset', params.preset);
    if (params.preset === 'custom') {
      h.set('route', params.days.map((d) => d.join(',')).join('~'));
    }
  }
  if (params.tier !== 'lean') h.set('tier', params.tier);
  if (params.tab !== 'log') h.set('tab', params.tab);
  if (params.sheet && ['cost', 'check', 'pass', 'postcard', 'photos'].includes(params.sheet)) {
    h.set('p', params.sheet);
  }
  const s = h.toString();
  return s ? `#${s}` : '';
}
