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

/** Build real OSM coastline silhouette + actual routed road/sea paths for SVG rendering. */
export function buildCoastTraceSvgData(
  geo: UnpackedGeo,
  chain: readonly ChainItem[],
  width: number,
  height: number,
  lang: Lang
): CoastTraceSvgData {
  const bounds = computeRouteBounds(chain);
  const pad = 16;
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
        label: lang === 'en' ? it.x.card_title_en : it.x.card_title_zh,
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
  const bounds = computeRouteBounds(chain);
  const pad = 26;
  const proj = makeProjector(bounds, boxX + pad, boxY + pad + 18, boxW - pad * 2, boxH - pad * 2 - 18);

  ctx.save();
  ctx.beginPath();
  ctx.rect(boxX, boxY, boxW, boxH);
  ctx.clip();

  // Coastal sea backdrop gradient
  const seaGrad = ctx.createLinearGradient(boxX, boxY, boxX, boxY + boxH);
  seaGrad.addColorStop(0, '#cfe5ef');
  seaGrad.addColorStop(1, '#b6d8e8');
  ctx.fillStyle = seaGrad;
  ctx.fillRect(boxX, boxY, boxW, boxH);

  // Subtle nautical graticule lines
  ctx.strokeStyle = 'rgba(7, 57, 88, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 5; i++) {
    const gx = boxX + (boxW / 6) * i;
    ctx.beginPath();
    ctx.moveTo(gx, boxY);
    ctx.lineTo(gx, boxY + boxH);
    ctx.stroke();
  }
  for (let j = 1; j <= 3; j++) {
    const gy = boxY + (boxH / 4) * j;
    ctx.beginPath();
    ctx.moveTo(boxX, gy);
    ctx.lineTo(boxX + boxW, gy);
    ctx.stroke();
  }

  // Real OSM landmass silhouettes with coastal bathymetry halo
  const traceRing = (ring: readonly [number, number][]) => {
    for (let i = 0; i < ring.length; i++) {
      const [px, py] = proj(ring[i][0], ring[i][1]);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  };

  // Bathymetry outer glow
  ctx.strokeStyle = 'rgba(120, 188, 212, 0.45)';
  ctx.lineWidth = 10;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (const f of geo.land) for (const r of f.r) if (r.length >= 3) traceRing(r);
  ctx.stroke();

  // Warm parchment land fill + crisp coastline ink
  ctx.fillStyle = '#f5eee1';
  ctx.strokeStyle = '#6c98ad';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (const f of geo.land) for (const r of f.r) if (r.length >= 3) traceRing(r);
  ctx.fill();
  ctx.stroke();

  // Real lagoons (Xincun & Li'an)
  ctx.fillStyle = '#a9d5e6';
  ctx.strokeStyle = '#6297ad';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const f of geo.water) for (const r of f.r) if (r.length >= 3) traceRing(r);
  ctx.fill();
  ctx.stroke();

  // Actual routed road & sea legs
  for (const it of chain) {
    if (it.type !== 'leg' || it.x.coords.length < 2) continue;
    const isWet = it.x.mode === 'ferry' || it.x.mode === 'cable';
    // Cream casing
    ctx.strokeStyle = 'rgba(255, 250, 240, 0.88)';
    ctx.lineWidth = isWet ? 6 : 6.4;
    ctx.setLineDash([]);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    it.x.coords.forEach(([lng, lat], i) => {
      const [px, py] = proj(lng, lat);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    ctx.stroke();

    // Inner colored route stroke
    ctx.strokeStyle = isWet ? '#006e6a' : '#d94d2b';
    ctx.lineWidth = isWet ? 3.2 : 3.6;
    ctx.setLineDash(isWet ? [7, 5] : []);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // Enamel stop pins + selective clean labels
  const stops = chain.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop');
  const placedLabels: [number, number][] = [];
  stops.forEach((c, idx) => {
    const [px, py] = proj(c.x.coord.wgs84.lng, c.x.coord.wgs84.lat);
    ctx.fillStyle = '#fffaf0';
    ctx.beginPath();
    ctx.arc(px, py, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = idx === 0 || idx === stops.length - 1 ? '#d94d2b' : '#073958';
    ctx.beginPath();
    ctx.arc(px, py, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fffaf0';
    ctx.font = '700 8px "OffshoreMono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(c.x.no || '', px, py + 3);

    const tooClose = placedLabels.some(([lx, ly]) => Math.hypot(lx - px, ly - py) < 76);
    if (!tooClose) {
      placedLabels.push([px, py]);
      const nm = (lang === 'en' ? c.x.card_title_en : c.x.card_title_zh).slice(0, 8);
      ctx.font = '600 12px "OffshoreSC", sans-serif';
      const tw = ctx.measureText(nm).width;
      const ly = py - 15;
      ctx.fillStyle = 'rgba(255, 250, 240, 0.88)';
      ctx.fillRect(px - tw / 2 - 4, ly - 11, tw + 8, 15);
      ctx.fillStyle = '#073958';
      ctx.fillText(nm, px, ly);
    }
  });

  // Cartographic header pill & vintage compass rose
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(7, 57, 88, 0.88)';
  ctx.fillRect(boxX + 14, boxY + 12, 274, 24);
  ctx.fillStyle = '#ffcf62';
  ctx.font = '700 11px "OffshoreMono", monospace';
  ctx.fillText('LINGSHUI COASTLINE CHART · 18°24′N 110°00′E', boxX + 24, boxY + 28);

  // Subtle compass rose in bottom-right corner
  const cx = boxX + boxW - 38;
  const cy = boxY + boxH - 36;
  ctx.strokeStyle = 'rgba(7, 57, 88, 0.42)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(cx, cy, 18, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx, cy - 22);
  ctx.lineTo(cx, cy + 22);
  ctx.moveTo(cx - 22, cy);
  ctx.lineTo(cx + 22, cy);
  ctx.stroke();
  ctx.fillStyle = '#d94d2b';
  ctx.beginPath();
  ctx.moveTo(cx, cy - 18);
  ctx.lineTo(cx - 4, cy);
  ctx.lineTo(cx + 4, cy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#073958';
  ctx.font = '700 9px "OffshoreMono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('N', cx, cy - 24);

  ctx.restore();
  ctx.strokeStyle = '#c5d6e0';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(boxX, boxY, boxW, boxH);
}
