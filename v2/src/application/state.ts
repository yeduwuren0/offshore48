import { signal, computed, batch } from '@preact/signals';
import routeRaw from '../generated/route.json';
import poisRaw from '../generated/pois.json';
import geoRaw from '../generated/geo.json';
import type {
  BasemapMode,
  BudgetTier,
  ChainItem,
  Lang,
  PackedGeo,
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
import { beijingNowParts, buildTripCalendar, clamp, fmtT, parseT } from '../core/time';
import { parseUrlState, serializeUrlHash } from '../core/serialization';
import { getStampInfo } from '../core/studio';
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

export type SheetName = 'cost' | 'check' | 'pass' | 'postcard' | 'photos' | 'card' | 'tide' | 'settings' | null;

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
  t: number;
}

export const lang = signal<Lang>('bi');
export const basemap = signal<BasemapMode>('chart');
export const onlineHdTiles = signal<boolean>(true);
export const tier = signal<BudgetTier>('lean');
export const tab = signal<'log' | 'stop' | 'explore'>('log');
export const sheet = signal<SheetName>(null);
export const cardStopId = signal<string | null>(null);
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
export const skipped = signal<Set<string>>(new Set());
export const currentTime = signal<number>(ROUTE_DATA.meta.start);
export const tickedChecks = signal<Set<string>>(new Set());
export const toastMsg = signal<string | null>(null);
export const userLoc = signal<UserLocation | null>(null);
export const offlineReady = signal<boolean>(false);
export const undoStack = signal<UndoSnapshot[]>([]);
export const lightboxState = signal<{ stopId: string; index: number } | null>(null);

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
export const otaReceiptOpen = signal<boolean>(false);
export const nightfallVerse = signal<boolean>(false);

// Cruise HUD state (updated at <= 6 Hz during playback so Preact stays light)
export const cruiseOn = signal<boolean>(false);
export const cruiseSpeed = signal<0.5 | 1 | 2>(1);
export const cruiseFollow = signal<boolean>(true);
export const cruiseHudTime = signal<number>(ROUTE_DATA.meta.start);

export const calendar = computed(() => buildTripCalendar(settings.value.depDate, settings.value.depTime, ROUTE_DATA.meta));

export const activePlan = computed(() => {
  const s = settings.value;
  const p = preset.value;
  const b = branch.value;
  const l = lang.value;
  if (p === 'custom' && customDays.value) {
    const res = PLANNER.planRoute(customDays.value, s, l);
    if (res.ok) return res;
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
export const currentItem = computed<ChainItem>(() => itemAt(activeChain.value, currentTime.value));

export const focusStop = computed<Stop>(() => {
  const it = currentItem.value;
  if (it.type === 'stop' || it.type === 'gate') return it.x;
  const ch = activeChain.value;
  if (it.type === 'leg') {
    const dest = ch.find((c) => (c.type === 'stop' || c.type === 'gate') && c.x.id === it.x.to);
    if (dest && (dest.type === 'stop' || dest.type === 'gate')) return dest.x;
  }
  const firstStop = ch.find((c) => c.type === 'stop');
  return firstStop && firstStop.type === 'stop' ? firstStop.x : ROUTE_DATA.stops[0];
});

let toastTimer: number | null = null;
export function showToast(msg: string, ms = 3600): void {
  toastMsg.value = msg;
  if (toastTimer != null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastMsg.value = null;
    toastTimer = null;
  }, ms);
}

let hashWriteBlocked = true;
export function syncUrlHash(): void {
  if (hashWriteBlocked || typeof history === 'undefined') return;
  const h = serializeUrlHash({
    lang: lang.value,
    basemap: basemap.value,
    preset: preset.value,
    days: editableDays.value,
    depDate: settings.value.depDate,
    depTime: settings.value.depTime,
    defaultDepDate: DEFAULT_DEP_DATE,
    defaultDepTime: DEFAULT_DEP_TIME,
    transport: settings.value.transport,
    party: settings.value.party,
    tier: tier.value,
    tab: tab.value === 'explore' ? 'log' : tab.value,
    sheet: sheet.value === 'tide' || sheet.value === 'settings' ? null : sheet.value,
  });
  try {
    history.replaceState(null, '', location.pathname + location.search + h);
  } catch {
    // ignore restricted file:// history errors
  }
}

export function pushUndo(): void {
  const snap: UndoSnapshot = {
    preset: preset.value,
    days: editableDays.value.map((r) => r.slice()) as [string[], string[], string[]],
    branch: branch.value,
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
    preset.value = name;
    branch.value = res.branch;
    customDays.value = null;
    skipped.value = new Set();
    currentTime.value = calendar.value.start;
    tab.value = 'log';
    if (!keepLaunch) launched.value = true;
  });
  syncUrlHash();
  const stopsCount = res.days.flat().length;
  const b = budget.value;
  const lbl =
    lang.value === 'en'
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
  showToast(`${lbl} · ${stopsCount} ${lang.value === 'en' ? 'stops' : '站'} · ¥${b.lean.total}–${b.comfort.total}`);
}

export function applyCustomDays(nextDays: [string[], string[], string[]], focusTime?: number, notice?: string): boolean {
  const res = PLANNER.planRoute(nextDays, settings.value, lang.value);
  if (!res.ok) {
    editorMessage.value = { text: res.error, bad: true };
    showToast(res.error);
    return false;
  }
  pushUndo();
  batch(() => {
    preset.value = 'custom';
    customDays.value = nextDays;
    branch.value = res.branch;
    skipped.value = new Set();
    if (focusTime != null) currentTime.value = clamp(focusTime, calendar.value.start, calendar.value.end);
    launched.value = true;
    editorMessage.value = notice ? { text: notice, bad: false } : null;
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
    undoStack.value = stack.slice(0, -1);
    preset.value = prev.preset;
    branch.value = prev.branch;
    customDays.value = prev.preset === 'custom' ? prev.days : null;
    currentTime.value = clamp(prev.t, calendar.value.start, calendar.value.end);
    editorMessage.value = { text: lang.value === 'en' ? 'Last change undone' : '已撤销上一步', bad: false };
  });
  syncUrlHash();
}

export function updateSettings(patch: Partial<TripSettings>): void {
  batch(() => {
    settings.value = { ...settings.value, ...patch };
    undoStack.value = [];
    currentTime.value = clamp(currentTime.value, calendar.value.start, calendar.value.end);
  });
  syncUrlHash();
}

export function switchSeaBranch(next: 'main' | 'alt'): void {
  pushUndo();
  batch(() => {
    if (next === 'alt') {
      preset.value = 'windy';
      branch.value = 'alt';
      customDays.value = null;
    } else {
      preset.value = 'classic';
      branch.value = 'main';
      customDays.value = null;
    }
    launched.value = true;
  });
  syncUrlHash();
  showToast(
    next === 'alt'
      ? lang.value === 'en'
        ? 'Switched to windy-day shoreline plan'
        : '已切至风浪日岸上备选线'
      : lang.value === 'en'
        ? 'Switched to calm-sea offshore plan'
        : '已切回风平浪静出海主线'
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
        ? lang.value === 'en'
          ? `⚓ Stamped: ${label}`
          : `⚓ 已盖航海印章：${label}`
        : lang.value === 'en'
          ? `Removed stamp: ${label}`
          : `已取消印章：${label}`
    );
  }
  return added;
}

