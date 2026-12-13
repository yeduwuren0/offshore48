import qrRaw from '../generated/qr.json';
import type { BudgetResult, ChainItem, Lang, PhotoItem, RouteData, TripSettings } from '../core/types';
import { dayOf, hhmm } from '../core/time';
import { money } from '../i18n/dict';

interface QrPayload {
  size: number;
  bits: string;
}

const QR_DATA = qrRaw as unknown as QrPayload | number[][];

function drawQrCode(ctx: CanvasRenderingContext2D, x: number, y: number, pxSize: number): void {
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 10, y - 10, pxSize + 20, pxSize + 20);
  ctx.strokeStyle = '#d4cab9';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x - 10, y - 10, pxSize + 20, pxSize + 20);

  ctx.fillStyle = '#0b2634';
  if (Array.isArray(QR_DATA) && QR_DATA.length) {
    const n = QR_DATA.length;
    const cell = pxSize / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < QR_DATA[r].length; c++) {
        if (QR_DATA[r][c]) {
          ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
    return;
  }
  if (QR_DATA && !Array.isArray(QR_DATA) && typeof QR_DATA.size === 'number' && typeof QR_DATA.bits === 'string') {
    const n = QR_DATA.size;
    const bits = QR_DATA.bits;
    const cell = pxSize / n;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (bits[r * n + c] === '1') {
          ctx.fillRect(x + c * cell, y + r * cell, Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
  }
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

export function renderBoardingPassFront(opts: {
  names: string;
  lang: Lang;
  chain: readonly ChainItem[];
  budget: BudgetResult;
  settings: TripSettings;
  dates: readonly string[];
}): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 1280;
  const ctx = cv.getContext('2d')!;

  // Outer nautical frame & warm ticket paper
  ctx.fillStyle = '#0b2634';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#faf6ee';
  ctx.fillRect(28, 28, cv.width - 56, cv.height - 56);

  // Subtle inner gold border
  ctx.strokeStyle = 'rgba(186, 152, 92, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, cv.width - 80, cv.height - 80);

  // Header masthead band
  ctx.fillStyle = '#0e2f40';
  ctx.fillRect(28, 28, cv.width - 56, 198);

  // Decorative latitude compass arcs in header
  ctx.save();
  ctx.strokeStyle = 'rgba(228, 182, 99, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(620, 126, 66, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(620, 126, 44, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(228, 182, 99, 0.85)';
  ctx.font = '700 13px "OffshoreMono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText('18°N', 620, 122);
  ctx.fillText('110°E', 620, 140);
  ctx.restore();

  // Brand pill
  ctx.fillStyle = '#e4b663';
  ctx.fillRect(58, 58, 102, 26);
  ctx.fillStyle = '#0b2634';
  ctx.font = '700 15px "OffshoreMono", monospace';
  ctx.fillText('LA · 48H', 70, 76);

  ctx.fillStyle = 'rgba(228, 182, 99, 0.9)';
  ctx.font = '600 16px "OffshoreMono", monospace';
  ctx.fillText('COASTAL BOARDING PASS', 174, 76);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 42px "OffshoreSC", sans-serif';
  ctx.fillText(opts.lang === 'en' ? 'Offshore 48 Hours' : '离岸48小时 · 登船证', 58, 146);

  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '400 18px "OffshoreMono", monospace';
  ctx.fillText(`${opts.dates[0]} – ${opts.dates[2]}   ·   DEP ${opts.settings.depTime}   ·   ${opts.settings.party} PAX`, 58, 192);

  // Passenger & budget strip
  ctx.fillStyle = '#5a6e7a';
  ctx.font = '600 13px "OffshoreMono", monospace';
  ctx.fillText(opts.lang === 'en' ? 'PASSENGERS' : '同行者 PASSENGERS', 58, 258);
  ctx.fillText(opts.lang === 'en' ? 'EST. BUDGET / PP' : '人均估算 BUDGET / PP', 430, 258);

  ctx.fillStyle = '#142a36';
  ctx.font = '700 26px "OffshoreSC", sans-serif';
  ctx.fillText((opts.names.trim() || (opts.lang === 'en' ? 'Campus Travellers' : '黎安同行者')).slice(0, 22), 58, 294);
  ctx.fillStyle = '#c84b2c';
  ctx.font = '700 26px "OffshoreMono", monospace';
  ctx.fillText(`¥${money(opts.budget.lean.total)}–${money(opts.budget.comfort.total)}`, 430, 294);

  // Authentic ticket perforation tear line with side notches
  const tearY = 324;
  ctx.strokeStyle = '#c8bfb0';
  ctx.lineWidth = 2;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(52, tearY);
  ctx.lineTo(cv.width - 52, tearY);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = '#0b2634';
  ctx.beginPath();
  ctx.arc(28, tearY, 16, -Math.PI / 2, Math.PI / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cv.width - 28, tearY, 16, Math.PI / 2, (Math.PI * 3) / 2);
  ctx.fill();

  // Itinerary stops grouped cleanly with Day pills
  const stops = opts.chain.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop');
  let y = 368;
  let lastDay = -1;
  for (const it of stops.slice(0, 14)) {
    const s = it.x;
    const d = dayOf(it.a);
    if (d !== lastDay) {
      if (lastDay !== -1) y += 8;
      lastDay = d;
      ctx.fillStyle = '#e6f2f1';
      ctx.fillRect(58, y - 20, 134, 24);
      ctx.fillStyle = '#0e7c7b';
      ctx.font = '700 14px "OffshoreMono", monospace';
      ctx.fillText(`DAY ${d + 1} · ${opts.dates[d] || ''}`, 68, y - 3);
      y += 28;
    }
    // Timeline dot
    ctx.fillStyle = '#d94d2b';
    ctx.beginPath();
    ctx.arc(70, y - 6, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0e7c7b';
    ctx.font = '600 17px "OffshoreMono", monospace';
    ctx.fillText(`${s.no || '·'}  ${hhmm(s.visitStart ?? s.arrive)}`, 86, y);

    ctx.fillStyle = '#182b36';
    ctx.font = '600 20px "OffshoreSC", sans-serif';
    const title = opts.lang === 'en' ? s.card_title_en : s.card_title_zh;
    ctx.fillText(title.slice(0, 22), 214, y);
    y += 40;
    if (y > 970) break;
  }

  // Bottom QR & boarding stub section
  const stubY = 1004;
  ctx.strokeStyle = '#d4cab9';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(58, stubY);
  ctx.lineTo(cv.width - 58, stubY);
  ctx.stroke();

  const qrSize = 158;
  const qrX = cv.width - 68 - qrSize;
  const qrY = 1034;
  drawQrCode(ctx, qrX, qrY, qrSize);

  ctx.fillStyle = '#0e2f40';
  ctx.font = '700 20px "OffshoreSC", sans-serif';
  ctx.fillText(opts.lang === 'en' ? 'Interactive Coastal Map' : '扫码打开线上互动海图', 58, 1068);
  ctx.fillStyle = '#4e5f6b';
  ctx.font = '400 16px "OffshoreSC", sans-serif';
  ctx.fillText(opts.lang === 'en' ? 'PWA offline cached · Zero data upload' : '首次打开自动离线缓存 · 陵水无信号照常可用', 58, 1102);
  ctx.fillText(opts.lang === 'en' ? 'Check park notices for ferry & cableway hours' : '分界洲 18:00 / 呆呆岛 17:00 末班船请以公告为准', 58, 1132);
  ctx.fillStyle = '#0e7c7b';
  ctx.font = '600 14px "OffshoreMono", monospace';
  ctx.fillText('yeduwuren0.github.io/offshore48/?demo=1', 58, 1176);

  return cv;
}

export function renderBoardingPassBack(route: RouteData, lang: Lang): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 1280;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#0b2634';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#faf6ee';
  ctx.fillRect(28, 28, cv.width - 56, cv.height - 56);
  ctx.strokeStyle = 'rgba(186, 152, 92, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 40, cv.width - 80, cv.height - 80);

  ctx.fillStyle = '#0e2f40';
  ctx.fillRect(28, 28, cv.width - 56, 128);
  ctx.fillStyle = '#e4b663';
  ctx.font = '600 14px "OffshoreMono", monospace';
  ctx.fillText('PRE-TRIP VERIFICATION CHECKLIST · BACK', 58, 66);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 32px "OffshoreSC", sans-serif';
  ctx.fillText(lang === 'en' ? 'Confirm Before You Go (15)' : '出发前核实清单（15 项）', 58, 116);

  ctx.fillStyle = '#5c6b75';
  ctx.font = '400 16px "OffshoreSC", sans-serif';
  ctx.fillText((lang === 'en' ? route.meta.verify.line_en : route.meta.verify.line_zh).slice(0, 46), 58, 192);

  let y = 240;
  for (const item of route.verify_checklist.slice(0, 15)) {
    const isHigh = item.impact === 'high';
    ctx.strokeStyle = isHigh ? '#c84b2c' : '#6c7c86';
    ctx.lineWidth = 2.2;
    ctx.strokeRect(58, y - 17, 19, 19);

    ctx.fillStyle = isHigh ? '#fde8e2' : '#eef3f5';
    ctx.fillRect(88, y - 18, 56, 20);
    ctx.fillStyle = isHigh ? '#b9381c' : '#4a606c';
    ctx.font = '700 11px "OffshoreMono", monospace';
    ctx.fillText(item.impact.toUpperCase().slice(0, 4), 95, y - 4);

    ctx.fillStyle = '#182b36';
    ctx.font = '500 18px "OffshoreSC", sans-serif';
    const label = (lang === 'en' ? item.item_en : item.item_zh).slice(0, 29);
    ctx.fillText(label, 156, y);

    ctx.strokeStyle = 'rgba(212, 202, 185, 0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(58, y + 16);
    ctx.lineTo(cv.width - 58, y + 16);
    ctx.stroke();
    y += 58;
  }

  ctx.fillStyle = '#0e2f40';
  ctx.fillRect(58, 1136, cv.width - 116, 76);
  ctx.fillStyle = '#e4b663';
  ctx.font = '700 14px "OffshoreMono", monospace';
  ctx.fillText('EMERGENCY · LINGSHUI HAINAN', 78, 1164);
  ctx.fillStyle = '#ffffff';
  ctx.font = '500 16px "OffshoreSC", sans-serif';
  ctx.fillText('报警 110  ·  急救 120  ·  旅游热线 12345  ·  县人民医院 24h 急诊', 78, 1194);
  return cv;
}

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

  // Warm archival postcard stock + fine border
  ctx.fillStyle = '#f8f3e8';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.strokeStyle = '#d8cdba';
  ctx.lineWidth = 3;
  ctx.strokeRect(18, 18, cv.width - 36, cv.height - 36);

  // Left matted photo frame
  const px = 42, py = 42, pw = 626, ph = 716;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(px - 8, py - 8, pw + 16, ph + 16);
  ctx.strokeStyle = '#ddd3c2';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(px - 8, py - 8, pw + 16, ph + 16);
  ctx.fillStyle = '#0e2f40';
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
      // Subtle lower photo caption gradient
      const grad = ctx.createLinearGradient(0, py + ph - 90, 0, py + ph);
      grad.addColorStop(0, 'rgba(8,22,32,0)');
      grad.addColorStop(1, 'rgba(8,22,32,0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(px, py + ph - 90, pw, 90);
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.font = '500 15px "OffshoreSC", sans-serif';
      const cap = (opts.lang === 'en' ? opts.photo.ce : opts.photo.cz).slice(0, 38);
      ctx.fillText(cap, px + 18, py + ph - 22);
      ctx.restore();
    } catch {
      // keep nautical backdrop
    }
  }

  // Right editorial airmail postcard half
  const rx = 708;

  // Vintage Postage Stamp in top-right corner
  const sx = 1044, sy = 50, sw = 106, sh = 126;
  ctx.save();
  ctx.fillStyle = '#0e2f40';
  ctx.fillRect(sx, sy, sw, sh);
  ctx.strokeStyle = '#f8f3e8';
  ctx.lineWidth = 4;
  ctx.setLineDash([4, 6]);
  ctx.strokeRect(sx, sy, sw, sh);
  ctx.setLineDash([]);
  ctx.strokeStyle = '#e4b663';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(sx + 8, sy + 8, sw - 16, sh - 16);
  ctx.fillStyle = '#e4b663';
  ctx.textAlign = 'center';
  ctx.font = '700 12px "OffshoreMono", monospace';
  ctx.fillText('AIR MAIL', sx + sw / 2, sy + 30);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px "OffshoreMono", monospace';
  ctx.fillText('18°N', sx + sw / 2, sy + 72);
  ctx.fillStyle = '#f4a261';
  ctx.font = '600 11px "OffshoreMono", monospace';
  ctx.fillText('LINGSHUI', sx + sw / 2, sy + 96);
  ctx.fillText('48 HOURS', sx + sw / 2, sy + 112);

  // Wavy cancellation postmark lines left of stamp
  ctx.strokeStyle = 'rgba(11, 38, 52, 0.25)';
  ctx.lineWidth = 1.6;
  for (let row = 0; row < 4; row++) {
    ctx.beginPath();
    const wy = sy + 32 + row * 18;
    for (let x = 928; x <= 1034; x += 6) {
      const yy = wy + Math.sin((x - 928) * 0.22) * 3.5;
      if (x === 928) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Header & title
  ctx.fillStyle = '#c84b2c';
  ctx.font = '700 16px "OffshoreMono", monospace';
  ctx.fillText('OFFSHORE 48H · HAINAN', rx, 84);
  ctx.fillStyle = '#122836';
  ctx.font = '700 32px "OffshoreSC", sans-serif';
  ctx.fillText(opts.stopTitle.slice(0, 11), rx, 134);
  ctx.fillStyle = '#607380';
  ctx.font = '400 15px "OffshoreMono", monospace';
  ctx.fillText('18°24′N · 110°00′E', rx, 166);

  // Stationery ruled message lines
  const startY = 256;
  const lineGap = 54;
  ctx.strokeStyle = '#dfd6c5';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 5; i++) {
    const ly = startY + i * lineGap + 12;
    ctx.beginPath();
    ctx.moveTo(rx, ly);
    ctx.lineTo(1152, ly);
    ctx.stroke();
  }

  // Wrapped handwritten-feel message on ruled lines
  const text = opts.message.trim() || (opts.lang === 'en' ? 'Next time, show me your hometown.' : '下次，换你带我去你的家乡。');
  ctx.fillStyle = '#1c3340';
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

  // Collected crimson port ink seals (or default subtle coastal seal if none stamped yet)
  const seals = (opts.stamps && opts.stamps.length > 0 ? opts.stamps : [['LI AN PORT', '离岸48H'] as [string, string]]).slice(0, 4);
  seals.forEach(([enCode, zhLabel], idx) => {
    const cx = 758 + idx * 106;
    const cy = 626 + (idx % 2 === 0 ? -10 : 10);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.14);
    ctx.strokeStyle = '#b9381c';
    ctx.fillStyle = '#b9381c';
    ctx.globalAlpha = opts.stamps && opts.stamps.length > 0 ? 0.86 : 0.42;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(0, 0, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, 36, 0, Math.PI * 2);
    ctx.stroke();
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
  ctx.font = '500 14px "OffshoreMono", monospace';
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
