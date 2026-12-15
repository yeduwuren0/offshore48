import { CruiseControls } from './Timeline';
import { PhotoPreview } from './PhotoPreview';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import photosRaw from '../generated/photos.json';
import { COPY, biSub, range, tx, txBi, txShort } from '../i18n/dict';
import { isNonZhLang, localizeHours, transportLabel } from '../i18n/multilingual';
import { dayOf, hhmm, stopStatus } from '../core/time';
import { POI_CATEGORIES, getStampInfo } from '../core/studio';
import { QUICK_SEARCH_TAGS, searchCatalogStops, searchPois } from '../core/search';
import { canonicalStopId, poiKey } from '../core/planner';
import { activeSpeechKey, speakText } from '../platform/speech';
import { formatBudgetDelta } from '../core/diff';
import {
  PLANNER,
  POIS_DATA,
  activeChain,
  activePlaceIds,
  addPoiToItinerary,
  applyCustomDays,
  budget,
  calendar,
  cardSection,
  cardStopId,
  cruiseHudTime,
  cruiseOn,
  currentTime,
  editableDays,
  editorDay,
  editorInsertAfter,
  editorOpen,
  focusStop,
  goToStop,
  hoveredStopId,
  lang,
  lastRouteDiff,
  lightboxState,
  mobileNav,
  mobileSheetState,
  poiCategory,
  poiQuery,
  preset,
  routeVerification,
  routeDiffBannerOpen,
  selectPresetAction,
  selectedPoiId,
  setLegTransport,
  setTimeClamped,
  settings,
  sheet,
  showPois,
  showToast,
  smartTab,
  stampedStops,
  switchSeaBranch,
  tab,
  toggleStampAction,
  undoRouteAction,
  undoStack,
  type CardSection,
} from '../application/state';
import type { ChainItem, PhotoSet, TransportMode } from '../core/types';
import {
  IconAnchor,
  IconCar,
  IconCheck,
  IconEdit,
  IconJournal,
  IconPause,
  IconPhoto,
  IconPlay,
  IconPlus,
  IconShip,
  IconSliders,
  IconSparkles,
  IconSunset,
  IconTicket,
  IconUndo,
  IconUsers,
  IconVolume,
  IconWave,
  PoiCategoryIcon,
} from './Icons';

const PHOTOS = photosRaw as unknown as PhotoSet;

function LocationHint({ name, precision, address, english }: {
  name: string; precision?: string; address?: string; english: boolean;
}) {
  const copyAddress = async () => {
    try {
      await navigator.clipboard.writeText([name, address].filter(Boolean).join(' · '));
      showToast(english ? 'Address copied' : '地址已复制');
    } catch {
      showToast(english ? 'Select the address to copy it manually' : '请长按地址手动复制');
    }
  };
  const labels = precision === 'exact' ? ['地点', 'Mapped place']
    : precision === 'street' ? ['街段参考', 'Street area']
    : precision === 'approx' ? ['位置待核', 'Approximate location']
    : ['区域参考', 'Area only'];
  return (
    <div class="location-hint" data-precision={precision || 'area'}>
      <strong>{labels[english ? 1 : 0]}</strong>
      {address && <span>{address}</span>}
      <div class="place-actions">
        {address && <button type="button" onClick={copyAddress}>{english ? 'Copy address' : '复制地址'}</button>}
        <a href={`https://uri.amap.com/search?keyword=${encodeURIComponent(name)}&city=陵水黎族自治县&callnative=0`}
          target="_blank" rel="noopener noreferrer">{english ? 'Search Amap ↗' : '高德查找 ↗'}</a>
      </div>
    </div>
  );
}

