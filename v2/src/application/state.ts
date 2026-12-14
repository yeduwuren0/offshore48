import { signal, computed, batch } from '@preact/signals';
import routeRaw from '../generated/route.json';
import poisRaw from '../generated/pois.json';
import geoRaw from '../generated/geo.json';
import type {
  BasemapMode,
  BudgetTier,
  ChainItem,
  Lang,
  Leg,
  Night,
  PackedGeo,
  PhotoItem,
  Poi,
  PresetName,
  RouteData,
  Stop,
  TransportMode,
  TripSettings,
} from '../core/types';
import { WaterIndex, unpackGeo } from '../core/geo';
import { RoadRouter } from '../core/router';
import { RoutePlanner, getDayLists, itemAt } from '../core/planner';
import { computeBudget } from '../core/budget';
import { computeRouteDiff, type RouteDiff } from '../core/diff';
import { computeChainVerification } from '../core/verify';
import { beijingNowParts, buildTripCalendar, clamp, fmtT, isValidDepDateTime, parseT } from '../core/time';
import { buildCanonicalShareUrl, parseUrlState, serializeUrlHash } from '../core/serialization';
import { getStampInfo } from '../core/studio';
import { isNonZhLang, transportLabel } from '../i18n/multilingual';
import { playShipBell, playSoftTick } from '../platform/sound';
import type { UserLocation } from '../platform/geolocation';

export const ROUTE_DATA = routeRaw as unknown as RouteData;
export const POIS_DATA = poisRaw as unknown as Poi[];
export const UNPACKED_GEO = unpackGeo(geoRaw as unknown as PackedGeo);
export const WATER_INDEX = new WaterIndex(UNPACKED_GEO);
export const ROAD_ROUTER = new RoadRouter(UNPACKED_GEO, WATER_INDEX);
export const PLANNER = new RoutePlanner(ROUTE_DATA, POIS_DATA, ROAD_ROUTER);

export const DEFAULT_DEP_DATE = ROUTE_DATA.meta.reference_weekend.fri;
export const DEFAULT_DEP_TIME = '14:00';

export type SheetName = 'cost' | 'check' | 'pass' | 'postcard' | 'photos' | 'card' | 'tide' | 'settings' | 'smart' | 'journal' | null;
export type CardSection = 'driver' | 'order' | 'ferry' | 'ticket';
export type SeaBranchMode = 'main' | 'tonight_shore' | 'alt';

