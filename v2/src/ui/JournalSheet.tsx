import { useMemo, useState } from 'preact/hooks';
import { dayOf, hhmm } from '../core/time';
import { PhotoPreview } from './PhotoPreview';
import photosRaw from '../generated/photos.json';
import { tx } from '../i18n/dict';
import { isNonZhLang } from '../i18n/multilingual';
import { ART_EDITIONS } from '../core/artEditions';
import { buildCoastTraceSvgData, placeStopNumbers } from '../core/coastTrace';
import { legDistanceKm } from '../core/planner';
import { getStampInfo } from '../core/studio';
import { downloadCanvasPng, renderTravelJournalPoster } from '../platform/exporter';
import {
  PLANNER,
  UNPACKED_GEO,
  activeChain,
  budget,
  calendar,
  currentShareUrl,
  lang,
  sheet,
  showToast,
  stampedStops,
} from '../application/state';
import type { ChainItem, PhotoItem, PhotoSet } from '../core/types';
import { IconAnchor, IconDownload, IconPlay, IconTicket } from './Icons';

const PHOTOS = photosRaw as unknown as PhotoSet;

export function JournalSheetContent({ onReplayTrip }: { onReplayTrip: () => void }) {
  const L = lang.value;
  const ch = activeChain.value;
  const b = budget.value;
  const cal = calendar.value;
  const [exporting, setExporting] = useState(false);
  const [visualMode, setVisualMode] = useState<'art' | 'real'>('art');

  const stops = ch.filter((c): c is Extract<ChainItem, { type: 'stop' }> => c.type === 'stop' && c.x.kind === 'stop');
  const totalKm = ch
    .filter((c): c is Extract<ChainItem, { type: 'leg' }> => c.type === 'leg')
    .reduce((sum, c) => sum + legDistanceKm(c.x), 0);

  const sunsetCount = stops.filter(
    (c) => c.x.view_sunset || ['S02', 'S08', 'P_qingshui-lighthouse', 'P_tufu-bay'].includes(c.x.id)
  ).length;

  const displaySeals = [...stampedStops.value]
    .map((id) => PLANNER.getStop(id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .map((x) => getStampInfo(x));

  // Collect up to 3 real photos matching the user's actual stops
  const realPhotos: PhotoItem[] = [];
  for (const c of stops) {
    const ids = PHOTOS.stops[c.x.id];
    if (ids && ids[0] && PHOTOS.items[ids[0]]) {
      realPhotos.push(PHOTOS.items[ids[0]]);
    }
    if (realPhotos.length >= 3) break;
  }
  if (realPhotos.length < 3) {
    for (const p of Object.values(PHOTOS.items)) {
      if (!realPhotos.some((x) => x.id === p.id)) realPhotos.push(p);
      if (realPhotos.length >= 3) break;
    }
  }
  const stopIdSet = new Set(stops.map((c) => c.x.id));
  const matchedArt = ART_EDITIONS.filter((a) => stopIdSet.has(a.st));
  const artPhotos: PhotoItem[] = [...matchedArt, ...ART_EDITIONS.filter((a) => !matchedArt.includes(a))].slice(0, 3);
  const journeyPhotos: PhotoItem[] = visualMode === 'art' ? artPhotos : realPhotos;

  const [routeDay, setRouteDay] = useState(-1);
  const routeItems = useMemo(() => routeDay < 0 ? ch : ch.filter((c) => dayOf(c.a) === routeDay), [ch, routeDay]);
  const mapTrace = useMemo(() => buildCoastTraceSvgData(UNPACKED_GEO, routeItems, 360, 278, L), [routeItems, L]);
  const pins = useMemo(() => placeStopNumbers(mapTrace), [mapTrace]);
  const visibleStops = stops.filter((c) => routeDay < 0 || dayOf(c.a) === routeDay);

  const handleExportJournal = async () => {
    setExporting(true);
    try {
      const cv = await renderTravelJournalPoster({
        names: 'Lin & Amara',
        lang: L,
        chain: ch,
        geo: UNPACKED_GEO,
        budget: b,
        dates: cal.dates,
        photos: journeyPhotos,
        stamps: displaySeals,
        sunsetCount,
        shareUrl: currentShareUrl.value,
      });
      await downloadCanvasPng(cv, 'offshore48-travel-journal.png');
      showToast(tx(L, ['已导出高清旅行手账 PNG', 'Exported HD Travel Journal PNG']));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div class="journal-finale" data-journal-finale>
      <div class="jf-header">
        <div class="jf-kicker mono">
          <span>ISSUE NO. 48 · LINGSHUI, HAINAN</span>
          <span>{cal.dates[0]} – {cal.dates[2]}</span>
        </div>
        <h3 id="sheetTitle">{tx(L, ['我们的陵水 48 小时', 'Our 48 Hours in Lingshui'])}</h3>
        <p class="jf-italic">The weekend we went offshore — 18°24′N · 110°00′E</p>
        <div class="jf-mode-toggle" role="group">
          <button type="button" class={visualMode === 'art' ? 'on' : ''} onClick={() => setVisualMode('art')}>
            {tx(L, ['艺术插画版', 'Art Editions'])}
          </button>
          <button type="button" class={visualMode === 'real' ? 'on' : ''} onClick={() => setVisualMode('real')}>
            {tx(L, ['实景摄影版', 'Real Photos'])}
          </button>
        </div>
      </div>

      <div class="jf-stats">
        <div class="jf-stat">
          <b class="mono">{stops.length}</b>
          <span>{tx(L, ['计划停靠', 'Planned Stops'])}</span>
        </div>
        <div class="jf-stat">
          <b class="mono">{stampedStops.value.size}</b>
          <span>{tx(L, ['收藏旅行印章', 'Port Stamps'])}</span>
        </div>
        <div class="jf-stat">
          <b class="mono">{sunsetCount}</b>
          <span>{tx(L, ['场海边日落', 'Sea Sunsets'])}</span>
        </div>
        <div class="jf-stat">
          <b class="mono">{totalKm.toFixed(0)} km</b>
          <span>{tx(L, ['行程总里程', 'Trip distance'])}</span>
        </div>
      </div>

      {/* Taped Falling Polaroids + Slammed Ink Stamps */}
      <div class="jf-stage">
        <div class="jf-polaroids">
          {journeyPhotos.map((p, i) => (
            <figure key={p.id} class={`jf-polaroid p${i}`}>
              <i class="jf-tape" aria-hidden="true" />
              <PhotoPreview photo={p} priority alt={isNonZhLang(L) ? p.ce : p.cz} />
              <figcaption>{(isNonZhLang(L) ? p.ce : p.cz).split(/[。.，,（(]/)[0]}</figcaption>
            </figure>
          ))}
        </div>

        <div class="jf-seals">
          {displaySeals.slice(0, 4).map(([code, zh], idx) => (
            <div key={`${code}-${idx}`} class={`jf-seal s${idx}`}>
              <small class="mono">{code.slice(0, 10)}</small>
              <b>{zh}</b>
              <span class="mono"><IconAnchor size={10} /> 48H</span>
            </div>
          ))}
        </div>
      </div>

      {/* Real OSM Lingshui Coastline & Lagoon Editorial Chart */}
      <div class="jf-route-box">
        <div class="jf-route-head mono">
          <strong>{tx(L, ['三天怎么走', 'Your three-day itinerary'])}</strong>
          <span class="jf-legend">
            <i><em class="lg-road" /> {tx(L, ['公路', 'Road'])}</i>
            <i><em class="lg-wet" /> {tx(L, ['渡轮/索道', 'Sea/Cable'])}</i>
          </span>
        </div>
        <div class="jf-days" role="group" aria-label={tx(L, ['按天查看计划路线', 'View plan by day'])}>
          {[-1, 0, 1, 2].map((d) => (
            <button type="button" key={d} data-journal-day={d} aria-pressed={d === routeDay} onClick={() => setRouteDay(d)}>
              {d < 0 ? tx(L, ['全程', 'All']) : isNonZhLang(L) ? `Day ${d + 1}` : `第 ${d + 1} 天`}
            </button>
          ))}
        </div>
        <div class="jf-itinerary">
        <svg key={routeDay} viewBox={`0 0 ${mapTrace.width} ${mapTrace.height}`} class="jf-route-svg" aria-hidden="true">
          <defs>
            <linearGradient id="jfSeaGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#cde4ef" />
              <stop offset="100%" stop-color="#b2d5e6" />
            </linearGradient>
          </defs>
          <rect width={mapTrace.width} height={mapTrace.height} fill="url(#jfSeaGrad)" rx="8" />
          {/* Subtle graticule */}
          {[1, 2, 3, 4, 5].map((i) => (
            <line key={`vx${i}`} x1={(mapTrace.width / 6) * i} y1="0" x2={(mapTrace.width / 6) * i} y2={mapTrace.height} stroke="rgba(7,57,88,0.08)" stroke-width="1" />
          ))}
          {[1, 2, 3].map((j) => (
            <line key={`hy${j}`} x1="0" y1={(mapTrace.height / 4) * j} x2={mapTrace.width} y2={(mapTrace.height / 4) * j} stroke="rgba(7,57,88,0.08)" stroke-width="1" />
          ))}
          {/* Real OSM landmass + bathymetry + lagoons */}
          {mapTrace.landPaths.map((d, i) => (
            <path key={`b${i}`} d={d} fill="none" stroke="rgba(116,184,210,0.45)" stroke-width="7" stroke-linejoin="round" />
          ))}
          {mapTrace.landPaths.map((d, i) => (
            <path key={`l${i}`} d={d} fill="#f6efe2" stroke="#6c98ad" stroke-width="1.2" stroke-linejoin="round" />
          ))}
          {mapTrace.waterPaths.map((d, i) => (
            <path key={`w${i}`} d={d} fill="#a8d4e6" stroke="#6497ad" stroke-width="0.9" />
          ))}
          {/* Routed road & sea paths with casing + animated draw */}
          {mapTrace.roadPaths.map((d, i) => (
            <g key={`r${i}`}>
              <path d={d} fill="none" stroke="#fffaf0" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" opacity="0.88" />
              <path d={d} class="jf-route-draw" />
            </g>
          ))}
          {mapTrace.wetPaths.map((d, i) => (
            <g key={`s${i}`}>
              <path d={d} fill="none" stroke="#fffaf0" stroke-width="4.5" stroke-linecap="round" opacity="0.85" />
              <path d={d} fill="none" stroke="#006e6a" stroke-width="2.6" stroke-dasharray="5 4" stroke-linecap="round" />
            </g>
          ))}
          {mapTrace.stops.map((st, i) => (
            <g key={i}>
              <line x1={st.x} y1={st.y} x2={pins[i].x} y2={pins[i].y} stroke="#073958" stroke-width="1.3" />
              <circle cx={st.x} cy={st.y} r="3.4" fill="#073958" />
            </g>
          ))}
          {pins.map((pin, i) => (
            <g key={i} transform={`translate(${pin.x} ${pin.y})`}>
              <circle r="10.5" fill="#073958" stroke="#fffaf0" stroke-width="1.6" />
              <text y="4" text-anchor="middle" font-size="11" font-weight="700" fill="white">{i + 1}</text>
            </g>
          ))}
          {/* Minimal compass rose */}
          <g transform={`translate(${mapTrace.width - 28}, ${mapTrace.height - 28})`} opacity="0.68">
            <circle r="13" fill="none" stroke="#073958" stroke-width="1" />
            <path d="M0 -15 L0 15 M-15 0 L15 0" stroke="#073958" stroke-width="0.9" />
            <polygon points="0,-13 -3,0 3,0" fill="#d94d2b" />
            <text y="-16" text-anchor="middle" font-size="7.5" font-weight="700" fill="#073958">N</text>
          </g>
        </svg>
        <ol class="jf-times">
          {visibleStops.map((c, i) => (
            <li key={c.x.id}>
              <b>{i + 1}</b><time class="mono">D{dayOf(c.a) + 1} {hhmm(c.a)}</time>
              <span>{isNonZhLang(L) ? c.x.name_en : c.x.name_zh}</span>
            </li>
          ))}
          {!visibleStops.length && <li>{tx(L, ['当天未安排景点', 'No stops planned'])}</li>}
        </ol>
        </div>
        <p class="jf-map-note">{tx(L, ['按编号查看预计到站时间。图中展示计划路线，未记录定位。', 'Numbers show planned stops in order. No GPS track is recorded.'])}</p>
      </div>

      <div class="jf-actions">
        <button type="button" class="btn-primary" data-journal-export disabled={exporting} onClick={handleExportJournal}>
          <IconDownload size={15} /> {exporting ? tx(L, ['正在生成手账…', 'Rendering…']) : tx(L, ['导出高清旅行手账 PNG', 'Export Travel Journal PNG'])}
        </button>
        <button type="button" class="btn-secondary" onClick={() => (sheet.value = 'pass')}>
          <IconTicket size={15} /> {tx(L, ['保存纪念船票', 'Save Boarding Pass'])}
        </button>
        <button
          type="button"
          class="btn-ghost"
          onClick={() => {
            sheet.value = null;
            onReplayTrip();
          }}
        >
          <IconPlay size={14} /> {tx(L, ['再旅行一次', 'Sail Again'])}
        </button>
      </div>
    </div>
  );
}
