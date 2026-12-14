import { encodeQrMatrix, getQrCapacityInfo } from '../core/qr';
import type { CoastChart } from '../core/coastTrace';
import { PUBLIC_SHARE_ORIGIN } from '../core/serialization';
import type { BudgetResult, ChainItem, Lang, PhotoItem, RouteData, TripSettings } from '../core/types';
import { dayOf, hhmm } from '../core/time';
import { legDistanceKm } from '../core/planner';
import { money } from '../i18n/dict';
import { isNonZhLang } from '../i18n/multilingual';

function drawQrCode(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  pxSize: number,
  payloadUrl: string,
  lang: Lang = 'bi'
): boolean {
  const target = payloadUrl || PUBLIC_SHARE_ORIGIN;
  const cap = getQrCapacityInfo(target);
  const pad = 12;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - pad, y - pad, pxSize + pad * 2, pxSize + pad * 2);
  ctx.strokeStyle = cap.ok ? '#c8bfb0' : '#d94d2b';
  ctx.lineWidth = cap.ok ? 1.5 : 2;
  ctx.strokeRect(x - pad, y - pad, pxSize + pad * 2, pxSize + pad * 2);

  if (!cap.ok) {
    // Never render a truncated/broken QR code; show an explicit overflow notice instead
    ctx.save();
    ctx.fillStyle = '#fff3ed';
    ctx.fillRect(x - pad + 2, y - pad + 2, pxSize + pad * 2 - 4, pxSize + pad * 2 - 4);
    ctx.fillStyle = '#b9381c';
    ctx.textAlign = 'center';
    const cx = x + pxSize / 2;
    const cy = y + pxSize / 2;
    ctx.font = '700 13px "OffshoreMono", monospace';
    ctx.fillText('QR OVERFLOW', cx, cy - 22);
    ctx.font = '600 13px "OffshoreSC", sans-serif';
    ctx.fillText(isNonZhLang(lang) ? 'URL too long for QR' : '链接超出二维码容量', cx, cy + 2);
    ctx.fillStyle = '#5a707e';
    ctx.font = '500 11px "OffshoreSC", sans-serif';
    ctx.fillText(isNonZhLang(lang) ? 'Use Copy Share Link' : '请直接复制分享链接', cx, cy + 24);
    ctx.fillText(`${cap.bytes} / ${cap.maxBytes} B`, cx, cy + 44);
    ctx.restore();
    return false;
  }

  const qr = encodeQrMatrix(target);

  // Corner registration ticks
  ctx.strokeStyle = '#d94d2b';
  ctx.lineWidth = 2;
  const t = 10;
  const x0 = x - pad - 4, y0 = y - pad - 4, x1 = x + pxSize + pad + 4, y1 = y + pxSize + pad + 4;
  ctx.beginPath();
  ctx.moveTo(x0, y0 + t); ctx.lineTo(x0, y0); ctx.lineTo(x0 + t, y0);
  ctx.moveTo(x1 - t, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + t);
  ctx.moveTo(x0, y1 - t); ctx.lineTo(x0, y1); ctx.lineTo(x0 + t, y1);
  ctx.moveTo(x1 - t, y1); ctx.lineTo(x1, y1); ctx.lineTo(x1, y1 - t);
  ctx.stroke();

  // Guarantee ISO/IEC 18004 >= 4-module quiet zone & integer-pixel modules (at DPR=2) for crisp phone/OpenCV scanning
  const n = qr.size;
  const outerBox = pxSize + pad * 2;
  const step = 0.5;
  const cell = Math.max(step, Math.floor(outerBox / (n + 8) / step) * step);
  const innerSize = cell * n;
  const ox = Math.round((x - pad + (outerBox - innerSize) / 2) / step) * step;
  const oy = Math.round((y - pad + (outerBox - innerSize) / 2) / step) * step;

  ctx.fillStyle = '#092334';
  for (let r = 0; r < n; r++) {
    const ry = oy + r * cell;
    for (let c = 0; c < n; c++) {
      if (qr.modules[r * n + c]) {
        ctx.fillRect(ox + c * cell, ry, cell, cell);
      }
    }
  }
  return true;
}

function drawPaperGrain(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  ctx.save();
  ctx.strokeStyle = 'rgba(7, 57, 88, 0.024)';
  ctx.lineWidth = 1;
  for (let yy = y; yy < y + h; yy += 6) {
    ctx.beginPath();
    ctx.moveTo(x, yy);
    ctx.lineTo(x + w, yy);
    ctx.stroke();
  }
  ctx.restore();
}

export function canvasToBlobUrl(canvas: HTMLCanvasElement): Promise<{ url: string; isBlob: boolean }> {
  return new Promise((resolve) => {
    if (typeof canvas.toBlob === 'function' && typeof URL?.createObjectURL === 'function') {
      try {
        canvas.toBlob((blob) => {
          if (blob) resolve({ url: URL.createObjectURL(blob), isBlob: true });
          else resolve({ url: canvas.toDataURL('image/png'), isBlob: false });
        }, 'image/png');
        return;
      } catch {
        // fallback below
      }
    }
    resolve({ url: canvas.toDataURL('image/png'), isBlob: false });
  });
}