export function Drawer({
  onFocusStop,
  onToggleCruise,
  onNextCruise,
}: {
  onFocusStop: (coord: [number, number]) => void;
  onToggleCruise?: () => void;
  onNextCruise: () => void;
}) {
  const L = lang.value;
  const activeTab = tab.value;
  const ch = activeChain.value;
  const cal = calendar.value;
  const s = focusStop.value;
  const b = budget.value;
  const ver = routeVerification.value;
  const playing = cruiseOn.value;
  const activeT = playing ? cruiseHudTime.value : currentTime.value;
  const st = stopStatus(s, activeT, cal.weekdays);
  const stopPhotoIds = PHOTOS.stops[s.id] || [];
  const heroPhoto = stopPhotoIds.length ? PHOTOS.items[stopPhotoIds[0]] : null;
  const isStamped = stampedStops.value.has(s.id);
  const stampInfo = getStampInfo(s);
  const activeStopIds = activePlaceIds.value;
  const selPoi = selectedPoiId.value;
  const sheetState = mobileSheetState.value;
  const mNav = mobileNav.value;

  const dragStartY = useRef<number | null>(null);
  const dragStartH = useRef<number>(138);
  const [dragH, setDragH] = useState<number | null>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (activeTab !== 'explore' || !selPoi) return;
    const el = document.querySelector(`[data-poi-card="${selPoi}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeTab, selPoi]);

  const catFilter = poiCategory.value;
  const query = poiQuery.value.trim();
  const results = useMemo(() => {
    if (activeTab !== 'explore') return [];
    const filteredPois = searchPois(POIS_DATA, catFilter, query);
    const matchedIds = new Set(filteredPois.map(p => poiKey(p.id)));
    const matchedStops = catFilter === 'all' && query
      ? searchCatalogStops(ch.flatMap(item => item.type === 'stop' && item.x.kind === 'stop' &&
          !matchedIds.has(canonicalStopId(item.x.id)) ? [item.x] : []), query)
      : [];
    const results = [...filteredPois, ...matchedStops];
    if (matchedStops.length) {
      // Keep the synonym ranking inside each group, with literal names first.
      const q = query.toLowerCase();
      const rank = (place: typeof results[number]) => {
        const names = [place.name_zh.toLowerCase(), place.name_en.toLowerCase()];
        return names.includes(q) ? 2 : names.some(name => name.includes(q)) ? 1 : 0;
      };
      results.sort((a, b) => rank(b) - rank(a));
    }
    return results;
  }, [activeTab, catFilter, query, ch]);

  const openRoommateCard = (sec: CardSection, stopId = s.id) => {
    cardStopId.value = stopId;
    cardSection.value = sec;
    sheet.value = 'card';
  };

  const removeStop = (id: string) => {
    const res = PLANNER.editStop(editableDays.value, id, 'del', settings.value, L);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    applyCustomDays(res.days, undefined, tx(L, [`已移除 ${s.card_title_zh}`, `Removed ${s.card_title_en}`]), {
      titleZh: '行程已重新规划',
      titleEn: 'Itinerary Replanned',
      showBanner: true,
    });
  };

  // Inbound transport leg & stop-specific verification items for prioritized Stop Detail view
  const inboundLegItem = ch.find((c): c is Extract<ChainItem, { type: 'leg' }> => c.type === 'leg' && c.x.to === s.id);
  const stopChecks = ver.checklist.filter((item) => {
    if ((s.id === 'S06' || s.id === 'G1' || s.id === 'G2') && (item.id === 'C01' || item.id === 'C14' || item.id === 'C15')) return true;
    if (s.id === 'S08' && item.id === 'C02') return true;
    if (s.id === 'S07' && item.id === 'C06') return true;
    if ((s.id === 'S11' || s.id === 'G3' || s.id === 'G4') && item.id === 'C09') return true;
    if ((s.id === 'S08b' || s.id === 'S09') && item.id === 'C10') return true;
    return (item.refs || []).includes(s.id);
  });

  const stopCostMin = (s.costs || []).reduce((acc, c) => acc + (c.optional || c.water ? 0 : c.min), 0);
  const stopCostMax = (s.costs || []).reduce((acc, c) => acc + c.max, 0);

  const applySheetState = (next: 'peek' | 'half' | 'full') => {
    mobileSheetState.value = next;
    if (next === 'peek') {
      mobileNav.value = 'map';
    } else if (mobileNav.value === 'map') {
      mobileNav.value = activeTab === 'explore' ? 'explore' : 'trip';
    }
  };

  const cycleSheet = () => {
    const next = sheetState === 'peek' ? 'half' : sheetState === 'half' ? 'full' : 'peek';
    applySheetState(next);
  };

  const onHandlePointerDown = (e: PointerEvent) => {
    if (typeof window === 'undefined' || window.innerWidth > 820) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragStartY.current = e.clientY;
    dragStartH.current =
      drawerRef.current?.getBoundingClientRect().height ||
      (sheetState === 'peek' ? 138 : sheetState === 'half' ? window.innerHeight * 0.5 : window.innerHeight - 120);
    setDragH(dragStartH.current);
  };
  const onHandlePointerMove = (e: PointerEvent) => {
    if (dragStartY.current == null) return;
    const dy = dragStartY.current - e.clientY;
    const maxH = Math.max(260, window.innerHeight - 116);
    const nextH = Math.max(108, Math.min(maxH, dragStartH.current + dy));
    setDragH(nextH);
  };
  const finishHandleDrag = (e: PointerEvent) => {
    if (dragStartY.current == null) return;
    const dy = e.clientY - dragStartY.current;
    const finalH = dragH ?? dragStartH.current;
    dragStartY.current = null;
    setDragH(null);
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (Math.abs(dy) < 14) {
      cycleSheet();
      return;
    }
    const vh = window.innerHeight || 800;
    if (dy < -28) {
      applySheetState(finalH > vh * 0.62 ? 'full' : sheetState === 'peek' ? 'half' : 'full');
    } else if (dy > 28) {
      applySheetState(finalH < vh * 0.3 ? 'peek' : sheetState === 'full' ? 'half' : 'peek');
    } else {
      if (finalH < vh * 0.32) applySheetState('peek');
      else if (finalH < vh * 0.68) applySheetState('half');
      else applySheetState('full');
    }
  };

  return (
    <aside
      ref={drawerRef}
      class={`drawer sheet-${sheetState} ${dragH != null ? 'is-dragging' : ''}`}
      style={dragH != null ? { height: `${Math.round(dragH)}px` } : undefined}
      data-drawer
      data-exploring={activeTab === 'explore' && mNav !== 'me' ? '' : undefined}
      data-mobile-sheet={sheetState}
    >
      <div
        class="mob-sheet-handle"
        role="button"
        tabIndex={0}
        aria-label={tx(L, ['拖动或点击切换面板高度', 'Drag or tap to resize drawer'])}
        onPointerDown={onHandlePointerDown}
        onPointerMove={onHandlePointerMove}
        onPointerUp={finishHandleDrag}
        onPointerCancel={finishHandleDrag}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            cycleSheet();
          }
        }}
      >
        <span class="mob-grabber" />
      </div>

      {/* Mobile Peek Card + 3 High-Frequency Quick Actions */}
      <div class="mob-peek-card" data-mob-peek>
        <div class="mp-top">
          <div class="mp-info" onClick={() => { tab.value = 'stop'; applySheetState(sheetState === 'peek' ? 'half' : 'peek'); }}>
            <small class="mono">{tx(L, ['当前 / 下一站', 'CURRENT / NEXT'])}</small>
            <strong>{isNonZhLang(L) ? s.card_title_en : s.card_title_zh}</strong>
          </div>
          <div class="mp-meta mono">
            <span>{hhmm(s.visitStart ?? s.arrive)} {tx(L, ['抵达', 'arr'])}</span>
            <b>{stopCostMax > 0 ? range(stopCostMin, stopCostMax) : tx(L, ['免费', 'Free'])}</b>
          </div>
        </div>
        {lastRouteDiff.value && !routeDiffBannerOpen.value && (
          <div class="mp-diff-strip mono" data-mob-budget-delta>
            <span>
              {range(lastRouteDiff.value.beforeBudget[0], lastRouteDiff.value.beforeBudget[1])} →{' '}
              <b>{range(lastRouteDiff.value.afterBudget[0], lastRouteDiff.value.afterBudget[1])}</b>{' '}
              ({formatBudgetDelta(lastRouteDiff.value, L)})
            </span>
            {undoStack.value.length > 0 && (
              <button type="button" onClick={undoRouteAction}>
                {tx(L, ['撤销', 'Undo'])}
              </button>
            )}
          </div>
        )}
        <div class="mp-quick-row" data-mob-quick>
          <button type="button" data-mob-action="driver" onClick={() => openRoommateCard('driver')}>
            <IconCar size={12} /> {txShort(L, ['给司机看', 'Driver'])}
          </button>
          <button type="button" data-mob-action="order" onClick={() => openRoommateCard('order')}>
            {txShort(L, ['英文点单', 'Order'])}
          </button>
          <button type="button" data-mob-action="ferry" onClick={() => openRoommateCard('ferry')}>
            <IconShip size={12} /> {txShort(L, ['确认回程', 'Ferry'])}
          </button>
        </div>
        <div class="mp-scrub">
          <button type="button" class={`mp-play ${playing ? 'on' : ''}`} onClick={() => onToggleCruise?.()} aria-label={playing ? tx(L, ['暂停', 'Pause']) : tx(L, ['播放', 'Play'])}>
            {playing ? <IconPause size={13} /> : <IconPlay size={13} />}
          </button>
          <input
            type="range"
            aria-label="Mobile 48 hour timeline"
            min={cal.start}
            max={cal.end}
            step={5}
            value={Math.round(activeT)}
            onInput={(e) => setTimeClamped(Number((e.currentTarget as HTMLInputElement).value), false)}
          />
          {playing && <CruiseControls onNextCruise={onNextCruise} />}
        </div>
      </div>

      <div class="drawer-tabs" role="tablist" hidden={mNav === 'me'}>
        <button type="button" role="tab" class={activeTab === 'log' ? 'on' : ''} onClick={() => { tab.value = 'log'; mobileNav.value = 'trip'; }}>
          <span>{txShort(L, COPY.tabLog)}{biSub(L, 'Log') && <em class="dt-en">Log</em>}</span>
        </button>
        <button type="button" role="tab" class={activeTab === 'stop' ? 'on' : ''} onClick={() => { tab.value = 'stop'; mobileNav.value = 'trip'; }}>
          <span>{txShort(L, COPY.tabStop)}{biSub(L, 'Stop') && <em class="dt-en">Stop</em>}</span>
        </button>
        <button
          type="button"
          role="tab"
          data-tab-explore
          class={activeTab === 'explore' ? 'on' : ''}
          onClick={() => { tab.value = 'explore'; mobileNav.value = 'explore'; }}
        >
          <span>{txShort(L, ['探索', 'Explore'])} ({POIS_DATA.length}){biSub(L, 'POIs') && <em class="dt-en">Explore</em>}</span>
        </button>
        <button type="button" class="edit-cta" onClick={() => (editorOpen.value = true)}>
          <IconEdit size={12} /> <span>{txShort(L, ['编辑', 'Edit'])}{biSub(L, 'Edit') && <em class="dt-en">Edit</em>}</span>
        </button>
      </div>

      <div class="drawer-body" key={mNav === 'me' ? 'me' : activeTab}>
        {mNav === 'me' ? (
          <div class="mob-me-hub" data-mob-me>
            <div class="mmh-summary">
              <div>
                <small class="mono">{tx(L, ['当前行程人均估算', 'EST. BUDGET / PP'])}</small>
                <b class="mono">{range(b.lean.total, b.comfort.total)}</b>
              </div>
              <span class="mono">{stampedStops.value.size}/12 {tx(L, ['印章', 'Stamps'])}</span>
            </div>
            <div class="mmh-grid">
              <button type="button" onClick={() => openRoommateCard('driver')}>
                <IconCar size={18} />
                <b>{tx(L, ['室友沟通卡', 'Roommate Cards'])}</b>
                <small>{tx(L, ['司机/点单/护照/回程', 'Driver, order & tickets'])}</small>
              </button>
              <button type="button" onClick={() => (sheet.value = 'pass')}>
                <IconTicket size={18} />
                <b>{tx(L, ['专属船票与明信片', 'Pass & Postcard'])}</b>
                <small>{tx(L, ['含可还原路线二维码', 'With route restore QR'])}</small>
              </button>
              <button
                type="button"
                onClick={() => {
                  smartTab.value = 'whatif';
                  sheet.value = 'smart';
                }}
              >
                <IconSparkles size={18} />
                <b>{tx(L, ['如果… / 一句话规划', 'What-If & NL Plan'])}</b>
                <small>{tx(L, ['下雨、预算、自然语言', 'Rain, budget, plain text'])}</small>
              </button>
              <button type="button" onClick={() => (sheet.value = 'journal')}>
                <IconJournal size={18} />
                <b>{tx(L, ['旅行手账', 'Travel Journal'])}</b>
                <small>{tx(L, ['生成 48 小时记忆页', 'Auto 48h memory poster'])}</small>
              </button>
              <button type="button" onClick={() => (sheet.value = 'tide')}>
                <IconWave size={18} />
                <b>{tx(L, ['潮汐与学生证', 'Tide & Student ID'])}</b>
                <small>{tx(L, ['12月水尺与翻卡验票', 'Dec tide & card flip'])}</small>
              </button>
              <button type="button" onClick={() => (sheet.value = 'settings')}>
                <IconSliders size={18} />
                <b>{tx(L, ['出发与交通设置', 'Trip Setup'])}</b>
                <small>{settings.value.depDate.slice(5)} {settings.value.depTime} · {settings.value.party}p</small>
              </button>
              <button type="button" onClick={() => (sheet.value = 'photos')}>
                <IconPhoto size={18} />
                <b>{tx(L, ['17 张实景图库', '17 Real Photos'])}</b>
                <small>{tx(L, ['离线高清大图浏览', 'Offline HD gallery'])}</small>
              </button>
              <button type="button" onClick={() => (sheet.value = 'check')}>
                <IconCheck size={18} />
                <b>{tx(L, ['行前核实清单', 'Pre-Trip Checklist'])}</b>
                <small>{tx(L, [`${ver.checklist.length} 项同步核实 · ${ver.firm}/${ver.total}`, `${ver.checklist.length} synced checks · ${ver.firm}/${ver.total}`])}</small>
              </button>
            </div>
          </div>
        ) : activeTab === 'explore' ? (
          <div class="poi-explorer">
            <div class="poi-search-row">
              <input
                type="search"
                data-poi-search
                aria-label={tx(L, ['搜索地点或行程站点', 'Search places and itinerary stops'])}
                placeholder={tx(L, ['搜地名/拼音/玩法（如 qsw / 赶海 / 糟粕醋 / 免费）', 'Search place, pinyin, or tag (sunset, tidepool, free)…'])}
                value={poiQuery.value}
                onInput={(e) => (poiQuery.value = (e.currentTarget as HTMLInputElement).value)}
              />
              <button
                type="button"
                class={showPois.value ? 'on' : ''}
                onClick={() => (showPois.value = !showPois.value)}
              >
                {showPois.value ? tx(L, ['地图显示中', 'On map']) : tx(L, ['已隐藏', 'Hidden'])}
              </button>
            </div>
            <div class="poi-quick-tags">
              {QUICK_SEARCH_TAGS.map((t) => (
                <button
                  key={t.q}
                  type="button"
                  class={poiQuery.value === t.q ? 'on' : ''}
                  onClick={() => (poiQuery.value = poiQuery.value === t.q ? '' : t.q)}
                >
                  {tx(L, [t.zh, t.en])}
                </button>
              ))}
            </div>
            <div class="poi-cats">
              <button type="button" class={catFilter === 'all' ? 'on' : ''} onClick={() => (poiCategory.value = 'all')}>
                {tx(L, ['全部', 'All'])} ({POIS_DATA.length})
              </button>
              {Object.entries(POI_CATEGORIES).map(([k, meta]) => (
                <button
                  key={k}
                  type="button"
                  class={catFilter === k ? 'on' : ''}
                  onClick={() => (poiCategory.value = k)}
                >
                  <PoiCategoryIcon category={k} size={11} /> {isNonZhLang(L) ? meta.en : meta.zh}
                </button>
              ))}
            </div>
            <div class="poi-list">
              {results.map(p => {
                if ('kind' in p) {
                  const stop = p;
                  return (
                    <article key={stop.id} class="poi-item" data-route-result={stop.id}>
                      <div class="poi-item-head">
                        <button type="button" class="poi-title-btn" onClick={() => {
                          mobileNav.value = 'trip';
                          goToStop(stop.id);
                          onFocusStop([stop.coord.wgs84.lng, stop.coord.wgs84.lat]);
                        }}>
                          <strong>{isNonZhLang(L) ? stop.name_en : stop.name_zh}</strong>
                          {biSub(L, stop.name_en) && <span class="bi-en">{stop.name_en}</span>}
                        </button>
                        <span class="badge-in"><IconCheck size={12} /> {tx(L, ['已在行程中', 'In plan'])}</span>
                      </div>
                      <LocationHint name={stop.name_zh} precision={stop.coord.precision} address={stop.address_zh} english={isNonZhLang(L)} />
                    </article>
                  );
                }
                const meta = POI_CATEGORIES[p.category] || { zh: p.category, en: p.category, color: '#475569', icon: '' };
                const inPlan = activeStopIds.has(poiKey(p.id));
                const selected = selectedPoiId.value === p.id;
                return (
                  <article key={p.id} class={`poi-item ${selected ? 'sel' : ''}`} data-poi-card={p.id}>
                    <div class="poi-item-head">
                      <span class="poi-badge" style={{ background: meta.color }}>
                        <PoiCategoryIcon category={p.category} size={11} /> {txBi(L, [meta.zh, meta.en])}
                      </span>
                      <button
                        type="button"
                        class="poi-title-btn"
                        onClick={() => {
                          selectedPoiId.value = p.id;
                          onFocusStop([p.wgs84.lng, p.wgs84.lat]);
                        }}
                      >
                        <strong>{isNonZhLang(L) ? p.name_en : p.name_zh}</strong>
                        {biSub(L, p.name_en) && <span class="bi-en">{p.name_en}</span>}
                      </button>
                      <span class="mono poi-cost">
                        {p.cost_cny_pp.max === 0 ? txBi(L, ['免费', 'Free']) : range(p.cost_cny_pp.min, p.cost_cny_pp.max)}
                      </span>
                    </div>
                    <LocationHint name={p.name_zh} precision={p.location_precision} address={p.address_zh} english={isNonZhLang(L)} />
                    <p class="poi-desc">{isNonZhLang(L) ? p.one_liner_en : p.one_liner_zh}</p>
                    {biSub(L, p.one_liner_en) && <p class="poi-desc bi-en">{p.one_liner_en}</p>}
                    {p.intl_student_tip && !isNonZhLang(L) && <p class="poi-tip">{p.intl_student_tip}</p>}
                    <div class="poi-foot">
                      <span class="mono">{localizeHours(p.opening_hours, L)}</span>
                      {inPlan ? (
                        <span class="badge-in">
                          <IconCheck size={12} /> {tx(L, ['已在行程中', 'In plan'])}
                        </span>
                      ) : (
                        <div class="poi-add-btns">
                          {([0, 1, 2] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              data-poi-add={`${p.id}:${d}`}
                              aria-label={tx(L, [`将${p.name_zh}加入第${d + 1}天`, `Add ${p.name_en} to day ${d + 1}`])}
                              onClick={() => {
                                if (addPoiToItinerary(p.id, d) && sheetState === 'full') applySheetState('half');
                              }}
                            >
                              +D{d + 1}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                );
              })}
              {results.length === 0 && (
                <p class="poi-empty">{tx(L, ['没有匹配的地点，换个关键词试试。', 'No matching places found.'])}</p>
              )}
            </div>
          </div>
        ) : activeTab === 'stop' ? (
          <div class="stop-card" data-stop-detail>
            {/* 1. Practical decision essentials first: arrival time, open status, transport, costs, and confirmations */}
            <div class="stop-meta mono">
              <span class="enamel-mini">{s.no || (s.kind === 'origin' ? (isNonZhLang(L) ? 'S' : '起') : '▸')}</span>
              <span>
                {hhmm(s.visitStart ?? s.arrive)}–{hhmm(s.depart)}
              </span>
              <span class={`st-chip ${st.open ? 'ok' : 'closed'}`}>
                {s.id.startsWith('N')
                  ? tx(L, ['入住过夜', 'Overnight'])
                  : st.open
                    ? tx(L, ['开放中', 'Open'])
                    : tx(L, ['闭馆/未开', 'Closed'])}
              </span>
              {isStamped && <span class="stamp-pill">{stampInfo[1]}</span>}
            </div>

            <h2>{isNonZhLang(L) ? s.name_en : s.name_zh}</h2>
            {L === 'bi' && <div class="en-sub">{s.name_en}</div>}
            <LocationHint name={s.name_zh} precision={s.coord.precision} address={isNonZhLang(L) ? s.address_en || s.address_zh : s.address_zh} english={isNonZhLang(L)} />

            <div class="stop-essentials">
              <div class="se-cards">
                {inboundLegItem && (
                  <div class="se-card">
                    <span class="se-lbl">{tx(L, ['抵达交通', 'Arrival'])}</span>
                    <b class="mono">
                      {isNonZhLang(L) ? inboundLegItem.x.mode_en : inboundLegItem.x.mode_zh} · {inboundLegItem.x.planned_min}′
                    </b>
                    <small class="mono">
                      {inboundLegItem.x.cost.max === 0 ? tx(L, ['免费', 'Free']) : range(inboundLegItem.x.cost.min, inboundLegItem.x.cost.max)}
                    </small>
                  </div>
                )}
                <div class="se-card">
                  <span class="se-lbl">{tx(L, ['本站费用', 'Stop Cost'])}</span>
                  <b class="mono">{stopCostMax > 0 ? range(stopCostMin, stopCostMax) : tx(L, ['免费 / 按需', 'Free / As needed'])}</b>
                  <small>{tx(L, ['人均参考', 'Per person est.'])}</small>
                </div>
              </div>
              {s.costs && s.costs.length > 0 && (
                <div class="mini-costs">
                  {s.costs.map((c, idx) => (
                    <div key={idx} class="mini-cost-row">
                      <span>
                        {isNonZhLang(L) ? c.label_en : c.label_zh}
                        {biSub(L, c.label_en) && <small class="bi-en"> · {c.label_en}</small>}
                      </span>
                      <b class="mono">{range(c.min, c.max)}</b>
                    </div>
                  ))}
                </div>
              )}
              {stopChecks.length > 0 && (
                <div class="stop-confirm-box" data-stop-confirms>
                  <div class="scb-head">
                    <b>{tx(L, ['本站需确认事项', 'Confirm for This Stop'])}</b>
                    <button type="button" onClick={() => (sheet.value = 'check')}>
                      {tx(L, ['全部清单 →', 'All →'])}
                    </button>
                  </div>
                  <ul>
                    {stopChecks.slice(0, 3).map((item) => (
                      <li key={item.id}>
                        <span class={`imp ${item.impact}`}>{item.impact.toUpperCase()}</span>{' '}
                        {isNonZhLang(L) ? item.item_en : item.item_zh}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* 2. Quick Roommate & Travel Actions */}
            <div class="stop-actions">
              <button type="button" onClick={() => openRoommateCard('driver')}>
                <IconCar size={13} /> {txBi(L, ['给司机看', 'Driver'])}
              </button>
              <button type="button" onClick={() => openRoommateCard('order')}>
                {txBi(L, ['英文点单', 'Order'])}
              </button>
              {(s.id === 'S06' || s.id === 'S08' || s.id === 'S11') && (
                <button type="button" onClick={() => openRoommateCard(s.id === 'S08' ? 'ferry' : 'ticket')}>
                  <IconShip size={13} /> {s.id === 'S08' ? txBi(L, ['确认回程', 'Ferry']) : txBi(L, ['护照购票', 'Tickets'])}
                </button>
              )}
              <button
                type="button"
                data-stamp-btn
                class={isStamped ? 'stamped' : ''}
                onClick={() => toggleStampAction(s.id, isNonZhLang(L) ? s.card_title_en : s.card_title_zh)}
              >
                <IconAnchor size={13} /> {isStamped ? txBi(L, ['已盖印章', 'Stamped']) : txBi(L, ['打卡盖章', 'Stamp'])}
              </button>
              {(() => {
                const spKey = `${s.id}:${L}`;
                const speaking = activeSpeechKey.value === spKey;
                return (
                  <button
                    type="button"
                    class={speaking ? 'speaking' : ''}
                    onClick={() =>
                      speakText(
                        spKey,
                        isNonZhLang(L)
                          ? `${s.name_en}. ${s.one_liner_en || ''} ${s.guide_en || s.roommate_en || ''}`
                          : `${s.name_zh}。${s.one_liner_zh || ''}${s.guide_zh || ''}`,
                        isNonZhLang(L) ? 'en-US' : 'zh-CN',
                        L,
                        showToast
                      )
                    }
                  >
                    <IconVolume size={13} />
                    {speaking ? (
                      <>
                        {txBi(L, ['朗读中', 'Speaking'])}
                        <span class="voice-eq" aria-hidden="true"><i /><i /><i /></span>
                      </>
                    ) : (
                      txBi(L, ['语音导览', 'Audio'])
                    )}
                  </button>
                );
              })()}
              {s.kind === 'stop' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      editorDay.value = dayOf(s.arrive);
                      editorInsertAfter.value = s.id;
                      editorOpen.value = true;
                    }}
                  >
                    <IconPlus size={13} /> {tx(L, ['在此后添加', 'Add after'])}
                  </button>
                  <button type="button" class="danger" onClick={() => removeStop(s.id)}>
                    × {tx(L, ['移除本站', 'Remove'])}
                  </button>
                </>
              )}
              {undoStack.value.length > 0 && (
                <button type="button" onClick={undoRouteAction}>
                  <IconUndo size={13} /> {tx(L, COPY.undo)}
                </button>
              )}
            </div>

            {/* 3. Editorial story & real-place photography */}
            <p class="lead">{isNonZhLang(L) ? s.one_liner_en : s.one_liner_zh}</p>
            {biSub(L, s.one_liner_en) && <p class="lead bi-en">{s.one_liner_en}</p>}
            {s.guide_zh && <p class="guide">{isNonZhLang(L) ? s.guide_en || s.roommate_en : s.guide_zh}</p>}
            {biSub(L, s.guide_en || s.roommate_en) && <p class="guide bi-en">{s.guide_en || s.roommate_en}</p>}

            {heroPhoto && (
              <figure class="photo-hero">
                <button
                  type="button"
                  class="photo-hero-btn"
                  onClick={() => (lightboxState.value = { stopId: s.id, index: 0 })}
                >
                  <PhotoPreview photo={heroPhoto} alt={isNonZhLang(L) ? heroPhoto.ce : heroPhoto.cz} />
                  <span>
                    {tx(L, ['查看大图', 'Enlarge'])} ({stopPhotoIds.length})
                  </span>
                </button>
                <figcaption>
                  {isNonZhLang(L) ? heroPhoto.ce : heroPhoto.cz}
                  <small> · {heroPhoto.line}</small>
                </figcaption>
              </figure>
            )}
          </div>
        ) : (
          <div class="log-view">
            <div class="preset-bar">
              {([
                ['classic', COPY.routeClassic],
                ['lighthouse', COPY.routeLight],
                ['windy', COPY.routeWindy],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  data-preset-btn={key}
                  class={preset.value === key ? 'on' : ''}
                  onClick={() => selectPresetAction(key)}
                >
                  <span>{txShort(L, label)}</span>
                  {biSub(L, label[1]) && <small class="preset-en">{label[1]}</small>}
                </button>
              ))}
            </div>

            {/* International Roommate 3 High-Frequency Scenarios */}
            <div class="rm-scenario-bar" data-rm-scenarios>
              <button type="button" data-rm-btn="no-zh" onClick={() => openRoommateCard('driver')}>
                <b>{tx(L, ['不会中文', 'No Chinese'])}</b>
                <small>{tx(L, ['大字地址 / 点单', 'Driver & order'])}</small>
              </button>
              <button type="button" data-rm-btn="ticket" onClick={() => openRoommateCard('ticket')}>
                <b>{tx(L, ['护照购票', 'Tickets'])}</b>
                <small>{tx(L, ['学生证 / 电话核实', 'Passport & call'])}</small>
              </button>
              <button type="button" data-rm-btn="no-boat" onClick={() => switchSeaBranch('alt')}>
                <b>{tx(L, ['不想坐船', 'No Boats'])}</b>
                <small>{tx(L, ['一键无船路线', 'Overland plan'])}</small>
              </button>
            </div>

            <div class="journal-smart-strip">
              <button
                type="button"
                onClick={() => {
                  smartTab.value = 'whatif';
                  sheet.value = 'smart';
                }}
              >
                <IconSparkles size={13} /> {txBi(L, ['如果下雨 / 晚起 / 预算600？', 'What-If'])}
              </button>
              <button
                type="button"
                onClick={() => {
                  smartTab.value = 'dual';
                  sheet.value = 'smart';
                }}
              >
                <IconUsers size={13} /> {txBi(L, ['双人匹配', 'Dual'])}
              </button>
            </div>

            {([0, 1, 2] as const).map((d) => {
              const items = ch.filter((c) => dayOf(c.a) === d);
              return (
                <section key={d} class="day-sec">
                  <h3 class="mono">
                    <span>D{d + 1} · {cal.dayLabels[d]} {cal.dates[d]}</span>
                    <span class="day-sun"><IconSunset size={12} /> {cal.sunDays[d].sunset}</span>
                  </h3>
                  {items.map((it) => {
                    if (it.type === 'leg') {
                      const l = it.x;
                      const isRoad = l.mode !== 'ferry' && l.mode !== 'cable' && l.mode !== 'walk';
                      const order: TransportMode[] = ['taxi', 'car', 'bus', 'ebike'];
                      const curM = (isRoad ? l.mode : 'taxi') as TransportMode;
                      const nextM = order[(order.indexOf(curM) + 1) % order.length];
                      return (
                        <div key={l.id} class={`log-leg ${l.routed === false && l.mode !== 'ferry' && l.mode !== 'cable' ? 'est' : ''}`}>
                          <span class="leg-rail-line" aria-hidden="true" />
                          <span class="mono leg-min">{l.planned_min}′</span>
                          <span class="leg-mode-wrap">
                            {isRoad ? (
                              <button
                                type="button"
                                class="log-leg-btn"
                                title={txBi(L, ['点击单独切换此段交通方式', 'Switch leg transport'])}
                                onClick={() => setLegTransport(l.from, l.to, nextM)}
                              >
                                {transportLabel(curM, L)}{biSub(L, transportLabel(curM, 'en')) ? ` · ${transportLabel(curM, 'en')}` : ''} ↻
                              </button>
                            ) : (
                              <span class="log-leg-wet">
                                {transportLabel(l.mode, L)}{biSub(L, transportLabel(l.mode, 'en')) ? ` · ${transportLabel(l.mode, 'en')}` : ''}
                              </span>
                            )}
                            {l.routed === false && l.mode !== 'ferry' && l.mode !== 'cable'
                              ? tx(L, ['（估）', ' (est.)'])
                              : ''}
                          </span>
                          <span class="mono leg-cost">{l.cost.max === 0 ? txBi(L, ['免费', 'free']) : range(l.cost.min, l.cost.max)}</span>
                        </div>
                      );
                    }
                    if (it.type === 'night') {
                      const n = it.x;
                      const active = n.id === s.id;
                      return (
                        <button
                          key={`${n.id}-${it.a}`}
                          type="button"
                          class={`log-stop gate ${active ? 'on' : ''}`}
                          onMouseEnter={() => (hoveredStopId.value = n.id)}
                          onMouseLeave={() => {
                            if (hoveredStopId.value === n.id) hoveredStopId.value = null;
                          }}
                          onClick={() => {
                            goToStop(n.id);
                            onFocusStop([n.coord.wgs84.lng, n.coord.wgs84.lat]);
                          }}
                        >
                          <span class="mono no">{isNonZhLang(L) ? 'H' : '宿'}</span>
                          <span class="mono tm">{hhmm(n.start)}</span>
                          <span class="nm-col">
                            <span class="nm">{isNonZhLang(L) ? n.name_en : n.name_zh}</span>
                            {biSub(L, n.name_en) && <span class="nm-en">{n.name_en}</span>}
                          </span>
                        </button>
                      );
                    }
                    const stp = it.x;
                    const active = stp.id === s.id;
                    return (
                      <button
                        key={`${stp.id}-${it.a}`}
                        type="button"
                        class={`log-stop ${active ? 'on' : ''} ${stp.kind === 'gate' ? 'gate' : ''}`}
                        onMouseEnter={() => (hoveredStopId.value = stp.id)}
                        onMouseLeave={() => {
                          if (hoveredStopId.value === stp.id) hoveredStopId.value = null;
                        }}
                        onClick={() => {
                          goToStop(stp.id);
                          onFocusStop([stp.coord.wgs84.lng, stp.coord.wgs84.lat]);
                        }}
                      >
                        <span class="mono no">{stp.no || (stp.kind === 'origin' ? (isNonZhLang(L) ? 'S' : '起') : stp.kind === 'end' ? (isNonZhLang(L) ? 'E' : '终') : '▸')}</span>
                        <span class="mono tm">{hhmm(stp.visitStart ?? stp.arrive)}</span>
                        <span class="nm-col">
                          <span class="nm">{isNonZhLang(L) ? stp.card_title_en : stp.card_title_zh}</span>
                          {biSub(L, stp.card_title_en) && <span class="nm-en">{stp.card_title_en}</span>}
                        </span>
                      </button>
                    );
                  })}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}
