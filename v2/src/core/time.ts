import type { HoursSpec, RouteMeta, Stop, SunDay } from './types';

export const pad = (n: number): string => String(n).padStart(2, '0');
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const hm = (s: string): number => {
  const [a, b] = s.split(':');
  return Number(a) * 60 + Number(b);
};
export const tod = (t: number): number => ((Math.round(t) % 1440) + 1440) % 1440;
export const hhmm = (t: number): string => {
  const r = tod(t);
  return `${pad(Math.floor(r / 60))}:${pad(r % 60)}`;
};
export const dayOf = (t: number): 0 | 1 | 2 => clamp(Math.floor(Math.round(t) / 1440), 0, 2) as 0 | 1 | 2;

export const WEEK_CODES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const;
export const WEEK_ISO = [7, 1, 2, 3, 4, 5, 6] as const;

export function isValidDepDateTime(dateStr: string, timeStr: string): boolean {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  const tm = /^(\d{2}):(\d{2})$/.exec(timeStr);
  if (!dm || !tm) return false;
  const yy = Number(dm[1]), mm = Number(dm[2]), dd = Number(dm[3]);
  const hh = Number(tm[1]), mi = Number(tm[2]);
  if (yy < 2020 || yy > 2035 || mm < 1 || mm > 12 || dd < 1 || dd > 31 || hh > 23 || mi > 59) return false;
  const chk = new Date(Date.UTC(yy, mm - 1, dd));
  return chk.getUTCFullYear() === yy && chk.getUTCMonth() === mm - 1 && chk.getUTCDate() === dd;
}

export function beijingNowParts(dt: Date = new Date()): { iso: string; minutes: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Shanghai',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(dt);
    const get = (k: string) => parts.find((p) => p.type === k)?.value ?? '00';
    const hh = Number(get('hour')) % 24;
    const mm = Number(get('minute'));
    return { iso: `${get('year')}-${get('month')}-${get('day')}`, minutes: hh * 60 + mm };
  } catch {
    const u8 = new Date(dt.getTime() + 8 * 3600_000);
    return {
      iso: `${u8.getUTCFullYear()}-${pad(u8.getUTCMonth() + 1)}-${pad(u8.getUTCDate())}`,
      minutes: u8.getUTCHours() * 60 + u8.getUTCMinutes(),
    };
  }
}

export function doyOfUtc(dt: Date): number {
  const jan1 = Date.UTC(dt.getUTCFullYear(), 0, 1);
  return Math.floor((dt.getTime() - jan1) / 86_400_000) + 1;
}

export function solarForDate(isoStr: string, dt: Date, meta: RouteMeta): SunDay {
  const baseHit = meta.sun.days?.find((d) => d.date === isoStr);
  if (baseHit) return { ...baseHit };
  const doy = doyOfUtc(dt);
  const lat = ((meta.sun.lat ?? 18.4) * Math.PI) / 180;
  const lng = meta.sun.lng ?? 110.0;
  const gamma = ((2 * Math.PI) / 365) * (doy - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);
  const ha =
    (Math.acos(
      clamp(Math.cos((90.833 * Math.PI) / 180) / (Math.cos(lat) * Math.cos(decl)) - Math.tan(lat) * Math.tan(decl), -1, 1)
    ) *
      180) /
    Math.PI;
  const riseMin = Math.round(720 - 4 * (lng + ha) - eqTime + 480);
  const setMin = Math.round(720 - 4 * (lng - ha) - eqTime + 480);
  const fmtM = (m: number) => `${pad(Math.floor(clamp(m, 0, 1439) / 60))}:${pad(clamp(m, 0, 1439) % 60)}`;
  return { date: isoStr, sunrise: fmtM(riseMin), sunset: fmtM(setMin) };
}

export interface TripCalendar {
  start: number;
  end: number;
  weekdays: [number, number, number];
  dayLabels: [string, string, string];
  dates: [string, string, string];
  isoDates: [string, string, string];
  sunDays: [SunDay, SunDay, SunDay];
}

export function buildTripCalendar(depDate: string, depTime: string, meta: RouteMeta): TripCalendar {
  const valid = isValidDepDateTime(depDate, depTime);
  const useDate = valid ? depDate : meta.reference_weekend.fri;
  const useTime = valid ? depTime : hhmm(meta.start);
  const [yy, mm, dd] = useDate.split('-').map(Number);
  const d0 = new Date(Date.UTC(yy, mm - 1, dd));
  const start = hm(useTime);
  const end = start + 2880;
  const weekdays: number[] = [];
  const dayLabels: string[] = [];
  const dates: string[] = [];
  const isoDates: string[] = [];
  const sunDays: SunDay[] = [];
  for (let k = 0; k < 3; k++) {
    const dk = new Date(d0.getTime() + k * 86_400_000);
    const iso = `${dk.getUTCFullYear()}-${pad(dk.getUTCMonth() + 1)}-${pad(dk.getUTCDate())}`;
    isoDates.push(iso);
    dates.push(iso.slice(5).replace('-', '·'));
    weekdays.push(WEEK_ISO[dk.getUTCDay()]);
    dayLabels.push(WEEK_CODES[dk.getUTCDay()]);
    sunDays.push(solarForDate(iso, dk, meta));
  }
  return {
    start,
    end,
    weekdays: weekdays as [number, number, number],
    dayLabels: dayLabels as [string, string, string],
    dates: dates as [string, string, string],
    isoDates: isoDates as [string, string, string],
    sunDays: sunDays as [SunDay, SunDay, SunDay],
  };
}

