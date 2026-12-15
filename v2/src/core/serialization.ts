import type { BasemapMode, BudgetTier, Lang, PresetName, TransportMode } from './types';
import { isValidDepDateTime } from './time';
import { OFFSHORE_ONLY, type RoutePlanner } from './planner';

export const SHARE_SCHEMA_VERSION = 2;
export const MAX_ROUTE_HASH_LEN = 640;
export const MAX_LT_HASH_LEN = 1200;
export const MAX_LT_ENTRIES = 40;
export const MAX_STOPS_PER_DAY = 12;
export const MAX_ROUTE_STOPS = 24;
export const PUBLIC_SHARE_ORIGIN = 'https://yeduwuren0.github.io/offshore48/';

const MODE_TO_SHORT: Record<TransportMode, string> = {
  taxi: 't',
  car: 'c',
  bus: 'b',
  ebike: 'e',
};
const SHORT_TO_MODE: Record<string, TransportMode> = {
  t: 'taxi',
  c: 'car',
  b: 'bus',
  e: 'ebike',
  taxi: 'taxi',
  car: 'car',
  bus: 'bus',
  ebike: 'ebike',
};

/**
 * Append-only frozen short-code table for share URLs & printed QR codes (schema v2).
 * NEVER reorder, delete, or renumber existing entries — only append new POIs at the end
 * with the next unused code (p1c, p1d, ...) so already-printed boarding passes stay valid forever.
 */
export const FIXED_POI_CODES: Readonly<Record<string, string>> = Object.freeze({
  'P_anma-suanfen': 'p0',
  'P_awen-surf-club': 'p1',
  'P_bifenggang-dessert': 'p2',
  'P_chengnan-startup-market': 'p3',
  'P_chiling-sunset-village': 'p4',
  'P_chiling-tidepool-reef': 'p5',
  'P_clearwater-bay-maritime-art-center': 'p6',
  'P_daidai-island': 'p7',
  'P_dan-art-museum': 'p8',
  'P_danjia-yuyue': 'p9',
  'P_diaoluoshan': 'pa',
  'P_dongdongyuan-studio': 'pb',
  'P_dongrong-food-plaza': 'pc',
  'P_fengguo-waterfall': 'pd',
  'P_gangmenling-park': 'pe',
  'P_guangpo-poached-chicken': 'pf',
  'P_hainan-ocean-paradise': 'pg',
  'P_jianjian-cafe': 'ph',
  'P_laowen-goose': 'pi',
  'P_lian-haifeng-town-shops': 'pj',
  'P_lian-haigui-town': 'pk',
  'P_lian-kayak-donglong': 'pl',
  'P_lian-night-market': 'pm',
  'P_lian-seagrass-reserve': 'pn',
  'P_lingshui-ich-hall': 'po',
  'P_lingshui-laoba-teahouse': 'pp',
  'P_lingshui-museum': 'pq',
  'P_lingshui-people-hospital': 'pr',
  'P_lingshui-railway-station': 'ps',
  'P_lingshui-soviet-site': 'pt',
  'P_longtouling': 'pu',
  'P_qingshui-bay': 'pv',
  'P_qingshui-lighthouse': 'pw',
  'P_rf-bay-water-sports': 'px',
  'P_sea-salted-fish-cafe': 'py',
  'P_shuangfan-ocean-sports': 'pz',
  'P_shuangfan-shi': 'p10',
  'P_singing-beach-qingshui': 'p11',
  'P_tufu-bay': 'p12',
  'P_xiangshui-bay': 'p13',
  'P_xincun-ebike-rental-charging': 'p14',
  'P_xincun-fish-port': 'p15',
  'P_xincun-mangrove-wetland-park': 'p16',
  'P_xincun-night-market': 'p17',
  'P_yetian-ancient-village': 'p18',
  'P_yingzhou-night-market': 'p19',
  'P_yunshang-niuling-coffee': 'p1a',
  'P_zhengzong-suanfen-wang': 'p1b',
});

const FIXED_ID_TO_CODE = new Map<string, string>(Object.entries(FIXED_POI_CODES));
const FIXED_CODE_TO_ID = new Map<string, string>(Object.entries(FIXED_POI_CODES).map(([id, code]) => [code, id]));

export function encodePointId(id: string, _planner?: RoutePlanner): string {
  return FIXED_ID_TO_CODE.get(id) ?? id;
}

export function decodePointId(token: string, _planner?: RoutePlanner): string {
  const id = FIXED_CODE_TO_ID.get(token) ?? token;
  return id === 'P_xincun-night-market' ? 'S08b' : id;
}

const ALNUM_TOKEN_RE = /^[A-Za-z0-9]+$/;

export interface ParsedUrlState {
  schemaVersion?: number;
  lang?: Lang;
  basemap?: BasemapMode;
  transport?: TransportMode;
  legTransports?: Record<string, TransportMode>;
  party?: number;
  depDate?: string;
  depTime?: string;
  hasValidDep: boolean;
  preset?: PresetName;
  branch?: 'main' | 'alt';
  customDays?: [string[], string[], string[]];
  seaAutoAdded?: string[];
  tier?: BudgetTier;
  tab?: 'log' | 'stop';
  stopId?: string;
  timeStr?: string;
  sheet?: 'cost' | 'check' | 'pass' | 'postcard' | 'photos';
  demo: boolean;
  live: boolean;
  offline: boolean;
  present: boolean;
}