export function clearStampsAction(): void {
  stampedStops.value = new Set();
  saveStoredStamps(stampedStops.value);
  showToast(lang.value === 'en' ? 'Cleared all port stamps' : '已清空航海集章');
}

export function addPoiToItinerary(poiId: string, dayIdx: 0 | 1 | 2): boolean {
  const poi = POIS_DATA.find((p) => p.id === poiId);
  const res = PLANNER.insertStop(editableDays.value, poiId, settings.value, { day: dayIdx, lang: lang.value });
  if (!res.ok) {
    showToast(res.error);
    return false;
  }
  const title = poi ? (lang.value === 'en' ? poi.name_en : poi.name_zh) : poiId;
  return applyCustomDays(
    res.days,
    undefined,
    lang.value === 'en' ? `Added ${title} to Day ${dayIdx + 1}` : `已将「${title}」加入 D${dayIdx + 1}`
  );
}

export function setTimeClamped(t: number, openStopTab = false): void {
  const cal = calendar.value;
  batch(() => {
    currentTime.value = clamp(t, cal.start, cal.end);
    cruiseHudTime.value = currentTime.value;
    if (openStopTab) tab.value = 'stop';
    launched.value = true;
  });
}

export function goToStop(id: string): void {
  const hit = activeChain.value.find((c) => (c.type === 'stop' || c.type === 'gate') && c.x.id === id);
  if (!hit || (hit.type !== 'stop' && hit.type !== 'gate')) return;
  const target = hit.x.kind === 'origin' ? calendar.value.start : hit.x.visitStart ?? hit.x.arrive;
  setTimeClamped(target, true);
}

export function stepStop(dir: -1 | 1): void {
  const stops = activeChain.value.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop');
  if (!stops.length) return;
  const t = currentTime.value;
  let idx = stops.findIndex((c) => t >= c.a && t <= c.b);
  if (idx < 0) idx = stops.findIndex((c) => c.a > t) - (dir > 0 ? 1 : 0);
  const next = clamp(idx + dir, 0, stops.length - 1);
  const s = stops[next].x;
  setTimeClamped(s.kind === 'origin' ? calendar.value.start : s.visitStart ?? s.arrive, true);
}

export function hydrateFromUrl(): { isLive: boolean; targetStopId?: string } {
  const parsed = parseUrlState(location.search, location.hash, PLANNER);
  let isLive = false;
  batch(() => {
    if (parsed.lang) lang.value = parsed.lang;
    if (parsed.basemap) basemap.value = parsed.basemap;
    if (parsed.tier) tier.value = parsed.tier;
    if (parsed.tab) tab.value = parsed.tab;
    if (parsed.transport || parsed.party || parsed.hasValidDep) {
      settings.value = {
        depDate: parsed.depDate ?? DEFAULT_DEP_DATE,
        depTime: parsed.depTime ?? DEFAULT_DEP_TIME,
        transport: (parsed.transport ?? 'taxi') as TransportMode,
        party: parsed.party ?? 2,
      };
    }
    if (parsed.preset === 'custom' && parsed.customDays) {
      preset.value = 'custom';
      customDays.value = parsed.customDays;
    } else if (parsed.preset && parsed.preset !== 'custom') {
      preset.value = parsed.preset;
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
    showToast(lang.value === 'en' ? `📍 Live Mode (Beijing time): ${label}` : `📍 当天实时模式（北京时间）：${label}`, 5000);
  }
  return { isLive, targetStopId: parsed.stopId };
}
