import qrRaw from '../generated/qr.json';
import type { BudgetResult, ChainItem, Lang, PhotoItem, RouteData, TripSettings } from '../core/types';
import { hhmm } from '../core/time';
import { money } from '../i18n/dict';

const QR_MATRIX = qrRaw as unknown as number[][];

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

  // Background
  ctx.fillStyle = '#0c2735';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#f8f4ec';
  ctx.fillRect(32, 32, cv.width - 64, cv.height - 64);

  // Header band
  ctx.fillStyle = '#0f3344';
  ctx.fillRect(32, 32, cv.width - 64, 176);
  ctx.fillStyle = '#e5bc74';
  ctx.font = '600 20px "OffshoreMono", monospace';
  ctx.fillText('LA · 48H  BOARDING PASS', 64, 82);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 42px "OffshoreSC", sans-serif';
  ctx.fillText(opts.lang === 'en' ? 'Offshore 48 Hours' : '离岸48小时 · 登船证', 64, 144);
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '400 20px "OffshoreSC", sans-serif';
  ctx.fillText(`${opts.dates[0]} – ${opts.dates[2]} · ${opts.settings.depTime} · ${opts.settings.party}p`, 64, 182);

  // Passenger & budget strip
  ctx.fillStyle = '#18303e';
  ctx.font = '600 22px "OffshoreSC", sans-serif';
  ctx.fillText(opts.names.trim() || (opts.lang === 'en' ? 'Campus Travellers' : '黎安同行者'), 64, 256);
  ctx.fillStyle = '#c84b2c';
  ctx.font = '700 24px "OffshoreMono", monospace';
  ctx.fillText(`¥${money(opts.budget.lean.total)}–${money(opts.budget.comfort.total)} / pp`, 410, 256);

  // Divider
  ctx.strokeStyle = '#d8cfc0';
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.moveTo(56, 282);
  ctx.lineTo(cv.width - 56, 282);
  ctx.stroke();
  ctx.setLineDash([]);

  // Stops list
  const stops = opts.chain.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop');
  let y = 330;
  for (const it of stops.slice(0, 14)) {
    const s = it.x;
    ctx.fillStyle = '#0e7c7b';
    ctx.font = '600 18px "OffshoreMono", monospace';
    ctx.fillText(`${s.no || '·'}  ${hhmm(s.visitStart ?? s.arrive)}`, 64, y);
    ctx.fillStyle = '#1a2d38';
    ctx.font = '600 21px "OffshoreSC", sans-serif';
    ctx.fillText(opts.lang === 'en' ? s.card_title_en : s.card_title_zh, 200, y);
    y += 46;
  }

  // QR Code block at bottom right
  const qrSize = 160;
  const qrX = cv.width - 64 - qrSize;
  const qrY = cv.height - 64 - qrSize - 24;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX - 10, qrY - 10, qrSize + 20, qrSize + 20);
  if (Array.isArray(QR_MATRIX) && QR_MATRIX.length) {
    const cell = qrSize / QR_MATRIX.length;
    ctx.fillStyle = '#0f2836';
    for (let r = 0; r < QR_MATRIX.length; r++) {
      for (let c = 0; c < QR_MATRIX[r].length; c++) {
        if (QR_MATRIX[r][c]) ctx.fillRect(qrX + c * cell, qrY + r * cell, Math.ceil(cell), Math.ceil(cell));
      }
    }
  }
  ctx.fillStyle = '#4e5f6b';
  ctx.font = '400 16px "OffshoreSC", sans-serif';
  ctx.fillText('扫码打开线上互动地图 (?demo=1)', 64, qrY + 60);
  ctx.fillText('离线单文件版可断网直接使用 · 零数据上传', 64, qrY + 94);
  ctx.fillStyle = '#7b8a94';
  ctx.font = '400 14px "OffshoreMono", monospace';
  ctx.fillText('yeduwuren0.github.io/offshore48/?demo=1', 64, qrY + 132);
  return cv;
}

