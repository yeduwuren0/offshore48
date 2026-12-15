import { useEffect, useRef, useState } from 'preact/hooks';
import { COPY, biSub, range, tx, txBi } from '../i18n/dict';
import { isNonZhLang, transportLabel } from '../i18n/multilingual';
import { formatBudgetDelta } from '../core/diff';
import { OFFSHORE_ONLY } from '../core/planner';
import { QUICK_SEARCH_TAGS, searchCatalogStops } from '../core/search';
import type { TransportMode } from '../core/types';
import {
  PLANNER,
  activeChain,
  applyCustomDays,
  editableDays,
  editorDay,
  editorInsertAfter,
  editorMessage,
  editorOpen,
  lang,
  lastRouteDiff,
  resolveScheduleConflict,
  routeDiffBannerOpen,
  scheduleConflict,
  setLegTransport,
  settings,
  undoRouteAction,
  undoStack,
  updateSettings,
} from '../application/state';
import { IconCar, IconUndo } from './Icons';
import { ScheduleConflictModal } from './ScheduleConflictModal';

const TRANSPORT_MODES: readonly [TransportMode, [string, string]][] = [
  ['taxi', ['打车', 'Taxi']],
  ['car', ['自驾', 'Car']],
  ['bus', ['公交', 'Bus']],
  ['ebike', ['小电驴', 'E-bike']],
];

