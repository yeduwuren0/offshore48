import photosRaw from '../../generated/photos.json';
import { biSub, range, tx, txBi, txShort } from '../../i18n/dict';
import { isNonZhLang, localizeHours } from '../../i18n/multilingual';
import { POI_CATEGORIES } from '../../core/studio';
import { hhmm, stopStatus } from '../../core/time';
import { legDistanceKm } from '../../core/planner';
import { PLANNER, POIS_DATA, activeChain, calendar, lang, nightToStop } from '../../application/state';
import type { MapHoverInfo } from '../../map/engine';
import type { PhotoSet } from '../../core/types';

const PHOTOS = photosRaw as unknown as PhotoSet;

export function MapHoverCard({
  hoverInfo,
  mapWidth,
  activeT,
}: {
  hoverInfo: MapHoverInfo;
  mapWidth: number;
  activeT: number;
}) {
  const L = lang.value;
  const ch = activeChain.value;
  const cal = calendar.value;
  const [hx, hy] = hoverInfo.point;
  const flipLeft = hx > mapWidth - 280;
  const flipDown = hy < 155;
  const posStyle = { left: `${Math.round(hx)}px`, top: `${Math.round(hy)}px` };
  const cls = `map-hover-card ${flipLeft ? 'flip-l' : ''} ${flipDown ? 'flip-d' : ''}`;

  if (hoverInfo.kind === 'stop') {
    const stp = ch.find((c) => c.type !== 'leg' && c.x.id === hoverInfo.id);
    const sObj =
      stp?.type === 'night'
        ? nightToStop(stp.x)
        : stp && (stp.type === 'stop' || stp.type === 'gate')
          ? stp.x
          : PLANNER.getStop(hoverInfo.id);
    if (!sObj) return null;
    const pIds = PHOTOS.stops[sObj.id] || [];
    const thumb = pIds.length ? PHOTOS.items[pIds[0]] : null;
    const st = stopStatus(sObj, activeT, cal.weekdays);
    const costLo = (sObj.costs || []).reduce((a, c) => a + (c.optional || c.water ? 0 : c.min), 0);
    const costHi = (sObj.costs || []).reduce((a, c) => a + c.max, 0);
    return (
      <div class={cls} style={posStyle} data-hover-card="stop">
        {thumb && <img src={thumb.u} alt="" class="mhc-img" />}
        <div class="mhc-body">
          <div class="mhc-top mono">
            <span class="mhc-no">{sObj.no || '▸'}</span>
            <span>{hhmm(sObj.visitStart ?? sObj.arrive)}–{hhmm(sObj.depart)}</span>
            <span class={`mhc-st ${st.open ? 'ok' : 'no'}`}>{st.open ? tx(L, ['开放', 'Open']) : tx(L, ['闭馆', 'Closed'])}</span>
          </div>
          <strong>{txBi(L, [sObj.card_title_zh, sObj.card_title_en])}</strong>
          <p>{(isNonZhLang(L) ? sObj.one_liner_en : sObj.one_liner_zh)?.slice(0, 52)}</p>
          {biSub(L, sObj.one_liner_en) && <p class="bi-en">{sObj.one_liner_en?.slice(0, 66)}</p>}
          <div class="mhc-foot mono">
            <span>{costHi > 0 ? range(costLo, costHi) : txBi(L, ['免费', 'Free'])}</span>
            <span>{txBi(L, ['点击查看详情 →', 'Details →'])}</span>
          </div>
        </div>
      </div>
    );
  }

  if (hoverInfo.kind === 'poi') {
    const poi = POIS_DATA.find((p) => p.id === hoverInfo.id);
    if (!poi) return null;
    const cat = POI_CATEGORIES[poi.category] || { zh: poi.category, en: poi.category, color: '#073958' };
    return (
      <div class={cls} style={posStyle} data-hover-card="poi">
        <div class="mhc-body">
          <div class="mhc-top mono">
            <span class="mhc-cat" style={{ background: cat.color }}>{isNonZhLang(L) ? cat.en : cat.zh}</span>
            <span>{poi.cost_cny_pp.max === 0 ? tx(L, ['免费', 'Free']) : range(poi.cost_cny_pp.min, poi.cost_cny_pp.max)}</span>
          </div>
          <strong>{txBi(L, [poi.name_zh, poi.name_en])}</strong>
          <p>{(isNonZhLang(L) ? poi.one_liner_en : poi.one_liner_zh).slice(0, 52)}</p>
          {biSub(L, poi.one_liner_en) && <p class="bi-en">{poi.one_liner_en.slice(0, 66)}</p>}
          <div class="mhc-foot mono">
            <span>{localizeHours(poi.opening_hours, L)}</span>
            <span>{txShort(L, ['点击可加入行程', 'Click to add'])}</span>
          </div>
        </div>
      </div>
    );
  }

  const legItem = ch.find((c) => c.type === 'leg' && c.x.id === hoverInfo.id);
  if (!legItem || legItem.type !== 'leg') return null;
  const lg = legItem.x;
  const km = legDistanceKm(lg);
  return (
    <div class={`${cls} mhc-leg`} style={posStyle} data-hover-card="leg">
      <span class="mono">{isNonZhLang(L) ? lg.mode_en : lg.mode_zh}</span>
      <b class="mono">{lg.planned_min} min · {km.toFixed(1)} km</b>
      <span class="mono">{lg.cost.max === 0 ? tx(L, ['免费', 'Free']) : range(lg.cost.min, lg.cost.max)}</span>
    </div>
  );
}