export function renderBoardingPassBack(route: RouteData, lang: Lang): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = 720;
  cv.height = 1280;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#0c2735';
  ctx.fillRect(0, 0, cv.width, cv.height);
  ctx.fillStyle = '#f8f4ec';
  ctx.fillRect(32, 32, cv.width - 64, cv.height - 64);

  ctx.fillStyle = '#0f3344';
  ctx.font = '700 32px "OffshoreSC", sans-serif';
  ctx.fillText(lang === 'en' ? 'Pre-Trip Verification Checklist' : '出发前核实清单（15 项）', 64, 108);
  ctx.fillStyle = '#5c6b75';
  ctx.font = '400 18px "OffshoreSC", sans-serif';
  ctx.fillText(lang === 'en' ? route.meta.verify.line_en : route.meta.verify.line_zh, 64, 144);

  let y = 200;
  for (const item of route.verify_checklist.slice(0, 15)) {
    ctx.strokeStyle = item.impact === 'high' ? '#c84b2c' : '#6c7c86';
    ctx.lineWidth = 2;
    ctx.strokeRect(64, y - 18, 20, 20);
    ctx.fillStyle = '#182b36';
    ctx.font = '500 18px "OffshoreSC", sans-serif';
    const label = (lang === 'en' ? item.item_en : item.item_zh).slice(0, 34);
    ctx.fillText(label, 98, y);
    y += 64;
  }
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
  ctx.fillStyle = '#f6f1e7';
  ctx.fillRect(0, 0, cv.width, cv.height);

  // Left photo area
  ctx.fillStyle = '#0f3344';
  ctx.fillRect(44, 44, 620, 712);
  if (opts.photo) {
    try {
      const img = new Image();
      img.src = opts.photo.u;
      await img.decode();
      const scale = Math.max(620 / img.naturalWidth, 712 / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.save();
      ctx.beginPath();
      ctx.rect(44, 44, 620, 712);
      ctx.clip();
      ctx.drawImage(img, 44 + (620 - dw) / 2, 44 + (712 - dh) / 2, dw, dh);
      ctx.restore();
    } catch {
      // keep solid backdrop
    }
  }

  // Right editorial postcard body
  ctx.fillStyle = '#c84b2c';
  ctx.font = '600 18px "OffshoreMono", monospace';
  ctx.fillText('OFFSHORE 48H · LINGSHUI, HAINAN', 704, 108);
  ctx.fillStyle = '#142936';
  ctx.font = '700 34px "OffshoreSC", sans-serif';
  ctx.fillText(opts.stopTitle, 704, 166);

  ctx.strokeStyle = '#d4cab9';
  ctx.beginPath();
  ctx.moveTo(704, 200);
  ctx.lineTo(1148, 200);
  ctx.stroke();

  const text = opts.message.trim() || (opts.lang === 'en' ? 'Next time, show me your hometown.' : '下次，换你带我去你的家乡。');
  ctx.fillStyle = '#253946';
  ctx.font = '400 26px "OffshoreSC", sans-serif';
  // Simple wrap
  let line = '';
  let y = 276;
  for (const ch of text) {
    if (ctx.measureText(line + ch).width > 430) {
      ctx.fillText(line, 704, y);
      line = ch;
      y += 42;
    } else {
      line += ch;
    }
  }
  if (line) ctx.fillText(line, 704, y);

  // Draw up to 4 collected crimson port ink seals on postcard
  const seals = (opts.stamps || []).slice(0, 4);
  seals.forEach(([enCode, zhLabel], idx) => {
    const cx = 758 + idx * 108;
    const cy = 620 + (idx % 2 === 0 ? -10 : 12);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((idx % 2 === 0 ? -1 : 1) * 0.14);
    ctx.strokeStyle = '#b9381c';
    ctx.fillStyle = '#b9381c';
    ctx.globalAlpha = 0.85;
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
  ctx.font = '400 16px "OffshoreMono", monospace';
  ctx.fillText('18°24′N 110°00′E · POSTMARK DEC 2026', 704, 732);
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