export function RouteEditor({ onViewNewRoute }: { onViewNewRoute?: () => void }) {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const [closing, setClosing] = useState(false);
  const open = editorOpen.value;
  const day = editorDay.value;
  const days = editableDays.value;
  const L = lang.value;
  const msg = editorMessage.value;
  const diff = lastRouteDiff.value;
  const curTransport = settings.value.transport;
  const hasConflict = Boolean(scheduleConflict.value);

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (open) {
      setClosing(false);
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      setClosing(true);
      const t = window.setTimeout(() => {
        if (dlg.open) dlg.close();
        setClosing(false);
      }, 170);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const handleTransportChange = (mode: TransportMode) => {
    if (hasConflict) return;
    const hasOverrides = Boolean(settings.value.legTransports && Object.keys(settings.value.legTransports).length);
    if (mode === curTransport && !hasOverrides) return;
    const label = TRANSPORT_MODES.find((m) => m[0] === mode)?.[1] ?? [mode, mode];
    updateSettings(
      { transport: mode, legTransports: undefined },
      {
        noticeZh: `全局出行方式已切换为「${label[0]}」（各路段亦可单独微调）`,
        noticeEn: `Default transport set to ${label[1]} (per-leg override available)`,
        titleZh: `出行方式切换为 · ${label[0]}`,
        titleEn: `Transport changed to ${label[1]}`,
      }
    );
  };

  const currentDayIds = days[day];
  const allActive = new Set(days.flat());
  const catalog = searchCatalogStops(PLANNER.getAllCatalogStops(allActive), query, L);
  const legByTo = new Map<string, { from: string; to: string; mode: string; planned_min: number }>();
  for (const it of activeChain.value) {
    if (it.type === 'leg') {
      legByTo.set(it.x.to, { from: it.x.from, to: it.x.to, mode: it.x.mode, planned_min: it.x.planned_min });
    }
  }

  const handleOp = (id: string, op: 'up' | 'down' | 'del') => {
    if (hasConflict) return;
    const res = PLANNER.editStop(days, id, op, settings.value, L);
    if (!res.ok) {
      editorMessage.value = { text: res.error, bad: true };
      return;
    }
    const stop = PLANNER.getStop(id);
    const nm = stop ? (isNonZhLang(L) ? stop.card_title_en : stop.card_title_zh) : id;
    applyCustomDays(
      res.days,
      undefined,
      op === 'del' ? tx(L, [`已移除 ${nm}`, `Removed ${nm}`]) : tx(L, [`已调整 ${nm} 顺序`, `Reordered ${nm}`])
    );
  };

  const handleInsert = (id: string, move: boolean) => {
    if (hasConflict) return;
    const res = PLANNER.insertStop(days, id, settings.value, {
      day,
      after: editorInsertAfter.value || undefined,
      move,
      lang: L,
    });
    if (!res.ok) {
      editorMessage.value = { text: res.error, bad: true };
      return;
    }
    const stop = PLANNER.getStop(id);
    const nm = stop ? (isNonZhLang(L) ? stop.card_title_en : stop.card_title_zh) : id;
    const addedItem = res.out.find((c) => c.type === 'stop' && c.x.id === id);
    applyCustomDays(
      res.days,
      addedItem && addedItem.type === 'stop' ? addedItem.x.visitStart ?? addedItem.a : undefined,
      tx(L, [`已加入 D${day + 1} · ${nm}`, `Added to D${day + 1} · ${nm}`]),
      { manualStopId: id }
    );
  };

  return (
    <dialog
      ref={dlgRef}
      id="routeEditor"
      class={`editor-dialog ${closing ? 'is-closing' : ''} ${hasConflict ? 'has-conflict' : ''}`}
      onCancel={(e) => {
        e.preventDefault();
        if (scheduleConflict.value) {
          resolveScheduleConflict('cancel');
        } else {
          editorOpen.value = false;
        }
      }}
    >
      <div class="ed-head">
        <h2 id="editorTitle">{txBi(L, ['按天编辑行程', 'Edit Itinerary'])}</h2>
        <div class="ed-head-actions">
          {undoStack.value.length > 0 && (
            <button id="reUndo" type="button" disabled={hasConflict} onClick={undoRouteAction}>
              <IconUndo size={13} /> {tx(L, COPY.undo)} ({undoStack.value.length})
            </button>
          )}
          <button
            id="reDone"
            type="button"
            class="btn-primary"
            disabled={hasConflict}
            onClick={() => {
              if (!hasConflict) editorOpen.value = false;
            }}
          >
            {tx(L, ['完成', 'Done'])}
          </button>
        </div>
      </div>

      <div class="ed-toolbar">
        <div class="ed-days">
          {([0, 1, 2] as const).map((d) => (
            <button
              key={d}
              type="button"
              data-day-index={d}
              class={day === d ? 'on' : ''}
              onClick={() => {
                editorDay.value = d;
                editorInsertAfter.value = '';
              }}
            >
              D{d + 1} ({days[d].length})
            </button>
          ))}
        </div>

        <div class="ed-transport" role="group" aria-label={tx(L, ['出行方式', 'Transport mode'])} data-editor-transport>
          <span class="ed-tr-lbl">
            <IconCar size={13} /> {tx(L, ['出行方式', 'Transport'])}
          </span>
          {TRANSPORT_MODES.map(([mode, lbl]) => (
            <button
              key={mode}
              type="button"
              data-ed-transport={mode}
              class={curTransport === mode ? 'on' : ''}
              onClick={() => handleTransportChange(mode)}
            >
              {tx(L, lbl)}
            </button>
          ))}
        </div>
      </div>

      {diff && (
        <div class="route-diff-card" data-route-diff>
          <div class="rd-head">
            <strong>{isNonZhLang(L) ? diff.titleEn : diff.titleZh}</strong>
            <span class="rd-delta mono">{formatBudgetDelta(diff, L)}</span>
          </div>
          {(diff.removedStops.length > 0 || diff.addedStops.length > 0) && (
            <div class="rd-changes">
              {diff.removedStops.map((s) => (
                <span key={`r-${s.id}`} class="rd-chip rem">
                  <s>{isNonZhLang(L) ? s.en : s.zh}</s> {tx(L, ['已移除', 'Removed'])}
                </span>
              ))}
              {diff.addedStops.map((s) => (
                <span key={`a-${s.id}`} class="rd-chip add">
                  + {isNonZhLang(L) ? s.en : s.zh} {tx(L, ['已加入', 'Added'])}
                </span>
              ))}
            </div>
          )}
          <table class="diff-table mono">
            <thead>
              <tr>
                <th />
                <th>{tx(L, ['调整前', 'Before'])}</th>
                <th>{tx(L, ['调整后', 'After'])}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{tx(L, ['游览站数', 'Stops'])}</td>
                <td>{diff.beforeStopCount} {tx(L, ['站', 'stops'])}</td>
                <td><b>{diff.afterStopCount} {tx(L, ['站', 'stops'])}</b></td>
              </tr>
              <tr>
                <td>{tx(L, ['人均预算', 'Budget / pp'])}</td>
                <td>{range(diff.beforeBudget[0], diff.beforeBudget[1])}</td>
                <td><b>{range(diff.afterBudget[0], diff.afterBudget[1])}</b></td>
              </tr>
              {diff.ferryChanges.map((fc) => (
                <tr key={fc.id}>
                  <td>{isNonZhLang(L) ? fc.labelEn : fc.labelZh}</td>
                  <td>{fc.before ? tx(L, ['有', 'Yes']) : tx(L, ['无', 'No'])}</td>
                  <td><b>{fc.after ? tx(L, ['有', 'Yes']) : tx(L, ['无', 'No'])}</b></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div class="rd-actions">
            <button
              type="button"
              class="btn-primary"
              onClick={() => {
                editorOpen.value = false;
                routeDiffBannerOpen.value = false;
                onViewNewRoute?.();
              }}
            >
              {tx(L, ['查看新路线', 'View New Route'])}
            </button>
            {undoStack.value.length > 0 && (
              <button type="button" class="btn-secondary" onClick={undoRouteAction}>
                <IconUndo size={13} /> {tx(L, ['撤销修改', 'Undo Change'])}
              </button>
            )}
          </div>
        </div>
      )}

      {msg && !diff && (
        <div id="reMessage" class={`ed-msg ${msg.bad ? 'bad' : 'ok'}`}>
          {msg.text}
        </div>
      )}

      <div class="ed-grid">
        <div class="ed-col">
          <h3>{tx(L, [`D${day + 1} 当前站点`, `Day ${day + 1} stops`])}</h3>
          <div class="ed-list">
            {currentDayIds.map((id, i) => {
              const s = PLANNER.getStop(id);
              if (!s) return null;
              const incLeg = legByTo.get(id);
              const isRoadLeg =
                incLeg && incLeg.mode !== 'ferry' && incLeg.mode !== 'cable' && incLeg.mode !== 'walk';
              const legKey = incLeg ? `${incLeg.from}->${incLeg.to}` : '';
              const legMode = (settings.value.legTransports?.[legKey] ?? curTransport) as TransportMode;
              return (
                <div key={id} class="ed-row-wrap">
                  {incLeg && (
                    <div class="ed-leg-chip" data-ed-leg={legKey}>
                      <span class="mono ed-leg-min">↓ {incLeg.planned_min}m</span>
                      {isRoadLeg ? (
                        <div class="ed-leg-modes">
                          {TRANSPORT_MODES.map(([m]) => (
                            <button
                              key={m}
                              type="button"
                              data-leg-tr={`${legKey}:${m}`}
                              class={legMode === m ? 'on' : ''}
                              onClick={() => setLegTransport(incLeg.from, incLeg.to, m)}
                            >
                              {transportLabel(m, L)}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <span class="ed-leg-fixed">{transportLabel(incLeg.mode as TransportMode, L)}</span>
                      )}
                    </div>
                  )}
                  <div data-stop-row={id} class="ed-row">
                    <span class="ed-nm">
                      {isNonZhLang(L) ? s.card_title_en : s.card_title_zh}
                      {biSub(L, s.card_title_en) && <small class="bi-en"> · {s.card_title_en}</small>}
                    </span>
                    <div class="ed-row-btns">
                      <button type="button" disabled={i === 0} data-change={`${id}:up`} onClick={() => handleOp(id, 'up')}>
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={i === currentDayIds.length - 1}
                        data-change={`${id}:down`}
                        onClick={() => handleOp(id, 'down')}
                      >
                        ↓
                      </button>
                      <button type="button" class="danger" data-change={`${id}:del`} onClick={() => handleOp(id, 'del')}>
                        ×
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div class="ed-col">
          <h3>{tx(L, ['添加或跨日移入景点', 'Add or move stops'])}</h3>
          <div class="ed-controls">
            <input
              id="reQuery"
              type="search"
              placeholder={tx(L, ['搜地名/拼音/玩法（如 qsw / 赶海 / 糟粕醋 / 椰田）', 'Search place, pinyin, or tag (sunset, seafood…)'])}
              value={query}
              onInput={(e) => setQuery((e.currentTarget as HTMLInputElement).value)}
            />
            <select
              id="rePosition"
              value={editorInsertAfter.value}
              onChange={(e) => (editorInsertAfter.value = (e.currentTarget as HTMLSelectElement).value)}
            >
              <option value="">{tx(L, ['自动选顺路位置', 'Auto best slot'])}</option>
              <option value="first">{tx(L, ['排在当日第一站', 'First stop of day'])}</option>
              {currentDayIds.map((id) => {
                const s = PLANNER.getStop(id);
                return (
                  <option key={id} value={id}>
                    {tx(L, [`接在「${s?.card_title_zh || id}」之后`, `After ${s?.card_title_en || id}`])}
                  </option>
                );
              })}
            </select>
          </div>
          <div class="ed-quick-tags">
            {QUICK_SEARCH_TAGS.slice(0, 6).map((t) => (
              <button
                key={t.q}
                type="button"
                class={query === t.q ? 'on' : ''}
                onClick={() => setQuery(query === t.q ? '' : t.q)}
              >
                {tx(L, [t.zh, t.en])}
              </button>
            ))}
          </div>

          <div class="ed-catalog">
            {catalog.map((s) => {
              const inCurrent = currentDayIds.includes(s.id);
              const inOtherDay = !inCurrent && allActive.has(s.id);
              const otherIdx = inOtherDay ? days.findIndex((r) => r.includes(s.id)) : -1;
              const needBoat = OFFSHORE_ONLY.has(s.id);
              return (
                <div key={s.id} class="ed-cat-row">
                  <div>
                    <div class="ed-nm">
                      {isNonZhLang(L) ? s.name_en : s.name_zh}
                      {biSub(L, s.name_en) && <small class="bi-en"> · {s.name_en}</small>}
                    </div>
                    <small>{isNonZhLang(L) ? s.one_liner_en : s.one_liner_zh}</small>
                  </div>
                  {inCurrent ? (
                    <span class="badge-in">{tx(L, ['已在当日', 'Included'])}</span>
                  ) : needBoat ? (
                    <span class="badge-warn">{tx(L, ['需约船', 'Boat req.'])}</span>
                  ) : (
                    <button
                      type="button"
                      data-insert={s.id}
                      onClick={() => handleInsert(s.id, inOtherDay)}
                    >
                      {inOtherDay
                        ? tx(L, [`从 D${otherIdx + 1} 移入`, `Move from D${otherIdx + 1}`])
                        : tx(L, ['＋ 加入', '+ Add'])}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {open && <ScheduleConflictModal inDialog />}
    </dialog>
  );
}
