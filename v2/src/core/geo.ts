import type { PackedGeo, UnpackedGeo } from './types';

export function haversineKm(lng1: number, lat1: number, lng2: number, lat2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const la1 = (lat1 * Math.PI) / 180;
  const la2 = (lat2 * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

export function wgsToGcj(lng: number, lat: number): { lat: number; lng: number } {
  const a = 6378245.0;
  const ee = 0.006693421622965943;
  const pi = Math.PI;
  let dLat =
    -100 + 2 * (lng - 105) + 3 * (lat - 35) + 0.2 * (lat - 35) ** 2 +
    0.1 * (lng - 105) * (lat - 35) + 0.2 * Math.sqrt(Math.abs(lng - 105));
  dLat += ((20 * Math.sin(6 * (lng - 105) * pi) + 20 * Math.sin(2 * (lng - 105) * pi)) * 2) / 3;
  dLat += ((20 * Math.sin((lat - 35) * pi) + 40 * Math.sin(((lat - 35) / 3) * pi)) * 2) / 3;
  dLat += ((160 * Math.sin(((lat - 35) / 12) * pi) + 320 * Math.sin(((lat - 35) * pi) / 30)) * 2) / 3;
  let dLng =
    300 + (lng - 105) + 2 * (lat - 35) + 0.1 * (lng - 105) ** 2 +
    0.1 * (lng - 105) * (lat - 35) + 0.1 * Math.sqrt(Math.abs(lng - 105));
  dLng += ((20 * Math.sin(6 * (lng - 105) * pi) + 20 * Math.sin(2 * (lng - 105) * pi)) * 2) / 3;
  dLng += ((20 * Math.sin((lng - 105) * pi) + 40 * Math.sin(((lng - 105) / 3) * pi)) * 2) / 3;
  dLng += ((150 * Math.sin(((lng - 105) / 12) * pi) + 300 * Math.sin(((lng - 105) / 30) * pi)) * 2) / 3;
  const rLat = (lat / 180) * pi;
  let m = Math.sin(rLat);
  m = 1 - ee * m * m;
  const sm = Math.sqrt(m);
  dLat = (dLat * 180) / (((a * (1 - ee)) / (m * sm)) * pi);
  dLng = (dLng * 180) / ((a / sm) * Math.cos(rLat) * pi);
  return { lat: +(lat + dLat).toFixed(6), lng: +(lng + dLng).toFixed(6) };
}

export function decodePoly(str: string): [number, number][] {
  const out: [number, number][] = [];
  let idx = 0;
  let x = 0;
  let y = 0;
  while (idx < str.length) {
    let b: number;
    let shift = 0;
    let res = 0;
    do {
      b = str.charCodeAt(idx++) - 63;
      res |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    x += res & 1 ? ~(res >> 1) : res >> 1;
    shift = 0;
    res = 0;
    do {
      b = str.charCodeAt(idx++) - 63;
      res |= (b & 31) << shift;
      shift += 5;
    } while (b >= 32);
    y += res & 1 ? ~(res >> 1) : res >> 1;
    out.push([x / 1e5, y / 1e5]);
  }
  return out;
}

export function unpackGeo(raw: PackedGeo): UnpackedGeo {
  const decRing = (v: string) => decodePoly(v);
  const decPolys = <T extends { r: string[] }>(arr: T[]) => arr.map((f) => ({ ...f, r: f.r.map(decRing) }));
  const decLines = <T extends { c: string }>(arr: T[]) => arr.map((f) => ({ ...f, c: decRing(f.c) }));
  return {
    bbox: raw.bbox,
    land: decPolys(raw.land),
    water: decPolys(raw.water),
    roads: decLines(raw.roads),
    rail: decLines(raw.rail),
    detail: {
      beaches: raw.detail.beaches.map(decRing),
      greens: raw.detail.greens.map(decRing),
      urban: raw.detail.urban.map(decRing),
      aqua: raw.detail.aqua.map(decRing),
      buildings: raw.detail.buildings.map(decRing),
      rivers: decLines(raw.detail.rivers),
      piers: decLines(raw.detail.piers),
      streets: decLines(raw.detail.streets),
      roadNames: decLines(raw.detail.roadNames),
      peaks: raw.detail.peaks,
    },
  };
}

function pointInRing(lng: number, lat: number, ring: [number, number][]): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0], yi = ring[i][1];
    const xj = ring[j][0], yj = ring[j][1];
    const intersect = yi > lat !== yj > lat && lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-12) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

interface PolyBox {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  rings: [number, number][][];
}

function boxOf(rings: [number, number][][]): PolyBox {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of rings) {
    for (const [x, y] of r) {
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY, rings };
}

export class WaterIndex {
  private readonly landBoxes: PolyBox[];
  private readonly bayBoxes: PolyBox[];

  constructor(geo: UnpackedGeo) {
    this.landBoxes = geo.land.map((f) => boxOf(f.r));
    this.bayBoxes = geo.water.filter((f) => f.k === 'bay').map((f) => boxOf(f.r));
  }

  /** True if (lng, lat) lies in open sea or inside a coastal lagoon/bay. */
  isWater(lng: number, lat: number): boolean {
    for (const b of this.bayBoxes) {
      if (lng >= b.minX && lng <= b.maxX && lat >= b.minY && lat <= b.maxY) {
        if (b.rings.length && pointInRing(lng, lat, b.rings[0])) return true;
      }
    }
    let onLand = false;
    for (const b of this.landBoxes) {
      if (lng < b.minX || lng > b.maxX || lat < b.minY || lat > b.maxY) continue;
      if (!b.rings.length) continue;
      if (pointInRing(lng, lat, b.rings[0])) {
        let inHole = false;
        for (let k = 1; k < b.rings.length; k++) {
          if (pointInRing(lng, lat, b.rings[k])) {
            inHole = true;
            break;
          }
        }
        if (!inHole) {
          onLand = true;
          break;
        }
      }
    }
    return !onLand;
  }

  /** True if segment a->b stays on land (checks 3 interior sample points to prevent cross-lagoon bridges). */
  segmentCrossesWater(a: [number, number], b: [number, number]): boolean {
    for (const u of [0.25, 0.5, 0.75]) {
      const lng = a[0] + (b[0] - a[0]) * u;
      const lat = a[1] + (b[1] - a[1]) * u;
      if (this.isWater(lng, lat)) return true;
    }
    return false;
  }
}

export function polylineKm(coords: [number, number][]): number {
  let km = 0;
  for (let i = 1; i < coords.length; i++) {
    km += haversineKm(coords[i - 1][0], coords[i - 1][1], coords[i][0], coords[i][1]);
  }
  return km;
}
