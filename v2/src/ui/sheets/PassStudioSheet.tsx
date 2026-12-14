import { PhotoPreview } from '../PhotoPreview';
import { useEffect, useRef, useState } from 'preact/hooks';
import photosRaw from '../../generated/photos.json';
import { COPY, range, tx } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { ART_EDITIONS } from '../../core/artEditions';
import { getQrCapacityInfo } from '../../core/qr';
import { getStampInfo } from '../../core/studio';
import {
  PLANNER,
  ROUTE_DATA,
  activeChain,
  budget,
  calendar,
  currentShareUrl,
  focusStop,
  lang,
  routeVerification,
  settings,
  showToast,
  stampedStops,
} from '../../application/state';
import {
  downloadCanvasPng,
  printDoubleSidedPass,
  renderBoardingPassBack,
  renderBoardingPassFront,
  renderPostcard,
} from '../../platform/exporter';
import type { PhotoSet } from '../../core/types';
import { IconAnchor, IconDownload, IconMail, IconPrint, IconTicket } from '../Icons';

const PHOTOS = photosRaw as unknown as PhotoSet;
const ALL_PHOTOS = Object.values(PHOTOS.items);

function defaultPhotoIdForStop(stopId: string): string {
  const artMatch = ART_EDITIONS.find((a) => a.st === stopId);
  if (artMatch) return artMatch.id;
  return ART_EDITIONS[2]?.id || ALL_PHOTOS[0]?.id || '';
}

