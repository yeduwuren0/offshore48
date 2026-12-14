import { dayOf, hhmm } from './time';
import type { ChainItem, Lang, UnpackedGeo } from './types';

export interface CoastTraceSvgData {
  width: number;
  height: number;
  landPaths: string[];
  waterPaths: string[];
  roadPaths: string[];
  wetPaths: string[];
  stops: { x: number; y: number; no: string; label: string; highlight: boolean }[];
}

interface Bounds {
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
}

function computeRouteBounds(chain: readonly ChainItem[]): Bounds {
  let minLng = Infinity;
  let maxLng = -Infinity;
  let minLat = Infinity;
  let maxLat = -Infinity;

  for (const it of chain) {
    if (it.type === 'leg') {
      for (const [lng, lat] of it.x.coords) {
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    } else if (it.type === 'stop' || it.type === 'gate') {
      const { lng, lat } = it.x.coord.wgs84;
      if (lng < minLng) minLng = lng;
      if (lng > maxLng) maxLng = lng;
      if (lat < minLat) minLat = lat;
      if (lat > maxLat) maxLat = lat;
    }
  }
  if (!Number.isFinite(minLng)) {
    return { minLng: 109.84, maxLng: 110.22, minLat: 18.36, maxLat: 18.61 };
  }
  const padLng = Math.max(0.035, (maxLng - minLng) * 0.18);
  const padLat = Math.max(0.028, (maxLat - minLat) * 0.22);
  return {
    minLng: minLng - padLng,
    maxLng: maxLng + padLng,
    minLat: minLat - padLat,
    maxLat: maxLat + padLat,
  };
}

function makeProjector(bounds: Bounds, x0: number, y0: number, w: number, h: number) {
  const cosLat = Math.cos((((bounds.minLat + bounds.maxLat) / 2) * Math.PI) / 180);
  const geoW = (bounds.maxLng - bounds.minLng) * cosLat;
  const geoH = bounds.maxLat - bounds.minLat;
  const scale = Math.min(w / Math.max(1e-5, geoW), h / Math.max(1e-5, geoH));
  const usedW = geoW * scale;
  const usedH = geoH * scale;
  const ox = x0 + (w - usedW) / 2;
  const oy = y0 + (h - usedH) / 2;

  return (lng: number, lat: number): [number, number] => [
    ox + (lng - bounds.minLng) * cosLat * scale,
    oy + (bounds.maxLat - lat) * scale,
  ];
}

function ringToSvgPath(ring: readonly [number, number][], proj: (lng: number, lat: number) => [number, number], step = 2): string {
  if (ring.length < 3) return '';
  const parts: string[] = [];
  for (let i = 0; i < ring.length; i += step) {
    const [x, y] = proj(ring[i][0], ring[i][1]);
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  parts.push('Z');
  return parts.join(' ');
}

function lineToSvgPath(coords: readonly [number, number][], proj: (lng: number, lat: number) => [number, number]): string {
  if (coords.length < 2) return '';
  const step = coords.length > 90 ? 2 : 1;
  const parts: string[] = [];
  for (let i = 0; i < coords.length; i += step) {
    const [x, y] = proj(coords[i][0], coords[i][1]);
    parts.push(`${i === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  const last = coords[coords.length - 1];
  const [lx, ly] = proj(last[0], last[1]);
  parts.push(`L${lx.toFixed(1)} ${ly.toFixed(1)}`);
  return parts.join(' ');
}

/** Keep the pin anchored and move only its number if stops share a pier or street. */
export function placeStopNumbers(trace: CoastTraceSvgData) {
  const placed: { x: number; y: number }[] = [];
  for (const point of trace.stops) {
    const xy = { x: point.x, y: point.y };
    outer: for (let ring = 0; ring <= 10; ring++) {
      for (let i = 0; i < Math.max(1, ring * 8); i++) {
        const angle = (2 * Math.PI * i) / (ring * 8 || 1);
        const x = point.x + ring * 25 * Math.cos(angle);
        const y = point.y + ring * 25 * Math.sin(angle);
        if (x < 13 || x > trace.width - 13 || y < 13 || y > trace.height - 13) continue;
        if (placed.every((p) => Math.hypot(p.x - x, p.y - y) >= 24)) {
          xy.x = x;
          xy.y = y;
          break outer;
        }
      }
    }
    placed.push(xy);
  }
  return placed;
}

/** Build real OSM coastline silhouette + actual routed road/sea paths for SVG rendering. */
export function buildCoastTraceSvgData(
  geo: UnpackedGeo,
  chain: readonly ChainItem[],
  width: number,
  height: number,
  lang: Lang
): CoastTraceSvgData {
  const bounds = computeRouteBounds(chain);
  const pad = 8;
  const proj = makeProjector(bounds, pad, pad, width - pad * 2, height - pad * 2);

  const landPaths: string[] = [];
  for (const f of geo.land) {
    for (const r of f.r) {
      const p = ringToSvgPath(r, proj, r.length > 260 ? 3 : 2);
      if (p) landPaths.push(p);
    }
  }
  const waterPaths: string[] = [];
  for (const f of geo.water) {
    for (const r of f.r) {
      const p = ringToSvgPath(r, proj, r.length > 180 ? 3 : 2);
      if (p) waterPaths.push(p);
    }
  }

  const roadPaths: string[] = [];
  const wetPaths: string[] = [];
  const stops: CoastTraceSvgData['stops'] = [];

  for (const it of chain) {
    if (it.type === 'leg' && it.x.coords.length >= 2) {
      const p = lineToSvgPath(it.x.coords, proj);
      if (!p) continue;
      if (it.x.mode === 'ferry' || it.x.mode === 'cable') wetPaths.push(p);
      else roadPaths.push(p);
    } else if (it.type === 'stop' && it.x.kind === 'stop') {
      const [x, y] = proj(it.x.coord.wgs84.lng, it.x.coord.wgs84.lat);
      stops.push({
        x: +x.toFixed(1),
        y: +y.toFixed(1),
        no: it.x.no || '·',
        label: lang === 'zh' || lang === 'bi' ? it.x.name_zh : it.x.name_en,
        highlight: ['S02', 'S06', 'S08', 'S11', 'P_qingshui-lighthouse'].includes(it.x.id),
      });
    }
  }

  return { width, height, landPaths, waterPaths, roadPaths, wetPaths, stops };
}

/** Draw an editorial nautical coastline map with real OSM landmass, lagoons & routed path onto Canvas. */
export function drawCoastTraceCanvas(
  ctx: CanvasRenderingContext2D,
  geo: UnpackedGeo,
  chain: readonly ChainItem[],
  boxX: number,
  boxY: number,
  boxW: number,
  boxH: number,
  lang: Lang
): void {
  const mapW = Math.round(boxW * 0.47);
  const trace = buildCoastTraceSvgData(geo, chain, mapW, boxH, lang);
  const pins = placeStopNumbers(trace);
  const times = chain.filter(c => c.type === 'stop' && c.x.kind === 'stop').map(c => c.a);
  const ink = '#073958';
  const en = lang !== 'zh' && lang !== 'bi';
  ctx.save();
  ctx.translate(boxX, boxY);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fffaf0';
  ctx.fillRect(0, 0, boxW, boxH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, mapW, boxH);
  ctx.clip();
  ctx.fillStyle = '#c5e3ef';
  ctx.fillRect(0, 0, mapW, boxH);
  ctx.lineJoin = ctx.lineCap = 'round';
  for (const [paths, fill] of [[trace.landPaths, '#f6efe2'], [trace.waterPaths, '#a8d4e6']] as const) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = '#6c98ad';
    ctx.lineWidth = 1.3;
    for (const d of paths) {
      const path = new Path2D(d);
      ctx.fill(path);
      ctx.stroke(path);
    }
  }
  for (const [paths, wet] of [[trace.roadPaths, false], [trace.wetPaths, true]] as const) {
    for (const d of paths) {
      const path = new Path2D(d);
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#fffaf0';
      ctx.stroke(path);
      ctx.lineWidth = 3.2;
      ctx.strokeStyle = wet ? '#006e6a' : '#d94d2b';
      if (wet) ctx.setLineDash([5, 4]);
      ctx.stroke(path);
      ctx.setLineDash([]);
    }
  }
  ctx.strokeStyle = ctx.fillStyle = ink;
  ctx.lineWidth = 1.3;
  trace.stops.forEach(({ x, y }, i) => {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(pins[i].x, pins[i].y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 3, 0, Math.PI * 2);
    ctx.fill();
  });
  const number = (x: number, y: number, i: number, radius: number) => {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fillStyle = ink;
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fffaf0';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.font = `700 ${Math.round(radius * 1.14)}px sans-serif`;
    ctx.fillText(String(i + 1), x, y + 0.5);
  };
  pins.forEach(({ x, y }, i) => number(x, y, i, 11.5));
  ctx.restore();

  // The poster is a complete itinerary even when a single day is selected on screen.
  const left = mapW + 18;
  ctx.textAlign = 'left';
  ctx.fillStyle = ink;
  ctx.font = '700 19px "OffshoreSC", sans-serif';
  ctx.fillText(en ? 'Planned stops' : '三天怎么走', left, 23);
  ctx.font = '600 14px "OffshoreSC", sans-serif';
  for (const wet of [false, true]) {
    const x = boxW - (wet ? 148 : 238);
    ctx.strokeStyle = wet ? '#006e6a' : '#d94d2b';
    ctx.lineWidth = 3;
    ctx.setLineDash(wet ? [5, 4] : []);
    ctx.beginPath();
    ctx.moveTo(x, 23);
    ctx.lineTo(x + 22, 23);
    ctx.stroke();
    ctx.fillText(wet ? (en ? 'Ferry / cable' : '渡轮 / 缆车') : (en ? 'Road' : '公路'), x + 28, 23);
  }
  ctx.setLineDash([]);
  const cols = trace.stops.length > 14 ? 2 : 1;
  const rows = Math.max(1, Math.ceil(trace.stops.length / cols));
  const rowH = Math.min(32, (boxH - 52) / rows);
  const colW = (boxW - left) / cols;
  trace.stops.forEach((stop, i) => {
    const x = left + Math.floor(i / rows) * colW;
    const y = 44 + (i % rows + 0.5) * rowH;
    const size = Math.min(cols === 1 ? 17 : 14, Math.floor(rowH * 0.72));
    number(x + 10, y, i, Math.min(10, rowH * 0.46));
    ctx.textAlign = 'left';
    ctx.fillStyle = '#006e6a';
    ctx.font = `600 ${size - 1}px "OffshoreMono", monospace`;
    ctx.fillText(`D${dayOf(times[i]) + 1} ${hhmm(times[i])}`, x + 27, y, cols === 1 ? 92 : 68);
    ctx.font = `600 ${size}px "OffshoreSC", sans-serif`;
    ctx.fillStyle = ink;
    const indent = cols === 1 ? 126 : 102;
    ctx.fillText(stop.label, x + indent, y, colW - indent - 12);
  });
  ctx.strokeStyle = '#c5d6e0';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(0, 0, boxW, boxH);
  ctx.restore();
}
