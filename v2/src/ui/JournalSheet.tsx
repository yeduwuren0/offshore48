import '../styles/journal.css';
import { useMemo, useRef, useState } from 'preact/hooks';
import { journalMapImage } from './CoastMap';
import { JournalRoute } from './JournalRoute';
import { PhotoPreview } from './PhotoPreview';
import photosRaw from '../generated/photos.json';
import { tx } from '../i18n/dict';
import { isNonZhLang } from '../i18n/multilingual';
import { ART_EDITIONS } from '../core/artEditions';
import { buildCoastChart } from '../core/coastTrace';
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
  goToStop,
  lightboxState,
  mobileNav,
  mobileSheetState,
  sheet,
  showToast,
  stampedStops,
} from '../application/state';
import type { ChainItem, PhotoItem, PhotoSet } from '../core/types';
import { IconAnchor, IconDownload, IconMap, IconPhoto, IconPlay, IconTicket } from './Icons';

const PHOTOS = photosRaw as unknown as PhotoSet;

export function JournalSheetContent({ onReplayTrip, onJumpStop }: { onReplayTrip: () => void; onJumpStop: (id: string) => void }) {
  const L = lang.value;
  const ch = activeChain.value;
  const b = budget.value;
  const cal = calendar.value;
  const [inAlbum, setInAlbum] = useState(false);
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

  const chart = useMemo(() => buildCoastChart(UNPACKED_GEO, ch, L), [ch, L]);
  const en = isNonZhLang(L);
  const journal = useRef<HTMLDivElement>(null);
  const album = useRef<HTMLDivElement>(null);

  const handleExportJournal = async () => {
    setExporting(true);
    try {
      const cv = await renderTravelJournalPoster({
        names: 'Lin & Amara',
        lang: L,
        chain: ch,
        chart,
        mapImage: await journalMapImage(chart),
        budget: b,
        dates: cal.dates,
        photos: journeyPhotos,
        stamps: displaySeals,
        sunsetCount,
        shareUrl: currentShareUrl.value,
      });
      await downloadCanvasPng(cv, 'offshore48-travel-journal.png');
      showToast(tx(L, ['已导出高清旅行手账 PNG', 'Exported HD Travel Journal PNG']));
    } catch (error) {
      console.error('Journal export failed', error);
      showToast(en ? 'Could not save the journal. Please retry.' : '手账未能导出，请重试');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div class="journal-finale" data-journal-finale ref={journal} onScroll={e => {
      const el = e.currentTarget;
      if (album.current) setInAlbum(album.current.getBoundingClientRect().top < el.getBoundingClientRect().top + el.clientHeight * .55);
    }}>
      <div class="jf-header">
        <h3 id="sheetTitle"><IconAnchor size={18} />{en ? 'Travel journal' : '旅行手账'}</h3>
        <span class="mono jf-kicker">LINGSHUI · {cal.dates[0]} – {cal.dates[2]}</span>
        <button type="button" data-journal-album onClick={() => inAlbum ? journal.current?.scrollTo({ top: 0 }) : album.current?.scrollIntoView({ block: 'start' })}>
          {inAlbum ? <><IconMap size={16} />{en ? 'Route' : '行程'}</> : <><IconPhoto size={16} />{en ? 'Photos' : '相册'}</>}
        </button>
        <button type="button" data-journal-export disabled={exporting} onClick={handleExportJournal}>
          <IconDownload size={16} />{exporting ? (en ? 'Saving…' : '生成中…') : (en ? 'Save PNG' : '导出手账')}
        </button>
      </div>
      <JournalRoute chart={chart} dates={cal.dates} onVisit={id => {
        sheet.value = null;
        mobileNav.value = 'trip';
        mobileSheetState.value = 'half';
        goToStop(id);
        onJumpStop(id);
      }} />
      <div class="jf-memories" ref={album}>
        <div class="jf-album-head">
          <h4>{en ? 'Our 48 Hours in Lingshui' : '我们的陵水 48 小时'}</h4>
          <div class="jf-mode-toggle" role="group" aria-label={en ? 'Album style' : '相册风格'}>
            {(['art', 'real'] as const).map(mode => (
              <button key={mode} type="button" aria-pressed={visualMode === mode} onClick={() => setVisualMode(mode)}>
                {mode === 'art' ? (en ? 'Illustrations' : '艺术插画') : (en ? 'Photos' : '实景摄影')}
              </button>
            ))}
          </div>
        </div>
        <div class="jf-stats">
          {[
            [stops.length, en ? 'Stops' : '计划停靠'],
            [totalKm.toFixed(0) + ' km', en ? 'Distance' : '行程里程'],
            [sunsetCount, en ? 'Sunsets' : '海边日落'],
            [stampedStops.value.size, en ? 'Stamps' : '收藏印章'],
          ].map(([value, label]) => <div class="jf-stat" key={label}><b>{value}</b><span>{label}</span></div>)}
        </div>
        <div class="jf-polaroids">
          {journeyPhotos.map((p, i) => (
            <button type="button" key={p.id} class={`jf-polaroid p${i}`}
              onClick={() => (lightboxState.value = { stopId: p.st, index: i, album: journeyPhotos })}
              aria-label={(en ? 'Enlarge ' : '查看大图 · ') + (en ? p.ce : p.cz)}>
              <i class="jf-tape" aria-hidden="true" />
              <PhotoPreview photo={p} priority alt={en ? p.ce : p.cz} />
              <span>{(en ? p.ce : p.cz).split(/[。.，,（(]/)[0]}</span>
            </button>
          ))}
        </div>
        {displaySeals.length > 0 && <div class="jf-seals">
          {displaySeals.slice(0, 4).map(([code, zh], idx) => (
            <div key={`${code}-${idx}`} class={`jf-seal s${idx}`}>
              <small class="mono">{code.slice(0, 10)}</small>
              <b>{zh}</b>
              <span class="mono"><IconAnchor size={10} /> 48H</span>
            </div>
          ))}
        </div>}
      </div>
      <div class="jf-actions">
        <button type="button" class="btn-secondary" onClick={() => (sheet.value = 'pass')}>
          <IconTicket size={16} /> {en ? 'Save boarding pass' : '保存纪念船票'}
        </button>
        <button type="button" class="btn-secondary" onClick={() => { sheet.value = null; onReplayTrip(); }}>
          <IconPlay size={15} /> {en ? 'Replay trip' : '再旅行一次'}
        </button>

      </div>
    </div>
  );
}