export function revokeIfBlob(url: string | null | undefined): void {
  if (url && url.startsWith('blob:') && typeof URL?.revokeObjectURL === 'function') {
    try {
      URL.revokeObjectURL(url);
    } catch {
      // ignore
    }
  }
}

export async function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const { url, isBlob } = await canvasToBlobUrl(canvas);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (isBlob) setTimeout(() => revokeIfBlob(url), 60_000);
}

/**
 * Editorial Coastal Ferry Boarding Pass (720×1280)
 * Inspired by Setouchi / Mediterranean nautical tickets: archival linen stock,
 * left barcode margin, golden compass masthead, perforated tear line, day-coded timeline & custom QR stub.
 */
export function renderBoardingPassFront(opts: {
  names: string;
  lang: Lang;
  chain: readonly ChainItem[];
  budget: BudgetResult;
  settings: TripSettings;
  dates: readonly string[];
  shareUrl?: string;
}): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const DPR = 2;
  const W = 720;
  const H = 1280;
  cv.width = W * DPR;
  cv.height = H * DPR;
  const ctx = cv.getContext('2d')!;
  ctx.scale(DPR, DPR);

  // Deep marine presentation surround
  ctx.fillStyle = '#062c44';
  ctx.fillRect(0, 0, W, H);

  // Archival cream ticket card
  const tx0 = 26, ty0 = 26, tw = W - 52, th = H - 52;
  ctx.fillStyle = '#faf4e6';
  ctx.fillRect(tx0, ty0, tw, th);
  drawPaperGrain(ctx, tx0, ty0, tw, th);

  // Left vertical nautical barcode margin strip
  const railW = 46;
  ctx.fillStyle = '#f1e8d6';
  ctx.fillRect(tx0, ty0, railW, th);
  ctx.strokeStyle = '#d8cdb8';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(tx0 + railW, ty0);
  ctx.lineTo(tx0 + railW, ty0 + th);
  ctx.stroke();

  // Decorative micro-barcode lines on left rail
  ctx.fillStyle = 'rgba(7, 57, 88, 0.42)';
  for (let i = 0; i < 42; i++) {
    const bh = i % 3 === 0 ? 4 : i % 2 === 0 ? 2 : 1.5;
    ctx.fillRect(tx0 + 13, 390 + i * 9, 20, bh);
  }
  ctx.save();
  ctx.translate(tx0 + 28, 1180);
  ctx.rotate(-Math.PI / 2);
  ctx.fillStyle = '#5a707e';
  ctx.font = '700 11px "OffshoreMono", monospace';
  ctx.fillText('OFFSHORE 48H · VOYAGE PASS · 18°24′N 110°00′E', 0, 0);
  ctx.restore();

  const cx0 = tx0 + railW;
  const cw = tw - railW;

  // Deep marine masthead band with golden rising-sun geometric arcs
  ctx.fillStyle = '#073958';
  ctx.fillRect(cx0, ty0, cw, 212);
  ctx.fillStyle = '#d94d2b';
  ctx.fillRect(cx0, ty0 + 212, cw, 5);

  ctx.save();
  ctx.beginPath();
  ctx.rect(cx0, ty0, cw, 212);
  ctx.clip();
  for (const r of [56, 86, 118]) {
    ctx.strokeStyle = 'rgba(255, 207, 98, 0.16)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(cx0 + cw - 78, ty0 + 114, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#ffcf62';
  ctx.font = '700 13px "OffshoreMono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('18°N', cx0 + cw - 78, ty0 + 110);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.8)';
  ctx.font = '600 11px "OffshoreMono", monospace';
  ctx.fillText('110°E', cx0 + cw - 78, ty0 + 128);
  ctx.restore();

  // Masthead typography
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffcf62';
  ctx.fillRect(cx0 + 28, ty0 + 28, 92, 24);
  ctx.fillStyle = '#073958';
  ctx.font = '700 13px "OffshoreMono", monospace';
  ctx.fillText('LA · 48H', cx0 + 40, ty0 + 45);

  ctx.fillStyle = 'rgba(255, 207, 98, 0.88)';
  ctx.font = '600 13px "OffshoreMono", monospace';
  ctx.fillText('COASTAL BOARDING PASS', cx0 + 132, ty0 + 45);

  ctx.fillStyle = '#fffaf0';
  ctx.font = '700 40px "OffshoreSC", sans-serif';
  ctx.fillText(isNonZhLang(opts.lang) ? 'Offshore 48 Hours' : '离岸48小时 · 登船证', cx0 + 28, ty0 + 114);

  ctx.fillStyle = 'rgba(255, 250, 240, 0.78)';
  ctx.font = 'italic 16px "OffshoreNR", Georgia, serif';
  ctx.fillText("Li'an International Campus  ⇄  Lingshui Coastline, Hainan", cx0 + 28, ty0 + 148);

  ctx.fillStyle = '#ffcf62';
  ctx.font = '600 14px "OffshoreMono", monospace';
  ctx.fillText(`${opts.dates[0]} – ${opts.dates[2]}   ·   DEP ${opts.settings.depTime}   ·   ${opts.settings.party} PAX`, cx0 + 28, ty0 + 186);

  // Structured Passenger & Fare Metadata Grid
  const metaY = 266;
  ctx.fillStyle = '#5a707e';
  ctx.font = '600 11px "OffshoreMono", monospace';
  ctx.fillText(isNonZhLang(opts.lang) ? 'PASSENGERS' : '同行者 PASSENGERS', cx0 + 28, metaY);
  ctx.fillText(isNonZhLang(opts.lang) ? 'EST. BUDGET / PP' : '人均估算 BUDGET / PP', cx0 + 360, metaY);

  ctx.fillStyle = '#073958';
  ctx.font = '700 24px "OffshoreSC", sans-serif';
  ctx.fillText((opts.names.trim() || (isNonZhLang(opts.lang) ? 'Campus Travellers' : '黎安同行者')).slice(0, 18), cx0 + 28, metaY + 34);
  ctx.fillStyle = '#d94d2b';
  ctx.font = '700 24px "OffshoreMono", monospace';
  ctx.fillText(`¥${money(opts.budget.lean.total)}–${money(opts.budget.comfort.total)}`, cx0 + 360, metaY + 34);

  // Authentic Perforated Tear Line with Side Half-Moon Notches
  const tearY = 326;
  ctx.strokeStyle = '#c4b9a6';
  ctx.lineWidth = 1.8;
  ctx.setLineDash([7, 6]);
  ctx.beginPath();
  ctx.moveTo(cx0 + 18, tearY);
  ctx.lineTo(tx0 + tw - 18, tearY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#062c44';
  ctx.beginPath();
  ctx.arc(tx0, tearY, 15, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(tx0 + tw, tearY, 15, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.fill();

  // Day-Coded Editorial Itinerary List
  const stops = opts.chain.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop');
  const dayColors = ['#d94d2b', '#006e6a', '#073958'];
  let y = 368;
  let lastDay = -1;
  for (const it of stops.slice(0, 14)) {
    const s = it.x;
    const d = dayOf(it.a);
    if (d !== lastDay) {
      if (lastDay !== -1) y += 10;
      lastDay = d;
      ctx.fillStyle = dayColors[d % 3];
      ctx.fillRect(cx0 + 28, y - 18, 126, 22);
      ctx.fillStyle = '#fffaf0';
      ctx.font = '700 12px "OffshoreMono", monospace';
      ctx.fillText(`DAY ${d + 1} · ${opts.dates[d] || ''}`, cx0 + 38, y - 3);
      ctx.strokeStyle = 'rgba(7, 57, 88, 0.14)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(cx0 + 164, y - 7);
      ctx.lineTo(tx0 + tw - 28, y - 7);
      ctx.stroke();
      y += 28;
    }
    // Enamel mini dot + vertical spine
    ctx.fillStyle = dayColors[d % 3];
    ctx.beginPath();
    ctx.arc(cx0 + 38, y - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#006e6a';
    ctx.font = '600 15px "OffshoreMono", monospace';
    ctx.fillText(`${s.no || '·'}  ${hhmm(s.visitStart ?? s.arrive)}`, cx0 + 54, y);

    ctx.fillStyle = '#0f2c3d';
    ctx.font = '600 19px "OffshoreSC", sans-serif';
    const title = isNonZhLang(opts.lang) ? s.card_title_en : s.card_title_zh;
    ctx.fillText(title.slice(0, 20), cx0 + 174, y);
    y += 38;
    if (y > 970) break;
  }

  // Bottom Custom-Route QR Boarding Stub
  const stubY = 996;
  ctx.fillStyle = '#f2ead9';
  ctx.fillRect(cx0, stubY, cw, ty0 + th - stubY);
  ctx.strokeStyle = '#d4cab9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(cx0, stubY);
  ctx.lineTo(tx0 + tw, stubY);
  ctx.stroke();

  const qrSize = 180;
  const qrX = tx0 + tw - 30 - qrSize;
  const qrY = 1022;
  const targetUrl = opts.shareUrl || `${PUBLIC_SHARE_ORIGIN}?demo=1`;
  const isCustomRoute = targetUrl.includes('preset=custom') || targetUrl.includes('#');
  const qrOk = drawQrCode(ctx, qrX, qrY, qrSize, targetUrl, opts.lang);

  ctx.fillStyle = '#d94d2b';
  ctx.font = '700 11px "OffshoreMono", monospace';
  ctx.fillText(qrOk ? 'BOARDING STUB · RESTORE ROUTE' : 'BOARDING STUB · COPY LINK TO SHARE', cx0 + 28, 1044);

  ctx.fillStyle = '#073958';
  ctx.font = '700 20px "OffshoreSC", sans-serif';
  ctx.fillText(
    isNonZhLang(opts.lang)
      ? isCustomRoute
        ? 'Scan to Restore Trip'
        : 'Interactive Coastal Map'
      : isCustomRoute
        ? '扫码还原这份专属行程'
        : '扫码打开线上互动海图',
    cx0 + 28,
    1078
  );
  ctx.fillStyle = '#4e5f6b';
  ctx.font = '400 15px "OffshoreSC", sans-serif';
  ctx.fillText(
    isNonZhLang(opts.lang) ? 'Keeps party, dates, transport & stops' : '保留人数、日期、交通方式与站点顺序',
    cx0 + 28,
    1112
  );
  ctx.fillText(
    isNonZhLang(opts.lang) ? 'Works 100% offline in Lingshui' : 'PWA 离线可用 · 可复制微调',
    cx0 + 28,
    1140
  );
  ctx.fillStyle = '#006e6a';
  ctx.font = '600 12px "OffshoreMono", monospace';
  const shortDisplay = targetUrl.replace(/^https?:\/\//, '');
  ctx.fillText(shortDisplay.length > 34 ? `${shortDisplay.slice(0, 32)}…` : shortDisplay, cx0 + 28, 1184);

  return cv;
}

export function renderBoardingPassBack(
  route: RouteData,
  lang: Lang,
  verification?: { checklist: RouteData['verify_checklist']; lineZh: string; lineEn: string }
): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  const DPR = 2;
  const W = 720;
  const H = 1280;
  cv.width = W * DPR;
  cv.height = H * DPR;
  const ctx = cv.getContext('2d')!;
  ctx.scale(DPR, DPR);
  ctx.fillStyle = '#062c44';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#faf4e6';
  ctx.fillRect(26, 26, W - 52, H - 52);
  drawPaperGrain(ctx, 26, 26, W - 52, H - 52);
  ctx.strokeStyle = 'rgba(186, 152, 92, 0.45)';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(40, 40, W - 80, H - 80);

  ctx.fillStyle = '#073958';
  ctx.fillRect(26, 26, W - 52, 132);
  ctx.fillStyle = '#ffcf62';
  ctx.fillRect(26, 158, W - 52, 4);
  ctx.font = '600 13px "OffshoreMono", monospace';
  ctx.fillText('PRE-TRIP VERIFICATION CHECKLIST · BACK', 58, 66);
  const items = (verification?.checklist ?? route.verify_checklist).slice(0, 15);
  const lineZh = verification?.lineZh ?? route.meta.verify.line_zh;
  const lineEn = verification?.lineEn ?? route.meta.verify.line_en;
  ctx.fillStyle = '#fffaf0';
  ctx.font = '700 32px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(
    isNonZhLang(lang) ? `Confirm Before You Go (${items.length})` : `出发前核实清单（${items.length} 项）`,
    58,
    118
  );

  ctx.fillStyle = '#5c6b75';
  ctx.font = '400 15px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText((isNonZhLang(lang) ? lineEn : lineZh).slice(0, 46), 58, 198);

  let y = 244;
  for (const item of items) {
    const isHigh = item.impact === 'high';
    ctx.strokeStyle = isHigh ? '#d94d2b' : '#6c7c86';
    ctx.lineWidth = 2;
    ctx.strokeRect(58, y - 16, 18, 18);

    ctx.fillStyle = isHigh ? '#fde8e2' : '#e6f0f2';
    ctx.fillRect(88, y - 18, 56, 20);
    ctx.fillStyle = isHigh ? '#b9381c' : '#4a606c';
    ctx.font = '700 11px "OffshoreMono", monospace';
    ctx.fillText(item.impact.toUpperCase().slice(0, 4), 95, y - 4);

    ctx.fillStyle = '#0f2c3d';
    ctx.font = '500 18px "PingFang SC", "Microsoft YaHei", sans-serif';
    const label = (isNonZhLang(lang) ? item.item_en : item.item_zh).slice(0, 32);
    ctx.fillText(label, 156, y);

    ctx.strokeStyle = 'rgba(212, 202, 185, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(58, y + 16);
    ctx.lineTo(W - 58, y + 16);
    ctx.stroke();
    y += 58;
  }

  ctx.fillStyle = '#073958';
  ctx.fillRect(58, 1136, W - 116, 76);
  ctx.fillStyle = '#ffcf62';
  ctx.font = '700 13px "OffshoreMono", monospace';
  ctx.fillText('EMERGENCY · LINGSHUI HAINAN', 78, 1164);
  ctx.fillStyle = '#fffaf0';
  ctx.font = '500 16px "PingFang SC", "Microsoft YaHei", sans-serif';
  ctx.fillText(
    isNonZhLang(lang)
      ? 'Police 110 · Ambulance 120 · Hainan Hotline 12345 · County ER 24h'
      : '报警 110  ·  急救 120  ·  旅游热线 12345  ·  县人民医院 24h 急诊',
    78,
    1194
  );
  return cv;
}

/**
 * Vintage French Par Avion Airmail Postcard (1200×800)
 * Alternating coral/marine airmail perimeter trim, museum-matted artwork frame,
 * serrated lighthouse postage stamp, circular & wavy postmark cancellation, and crimson port seals.
 */
export async function renderPostcard(opts: {
  message: string;
  stopTitle: string;
  photo?: PhotoItem;
  lang: Lang;
  stamps?: readonly [string, string][];
}): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas');
  cv.width = 1200;
  cv.height = 800;
  const ctx = cv.getContext('2d')!;

  // Warm archival cotton card stock + linen grain
  ctx.fillStyle = '#faf4e6';
  ctx.fillRect(0, 0, cv.width, cv.height);
  drawPaperGrain(ctx, 0, 0, cv.width, cv.height);

  // Classic Par Avion alternating coral & deep-marine diagonal edge trim
  ctx.save();
  const stripeW = 26;
  const stripeH = 11;
  for (let i = 0; i < 42; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#d94d2b' : '#073958';
    const x = i * (stripeW + 14);
    ctx.beginPath();
    ctx.moveTo(x, 0); ctx.lineTo(x + stripeW, 0); ctx.lineTo(x + stripeW - 10, stripeH); ctx.lineTo(x - 10, stripeH);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x, 800); ctx.lineTo(x + stripeW, 800); ctx.lineTo(x + stripeW - 10, 800 - stripeH); ctx.lineTo(x - 10, 800 - stripeH);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();

  // Inner editorial hairline frame
  ctx.strokeStyle = '#d3c7b2';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(24, 24, cv.width - 48, cv.height - 48);

  // Left museum-matted photo frame with soft shadow
  const px = 48, py = 48, pw = 612, ph = 704;
  ctx.save();
  ctx.shadowColor = 'rgba(7, 57, 88, 0.16)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 10, py - 10, pw + 20, ph + 20);
  ctx.restore();
  ctx.strokeStyle = '#ddd3c2';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(px - 10, py - 10, pw + 20, ph + 20);
  ctx.fillStyle = '#073958';
  ctx.fillRect(px, py, pw, ph);

  if (opts.photo) {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.src = opts.photo.u;
      await img.decode();
      const scale = Math.max(pw / img.naturalWidth, ph / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(px, py, pw, ph);
      ctx.clip();
      ctx.drawImage(img, px + (pw - dw) / 2, py + (ph - dh) / 2, dw, dh);
      const grad = ctx.createLinearGradient(0, py + ph - 108, 0, py + ph);
      grad.addColorStop(0, 'rgba(7, 36, 56, 0)');
      grad.addColorStop(1, 'rgba(7, 36, 56, 0.78)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py + ph - 108, pw, 108);
      ctx.fillStyle = '#ffcf62';
      ctx.font = '700 11px "OffshoreMono", monospace';
      ctx.fillText('18°24′N · 110°00′E · LINGSHUI', px + 20, py + ph - 46);
      ctx.fillStyle = '#fffaf0';
      ctx.font = '600 17px "OffshoreSC", sans-serif';
      const cap = (isNonZhLang(opts.lang) ? opts.photo.ce : opts.photo.cz).slice(0, 34);
      ctx.fillText(cap, px + 20, py + ph - 20);
      ctx.restore();
    } catch {
      // keep nautical backdrop
    }
  }

  // Right editorial airmail half
  const rx = 708;

  // Vintage Serrated Postage Stamp with Illustrated Lighthouse Icon
  const sx = 1044, sy = 48, sw = 108, sh = 132;
  ctx.save();
  ctx.fillStyle = '#073958';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.fillStyle = '#faf4e6';
  for (let i = 0; i <= 9; i++) {
    ctx.beginPath(); ctx.arc(sx + i * (sw / 9), sy, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + i * (sw / 9), sy + sh, 3.6, 0, Math.PI * 2); ctx.fill();
  }
  for (let j = 1; j < 11; j++) {
    ctx.beginPath(); ctx.arc(sx, sy + j * (sh / 11), 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(sx + sw, sy + j * (sh / 11), 3.6, 0, Math.PI * 2); ctx.fill();
  }
  ctx.strokeStyle = '#ffcf62';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(sx + 9, sy + 9, sw - 18, sh - 18);
  // Mini lighthouse silhouette inside stamp
  ctx.fillStyle = '#fffaf0';
  ctx.beginPath();
  ctx.moveTo(sx + sw / 2 - 9, sy + 88);
  ctx.lineTo(sx + sw / 2 - 5, sy + 48);
  ctx.lineTo(sx + sw / 2 + 5, sy + 48);
  ctx.lineTo(sx + sw / 2 + 9, sy + 88);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d94d2b';
  ctx.fillRect(sx + sw / 2 - 7, sy + 62, 14, 11);
  ctx.fillStyle = '#ffcf62';
  ctx.beginPath(); ctx.arc(sx + sw / 2, sy + 44, 5, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = 'center';
  ctx.font = '700 10px "OffshoreMono", monospace';
  ctx.fillText('PAR AVION', sx + sw / 2, sy + 28);
  ctx.fillStyle = '#fffaf0';
  ctx.font = '700 11px "OffshoreMono", monospace';
  ctx.fillText('18°N · 48H', sx + sw / 2, sy + 112);

  // Circular postmark + wavy cancellation lines
  ctx.strokeStyle = 'rgba(7, 57, 88, 0.34)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(984, 112, 34, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(984, 112, 27, 0, Math.PI * 2); ctx.stroke();
  ctx.fillStyle = 'rgba(7, 57, 88, 0.5)';
  ctx.font = '700 8px "OffshoreMono", monospace';
  ctx.fillText('LINGSHUI', 984, 106);
  ctx.fillText('DEC 2026', 984, 120);
  for (let row = 0; row < 4; row++) {
    ctx.beginPath();
    const wy = sy + 44 + row * 15;
    for (let x = 900; x <= 952; x += 5) {
      const yy = wy + Math.sin((x - 900) * 0.24) * 3;
      if (x === 900) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Header & title
  ctx.textAlign = 'left';
  ctx.fillStyle = '#d94d2b';
  ctx.font = '700 13px "OffshoreMono", monospace';
  ctx.fillText('PAR AVION · OFFSHORE 48H', rx, 82);
  ctx.fillStyle = '#073958';
  ctx.font = '700 34px "OffshoreSC", sans-serif';
  ctx.fillText(opts.stopTitle.slice(0, 10), rx, 134);
  ctx.fillStyle = '#607380';
  ctx.font = 'italic 15px "OffshoreNR", Georgia, serif';
  ctx.fillText('Greetings from the South China Sea', rx, 168);

  // Ruled airmail correspondence lines
  const startY = 258;
  const lineGap = 54;
  ctx.strokeStyle = '#dfd5c3';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    const ly = startY + i * lineGap + 12;
    ctx.beginPath();
    ctx.moveTo(rx, ly);
    ctx.lineTo(1152, ly);
    ctx.stroke();
  }

  const text = opts.message.trim() || (isNonZhLang(opts.lang) ? 'Next time, show me your hometown.' : '下次，换你带我去你的家乡。');
  ctx.fillStyle = '#142d3d';
  ctx.font = '500 26px "OffshoreSC", sans-serif';
  let line = '';
  let y = startY;
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > 436) {
      ctx.fillText(line, rx, y);
      line = ch;
      y += lineGap;
      if (y > startY + lineGap * 4) break;
    } else {
      line += ch;
    }
  }
  if (line && y <= startY + lineGap * 4) ctx.fillText(line, rx, y);

  // Crimson port ink seals
  const seals = (opts.stamps && opts.stamps.length > 0 ? opts.stamps : [['LI AN PORT', '离岸48H'] as [string, string]]).slice(0, 4);
  seals.forEach(([enCode, zhLabel], idx) => {
    const cx = 758 + idx * 106;
    const cy = 628 + (idx % 2 === 0 ? -10 : 10);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.14);
    ctx.strokeStyle = '#b9381c';
    ctx.fillStyle = '#b9381c';
    ctx.globalAlpha = opts.stamps && opts.stamps.length > 0 ? 0.86 : 0.48;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 36, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '700 10px "OffshoreMono", monospace';
    ctx.fillText(enCode.slice(0, 12), 0, -14);
    ctx.font = '700 16px "OffshoreSC", sans-serif';
    ctx.fillText(zhLabel.slice(0, 4), 0, 8);
    ctx.font = '600 9px "OffshoreMono", monospace';
    ctx.fillText('★ 48H ★', 0, 24);
    ctx.restore();
  });

  ctx.fillStyle = '#73828d';
  ctx.font = '500 13px "OffshoreMono", monospace';
  ctx.fillText('POSTMARK · LINGSHUI, HAINAN · DEC 2026', rx, 742);
  return cv;
}

let printBlobUrls: string[] = [];
export async function printDoubleSidedPass(front: HTMLCanvasElement, back: HTMLCanvasElement): Promise<void> {
  let box = document.getElementById('printbox');
  if (!box) {
    box = document.createElement('div');
    box.id = 'printbox';
    document.body.appendChild(box);
  }
  for (const u of printBlobUrls) revokeIfBlob(u);
  printBlobUrls = [];
  box.textContent = '';
  for (const c of [front, back]) {
    const { url, isBlob } = await canvasToBlobUrl(c);
    if (isBlob) printBlobUrls.push(url);
    const im = new Image();
    im.src = url;
    await im.decode();
    box.appendChild(im);
  }
  window.print();
}

/**
 * Editorial Travel Journal Poster (1080×1520)
 * Magazine-grade masthead, hairline KPI strip, taped Polaroids,
 * REAL OSM Lingshui coastline & lagoon cartographic map trace, crimson seals & per-route QR.
 */
export async function renderTravelJournalPoster(opts: {
  names: string;
  lang: Lang;
  chain: readonly ChainItem[];
  chart: CoastChart;
  mapImage: HTMLImageElement;
  budget: BudgetResult;
  dates: readonly string[];
  photos: readonly PhotoItem[];
  stamps: readonly [string, string][];
  sunsetCount: number;
  shareUrl: string;
}): Promise<HTMLCanvasElement> {
  const cv = document.createElement('canvas');
  cv.width = 1080;
  cv.height = 1520;
  const ctx = cv.getContext('2d')!;

  // Deep marine frame + warm archival paper
  ctx.fillStyle = '#062c44';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#faf4e6';
  ctx.fillRect(34, 34, cv.width - 68, cv.height - 68);
  drawPaperGrain(ctx, 34, 34, cv.width - 68, cv.height - 68);
  ctx.strokeStyle = '#d3c7b2';
  ctx.lineWidth = 1.6;
  ctx.strokeRect(50, 50, cv.width - 100, cv.height - 100);

  // Editorial Magazine Masthead
  ctx.fillStyle = '#073958';
  ctx.fillRect(34, 34, cv.width - 68, 236);
  ctx.fillStyle = '#d94d2b';
  ctx.fillRect(34, 270, cv.width - 68, 5);

  ctx.fillStyle = '#ffcf62';
  ctx.font = '700 14px "OffshoreMono", monospace';
  ctx.fillText('OFFSHORE 48 HOURS · ISSUE NO. 48 · LINGSHUI, HAINAN', 78, 86);
  ctx.fillStyle = '#fffaf0';
  ctx.font = '700 54px "OffshoreSC", sans-serif';
  ctx.fillText(isNonZhLang(opts.lang) ? 'Our 48 Hours in Lingshui' : '我们的陵水 48 小时', 78, 162);
  ctx.fillStyle = 'rgba(255, 250, 240, 0.82)';
  ctx.font = 'italic 22px "OffshoreNR", Georgia, serif';
  ctx.fillText('The weekend we went offshore.', 78, 206);
  ctx.fillStyle = '#ffcf62';
  ctx.font = '600 15px "OffshoreMono", monospace';
  ctx.fillText(`${opts.dates[0]} – ${opts.dates[2]}   ·   ${opts.names || 'Lin & Amara'}   ·   18°24′N 110°00′E`, 78, 244);

  // Hairline KPI strip
  const stops = opts.chain.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop');
  const totalKm = opts.chain
    .filter((c): c is Extract<ChainItem, { type: 'leg' }> => c.type === 'leg')
    .reduce((sum, c) => sum + legDistanceKm(c.x), 0);
  const stats = [
    [String(stops.length), isNonZhLang(opts.lang) ? 'PLANNED STOPS' : '计划停靠'],
    [String(opts.stamps.length), isNonZhLang(opts.lang) ? 'PORT STAMPS' : '收藏印章'],
    [String(opts.sunsetCount), isNonZhLang(opts.lang) ? 'SEA SUNSETS' : '海边日落'],
    [`${totalKm.toFixed(0)} km`, isNonZhLang(opts.lang) ? 'DISTANCE' : '行程总里程'],
  ];
  ctx.strokeStyle = '#d3c7b2';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(78, 304, 924, 96);
  stats.forEach(([val, lbl], i) => {
    const sx = 78 + i * 231;
    if (i > 0) {
      ctx.beginPath(); ctx.moveTo(sx, 318); ctx.lineTo(sx, 386); ctx.stroke();
    }
    ctx.fillStyle = i % 2 === 0 ? '#073958' : '#d94d2b';
    ctx.font = '700 36px "OffshoreMono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(val, sx + 115, 356);
    ctx.fillStyle = '#526673';
    ctx.font = '600 14px "OffshoreSC", sans-serif';
    ctx.fillText(lbl, sx + 115, 384);
  });
  ctx.textAlign = 'left';

  // 3 Taped Polaroids with realistic paper depth
  const picks = opts.photos.slice(0, 3);
  const frames = await Promise.all(picks.map(async photo => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.src = photo.u;
    return img.decode().then(() => img, () => null);
  }));
  for (let i = 0; i < picks.length; i++) {
    const px = 78 + i * 316;
    const py = 442;
    const rot = i === 0 ? -0.028 : i === 1 ? 0.018 : -0.022;
    ctx.save();
    ctx.translate(px + 146, py + 152);
    ctx.rotate(rot);
    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(7, 57, 88, 0.2)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 10;
    ctx.fillRect(-146, -152, 292, 316);
    ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#e5dccb';
    ctx.lineWidth = 1.4;
    ctx.strokeRect(-146, -152, 292, 316);

    // Translucent masking tape strip at top
    ctx.fillStyle = 'rgba(255, 224, 152, 0.62)';
    ctx.fillRect(-44, -166, 88, 24);

    const img = frames[i];
    if (img) {
      const fw = 264, fh = 228;
      const sc = Math.max(fw / img.naturalWidth, fh / img.naturalHeight);
      ctx.save();
      ctx.beginPath();
      ctx.rect(-132, -138, fw, fh);
      ctx.clip();
      ctx.drawImage(img, -132 + (fw - img.naturalWidth * sc) / 2, -138 + (fh - img.naturalHeight * sc) / 2, img.naturalWidth * sc, img.naturalHeight * sc);
      ctx.restore();
    } else {
      ctx.fillStyle = '#073958';
      ctx.fillRect(-132, -138, 264, 228);
    }
    ctx.fillStyle = '#0f2c3d';
    ctx.font = '600 16px "OffshoreSC", sans-serif';
    const caption = isNonZhLang(opts.lang) ? picks[i].ce : picks[i].cz;
    const lines = [''];
    for (const word of caption.match(/[a-zA-Z0-9'’-]+|./gu) ?? []) {
      const n = lines.length - 1;
      if (ctx.measureText(lines[n] + word).width <= 256) lines[n] += word;
      else if (n === 0) lines.push(word.trimStart());
      else {
        lines[n] = lines[n].trimEnd() + '…';
        break;
      }
    }
    lines.forEach((line, j) => ctx.fillText(line, -128, lines.length === 1 ? 128 : 116 + j * 22, 256));
    ctx.restore();
  }

  // Use the same illustration as the journal, with the complete timetable.
  ctx.save();
  ctx.drawImage(opts.mapImage, 78, 795, 422, 422);
  ctx.translate(526, 795);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#113d46';
  ctx.font = '700 23px "OffshoreSC", sans-serif';
  ctx.fillText(opts.chart.en ? 'Along the Coast' : '沿海三日', 0, 16);
  if (!opts.chart.en) {
    ctx.font = 'italic 18px "OffshoreNR", Georgia, serif';
    ctx.fillStyle = '#28655e';
    ctx.fillText('Along the Coast', 114, 17);
  }
  ctx.font = '500 14px "OffshoreSC", sans-serif';
  ctx.fillText(opts.chart.en ? 'Estimated arrival' : '预计到站', 348, 17);
  const rowH = Math.min(29, 285 / Math.max(1, opts.chart.stops.length));
  const size = Math.min(17, Math.floor(rowH * .86));
  let y = 43;
  for (const d of opts.chart.days) {
    ctx.fillStyle = '#e5dbc3';
    ctx.fillRect(0, y, 475, 1);
    ctx.fillStyle = '#b84222';
    ctx.font = 'italic 700 19px "OffshoreNR", Georgia, serif';
    ctx.fillText('Day 0' + (d.day + 1), 0, y + 17);
    ctx.fillStyle = '#113d46';
    ctx.font = '700 17px "OffshoreSC", sans-serif';
    ctx.fillText(d.title, 82, y + 16, 310);
    ctx.fillStyle = '#345d58';
    ctx.font = '500 15px "OffshoreMono", monospace';
    ctx.fillText(opts.dates[d.day], 420, y + 17);
    y += 30;
    for (const stop of d.stops) {
      ctx.font = `500 ${size}px "OffshoreMono", monospace`;
      ctx.fillStyle = '#086c64';
      ctx.fillText(hhmm(stop.a), 0, y + rowH / 2);
      ctx.fillStyle = '#113d46';
      ctx.font = `500 ${size}px "OffshoreSC", sans-serif`;
      ctx.fillText(stop.name, 82, y + rowH / 2, 390);
      y += rowH;
    }
  }
  ctx.restore();

  // Footer with Crimson Port Seals & Dynamic Per-Route QR
  const seals = opts.stamps.slice(0, 5);
  if (!seals.length) {
    const en = isNonZhLang(opts.lang);
    ctx.fillStyle = '#006e6a';
    ctx.font = '700 17px "OffshoreSC", sans-serif';
    ctx.fillText(en ? 'BEFORE YOU GO' : '出发前的约定', 78, 1246);
    ctx.fillStyle = '#073958';
    ctx.font = '600 28px "OffshoreSC", sans-serif';
    ctx.fillText(en ? 'Which stop are you most excited about?' : '这 48 小时，你最期待哪一站？', 78, 1296, 674);
    ctx.font = '500 18px "OffshoreSC", sans-serif';
    ctx.fillText(en ? 'Scan to open the plan. Share your changes with your travel partner.' :
      '扫码打开这份行程，选好想去的地方，把新路线发给同行的人。', 78, 1338, 674);
  }
  seals.forEach(([enCode, zhLabel], idx) => {
    const cx = 136 + idx * 124;
    const cy = 1296 + (idx % 2 === 0 ? -8 : 8);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.12);
    ctx.strokeStyle = '#b9381c';
    ctx.fillStyle = '#b9381c';
    ctx.globalAlpha = 0.86;
    ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, 0, 48, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = '700 10px "OffshoreMono", monospace';
    ctx.fillText(enCode.slice(0, 12), 0, -14);
    ctx.font = '700 17px "OffshoreSC", sans-serif';
    ctx.fillText(zhLabel.slice(0, 4), 0, 8);
    ctx.font = '600 9px "OffshoreMono", monospace';
    ctx.fillText('★ 48H ★', 0, 26);
    ctx.restore();
  });

  const jQrOk = drawQrCode(ctx, 824, 1243, 168, opts.shareUrl, opts.lang);
  ctx.fillStyle = jQrOk ? '#073958' : '#b9381c';
  ctx.font = '600 14px "OffshoreSC", sans-serif';
  ctx.fillText(
    jQrOk
      ? isNonZhLang(opts.lang)
        ? 'Scan to restore this trip'
        : '扫码还原同款行程'
      : isNonZhLang(opts.lang)
        ? 'Link too long — copy URL'
        : '链接过长，请复制链接',
    826,
    1446
  );
  ctx.fillStyle = '#526673';
  ctx.font = '500 15px "OffshoreMono", monospace';
  ctx.fillText(`EST. ¥${money(opts.budget.lean.total)}–${money(opts.budget.comfort.total)} / PP · LINGSHUI, HAINAN`, 78, 1412);

  return cv;
}