export function parseUrlState(search: string, hash: string, planner: RoutePlanner): ParsedUrlState {
  const q = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  const h = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);

  const out: ParsedUrlState = {
    hasValidDep: false,
    demo: q.get('demo') === '1' || h.get('demo') === '1',
    live: q.get('live') === '1' || h.get('live') === '1',
    offline: q.get('offline') === '1' || h.get('offline') === '1',
    present: q.get('present') === '1' || h.get('present') === '1',
  };

  const verRaw = h.get('v');
  if (verRaw && /^[1-9]\d*$/.test(verRaw)) out.schemaVersion = Number(verRaw);

  const l = h.get('l');
  if (l === 'zh' || l === 'en' || l === 'bi' || l === 'ja' || l === 'ko' || l === 'fr') out.lang = l;

  const bm = h.get('bm');
  if (bm === 'chart' || bm === 'sat' || bm === 'topo') out.basemap = bm;

  const tr = h.get('tr');
  if (tr && SHORT_TO_MODE[tr]) out.transport = SHORT_TO_MODE[tr];

  const ltRaw = h.get('lt');
  if (ltRaw && ltRaw.length <= MAX_LT_HASH_LEN) {
    const map: Record<string, TransportMode> = {};
    const isLegacy = ltRaw.includes(':') || ltRaw.includes('->');
    const entries = ltRaw.split(isLegacy ? ',' : '.').filter(Boolean);
    if (entries.length <= MAX_LT_ENTRIES) {
      for (const entry of entries) {
        if (isLegacy) {
          const [k, v] = entry.split(':');
          const mode = v ? SHORT_TO_MODE[v] : undefined;
          if (!k || !mode) continue;
          const arrowIdx = k.indexOf('->');
          if (arrowIdx <= 0) continue;
          const from = decodePointId(k.slice(0, arrowIdx), planner);
          const to = decodePointId(k.slice(arrowIdx + 2), planner);
          if (planner.points.has(from) && planner.points.has(to)) {
            map[`${from}->${to}`] = mode;
          }
        } else {
          const parts = entry.split('-');
          if (parts.length !== 3) continue;
          const from = decodePointId(parts[0], planner);
          const to = decodePointId(parts[1], planner);
          const mode = SHORT_TO_MODE[parts[2]];
          if (mode && planner.points.has(from) && planner.points.has(to)) {
            map[`${from}->${to}`] = mode;
          }
        }
      }
      if (Object.keys(map).length) out.legTransports = map;
    }
  }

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

  const s = decodePointId(h.get('s') ?? '', planner);
  if (s && planner.points.has(s)) out.stopId = s;

  const t = h.get('t');
  if (t) out.timeStr = t;

  const p = h.get('p');
  if (p === 'cost' || p === 'check' || p === 'pass' || p === 'postcard' || p === 'photos') out.sheet = p;

  const br = h.get('b');
  if (br === 'alt' || br === 'main') out.branch = br;

  const preset = h.get('preset');
  if (preset === 'windy' || preset === 'lighthouse' || preset === 'classic') {
    out.preset = preset;
  } else if (preset === 'custom') {
    const raw = h.get('route') || '';
    if (raw && raw.length <= MAX_ROUTE_HASH_LEN) {
      const isLegacyRoute = raw.includes('~');
      const parts = isLegacyRoute ? raw.split('~') : raw.includes('_') ? raw.split('_') : [];
      if (parts.length === 3) {
        const stopSep = isLegacyRoute ? ',' : '.';
        const days = parts.map((x) =>
          x
            ? x
                .split(stopSep)
                .filter(Boolean)
                .map((tok) => decodePointId(tok, planner))
            : []
        ) as [string[], string[], string[]];
        const flat = days.flat();
        const valid =
          !days.some((d) => d.length > MAX_STOPS_PER_DAY) &&
          flat.length <= MAX_ROUTE_STOPS &&
          new Set(flat).size === flat.length &&
          !flat.some((id) => planner.getStop(id)?.kind !== 'stop' || OFFSHORE_ONLY.has(id));
        if (valid) {
          out.preset = 'custom';
          out.customDays = days;
          const saRaw = h.get('sa');
          if (saRaw && saRaw.length <= 64) {
            const flatSet = new Set(flat);
            const sep = saRaw.includes(',') ? ',' : '.';
            const saIds = saRaw
              .split(sep)
              .filter(Boolean)
              .map((tok) => decodePointId(tok, planner))
              .filter((id) => flatSet.has(id) && (id === 'S08a' || id === 'S08b'));
            out.seaAutoAdded = [...new Set(saIds)];
          } else if (saRaw === null && (verRaw === null || verRaw === '1') && out.branch === 'alt' && !flat.includes('S08')) {
            // Only unversioned and v1 links need to infer which stops replaced the rafts.
            out.seaAutoAdded = flat.filter((id) => id === 'S08a' || id === 'S08b');
          } else {
            // Since v2, omitting sa means all shore stops were added manually.
            out.seaAutoAdded = [];
          }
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
  branch?: 'main' | 'alt';
  days: [string[], string[], string[]];
  seaAutoAdded?: ReadonlySet<string>;
  depDate: string;
  depTime: string;
  defaultDepDate: string;
  defaultDepTime: string;
  transport: TransportMode;
  legTransports?: Record<string, TransportMode>;
  activeLegKeys?: ReadonlySet<string>;
  planner?: RoutePlanner;
  party: number;
  tier: BudgetTier;
  tab: 'log' | 'stop';
  sheet: string | null;
  offline?: boolean;
}): string {
  const h = new URLSearchParams();
  let usedCompactLegs = false;
  if (params.lang !== 'bi') h.set('l', params.lang);
  if (params.basemap !== 'chart') h.set('bm', params.basemap);
  if (params.transport !== 'taxi') h.set('tr', params.transport);
  if (params.legTransports) {
    const entries = Object.entries(params.legTransports).filter(
      ([k, v]) => v !== params.transport && (!params.activeLegKeys || params.activeLegKeys.has(k))
    );
    if (entries.length) {
      const compactEntries: string[] = [];
      let canUseCompact = true;
      for (const [k, v] of entries) {
        const arrowIdx = k.indexOf('->');
        if (arrowIdx <= 0) {
          canUseCompact = false;
          break;
        }
        const f = encodePointId(k.slice(0, arrowIdx), params.planner);
        const t = encodePointId(k.slice(arrowIdx + 2), params.planner);
        if (!ALNUM_TOKEN_RE.test(f) || !ALNUM_TOKEN_RE.test(t)) {
          canUseCompact = false;
          break;
        }
        compactEntries.push(`${f}-${t}-${MODE_TO_SHORT[v]}`);
      }
      if (canUseCompact && compactEntries.length) {
        usedCompactLegs = true;
        h.set('lt', compactEntries.join('.'));
      } else {
        h.set('lt', entries.map(([k, v]) => `${k}:${v}`).join(','));
      }
    }
  }
  if (params.party !== 2) h.set('pax', String(params.party));
  if (params.depDate !== params.defaultDepDate || params.depTime !== params.defaultDepTime) {
    h.set('dep', `${params.depDate}T${params.depTime}`);
  }
  if (params.preset !== 'classic') {
    h.set('preset', params.preset);
    if (params.preset === 'custom') {
      const encodedDays = params.days.map((d) => d.map((id) => encodePointId(id, params.planner)));
      const allAlnum = encodedDays.every((d) => d.every((tok) => ALNUM_TOKEN_RE.test(tok)));
      if (allAlnum) {
        h.set('route', encodedDays.map((d) => d.join('.')).join('_'));
      } else {
        h.set('route', params.days.map((d) => d.join(',')).join('~'));
      }
      if (params.branch === 'alt') h.set('b', 'alt');
      if (params.seaAutoAdded && params.seaAutoAdded.size > 0) {
        const flatSet = new Set(params.days.flat());
        const activeSa = [...params.seaAutoAdded]
          .filter((id) => flatSet.has(id) && (id === 'S08a' || id === 'S08b'))
          .sort();
        if (activeSa.length) {
          h.set('sa', activeSa.join('.'));
        }
      }
    }
  } else if (params.branch === 'alt') {
    h.set('b', 'alt');
  }
  // Full-ID custom routes use the same sea-branch semantics as compact ones.
  if (params.preset === 'custom' || usedCompactLegs) {
    h.set('v', String(SHARE_SCHEMA_VERSION));
  }
  if (params.tier !== 'lean') h.set('tier', params.tier);
  if (params.tab !== 'log') h.set('tab', params.tab);
  if (params.sheet && ['cost', 'check', 'pass', 'postcard', 'photos'].includes(params.sheet)) {
    h.set('p', params.sheet);
  }
  if (params.offline) {
    h.set('offline', '1');
  }
  const s = h.toString();
  return s ? `#${s}` : '';
}

/**
 * Builds a canonical shareable URL for QR codes & clipboard copy.
 * Rewrites localhost / 127.0.0.1 / file:// preview origins to the public hosted URL
 * while preserving the complete custom route hash (party, date, time, transport, ordered stops).
 */
export function buildCanonicalShareUrl(hash: string, currentHref?: string): string {
  const cleanHash = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : '';
  if (currentHref) {
    try {
      const u = new URL(currentHref);
      const isLocal =
        u.protocol === 'file:' ||
        u.hostname === 'localhost' ||
        u.hostname === '127.0.0.1' ||
        u.hostname === '0.0.0.0' ||
        u.hostname.endsWith('.local');
      if (!isLocal && (u.protocol === 'https:' || u.protocol === 'http:')) {
        return `${u.origin}${u.pathname}${cleanHash}`;
      }
    } catch {
      // fall through to public origin
    }
  }
  return `${PUBLIC_SHARE_ORIGIN}${cleanHash}`;
}