export function PassStudioSheetContent() {
  const L = lang.value;
  const [names, setNames] = useState('Lin & Amara');
  const [msg, setMsg] = useState(isNonZhLang(L) ? 'Next time, show me your hometown.' : '下次，换你带我去你的家乡。');
  const [photoId, setPhotoId] = useState<string>(() => defaultPhotoIdForStop(focusStop.value.id));
  const [zoomSide, setZoomSide] = useState<'front' | 'back' | null>(null);
  const [zoomScale, setZoomScale] = useState<number>(1);
  const [zoomPan, setZoomPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const zoomDragRef = useRef<{ x: number; y: number; px: number; py: number } | null>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const pcRef = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<HTMLCanvasElement>(null);

  const openTicketZoom = (side: 'front' | 'back') => {
    setZoomScale(1);
    setZoomPan({ x: 0, y: 0 });
    setZoomSide(side);
  };
  const stepTicketZoom = (delta: number) => {
    setZoomScale((prev) => {
      const next = Math.max(0.5, Math.min(3.0, +(prev + delta).toFixed(2)));
      if (next <= 1) setZoomPan({ x: 0, y: 0 });
      return next;
    });
  };

  const ch = activeChain.value;
  const b = budget.value;
  const s = settings.value;
  const cal = calendar.value;
  const ver = routeVerification.value;
  const shareUrl = currentShareUrl.value;
  const qrCap = getQrCapacityInfo(shareUrl);
  const selectedPhoto = ART_EDITIONS.find((a) => a.id === photoId) || PHOTOS.items[photoId] || ART_EDITIONS[0] || ALL_PHOTOS[0];
  const stopCount = ch.filter((c) => c.type === 'stop' && c.x.kind === 'stop').length;
  const stampSeals = [...stampedStops.value]
    .map((id) => PLANNER.getStop(id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .map((x) => getStampInfo(x));

  const wishPresets =
    isNonZhLang(L)
      ? ['Next time, show me your hometown.', 'North 18° · Lagoon sunset & sea cableway.', '48 hours offshore in Lingshui, Hainan.']
      : ['下次，换你带我去你的家乡。', '北纬18°的玻璃海、双潟湖日落与跨海索道。', '从黎安出发，离岸48小时的南海记忆。'];

  useEffect(() => {
    const cf = renderBoardingPassFront({ names, lang: L, chain: ch, budget: b, settings: s, dates: cal.dates, shareUrl });
    const cb = renderBoardingPassBack(ROUTE_DATA, L, ver);
    if (frontRef.current) {
      const g = frontRef.current.getContext('2d')!;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.clearRect(0, 0, frontRef.current.width, frontRef.current.height);
      g.drawImage(cf, 0, 0, frontRef.current.width, frontRef.current.height);
    }
    if (backRef.current) {
      const g = backRef.current.getContext('2d')!;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.clearRect(0, 0, backRef.current.width, backRef.current.height);
      g.drawImage(cb, 0, 0, backRef.current.width, backRef.current.height);
    }
    if (zoomSide && zoomRef.current) {
      const src = zoomSide === 'front' ? cf : cb;
      const g = zoomRef.current.getContext('2d')!;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.clearRect(0, 0, zoomRef.current.width, zoomRef.current.height);
      g.drawImage(src, 0, 0, zoomRef.current.width, zoomRef.current.height);
    }
  }, [names, L, ch, b, s, cal.dates, shareUrl, zoomSide, ver]);

  useEffect(() => {
    let alive = true;
    renderPostcard({
      message: msg,
      stopTitle: isNonZhLang(L) ? focusStop.value.card_title_en : focusStop.value.card_title_zh,
      photo: selectedPhoto,
      lang: L,
      stamps: stampSeals,
    }).then((pc) => {
      if (!alive || !pcRef.current) return;
      const g = pcRef.current.getContext('2d')!;
      g.clearRect(0, 0, pcRef.current.width, pcRef.current.height);
      g.drawImage(pc, 0, 0, pcRef.current.width, pcRef.current.height);
    });
    return () => {
      alive = false;
    };
  }, [msg, L, focusStop.value, stampedStops.value, photoId]);

  const dlFront = () =>
    downloadCanvasPng(
      renderBoardingPassFront({ names, lang: L, chain: ch, budget: b, settings: s, dates: cal.dates, shareUrl }),
      'offshore48-pass-front.png'
    );
  const dlBack = () => downloadCanvasPng(renderBoardingPassBack(ROUTE_DATA, L, ver), 'offshore48-pass-back.png');
  const dlPostcard = async () => {
    const pc = await renderPostcard({
      message: msg,
      stopTitle: isNonZhLang(L) ? focusStop.value.card_title_en : focusStop.value.card_title_zh,
      photo: selectedPhoto,
      lang: L,
      stamps: stampSeals,
    });
    await downloadCanvasPng(pc, 'offshore48-postcard.png');
  };
  const doPrint = () =>
    printDoubleSidedPass(
      renderBoardingPassFront({ names, lang: L, chain: ch, budget: b, settings: s, dates: cal.dates, shareUrl }),
      renderBoardingPassBack(ROUTE_DATA, L, ver)
    );

  const copyShareUrl = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast(tx(L, ['已复制专属路线链接（与二维码同步）', 'Copied custom route URL (matches QR)']));
    } catch {
      showToast(shareUrl);
    }
  };

  return (
    <div class="pass-studio">
      <div class="ps-top">
        <div>
          <span class="ps-eyebrow mono">OFFSHORE 48H · PRINT &amp; EXPORT STUDIO</span>
          <h3 id="sheetTitle">{tx(L, ['登船证与航海明信片工作室', 'Boarding Pass & Postcard Studio'])}</h3>
        </div>
        <div class="ps-pills mono">
          <span>{stopCount} {tx(L, COPY.stopsUnit)}</span>
          <span>{range(b.lean.total, b.comfort.total)}</span>
          <span><IconAnchor size={12} /> {stampSeals.length} {tx(L, ['枚印章', 'stamps'])}</span>
        </div>
      </div>

      {/* Section 1: Double-Sided Boarding Pass */}
      <section class="studio-card">
        <div class="sc-head">
          <h4>
            <IconTicket size={15} />{' '}
            {tx(L, [
              `双面登船证（专属路线二维码 + ${ver.checklist.length} 项同步清单）`,
              `Double-Sided Boarding Pass (Per-Route QR + ${ver.checklist.length}-Item Back)`,
            ])}
          </h4>
          <small>{tx(L, ['扫码可直接还原当前路线、人数与日期 · 1440×2560 超清导出 · 点击票面可放大拖拽', 'Scan QR to restore exact trip · 1440×2560 HiDPI PNG · Click pass to inspect & zoom'])}</small>
        </div>
        <div class="pass-row">
          <div class="pass-previews">
            <button type="button" class="ticket-thumb" onClick={() => openTicketZoom('front')}>
              <canvas ref={frontRef} width={1440} height={2560} />
              <span>{tx(L, ['正面 · 点击超清放大', 'Front · Click to zoom'])}</span>
            </button>
            <button type="button" class="ticket-thumb" onClick={() => openTicketZoom('back')}>
              <canvas ref={backRef} width={720} height={1280} />
              <span>{tx(L, ['背面 · 点击超清放大', 'Back · Click to zoom'])}</span>
            </button>
          </div>
          <div class="pass-controls">
            <label class="ps-field">
              <span>{tx(L, ['同行者署名（实时印上票面）', 'Traveller names (printed live on pass)'])}</span>
              <input
                type="text"
                maxLength={28}
                value={names}
                onInput={(e) => setNames((e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            <div class="ps-meta-strip mono">
              <span>{cal.dates[0]} – {cal.dates[2]}</span>
              <span>DEP {s.depTime}</span>
              <span>{s.party} PAX</span>
            </div>
            <div class="ps-share-row">
              <span class="mono" data-share-url>{shareUrl}</span>
              <button type="button" onClick={copyShareUrl}>
                {tx(L, ['复制还原链接', 'Copy Restore Link'])}
              </button>
            </div>
            {!qrCap.ok && (
              <div class="ps-qr-warn" role="alert" data-qr-overflow-warn>
                {tx(L, [
                  `当前自定义路线链接为 ${qrCap.bytes} 字节，超出二维码上限（${qrCap.maxBytes} 字节）。为避免截断，已禁止生成不完整二维码，请直接使用上方「复制还原链接」或精简单段交通覆盖。`,
                  `This custom route URL (${qrCap.bytes} B) exceeds QR capacity (${qrCap.maxBytes} B). Incomplete QR generation is blocked — please use "Copy Restore Link" above or simplify per-leg overrides.`,
                ])}
              </div>
            )}
            <div class="pass-btns">
              <button type="button" class="btn-primary" onClick={dlFront}>
                <IconDownload size={14} /> {tx(L, ['下载正面船票 PNG', 'Download Front PNG'])}
              </button>
              <button type="button" onClick={dlBack}>
                <IconDownload size={14} /> {tx(L, ['下载背面清单 PNG', 'Download Back PNG'])}
              </button>
              <button type="button" onClick={doPrint}>
                <IconPrint size={14} /> {tx(L, ['打印 A4 正反版', 'Print A4 Double-Sided'])}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Collectible Postcard Studio */}
      <section class="studio-card">
        <div class="sc-head">
          <h4><IconMail size={15} /> {tx(L, ['航海纪念明信片（4 幅艺术限定版画 + 17 张实景 + 集章盖印）', 'Coastal Postcard Studio (4 Art Editions + 17 Photos + Seals)'])}</h4>
          <small>
            {stampSeals.length > 0
              ? tx(L, [`已自动盖入 ${stampSeals.length} 枚朱红港口印章`, `${stampSeals.length} crimson port seal(s) stamped`])
              : tx(L, ['在景点详情点击「打卡盖章」可盖入专属港口印章', 'Stamp stops in the drawer to add crimson port seals'])}
          </small>
        </div>
        <div class="postcard-row">
          <div class="pc-stage">
            <canvas ref={pcRef} id="pcCanvas" width={900} height={600} class="pc-preview" />
          </div>
          <div class="pc-controls">
            <div class="ps-field">
              <span>{tx(L, ['艺术限定版画（4 种美学流派）', 'Curated Art Editions (4 Distinct Styles)'])}</span>
              <div class="pc-art-strip" role="listbox" aria-label="Art edition postcards">
                {ART_EDITIONS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    data-art-thumb={a.id}
                    class={`pc-art-thumb ${a.id === selectedPhoto?.id ? 'on' : ''}`}
                    title={isNonZhLang(L) ? `${a.ce} · ${a.styleEn}` : `${a.cz} · ${a.styleZh}`}
                    onClick={() => setPhotoId(a.id)}
                  >
                    <PhotoPreview photo={a} alt={isNonZhLang(L) ? a.ce : a.cz} />
                    <span>{isNonZhLang(L) ? a.styleEn : a.styleZh}</span>
                  </button>
                ))}
              </div>
            </div>
            <div class="ps-field">
              <span>{tx(L, ['或选择实景摄影配图（17 张）', 'Or pick real-place photo (17)'])}</span>
              <div class="pc-photo-strip" role="listbox" aria-label="Postcard photos">
                {ALL_PHOTOS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    class={`pc-thumb ${p.id === selectedPhoto?.id ? 'on' : ''}`}
                    title={isNonZhLang(L) ? p.ce : p.cz}
                    onClick={() => setPhotoId(p.id)}
                  >
                    <PhotoPreview photo={p} alt={isNonZhLang(L) ? p.ce : p.cz} />
                  </button>
                ))}
              </div>
            </div>
            <label class="ps-field">
              <span>{tx(L, ['手写体留言', 'Postcard message'])}</span>
              <input
                id="pcText"
                type="text"
                maxLength={58}
                value={msg}
                onInput={(e) => setMsg((e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            <div class="pc-wishes">
              {wishPresets.map((w, i) => (
                <button key={i} type="button" onClick={() => setMsg(w)}>
                  {w.slice(0, 14)}…
                </button>
              ))}
            </div>
            <button type="button" class="pc-dl-btn" data-pc-dl onClick={dlPostcard}>
              <IconMail size={14} /> {tx(L, ['导出高清明信片 PNG (1200×800)', 'Export HD Postcard PNG (1200×800)'])}
            </button>
          </div>
        </div>
      </section>

      {zoomSide && (
        <div
          class="ticket-zoom-backdrop"
          onClick={() => setZoomSide(null)}
          onWheel={(e) => {
            e.preventDefault();
            stepTicketZoom(e.deltaY < 0 ? 0.25 : -0.25);
          }}
        >
          <div class="ticket-zoom-box" onClick={(e) => e.stopPropagation()}>
            <div class="tz-bar">
              <div class="tz-controls">
                <button type="button" onClick={() => stepTicketZoom(-0.25)} aria-label="Zoom out">−</button>
                <span class="mono tz-pct">{Math.round(zoomScale * 100)}%</span>
                <button type="button" onClick={() => stepTicketZoom(0.25)} aria-label="Zoom in">＋</button>
                <button type="button" onClick={() => { setZoomScale(1); setZoomPan({ x: 0, y: 0 }); }}>
                  {tx(L, ['适配', 'Fit'])}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setZoomSide(zoomSide === 'front' ? 'back' : 'front');
                  }}
                >
                  {zoomSide === 'front' ? tx(L, ['看背面', 'Flip Back']) : tx(L, ['看正面', 'Flip Front'])}
                </button>
                <button type="button" onClick={zoomSide === 'front' ? dlFront : dlBack}>
                  <IconDownload size={13} /> {tx(L, ['下载超清', 'Download'])}
                </button>
              </div>
              <button type="button" class="tz-close" onClick={() => setZoomSide(null)} aria-label="Close">×</button>
            </div>
            <div
              class={`tz-stage ${zoomScale > 1 ? 'can-pan' : ''}`}
              onDblClick={() => {
                if (zoomScale > 1.2) {
                  setZoomScale(1);
                  setZoomPan({ x: 0, y: 0 });
                } else {
                  setZoomScale(2);
                }
              }}
              onPointerDown={(e) => {
                if (zoomScale <= 1) return;
                (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                zoomDragRef.current = { x: e.clientX, y: e.clientY, px: zoomPan.x, py: zoomPan.y };
              }}
              onPointerMove={(e) => {
                if (!zoomDragRef.current) return;
                setZoomPan({
                  x: zoomDragRef.current.px + (e.clientX - zoomDragRef.current.x),
                  y: zoomDragRef.current.py + (e.clientY - zoomDragRef.current.y),
                });
              }}
              onPointerUp={() => {
                zoomDragRef.current = null;
              }}
              onPointerCancel={() => {
                zoomDragRef.current = null;
              }}
            >
              <canvas
                ref={zoomRef}
                width={1440}
                height={2560}
                style={{
                  transform: `translate(${zoomPan.x}px, ${zoomPan.y}px) scale(${zoomScale})`,
                }}
              />
            </div>
            <small class="tz-hint">
              {tx(L, ['滚轮或点击 ± 缩放（50%–300%），双击放大至 200%，放大后可拖拽查看细节', 'Scroll or click ± to zoom (50%–300%), double-click for 200%, drag to pan'])}
            </small>
          </div>
        </div>
      )}
    </div>
  );
}
