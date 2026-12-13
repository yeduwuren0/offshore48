import { useEffect, useRef, useState } from 'preact/hooks';
import { COPY, tx } from '../i18n/dict';
import { OFFSHORE_ONLY } from '../core/planner';
import {
  PLANNER,
  applyCustomDays,
  editableDays,
  editorDay,
  editorInsertAfter,
  editorMessage,
  editorOpen,
  lang,
  settings,
  undoRouteAction,
  undoStack,
} from '../application/state';

export function RouteEditor() {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  const open = editorOpen.value;
  const day = editorDay.value;
  const days = editableDays.value;
  const L = lang.value;
  const msg = editorMessage.value;

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (open && !dlg.open) dlg.showModal();
    else if (!open && dlg.open) dlg.close();
  }, [open]);

  const currentDayIds = days[day];
  const allActive = new Set(days.flat());
  const catalog = PLANNER.getAllCatalogStops().filter((s) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return s.name_zh.toLowerCase().includes(q) || s.name_en.toLowerCase().includes(q) || s.id.toLowerCase().includes(q);
  });

  const handleOp = (id: string, op: 'up' | 'down' | 'del') => {
    const res = PLANNER.editStop(days, id, op, settings.value, L);
    if (!res.ok) {
      editorMessage.value = { text: res.error, bad: true };
      return;
    }
    const stop = PLANNER.getStop(id);
    const nm = stop ? (L === 'en' ? stop.card_title_en : stop.card_title_zh) : id;
    applyCustomDays(
      res.days,
      undefined,
      op === 'del' ? tx(L, [`已移除 ${nm}`, `Removed ${nm}`]) : tx(L, [`已调整 ${nm} 顺序`, `Reordered ${nm}`])
    );
  };

  const handleInsert = (id: string, move: boolean) => {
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
    const nm = stop ? (L === 'en' ? stop.card_title_en : stop.card_title_zh) : id;
    const addedItem = res.out.find((c) => c.type === 'stop' && c.x.id === id);
    applyCustomDays(
      res.days,
      addedItem && addedItem.type === 'stop' ? addedItem.x.visitStart ?? addedItem.a : undefined,
      tx(L, [`已加入 D${day + 1} · ${nm}`, `Added to D${day + 1} · ${nm}`])
    );
  };

  return (
    <dialog
      ref={dlgRef}
      id="routeEditor"
      class="editor-dialog"
      onCancel={(e) => {
        e.preventDefault();
        editorOpen.value = false;
      }}
    >
      <div class="ed-head">
        <h2 id="editorTitle">{tx(L, ['按天编辑行程', 'Edit Itinerary by Day'])}</h2>
        <div class="ed-head-actions">
          {undoStack.value.length > 0 && (
            <button id="reUndo" type="button" onClick={undoRouteAction}>
              ↺ {tx(L, COPY.undo)} ({undoStack.value.length})
            </button>
          )}
          <button id="reDone" type="button" class="btn-primary" onClick={() => (editorOpen.value = false)}>
            {tx(L, ['完成', 'Done'])}
          </button>
        </div>
      </div>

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

      {msg && (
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
              return (
                <div key={id} data-stop-row={id} class="ed-row">
                  <span class="ed-nm">{L === 'en' ? s.card_title_en : s.card_title_zh}</span>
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
              placeholder={tx(L, ['搜索景点（如 吊罗山 / 灯塔 / 土福湾）', 'Search places…'])}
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

          <div class="ed-catalog">
            {catalog.map((s) => {
              const inCurrent = currentDayIds.includes(s.id);
              const inOtherDay = !inCurrent && allActive.has(s.id);
              const otherIdx = inOtherDay ? days.findIndex((r) => r.includes(s.id)) : -1;
              const needBoat = OFFSHORE_ONLY.has(s.id);
              return (
                <div key={s.id} class="ed-cat-row">
                  <div>
                    <div class="ed-nm">{L === 'en' ? s.name_en : s.name_zh}</div>
                    <small>{L === 'en' ? s.one_liner_en : s.one_liner_zh}</small>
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
    </dialog>
  );
}