const STAMP_STORAGE_KEY = 'offshore48_v2_stamps';
function loadStoredStamps(): Set<string> {
  try {
    const raw = localStorage.getItem(STAMP_STORAGE_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.filter((x): x is string => typeof x === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveStoredStamps(set: ReadonlySet<string>): void {
  try {
    localStorage.setItem(STAMP_STORAGE_KEY, JSON.stringify([...set]));
  } catch {
    // ignore private mode storage errors
  }
}

export interface UndoSnapshot {
  preset: PresetName;
  days: [string[], string[], string[]];
  branch: 'main' | 'alt';
  seaAutoAdded: string[];
  settings: TripSettings;
  t: number;
}

export const lang = signal<Lang>('bi');
export const basemap = signal<BasemapMode>('chart');
export const forcedOffline = signal<boolean>(false);
export const onlineHdTiles = signal<boolean>(true);
export const presentationMode = signal<boolean>(false);
export const tier = signal<BudgetTier>('lean');
export const tab = signal<'log' | 'stop' | 'explore'>('log');
export const sheet = signal<SheetName>(null);
export const cardStopId = signal<string | null>(null);
export const cardSection = signal<CardSection>('driver');
export const editorOpen = signal<boolean>(false);
export const editorDay = signal<0 | 1 | 2>(1);
export const editorInsertAfter = signal<string>('');
export const editorMessage = signal<{ text: string; bad: boolean } | null>(null);
export const launched = signal<boolean>(false);
export const settings = signal<TripSettings>({
  depDate: DEFAULT_DEP_DATE,
  depTime: DEFAULT_DEP_TIME,
  transport: 'taxi',
  party: 2,
});
export const preset = signal<PresetName>('classic');
export const branch = signal<'main' | 'alt'>('main');
export const customDays = signal<[string[], string[], string[]] | null>(null);
export const seaAutoAddedStops = signal<Set<string>>(new Set());
export const skipped = signal<Set<string>>(new Set());
export const currentTime = signal<number>(ROUTE_DATA.meta.start);
export const tickedChecks = signal<Set<string>>(new Set());
export const toastMsg = signal<string | null>(null);
export const userLoc = signal<UserLocation | null>(null);
export const offlineReady = signal<boolean>(false);
export const undoStack = signal<UndoSnapshot[]>([]);
export const lightboxState = signal<{ stopId: string; index: number; album?: readonly PhotoItem[] } | null>(null);

// Travel utility, POI explorer, stamps & interactive overlays
export const studentDiscountPreview = signal<boolean>(false);
export const showPois = signal<boolean>(true);
export const showNotes = signal<boolean>(true);
export const poiCategory = signal<string>('all');
export const poiQuery = signal<string>('');
export const selectedPoiId = signal<string | null>(null);
export const rulerOn = signal<boolean>(false);
export const rulerPoints = signal<Array<{ coord: [number, number]; label?: string }>>([]);
export const stampedStops = signal<Set<string>>(loadStoredStamps());
export const ferryExpanded = signal<boolean>(false);
export const storyForkDismissed = signal<boolean>(false);
export const filmMode = signal<boolean>(false);
export const soundOn = signal<boolean>(false);
export const stampFlash = signal<{ code: string; zh: string; seq: number } | null>(null);
export const nightfallVerse = signal<boolean>(false);
export const hoveredStopId = signal<string | null>(null);

// Smart planner, route diff, arrival popup, shared route banner & mobile sheet state
export const smartTab = signal<'whatif' | 'nl' | 'dual'>('whatif');
export const lastRouteDiff = signal<RouteDiff | null>(null);
export const routeDiffBannerOpen = signal<boolean>(false);
export const fadingLegs = signal<{ legs: Leg[]; seq: number } | null>(null);
export const arrivalPopup = signal<{ stopId: string; seq: number } | null>(null);
export const restoredSharedRoute = signal<boolean>(false);
export const mobileSheetState = signal<'peek' | 'half' | 'full'>('peek');
export const mobileNav = signal<'map' | 'trip' | 'explore' | 'me'>('map');
export const mobileMoreOpen = signal<boolean>(false);

// Cruise HUD state (updated at <= 6 Hz during playback so Preact stays light)
let itineraryRevision = 0;

export interface ScheduleConflict {
  baseRevision: number;
  pendingSettings: TripSettings;
  baseDays: [string[], string[], string[]];
  stagedRemovedNames: string[];
  conflictStopId: string;
  conflictStopNameZh: string;
  conflictStopNameEn: string;
  conflictDay: number;
  reason: string;
  autoAdjustedDays: [string[], string[], string[]] | null;
  autoOmittedNames: string[];
}
export const scheduleConflict = signal<ScheduleConflict | null>(null);

export const cruiseOn = signal<boolean>(false);
export const cruiseSpeed = signal<0.5 | 1 | 2>(1);
export const cruiseFollow = signal<boolean>(true);
export const cruiseHudTime = signal<number>(ROUTE_DATA.meta.start);

export const calendar = computed(() => buildTripCalendar(settings.value.depDate, settings.value.depTime, ROUTE_DATA.meta));

function autoResolveCustomDays(
  days: [string[], string[], string[]],
  nextSettings: TripSettings,
  l: Lang
): { ok: true; plan: Extract<ReturnType<RoutePlanner['planRoute']>, { ok: true }>; omitted: string[] } | { ok: false; error: string; omitted: string[] } {
  const trial = days.map((r) => r.slice()) as [string[], string[], string[]];
  const omitted: string[] = [];
  for (let guard = 0; guard < 20; guard++) {
    const res = PLANNER.planRoute(trial, nextSettings, l);
    if (res.ok) return { ok: true, plan: res, omitted };
    if (res.d == null || !res.id || !trial[res.d]?.includes(res.id)) {
      return { ok: false, error: res.error, omitted };
    }
    const pt = PLANNER.points.get(res.id);
    omitted.push(pt ? (isNonZhLang(l) ? pt.name_en : pt.name_zh) : res.id);
    trial[res.d].splice(trial[res.d].indexOf(res.id), 1);
  }
  return { ok: false, error: 'Unable to resolve schedule conflict', omitted };
}

export const activePlan = computed(() => {
  const s = settings.value;
  const p = preset.value;
  const b = branch.value;
  const l = lang.value;
  if (p === 'custom' && customDays.value) {
    const res = PLANNER.planRoute(customDays.value, s, l);
    if (res.ok) return res;
    // Preserve user's custom edits (never silently resurrect deleted stops from classic)
    const resolved = autoResolveCustomDays(customDays.value, s, l);
    if (resolved.ok) return { ...resolved.plan, omitted: resolved.omitted };
  }
  const fallbackPreset = p === 'custom' ? 'classic' : p;
  const res = PLANNER.presetPlan(fallbackPreset, s, b, l);
  if (res.ok) return res;
  const baseOut = PLANNER.buildBaseChain('main', s);
  return { ok: true as const, out: baseOut, days: getDayLists(baseOut), travel: 0, score: 0, branch: 'main' as const };
});

export const activeChain = computed<ChainItem[]>(() => activePlan.value.out);
export const editableDays = computed<[string[], string[], string[]]>(() => getDayLists(activeChain.value));
export const budget = computed(() => computeBudget(activeChain.value, skipped.value));
export const routeVerification = computed(() => computeChainVerification(activeChain.value, ROUTE_DATA));

/** Single shared planner for BOTH sea-branch budget preview AND actual switching (guarantees preview === applied). */
export function resolveSeaBranchPlan(
  choice: SeaBranchMode,
  curDays: [string[], string[], string[]],
  curPreset: PresetName,
  curSettings: TripSettings,
  l: Lang,
  autoAddedIds: ReadonlySet<string> = seaAutoAddedStops.value
): {
  ok: boolean;
  out: ChainItem[];
  days: [string[], string[], string[]];
  nextPreset: PresetName;
  nextBranch: 'main' | 'alt';
  nextAutoAdded: Set<string>;
  omitted?: string[];
} | null {
  if (choice === 'alt') {
    const res = PLANNER.presetPlan('windy', curSettings, 'alt', l);
    if (!res.ok) return null;
    return {
      ok: true,
      out: res.out,
      days: res.days,
      nextPreset: 'windy',
      nextBranch: 'alt',
      nextAutoAdded: new Set(),
      omitted: res.omitted,
    };
  }

  const isCustom = curPreset === 'custom';
  if (isCustom) {
    const allCur = new Set(curDays.flat());
    let nextDays: [string[], string[], string[]];
    let nextAutoAdded: Set<string>;
    if (choice === 'tonight_shore') {
      nextAutoAdded = new Set(autoAddedIds);
      nextDays = curDays.map((d) => {
        const out: string[] = [];
        for (const id of d) {
          if (id === 'S08') {
            if (!out.includes('S08a') && !allCur.has('S08a')) {
              out.push('S08a');
              nextAutoAdded.add('S08a');
            }
            if (!out.includes('S08b') && !allCur.has('S08b')) {
              out.push('S08b');
              nextAutoAdded.add('S08b');
            }
          } else if (!out.includes(id)) {
            out.push(id);
          }
        }
        return out;
      }) as [string[], string[], string[]];
    } else {
      // choice === 'main': preserve user's custom route and any manually-added stops (e.g. Xincun Night Market S08b);
      // ONLY stops that were auto-added by a sea-branch switch may be swapped back to S08.
      nextAutoAdded = new Set();
      if (allCur.has('S08')) {
        nextDays = curDays.map((d) => d.filter((id) => !autoAddedIds.has(id))) as [string[], string[], string[]];
      } else {
        let insertedS08 = false;
        nextDays = curDays.map((d) => {
          const out: string[] = [];
          for (const id of d) {
            if (autoAddedIds.has(id)) {
              if (!insertedS08 && !out.includes('S08')) {
                out.push('S08');
                insertedS08 = true;
              }
            } else if (!out.includes(id)) {
              out.push(id);
            }
          }
          return out;
        }) as [string[], string[], string[]];
      }
    }
    const direct = PLANNER.planRoute(nextDays, curSettings, l);
    if (direct.ok) {
      return {
        ok: true,
        out: direct.out,
        days: direct.days,
        nextPreset: 'custom',
        nextBranch: choice === 'tonight_shore' ? 'alt' : 'main',
        nextAutoAdded,
      };
    }
    const resolved = autoResolveCustomDays(nextDays, curSettings, l);
    if (resolved.ok) {
      const kept = new Set(resolved.plan.days.flat());
      for (const id of [...nextAutoAdded]) {
        if (!kept.has(id)) nextAutoAdded.delete(id);
      }
      return {
        ok: true,
        out: resolved.plan.out,
        days: resolved.plan.days,
        nextPreset: 'custom',
        nextBranch: choice === 'tonight_shore' ? 'alt' : 'main',
        nextAutoAdded,
        omitted: resolved.omitted,
      };
    }
    return null;
  }

  const targetBranch: 'main' | 'alt' = choice === 'tonight_shore' ? 'alt' : 'main';
  const res = PLANNER.presetPlan('classic', curSettings, targetBranch, l);
  if (!res.ok) return null;
  return {
    ok: true,
    out: res.out,
    days: res.days,
    nextPreset: 'classic',
    nextBranch: targetBranch,
    nextAutoAdded: new Set(),
    omitted: res.omitted,
  };
}

/** Live per-person budget estimates for the 3-way sea-state decision (uses identical planner to switchSeaBranch). */
export const seaBranchBudgets = computed(() => {
  const s = settings.value;
  const l = lang.value;
  const p = preset.value;
  const days = customDays.value ?? editableDays.value;
  const autoIds = seaAutoAddedStops.value;
  const preview = (choice: SeaBranchMode) => resolveSeaBranchPlan(choice, days, p, s, l, autoIds);
  const main = preview('main');
  const calc = (plan: ReturnType<typeof preview>, skip = skipped.value): [number, number] => {
    if (!plan) return [0, 0];
    const bud = computeBudget(plan.out, skip);
    return [bud.lean.total, bud.comfort.total];
  };
  return {
    main: calc(main),
    mainHasRafts: main?.days.some((day) => day.includes('S08')) ?? false,
    tonight_shore: calc(preview('tonight_shore')),
    alt: calc(preview('alt'), new Set()),
  };
});

export const currentItem = computed<ChainItem>(() => itemAt(activeChain.value, currentTime.value));

export const currentShareUrl = computed<string>(() => {
  const activeLegKeys = new Set<string>();
  for (const item of activeChain.value) {
    if (item.type === 'leg') activeLegKeys.add(`${item.x.from}->${item.x.to}`);
  }
  const hash = serializeUrlHash({
    lang: lang.value,
    basemap: basemap.value,
    preset: preset.value,
    branch: branch.value,
    days: editableDays.value,
    seaAutoAdded: seaAutoAddedStops.value,
    depDate: settings.value.depDate,
    depTime: settings.value.depTime,
    defaultDepDate: DEFAULT_DEP_DATE,
    defaultDepTime: DEFAULT_DEP_TIME,
    transport: settings.value.transport,
    legTransports: settings.value.legTransports,
    activeLegKeys,
    planner: PLANNER,
    party: settings.value.party,
    tier: tier.value,
    tab: tab.value === 'explore' ? 'log' : tab.value,
    sheet: null,
  });
  const href = typeof location !== 'undefined' ? location.href : undefined;
  return buildCanonicalShareUrl(hash, href);
});

export function nightToStop(n: Night): Stop {
  const shortZh = n.name_zh.replace(/^宿\s*[·・]\s*/, '宿·');
  const shortEn = n.name_en.replace(/^Night\s*\d+\s*[·・]\s*/i, 'Stay · ');
  return {
    id: n.id,
    no: '宿',
    kind: 'gate',
    name_zh: n.name_zh,
    name_en: n.name_en,
    card_title_zh: shortZh,
    card_title_en: shortEn,
    address_zh: n.coord.basis_user_zh || n.name_zh,
    address_en: n.coord.basis_user_en || n.name_en,
    coord: n.coord,
    hours: {
      intervals: [[0, 1440]],
      display_zh: '入住过夜',
      display_en: 'Overnight stay',
    },
    arrive: n.start,
    depart: n.end,
    one_liner_zh: n.tier_zh || '当晚住宿落脚点（可按预算选宾馆或民宿）',
    one_liner_en: n.tier_en || 'Overnight lodging base',
    guide_zh: n.note_zh || n.cost.basis_user_zh,
    guide_en: n.note_en || n.cost.basis_user_en,
    roommate_en: n.note_en || n.cost.basis_user_en,
    costs: [
      {
        category: 'lodging',
        label_zh: n.tier_zh || '住宿参考（人均）',
        label_en: n.tier_en || 'Lodging estimate (pp)',
        min: n.cost.min,
        max: n.cost.max,
        confidence: n.cost.confidence,
        basis_user_zh: n.cost.basis_user_zh,
        basis_user_en: n.cost.basis_user_en,
      },
    ],
    sources: n.sources,
    themes: ['lodging'],
  };
}

export const focusStop = computed<Stop>(() => {
  const it = currentItem.value;
  if (it.type === 'stop' || it.type === 'gate') return it.x;
  if (it.type === 'night') return nightToStop(it.x);
  const ch = activeChain.value;
  if (it.type === 'leg') {
    const dest = ch.find((c) => c.type !== 'leg' && c.x.id === it.x.to);
    if (dest) {
      if (dest.type === 'night') return nightToStop(dest.x);
      if (dest.type === 'stop' || dest.type === 'gate') return dest.x;
    }
  }
  const firstStop = ch.find((c) => c.type === 'stop');
  return firstStop && firstStop.type === 'stop' ? firstStop.x : ROUTE_DATA.stops[0];
});

let toastTimer: number | null = null;
export function showToast(msg: string, ms = 3600): void {
  toastMsg.value = msg;
  if (typeof window === 'undefined') return;
  if (toastTimer != null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastMsg.value = null;
    toastTimer = null;
  }, ms);
}

let hashWriteBlocked = true;
export function syncUrlHash(): void {
  if (hashWriteBlocked || typeof history === 'undefined') return;
  const keepHashOffline = forcedOffline.value && !location.search.includes('offline=1');
  const activeLegKeys = new Set<string>();
  for (const item of activeChain.value) {
    if (item.type === 'leg') activeLegKeys.add(`${item.x.from}->${item.x.to}`);
  }
  const h = serializeUrlHash({
    lang: lang.value,
    basemap: basemap.value,
    preset: preset.value,
    branch: branch.value,
    days: editableDays.value,
    seaAutoAdded: seaAutoAddedStops.value,
    depDate: settings.value.depDate,
    depTime: settings.value.depTime,
    defaultDepDate: DEFAULT_DEP_DATE,
    defaultDepTime: DEFAULT_DEP_TIME,
    transport: settings.value.transport,
    legTransports: settings.value.legTransports,
    activeLegKeys,
    planner: PLANNER,
    party: settings.value.party,
    tier: tier.value,
    tab: tab.value === 'explore' ? 'log' : tab.value,
    sheet: sheet.value === 'tide' || sheet.value === 'settings' || sheet.value === 'smart' || sheet.value === 'journal' ? null : sheet.value,
    offline: keepHashOffline,
  });
  try {
    history.replaceState(null, '', location.pathname + location.search + h);
  } catch {
    // ignore restricted file:// history errors
  }
}

export function pushUndo(): void {
  const s = settings.value;
  const snap: UndoSnapshot = {
    preset: preset.value,
    days: editableDays.value.map((r) => r.slice()) as [string[], string[], string[]],
    branch: branch.value,
    seaAutoAdded: [...seaAutoAddedStops.value],
    settings: {
      ...s,
      legTransports: s.legTransports ? { ...s.legTransports } : undefined,
    },
    t: currentTime.value,
  };
  const next = [...undoStack.value, snap];
  if (next.length > 30) next.shift();
  undoStack.value = next;
}

export function selectPresetAction(name: Exclude<PresetName, 'custom'>, keepLaunch = false): void {
  const res = PLANNER.presetPlan(name, settings.value, 'main', lang.value);
  if (!res.ok) {
    showToast(res.error);
    return;
  }
  pushUndo();
  batch(() => {
    itineraryRevision++;
    scheduleConflict.value = null;
    preset.value = name;
    branch.value = res.branch;
    customDays.value = null;
    seaAutoAddedStops.value = new Set();
    skipped.value = new Set();
    lastRouteDiff.value = null;
    routeDiffBannerOpen.value = false;
    currentTime.value = calendar.value.start;
    tab.value = 'log';
    if (!keepLaunch) launched.value = true;
  });
  syncUrlHash();
  const stopsCount = res.days.flat().length;
  const b = budget.value;
  const lbl =
    isNonZhLang(lang.value)
      ? name === 'classic'
        ? 'Classic Coast'
        : name === 'lighthouse'
          ? 'Lighthouse'
          : 'Shore Food'
      : name === 'classic'
        ? '经典山海'
        : name === 'lighthouse'
          ? '灯塔慢游'
          : '岸上吃货';
  showToast(`${lbl} · ${stopsCount} ${isNonZhLang(lang.value) ? 'stops' : '站'} · ¥${b.lean.total}–${b.comfort.total}`);
}

export function applyCustomDays(
  nextDays: [string[], string[], string[]],
  focusTime?: number,
  notice?: string,
  opts?: {
    nextSettings?: TripSettings;
    nextPreset?: PresetName;
    titleZh?: string;
    titleEn?: string;
    showBanner?: boolean;
    manualStopId?: string;
    nextAutoAdded?: Set<string>;
  }
): boolean {
  const effectiveSettings = opts?.nextSettings ?? settings.value;
  const res = PLANNER.planRoute(nextDays, effectiveSettings, lang.value);
  if (!res.ok) {
    editorMessage.value = { text: res.error, bad: true };
    showToast(res.error);
    return false;
  }
  const beforeChain = activeChain.value;
  const diff = computeRouteDiff(beforeChain, res.out, {
    titleZh: opts?.titleZh,
    titleEn: opts?.titleEn,
    skipped: skipped.value,
  });
  const flatNext = new Set(nextDays.flat());
  const nextAuto =
    opts?.nextAutoAdded !== undefined
      ? new Set(opts.nextAutoAdded)
      : new Set([...seaAutoAddedStops.value].filter((id) => flatNext.has(id) && id !== opts?.manualStopId));
  pushUndo();
  batch(() => {
    itineraryRevision++;
    scheduleConflict.value = null;
    if (opts?.nextSettings) settings.value = opts.nextSettings;
    preset.value = opts?.nextPreset ?? 'custom';
    customDays.value = opts?.nextPreset && opts.nextPreset !== 'custom' ? null : nextDays;
    seaAutoAddedStops.value = opts?.nextPreset && opts.nextPreset !== 'custom' ? new Set() : nextAuto;
    branch.value = res.branch;
    skipped.value = new Set();
    if (focusTime != null) currentTime.value = clamp(focusTime, calendar.value.start, calendar.value.end);
    launched.value = true;
    editorMessage.value = notice ? { text: notice, bad: false } : null;
    lastRouteDiff.value = diff;
    routeDiffBannerOpen.value = opts?.showBanner ?? !editorOpen.value;
    if (diff.removedLegs.length > 0) {
      fadingLegs.value = { legs: diff.removedLegs, seq: Date.now() };
    }
  });
  syncUrlHash();
  if (notice) showToast(notice);
  return true;
}

export function undoRouteAction(): void {
  const stack = undoStack.value;
  if (!stack.length) return;
  const prev = stack[stack.length - 1];
  batch(() => {
    itineraryRevision++;
    scheduleConflict.value = null;
    undoStack.value = stack.slice(0, -1);
    preset.value = prev.preset;
    branch.value = prev.branch;
    settings.value = {
      ...prev.settings,
      legTransports: prev.settings.legTransports ? { ...prev.settings.legTransports } : undefined,
    };
    customDays.value = prev.preset === 'custom' ? prev.days : null;
    seaAutoAddedStops.value = new Set(prev.seaAutoAdded || []);
    currentTime.value = clamp(prev.t, calendar.value.start, calendar.value.end);
    editorMessage.value = { text: isNonZhLang(lang.value) ? 'Last change undone' : '已撤销上一步', bad: false };
    lastRouteDiff.value = null;
    routeDiffBannerOpen.value = false;
  });
  syncUrlHash();
}

export function setLegTransport(fromId: string, toId: string, mode: TransportMode): boolean {
  if (scheduleConflict.value) return false;
  const key = `${fromId}->${toId}`;
  const cur = settings.value;
  const nextMap: Record<string, TransportMode> = { ...(cur.legTransports || {}) };
  if (mode === cur.transport) delete nextMap[key];
  else nextMap[key] = mode;
  const nextSettings: TripSettings = {
    ...cur,
    legTransports: Object.keys(nextMap).length ? nextMap : undefined,
  };
  const days = editableDays.value.map((r) => r.slice()) as [string[], string[], string[]];
  const L = lang.value;
  const res = PLANNER.planRoute(days, nextSettings, L);
  const lbl = transportLabel(mode, L);
  if (!res.ok) {
    const pt = res.id ? PLANNER.points.get(res.id) : undefined;
    const auto = autoResolveCustomDays(days, nextSettings, L);
    scheduleConflict.value = {
      baseRevision: itineraryRevision,
      pendingSettings: nextSettings,
      baseDays: days,
      stagedRemovedNames: [],
      conflictStopId: res.id || '',
      conflictStopNameZh: pt ? pt.name_zh : res.id || '未知景点',
      conflictStopNameEn: pt ? pt.name_en : res.id || 'Unknown stop',
      conflictDay: res.d ?? 0,
      reason: res.error,
      autoAdjustedDays: auto.ok ? auto.plan.days : null,
      autoOmittedNames: auto.omitted,
    };
    showToast(res.error, 4200);
    return false;
  }
  return applyCustomDays(
    res.days,
    undefined,
    isNonZhLang(L) ? `Leg switched to ${lbl}` : `本段出行方式已切为「${lbl}」`,
    {
      nextSettings,
      nextPreset: preset.value,
      titleZh: `单段交通调整为 · ${lbl}`,
      titleEn: `Leg transport → ${lbl}`,
      showBanner: false,
    }
  );
}

export function updateSettings(
  patch: Partial<TripSettings>,
  opts?: { noticeZh?: string; noticeEn?: string; titleZh?: string; titleEn?: string }
): boolean {
  if (scheduleConflict.value) return false;
  const cur = settings.value;
  const nextDate = patch.depDate ?? cur.depDate;
  const nextTime = patch.depTime ?? cur.depTime;
  if (!isValidDepDateTime(nextDate, nextTime)) return false;
  const nextParty = patch.party != null ? clamp(Math.round(patch.party), 1, 8) : cur.party;
  const nextSettings: TripSettings = { ...cur, ...patch, depDate: nextDate, depTime: nextTime, party: nextParty };
  const L = lang.value;

  // Protect user-edited custom itineraries: never silently drop stops or resurrect deleted stops!
  if (preset.value === 'custom' && customDays.value) {
    const check = PLANNER.planRoute(customDays.value, nextSettings, L);
    if (!check.ok) {
      const pt = check.id ? PLANNER.points.get(check.id) : undefined;
      const auto = autoResolveCustomDays(customDays.value, nextSettings, L);
      scheduleConflict.value = {
        baseRevision: itineraryRevision,
        pendingSettings: nextSettings,
        baseDays: customDays.value.map((r) => r.slice()) as [string[], string[], string[]],
        stagedRemovedNames: [],
        conflictStopId: check.id || '',
        conflictStopNameZh: pt ? pt.name_zh : check.id || '冲突景点',
        conflictStopNameEn: pt ? pt.name_en : check.id || 'Conflicting stop',
        conflictDay: check.d ?? 0,
        reason: check.error,
        autoAdjustedDays: auto.ok ? auto.plan.days : null,
        autoOmittedNames: auto.omitted,
      };
      return false;
    }
  }

  const beforeChain = activeChain.value;
  pushUndo();
  batch(() => {
    scheduleConflict.value = null;
    settings.value = nextSettings;
    if (opts?.titleZh || opts?.titleEn) {
      const afterChain = activeChain.value;
      lastRouteDiff.value = computeRouteDiff(beforeChain, afterChain, {
        titleZh: opts.titleZh,
        titleEn: opts.titleEn,
        skipped: skipped.value,
      });
      routeDiffBannerOpen.value = false;
    } else {
      lastRouteDiff.value = null;
      routeDiffBannerOpen.value = false;
    }
    if (opts?.noticeZh || opts?.noticeEn) {
      const msg = isNonZhLang(L) ? opts.noticeEn || opts.noticeZh || '' : opts.noticeZh || opts.noticeEn || '';
      if (msg) editorMessage.value = { text: msg, bad: false };
    }
    currentTime.value = clamp(currentTime.value, calendar.value.start, calendar.value.end);
  });
  syncUrlHash();
  if (opts?.noticeZh || opts?.noticeEn) {
    const msg = isNonZhLang(L) ? opts.noticeEn || opts.noticeZh || '' : opts.noticeZh || opts.noticeEn || '';
    if (msg) showToast(msg);
  }
  return true;
}

export function resolveScheduleConflict(action: 'auto' | 'remove' | 'cancel'): void {
  const conf = scheduleConflict.value;
  if (!conf) return;
  const L = lang.value;
  if (action === 'cancel') {
    scheduleConflict.value = null;
    showToast(isNonZhLang(L) ? 'Change cancelled — your edited itinerary is preserved.' : '已取消修改，保留你当前的自定义行程。');
    return;
  }
  // Use the staged working itinerary while resolving consecutive conflicts on the same revision;
  // fall back to live itinerary only if an external mutation invalidated the revision.
  const liveDays = (
    preset.value === 'custom' && customDays.value ? customDays.value : editableDays.value
  ).map((r) => r.slice()) as [string[], string[], string[]];
  const sameRevision = conf.baseRevision === itineraryRevision;
  const workingDays = (sameRevision ? conf.baseDays : liveDays).map((r) => r.slice()) as [string[], string[], string[]];
  const prevRemoved = sameRevision ? conf.stagedRemovedNames : [];

  if (action === 'auto') {
    const resolved = autoResolveCustomDays(workingDays, conf.pendingSettings, L);
    if (!resolved.ok) {
      scheduleConflict.value = null;
      showToast(isNonZhLang(L) ? 'Unable to auto-adjust — please cancel or edit manually.' : '无法自动调整，请取消或手动增删景点。');
      return;
    }
    const allOmitted = [...prevRemoved, ...resolved.omitted];
    const omittedTxt = allOmitted.join('、');
    scheduleConflict.value = null;
    applyCustomDays(
      resolved.plan.days,
      undefined,
      isNonZhLang(L)
        ? `Auto-adjusted while keeping your edits${omittedTxt ? ` (omitted: ${omittedTxt})` : ''}`
        : `已保留你的编辑并自动顺延${omittedTxt ? `（移除冲突：${omittedTxt}）` : ''}`,
      {
        nextSettings: conf.pendingSettings,
        nextPreset: 'custom',
        titleZh: '已自动调整并保留自定义路线',
        titleEn: 'Auto-adjusted (Custom Edits Kept)',
        showBanner: !editorOpen.value,
      }
    );
    return;
  }
  // action === 'remove': accumulate removal of the current conflicting stop in staged workingDays and re-check
  const removedLabel = isNonZhLang(L) ? conf.conflictStopNameEn : conf.conflictStopNameZh;
  const hasStop = Boolean(conf.conflictStopId && workingDays.some((r) => r.includes(conf.conflictStopId)));
  if (!hasStop) {
    scheduleConflict.value = null;
    showToast(isNonZhLang(L) ? 'Cannot resolve conflict by removing this stop — please cancel or edit manually.' : '无法通过移除该景点解决冲突，请取消或手动调整。');
    return;
  }
  const nextDays = workingDays.map((r) => r.filter((id) => id !== conf.conflictStopId)) as [string[], string[], string[]];
  const nextRemoved = [...prevRemoved, removedLabel];
  const check = PLANNER.planRoute(nextDays, conf.pendingSettings, L);
  if (!check.ok) {
    const pt = check.id ? PLANNER.points.get(check.id) : undefined;
    const auto = autoResolveCustomDays(nextDays, conf.pendingSettings, L);
    scheduleConflict.value = {
      baseRevision: conf.baseRevision,
      pendingSettings: conf.pendingSettings,
      baseDays: nextDays,
      stagedRemovedNames: nextRemoved,
      conflictStopId: check.id || '',
      conflictStopNameZh: pt ? pt.name_zh : check.id || '冲突景点',
      conflictStopNameEn: pt ? pt.name_en : check.id || 'Conflicting stop',
      conflictDay: check.d ?? 0,
      reason: check.error,
      autoAdjustedDays: auto.ok ? auto.plan.days : null,
      autoOmittedNames: auto.omitted,
    };
    return;
  }
  const removedSummary = nextRemoved.join('、');
  scheduleConflict.value = null;
  applyCustomDays(
    check.days,
    undefined,
    isNonZhLang(L)
      ? `Removed ${removedSummary} and applied new timing`
      : `已移除冲突景点「${removedSummary}」并应用新设置`,
    {
      nextSettings: conf.pendingSettings,
      nextPreset: 'custom',
      titleZh: `移除冲突景点 · ${removedSummary}`,
      titleEn: `Removed ${removedSummary}`,
      showBanner: !editorOpen.value,
    }
  );
}

export function switchSeaBranch(next: SeaBranchMode): void {
  const beforeChain = activeChain.value;
  const L = lang.value;
  const curDays = customDays.value ?? editableDays.value;
  const targetPlan = resolveSeaBranchPlan(next, curDays, preset.value, settings.value, L);
  if (!targetPlan) {
    showToast(isNonZhLang(L) ? 'Unable to switch branch under current settings' : '当前设置下无法切换该方案，请检查出发时间');
    return;
  }
  pushUndo();
  const titleZh =
    next === 'tonight_shore'
      ? '今晚改在岸上吃（保留其他行程）'
      : next === 'alt'
        ? '全程不坐船 · 岸上吃货线'
        : targetPlan.nextPreset === 'custom'
          ? '保留当前自定义路线'
          : '保留原计划 · 登渔排吃晚饭';
  const titleEn =
    next === 'tonight_shore'
      ? 'Shore dinner tonight (keep other stops)'
      : next === 'alt'
        ? 'No boats all trip · Shore Food'
        : targetPlan.nextPreset === 'custom'
          ? 'Keep custom route'
          : 'Keep original · Tanka Rafts dinner';
  const diff = computeRouteDiff(beforeChain, targetPlan.out, {
    titleZh,
    titleEn,
    skipped: next === 'alt' ? new Set() : skipped.value,
  });
  batch(() => {
    itineraryRevision++;
    scheduleConflict.value = null;
    preset.value = targetPlan.nextPreset;
    branch.value = targetPlan.nextBranch;
    customDays.value = targetPlan.nextPreset === 'custom' ? targetPlan.days : null;
    seaAutoAddedStops.value = targetPlan.nextAutoAdded;
    if (next === 'alt') skipped.value = new Set();
    launched.value = true;
    lastRouteDiff.value = diff;
    routeDiffBannerOpen.value = true;
    if (diff.removedLegs.length > 0) fadingLegs.value = { legs: diff.removedLegs, seq: Date.now() };
  });
  syncUrlHash();
  const b = budget.value;
  showToast(
    next === 'tonight_shore'
      ? isNonZhLang(L)
        ? `Tonight ashore: Pier sunset + night market · ¥${b.lean.total}–${b.comfort.total}`
        : `今晚改在岸上吃：保留其他行程 · ¥${b.lean.total}–${b.comfort.total}`
      : next === 'alt'
        ? isNonZhLang(L)
          ? `No boats all trip (Shore Food) · ¥${b.lean.total}–${b.comfort.total}`
          : `已切换全程不坐船（岸上吃货线）· ¥${b.lean.total}–${b.comfort.total}`
        : isNonZhLang(L)
          ? `${targetPlan.nextPreset === 'custom' ? 'Custom route kept' : 'Original plan restored'} · ¥${b.lean.total}–${b.comfort.total}`
          : `${targetPlan.nextPreset === 'custom' ? '已保留当前自定义路线' : '已恢复原计划（登渔排吃晚饭）'} · ¥${b.lean.total}–${b.comfort.total}`
  );
}

let stampFlashTimer: number | null = null;
export function toggleStampAction(stopId: string, label?: string): boolean {
  const next = new Set(stampedStops.value);
  let added = false;
  if (next.has(stopId)) {
    next.delete(stopId);
    playSoftTick();
  } else {
    next.add(stopId);
    added = true;
    playShipBell();
    const stp = PLANNER.getStop(stopId);
    const info = stp ? getStampInfo(stp) : [stopId, label || stopId];
    stampFlash.value = { code: info[0], zh: info[1], seq: Date.now() };
    if (stampFlashTimer != null) window.clearTimeout(stampFlashTimer);
    stampFlashTimer = window.setTimeout(() => {
      stampFlash.value = null;
      stampFlashTimer = null;
    }, 1500);
  }
  stampedStops.value = next;
  saveStoredStamps(next);
  if (label) {
    showToast(
      added
        ? isNonZhLang(lang.value)
          ? `⚓ Stamped: ${label}`
          : `⚓ 已盖航海印章：${label}`
        : isNonZhLang(lang.value)
          ? `Removed stamp: ${label}`
          : `已取消印章：${label}`
    );
  }
  return added;
}

export function clearStampsAction(): void {
  stampedStops.value = new Set();
  saveStoredStamps(stampedStops.value);
  showToast(isNonZhLang(lang.value) ? 'Cleared all port stamps' : '已清空航海集章');
}

export function addPoiToItinerary(poiId: string, dayIdx: 0 | 1 | 2): boolean {
  const poi = POIS_DATA.find((p) => p.id === poiId);
  const res = PLANNER.insertStop(editableDays.value, poiId, settings.value, { day: dayIdx, lang: lang.value });
  if (!res.ok) {
    showToast(res.error);
    return false;
  }
  const title = poi ? (isNonZhLang(lang.value) ? poi.name_en : poi.name_zh) : poiId;
  return applyCustomDays(
    res.days,
    undefined,
    isNonZhLang(lang.value) ? `Added ${title} to Day ${dayIdx + 1}` : `已将「${title}」加入 D${dayIdx + 1}`,
    { manualStopId: poiId }
  );
}

let activeTimelineAnimCancel: (() => void) | null = null;
let activeCruiseSeek: ((t: number, dwellMs?: number) => void) | null = null;

export function registerTimelineAnim(cancel: (() => void) | null): void {
  if (activeTimelineAnimCancel && activeTimelineAnimCancel !== cancel) {
    activeTimelineAnimCancel();
  }
  activeTimelineAnimCancel = cancel;
}

export function registerCruiseSeek(seek: ((t: number, dwellMs?: number) => void) | null): void {
  activeCruiseSeek = seek;
}

export function setTimeClamped(t: number, openStopTab = false, fromAnim = false): void {
  if (!fromAnim && activeTimelineAnimCancel) {
    const fn = activeTimelineAnimCancel;
    activeTimelineAnimCancel = null;
    fn();
  }
  const cal = calendar.value;
  const clamped = clamp(t, cal.start, cal.end);
  batch(() => {
    currentTime.value = clamped;
    cruiseHudTime.value = clamped;
    if (openStopTab) tab.value = 'stop';
    launched.value = true;
  });
  if (!fromAnim && cruiseOn.value && activeCruiseSeek) {
    activeCruiseSeek(clamped, openStopTab ? 900 : 280);
  }
}

export function goToStop(id: string): void {
  const hit = activeChain.value.find((c) => c.type !== 'leg' && c.x.id === id);
  if (!hit || hit.type === 'leg') return;
  const target =
    hit.type === 'night'
      ? hit.x.start
      : hit.x.kind === 'origin'
        ? calendar.value.start
        : hit.x.visitStart ?? hit.x.arrive;
  setTimeClamped(target, true);
}

export function stepStop(dir: -1 | 1): void {
  const stops = activeChain.value.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop');
  if (!stops.length) return;
  const t = cruiseOn.value ? cruiseHudTime.value : currentTime.value;
  let idx = stops.findIndex((c) => t >= c.a && t <= c.b);
  let next: number;
  if (idx >= 0) {
    next = clamp(idx + dir, 0, stops.length - 1);
  } else {
    const firstAfter = stops.findIndex((c) => c.a > t);
    if (firstAfter < 0) {
      next = dir > 0 ? stops.length - 1 : Math.max(0, stops.length - 2);
    } else {
      next = dir > 0 ? firstAfter : Math.max(0, firstAfter - 1);
    }
  }
  const s = stops[next].x;
  setTimeClamped(s.kind === 'origin' ? calendar.value.start : s.visitStart ?? s.arrive, true);
}

export function hydrateFromUrl(): { isLive: boolean; targetStopId?: string } {
  const parsed = parseUrlState(location.search, location.hash, PLANNER);
  let isLive = false;
  batch(() => {
    if (parsed.offline) {
      forcedOffline.value = true;
      onlineHdTiles.value = false;
    }
    if (parsed.present) {
      presentationMode.value = true;
      launched.value = true;
    }
    if (parsed.lang) lang.value = parsed.lang;
    if (parsed.basemap) basemap.value = parsed.basemap;
    if (parsed.tier) tier.value = parsed.tier;
    if (parsed.tab) tab.value = parsed.tab;
    if (parsed.transport || parsed.party || parsed.hasValidDep || parsed.legTransports) {
      settings.value = {
        depDate: parsed.depDate ?? DEFAULT_DEP_DATE,
        depTime: parsed.depTime ?? DEFAULT_DEP_TIME,
        transport: (parsed.transport ?? 'taxi') as TransportMode,
        party: parsed.party ?? 2,
        legTransports: parsed.legTransports,
      };
    }
    if (parsed.preset === 'custom' && parsed.customDays) {
      itineraryRevision++;
      preset.value = 'custom';
      customDays.value = parsed.customDays;
      if (parsed.branch) branch.value = parsed.branch;
      seaAutoAddedStops.value = new Set(parsed.seaAutoAdded);
      restoredSharedRoute.value = true;
      launched.value = true;
    } else if (parsed.preset && parsed.preset !== 'custom') {
      preset.value = parsed.preset;
      if (parsed.branch) branch.value = parsed.branch;
      if (parsed.hasValidDep || parsed.party || parsed.transport || parsed.preset !== 'classic') {
        restoredSharedRoute.value = true;
        launched.value = true;
      }
    } else if (parsed.branch === 'alt') {
      preset.value = 'classic';
      branch.value = 'alt';
      restoredSharedRoute.value = true;
      launched.value = true;
    }

    const cal = calendar.value;
    let t = cal.start;
    const bj = beijingNowParts(new Date());
    const liveDayIdx = cal.isoDates.indexOf(bj.iso);
    const wantLive = !parsed.timeStr && !parsed.stopId && (parsed.live || (!parsed.demo && parsed.hasValidDep && liveDayIdx >= 0));
    if (wantLive) {
      const dIdx = liveDayIdx >= 0 ? liveDayIdx : 1;
      t = clamp(dIdx * 1440 + bj.minutes, cal.start, cal.end);
      isLive = true;
      launched.value = true;
      tab.value = 'stop';
    }
    if (parsed.stopId) {
      const hit = activeChain.value.find((c) => (c.type === 'stop' || c.type === 'gate') && c.x.id === parsed.stopId);
      if (hit && (hit.type === 'stop' || hit.type === 'gate')) {
        t = hit.x.visitStart ?? hit.x.arrive;
        tab.value = 'stop';
        launched.value = true;
      }
    }
    if (parsed.timeStr) {
      const pt = parseT(parsed.timeStr, cal.dayLabels, cal.start, cal.end);
      if (pt != null) {
        t = pt;
        tab.value = 'stop';
        launched.value = true;
      }
    }
    if (parsed.sheet) {
      sheet.value = parsed.sheet;
      launched.value = true;
    }
    currentTime.value = t;
    cruiseHudTime.value = t;
  });
  hashWriteBlocked = false;
  if (isLive) {
    const label = fmtT(currentTime.value, calendar.value.dayLabels);
    showToast(isNonZhLang(lang.value) ? `📍 Live Mode (Beijing time): ${label}` : `📍 当天实时模式（北京时间）：${label}`, 5000);
  }
  return { isLive, targetStopId: parsed.stopId };
}