export function fmtT(t: number, dayLabels: readonly string[]): string {
  return `${dayLabels[dayOf(t)]} ${hhmm(t)}`;
}

export function parseT(s: string, dayLabels: readonly string[], start: number, end: number): number | null {
  const m = /^(SUN|MON|TUE|WED|THU|FRI|SAT)-(\d{1,2}):(\d{2})$/i.exec(s);
  if (!m) return null;
  const d = dayLabels.indexOf(m[1].toUpperCase());
  if (d < 0) return null;
  const hh = Number(m[2]), mi = Number(m[3]);
  if (hh > 23 || mi > 59) return null;
  return clamp(d * 1440 + hh * 60 + mi, start, end);
}

export function openAt(h: HoursSpec, t: number, weekdays: readonly number[]): boolean {
  const baseDay = Math.floor(t / 1440);
  for (const d of [baseDay, baseDay - 1]) {
    if (d < 0 || d > 2) continue;
    const td = t - d * 1440;
    if ((h.closed_weekdays || []).includes(weekdays[d])) continue;
    for (const [o, c] of h.intervals) {
      if (o <= td && td < c) return true;
    }
  }
  return false;
}

function mergedOpenSpans(h: HoursSpec, weekdays: readonly number[]): [number, number][] {
  const wk = weekdays.join(',');
  if (h._wkKey === wk && h._mergedSpans) return h._mergedSpans;
  const closed = h.closed_weekdays || [];
  const raw: [number, number][] = [];
  for (let d = 0; d <= 2; d++) {
    if (closed.includes(weekdays[d])) continue;
    const base = d * 1440;
    for (const [o, c] of h.intervals) {
      const a = Math.max(0, o);
      const b = Math.min(2880, c);
      if (b > a) raw.push([base + a, base + b]);
    }
  }
  raw.sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  const merged: [number, number][] = [];
  for (const sp of raw) {
    const last = merged[merged.length - 1];
    if (last && sp[0] <= last[1]) {
      if (sp[1] > last[1]) last[1] = sp[1];
    } else {
      merged.push([sp[0], sp[1]]);
    }
  }
  h._wkKey = wk;
  h._mergedSpans = merged;
  return merged;
}

/** O(k) interval-arithmetic nextEdge — 100% equivalent to minute-by-minute scan over [ceil(t), t + 2880). */
export function nextEdge(h: HoursSpec, t: number, wantOpen: boolean, weekdays: readonly number[]): number | null {
  const u0 = Math.ceil(t);
  const limit = t + 2 * 1440;
  if (u0 >= limit) return null;
  const spans = mergedOpenSpans(h, weekdays);
  if (wantOpen) {
    for (let i = 0; i < spans.length; i++) {
      const [a, b] = spans[i];
      if (b <= u0) continue;
      const u = u0 > a ? u0 : Math.ceil(a);
      if (u >= limit) return null;
      if (u < b) return u;
    }
    return null;
  }
  let u = u0;
  for (let i = 0; i < spans.length; i++) {
    const [a, b] = spans[i];
    if (b <= u) continue;
    if (a > u) return u < limit ? u : null;
    u = Math.ceil(b);
    if (u >= limit) return null;
  }
  return u < limit ? u : null;
}

export interface StopStatus {
  kind: 'always' | 'open' | 'expected' | 'closed' | 'lastEntry';
  open: boolean;
  est?: boolean;
  next?: number | null;
  until?: number | null;
  closeIn?: number | null;
  soon?: boolean;
  closeAt?: number | null;
}

export function stopStatus(s: Stop, t: number, weekdays: readonly number[]): StopStatus {
  if (!s.hours || s.kind === 'origin' || s.kind === 'end') return { kind: 'always', open: true };
  const h = s.hours;
  const open = openAt(h, t, weekdays);
  const est = h.confidence === 'estimate';
  if (!open) return { kind: 'closed', open: false, est, next: nextEdge(h, t, true, weekdays) };
  if (h.last_entry != null && tod(t) > h.last_entry) {
    return { kind: 'lastEntry', open: false, est, until: nextEdge(h, t, false, weekdays) };
  }
  const close = nextEdge(h, t, false, weekdays);
  const left = close == null ? null : Math.max(1, Math.round(close - t));
  return { kind: est ? 'expected' : 'open', open: true, est, closeIn: left, soon: left != null && left <= 60, closeAt: close };
}
