import photosRaw from '../generated/photos.json';
import { COPY, range, tx } from '../i18n/dict';
import { dayOf, hhmm, stopStatus } from '../core/time';
import { speakText } from '../platform/speech';
import {
  PLANNER,
  activeChain,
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
  preset,
  selectPresetAction,
  settings,
  sheet,
  showToast,
  tab,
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
        <button type="button" class="edit-cta" onClick={() => (editorOpen.value = true)}>
          {tx(L, COPY.editBtn)}
        </button>
      </div>

      <div class="drawer-body">
        {activeTab === 'stop' ? (
          <div class="stop-card">
            <div class="stop-meta mono">
              <span>{s.no || (s.kind === 'origin' ? '起' : '▸')}</span>
              <span>
                {hhmm(s.visitStart ?? s.arrive)}–{hhmm(s.depart)}
              </span>
              <span class={`st-chip ${st.open ? 'ok' : 'closed'}`}>
                {st.open ? tx(L, ['开放中', 'Open']) : tx(L, ['闭馆/未开', 'Closed'])}
              </span>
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
                      ? `${s.name_en}. ${s.one_liner_en || ''}`
                      : `${s.name_zh}。${s.one_liner_zh || ''}`,
                    L === 'en' ? 'en-US' : 'zh-CN',
                    L,
                    showToast
                  )
                }
              >
                🔊 {tx(L, ['朗读介绍', 'Read aloud'])}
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
