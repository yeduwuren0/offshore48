import { itemAt, legBearingAt, legCoordAt, legDistanceKm, legProgress } from '../core/planner';
import { clamp } from '../core/time';
import type { Leg } from '../core/types';
import {
  activeChain,
  arrivalPopup,
  calendar,
  cruiseFollow,
  cruiseHudTime,
  cruiseOn,
  cruiseSpeed,
  currentTime,
  launched,
  registerCruiseSeek,
  sheet,
  tab,
} from './state';

export interface CruiseFramePayload {
  t: number;
  dt: number;
  coord: [number, number];
  zoom: number;
  follow: boolean;
  isLeg: boolean;
  itemChanged: boolean;
  mode: Leg['mode'] | 'stop';
  bearing: number;
  legProgress: number;
  arrivedStopId?: string;
}

const DWELL_MS = 1800;

/** Pull back mid-leg for context, then approach the destination at street scale. */
export function cruiseZoom(km: number, mode: Leg['mode'], progress: number): number {
  const shore = mode === 'ferry' || mode === 'cable';
  const close = shore ? 14.3 : 13.8;
  const wide = clamp(close - Math.log2(1 + Math.max(0, km)) * (shore ? 0.57 : 0.65), 10.9, close);
  const arc = Math.sin(Math.PI * clamp(progress, 0, 1));
  return close + (wide - close) * arc * arc;
}

/**
 * Independent 60fps cruise clock.
 * Calls `onFrame` on every rAF to drive MapLibre camera + DOM marker imperatively,
 * while throttling Preact Signal updates to ~6 Hz (plus instant stop-boundary transitions).
 */
export class CruiseController {
  private raf = 0;
  private lastTs = 0;
  private dwellUntil = 0;
  private lastSignalAt = 0;
  private lastItemKey = '';
  private simT = 840;
  private readonly onFrame: (payload: CruiseFramePayload) => void;
  private readonly onStopFinish: () => void;

  constructor(onFrame: (payload: CruiseFramePayload) => void, onStopFinish: () => void) {
    this.onFrame = onFrame;
    this.onStopFinish = onStopFinish;
  }

  private nextEdge(t: number): number | null {
    let best: number | null = null;
    for (const it of activeChain.value) {
      if (it.a > t + 1e-6 && (best == null || it.a < best)) best = it.a;
    }
    return best;
  }

  start(): void {
    if (cruiseOn.value) return;
    const cal = calendar.value;
    if (currentTime.value >= cal.end - 1) currentTime.value = cal.start;
    this.simT = currentTime.value;
    this.lastTs = performance.now();
    this.dwellUntil = this.lastTs + 600;
    this.lastSignalAt = 0;
    this.lastItemKey = '';
    sheet.value = null;
    launched.value = true;
    // Playback must not replace an open search with the stop card.
    if (tab.value !== 'explore') tab.value = 'stop';
    cruiseFollow.value = true;
    cruiseOn.value = true;
    registerCruiseSeek((t, dwellMs) => this.seekTo(t, dwellMs));
    this.raf = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (!cruiseOn.value) return;
    registerCruiseSeek(null);
    cruiseOn.value = false;
    if (this.raf) cancelAnimationFrame(this.raf);
    this.raf = 0;
    currentTime.value = this.simT;
    cruiseHudTime.value = this.simT;
  }

  toggle(): void {
    if (cruiseOn.value) this.stop();
    else this.start();
  }

  seekTo(t: number, dwellMs = 0): void {
    const cal = calendar.value;
    this.simT = clamp(t, cal.start, cal.end);
    this.dwellUntil = dwellMs > 0 ? performance.now() + dwellMs : 0;
    this.lastSignalAt = performance.now();
    this.lastItemKey = '';
  }

  jumpNext(): void {
    const edge = this.nextEdge(this.simT);
    if (edge == null) return;
    this.simT = edge;
    this.dwellUntil = performance.now() + 900;
    this.lastItemKey = '';
    currentTime.value = edge;
    cruiseHudTime.value = edge;
  }

  private tick = (now: number): void => {
    if (!cruiseOn.value) return;
    const dt = Math.min(64, now - this.lastTs);
    this.lastTs = now;
    const ch = activeChain.value;
    const cal = calendar.value;
    const spd = cruiseSpeed.value;
    const cur = itemAt(ch, this.simT);

    if (now >= this.dwellUntil) {
      let minPerMs: number;
      if (cur.type === 'leg') {
        const durMs = clamp(2400 + legDistanceKm(cur.x) * 180, 2400, 4400);
        minPerMs = Math.max(0.002, (cur.b - cur.a) / durMs);
      } else if (cur.type === 'night') {
        minPerMs = Math.max(0.05, (cur.b - cur.a) / 1400);
      } else {
        minPerMs = Math.max(0.01, (cur.b - cur.a) / 1300);
      }
      const adv = dt * minPerMs * spd;
      const edge = this.nextEdge(this.simT);
      if (edge != null && this.simT + adv >= edge) {
        this.simT = edge;
        if (itemAt(ch, edge).type === 'stop') this.dwellUntil = now + DWELL_MS / spd;
      } else {
        this.simT = Math.min(cal.end, this.simT + adv);
      }
    }

    const it = itemAt(ch, this.simT);
    const key = `${it.type}:${it.x.id}`;
    const crossedItem = key !== this.lastItemKey;
    if (crossedItem) {
      this.lastItemKey = key;
      currentTime.value = this.simT;
      cruiseHudTime.value = this.simT;
      this.lastSignalAt = now;
    } else if (now - this.lastSignalAt >= 160) {
      cruiseHudTime.value = this.simT;
      this.lastSignalAt = now;
    }

    let coord: [number, number];
    let zoom = 12.6;
    let mode: Leg['mode'] | 'stop' = 'stop';
    let bearing = 0;
    let lProg = 0;
    let arrivedStopId: string | undefined;

    if (it.type === 'leg') {
      const km = legDistanceKm(it.x);
      lProg = legProgress(it.x, this.simT);
      coord = legCoordAt(it.x, lProg);
      bearing = legBearingAt(it.x, lProg);
      mode = it.x.mode;
      zoom = cruiseZoom(km, mode, lProg);
    } else if (it.type === 'night') {
      coord = [it.x.coord.wgs84.lng, it.x.coord.wgs84.lat];
      zoom = 11.6;
    } else {
      coord = [it.x.coord.wgs84.lng, it.x.coord.wgs84.lat];
      // Steady target zoom throughout the stop stay (avoid mid-stop zoom snap-back / tile-boundary flicker)
      zoom = it.x.kind === 'origin' || it.x.kind === 'end' ? 11.4 : 13.8;
      if (crossedItem && it.x.kind === 'stop') {
        arrivedStopId = it.x.id;
        arrivalPopup.value = { stopId: it.x.id, seq: Date.now() };
      }
    }

    this.onFrame({
      t: this.simT,
      dt,
      coord,
      zoom: Math.round(zoom * 100) / 100,
      follow: cruiseFollow.value,
      isLeg: it.type === 'leg',
      itemChanged: crossedItem,
      mode,
      bearing,
      legProgress: lProg,
      arrivedStopId,
    });

    if (this.simT >= cal.end) {
      this.stop();
      this.onStopFinish();
      return;
    }
    this.raf = requestAnimationFrame(this.tick);
  };
}
