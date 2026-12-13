import { useEffect } from 'preact/hooks';
import photosRaw from '../generated/photos.json';
import { COPY, range, tx } from '../i18n/dict';
import { dayOf, hhmm, stopStatus } from '../core/time';
import { POI_CATEGORIES, getStampInfo } from '../core/studio';
import { speakText } from '../platform/speech';
import {
  PLANNER,
  POIS_DATA,
  activeChain,
  addPoiToItinerary,
  applyCustomDays,
  calendar,
  cardStopId,
  currentTime,
  editableDays,
  editorDay,
  editorInsertAfter,
  editorOpen,
  focusStop,
  goToStop,
  lang,
  lightboxState,
  poiCategory,
  poiQuery,
  preset,
  selectPresetAction,
  selectedPoiId,
  settings,
  sheet,
  showPois,
  showToast,
  stampedStops,
  tab,
  toggleStampAction,
  undoRouteAction,
  undoStack,
} from '../application/state';
import type { ChainItem, PhotoSet } from '../core/types';

const PHOTOS = photosRaw as unknown as PhotoSet;

export function Drawer({ onFocusStop }: { onFocusStop: (coord: [number, number]) => void }) {
  const L = lang.value;
  const activeTab = tab.value;
  const ch = activeChain.value;
  const cal = calendar.value;
  const s = focusStop.value;
  const st = stopStatus(s, currentTime.value, cal.weekdays);
  const stopPhotoIds = PHOTOS.stops[s.id] || [];
  const heroPhoto = stopPhotoIds.length ? PHOTOS.items[stopPhotoIds[0]] : null;
  const isStamped = stampedStops.value.has(s.id);
  const stampInfo = getStampInfo(s);
  const activeStopIds = new Set(editableDays.value.flat());
  const selPoi = selectedPoiId.value;

  useEffect(() => {
    if (activeTab !== 'explore' || !selPoi) return;
    const el = document.querySelector(`[data-poi-card="${selPoi}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }, [activeTab, selPoi]);

  const q = poiQuery.value.trim().toLowerCase();
  const catFilter = poiCategory.value;
  const filteredPois = POIS_DATA.filter((p) => {
    if (catFilter !== 'all' && p.category !== catFilter) return false;
    if (!q) return true;
    return `${p.name_zh} ${p.name_en} ${p.one_liner_zh} ${p.one_liner_en} ${p.address_zh}`.toLowerCase().includes(q);
  });

  const removeStop = (id: string) => {
    const res = PLANNER.editStop(editableDays.value, id, 'del', settings.value, L);
    if (!res.ok) {
      showToast(res.error);
      return;
    }
    applyCustomDays(res.days, undefined, tx(L, [`已移除 ${s.card_title_zh}`, `Removed ${s.card_title_en}`]));
  };

  return (
    <aside class="drawer">
      <div class="drawer-tabs" role="tablist">
        <button type="button" role="tab" class={activeTab === 'log' ? 'on' : ''} onClick={() => (tab.value = 'log')}>
          {tx(L, COPY.tabLog)}
        </button>
        <button type="button" role="tab" class={activeTab === 'stop' ? 'on' : ''} onClick={() => (tab.value = 'stop')}>
          {tx(L, COPY.tabStop)}
        </button>
        <button
          type="button"
          role="tab"
          data-tab-explore
          class={activeTab === 'explore' ? 'on' : ''}
          onClick={() => (tab.value = 'explore')}
        >
          {tx(L, ['探索', 'Explore'])} ({POIS_DATA.length})
        </button>
        <button type="button" class="edit-cta" onClick={() => (editorOpen.value = true)}>
          {tx(L, COPY.editBtn)}
        </button>
      </div>

      <div class="drawer-body">
        {activeTab === 'explore' ? (
          <div class="poi-explorer">
            <div class="poi-search-row">
              <input
                type="search"
                data-poi-search
                placeholder={tx(L, ['搜索餐厅、码头、海滩、医院…', 'Search food, piers, beaches, ER…'])}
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
                  {meta.icon} {L === 'en' ? meta.en : meta.zh}
                </button>
              ))}
            </div>
            <div class="poi-list">
              {filteredPois.map((p) => {
                const meta = POI_CATEGORIES[p.category] || { zh: p.category, en: p.category, color: '#475569', icon: '•' };
                const inPlan = activeStopIds.has(p.id);
                const selected = selectedPoiId.value === p.id;
                return (
                  <article key={p.id} class={`poi-item ${selected ? 'sel' : ''}`} data-poi-card={p.id}>
                    <div class="poi-item-head">
                      <span class="poi-badge" style={{ background: meta.color }}>
                        {meta.icon} {L === 'en' ? meta.en : meta.zh}
                      </span>
                      <button
                        type="button"
                        class="poi-title-btn"
                        onClick={() => {
                          selectedPoiId.value = p.id;
                          onFocusStop([p.wgs84.lng, p.wgs84.lat]);
                        }}
                      >
                        <strong>{L === 'en' ? p.name_en : p.name_zh}</strong>
                      </button>
                      <span class="mono poi-cost">
                        {p.cost_cny_pp.max === 0 ? tx(L, ['免费', 'Free']) : range(p.cost_cny_pp.min, p.cost_cny_pp.max)}
                      </span>
                    </div>
                    <p class="poi-desc">{L === 'en' ? p.one_liner_en : p.one_liner_zh}</p>
                    {p.intl_student_tip && <p class="poi-tip">💡 {p.intl_student_tip}</p>}
                    <div class="poi-foot">
                      <span class="mono">{p.opening_hours || tx(L, ['以现场为准', 'Check locally'])}</span>
                      {inPlan ? (
                        <span class="badge-in">✓ {tx(L, ['已在行程中', 'In plan'])}</span>
                      ) : (
                        <div class="poi-add-btns">
                          {([0, 1, 2] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              data-poi-add={`${p.id}:${d}`}
                              onClick={() => addPoiToItinerary(p.id, d)}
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
              {filteredPois.length === 0 && (
                <p class="poi-empty">{tx(L, ['没有匹配的地点，换个关键词试试。', 'No matching places found.'])}</p>
              )}
            </div>
          </div>
        ) : activeTab === 'stop' ? (
          <div class="stop-card">
            <div class="stop-meta mono">
              <span>{s.no || (s.kind === 'origin' ? '起' : '▸')}</span>
              <span>
                {hhmm(s.visitStart ?? s.arrive)}–{hhmm(s.depart)}
              </span>
              <span class={`st-chip ${st.open ? 'ok' : 'closed'}`}>
                {st.open ? tx(L, ['开放中', 'Open']) : tx(L, ['闭馆/未开', 'Closed'])}
              </span>
              {isStamped && <span class="stamp-pill">★ {stampInfo[1]}</span>}
            </div>

            <h2>{L === 'en' ? s.name_en : s.name_zh}</h2>
            {L === 'bi' && <div class="en-sub">{s.name_en}</div>}

            {heroPhoto && (
              <figure class="photo-hero">
                <button
                  type="button"
                  class="photo-hero-btn"
                  onClick={() => (lightboxState.value = { stopId: s.id, index: 0 })}
                >
                  <img src={heroPhoto.u} alt={L === 'en' ? heroPhoto.ce : heroPhoto.cz} loading="lazy" />
                  <span>
                    {tx(L, ['查看大图', 'Enlarge'])} ({stopPhotoIds.length})
                  </span>
                </button>
                <figcaption>
                  {L === 'en' ? heroPhoto.ce : heroPhoto.cz}
                  <small> · {heroPhoto.line}</small>
                </figcaption>
              </figure>
            )}

            <p class="lead">{L === 'en' ? s.one_liner_en : s.one_liner_zh}</p>
            {s.guide_zh && <p class="guide">{L === 'en' ? s.guide_en || s.roommate_en : s.guide_zh}</p>}

            {s.costs && s.costs.length > 0 && (
              <div class="mini-costs">
                {s.costs.map((c, idx) => (
                  <div key={idx} class="mini-cost-row">
                    <span>{L === 'en' ? c.label_en : c.label_zh}</span>
                    <b class="mono">{range(c.min, c.max)}</b>
                  </div>
                ))}
              </div>
            )}

            <div class="stop-actions">
              <button
                type="button"
                data-stamp-btn
                class={isStamped ? 'stamped' : ''}
                onClick={() => toggleStampAction(s.id, L === 'en' ? s.card_title_en : s.card_title_zh)}
              >
                ⚓ {isStamped ? tx(L, ['已盖印章', 'Stamped']) : tx(L, ['打卡盖章', 'Stamp Stop'])}
              </button>
              <button
                type="button"
                onClick={() => {
                  cardStopId.value = s.id;
                  sheet.value = 'card';
                }}
              >
                🚕 {tx(L, ['出示给司机/老板', 'Driver Card'])}
              </button>
              <button
                type="button"
                onClick={() =>
                  speakText(
                    `${s.id}:${L}`,
                    L === 'en'
                      ? `${s.name_en}. ${s.one_liner_en || ''} ${s.guide_en || s.roommate_en || ''}`
                      : `${s.name_zh}。${s.one_liner_zh || ''}${s.guide_zh || ''}`,
                    L === 'en' ? 'en-US' : 'zh-CN',
                    L,
                    showToast
                  )
                }
              >
                🔊 {tx(L, ['语音导览', 'Voice Guide'])}
              </button>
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
                    ＋ {tx(L, ['在此后添加', 'Add after'])}
                  </button>
                  <button type="button" class="danger" onClick={() => removeStop(s.id)}>
                    × {tx(L, ['移除本站', 'Remove'])}
                  </button>
                </>
              )}
              {undoStack.value.length > 0 && (
                <button type="button" onClick={undoRouteAction}>
                  ↺ {tx(L, COPY.undo)}
                </button>
              )}
            </div>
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
                  class={preset.value === key ? 'on' : ''}
                  onClick={() => selectPresetAction(key)}
                >
                  {tx(L, label)}
                </button>
              ))}
            </div>

            {([0, 1, 2] as const).map((d) => {
              const items = ch.filter(
                (c): c is Extract<ChainItem, { type: 'stop' | 'gate' | 'leg' }> =>
                  (c.type === 'stop' || c.type === 'gate' || c.type === 'leg') && dayOf(c.a) === d
              );
              return (
                <section key={d} class="day-sec">
                  <h3 class="mono">
                    D{d + 1} · {cal.dayLabels[d]} {cal.dates[d]} · ☀ {cal.sunDays[d].sunset}
                  </h3>
                  {items.map((it) => {
                    if (it.type === 'leg') {
                      const l = it.x;
                      return (
                        <div key={l.id} class={`log-leg ${l.routed === false && l.mode !== 'ferry' && l.mode !== 'cable' ? 'est' : ''}`}>
                          <span class="mono">{l.planned_min}′</span>
                          <span>
                            {L === 'en' ? l.mode_en : l.mode_zh}
                            {l.routed === false && l.mode !== 'ferry' && l.mode !== 'cable'
                              ? tx(L, ['（直线估算）', ' (straight-line est.)'])
                              : ''}
                          </span>
                          <span class="mono">{l.cost.max === 0 ? tx(L, ['免费', 'free']) : range(l.cost.min, l.cost.max)}</span>
                        </div>
                      );
                    }
                    const stp = it.x;
                    const active = stp.id === s.id;
                    return (
                      <button
                        key={`${stp.id}-${it.a}`}
                        type="button"
                        class={`log-stop ${active ? 'on' : ''} ${stp.kind === 'gate' ? 'gate' : ''}`}
                        onClick={() => {
                          goToStop(stp.id);
                          onFocusStop([stp.coord.wgs84.lng, stp.coord.wgs84.lat]);
                        }}
                      >
                        <span class="mono no">{stp.no || (stp.kind === 'origin' ? '起' : stp.kind === 'end' ? '终' : '▸')}</span>
                        <span class="mono tm">{hhmm(stp.visitStart ?? stp.arrive)}</span>
                        <span class="nm">{L === 'en' ? stp.card_title_en : stp.card_title_zh}</span>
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
