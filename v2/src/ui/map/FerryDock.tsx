import { tx, txShort } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { dayOf, fmtT } from '../../core/time';
import { fmtCountdown, getFerryStatuses } from '../../core/studio';
import {
  activeChain,
  calendar,
  editableDays,
  ferryExpanded,
  lang,
  sheet,
} from '../../application/state';
import { IconLantern, IconShip, IconWave } from '../Icons';

export function FerryDock({
  activeT,
  onNightfall,
}: {
  activeT: number;
  onNightfall: () => void;
}) {
  const L = lang.value;
  const cal = calendar.value;
  const activeStopIds = new Set(editableDays.value.flat());
  const stopDayMap = new Map<string, number>();
  for (const it of activeChain.value) {
    if (it.type === 'stop' || it.type === 'gate') {
      const d = dayOf(it.a);
      if (!stopDayMap.has(it.x.id)) stopDayMap.set(it.x.id, d);
    }
  }
  const ferries = getFerryStatuses(activeT, activeStopIds, stopDayMap);
  const activeFerries = ferries.filter((f) => f.inRoute);

  return (
    <div class={`ferry-dock ${ferryExpanded.value ? 'open' : ''}`} data-ferry-dock>
      {!ferryExpanded.value ? (
        <div class="fd-mini mono">
          <span class="fd-tag">
            <IconShip size={11} /> {txShort(L, ['船班', 'FERRY'])}
          </span>
          {activeFerries.length === 0 ? (
            <span class="fd-st fd-clear" data-ferry-clear>
              {txShort(L, ['当前无离岛船程 ✓', 'No offshore ferry ✓'])}
            </span>
          ) : (
            activeFerries.map((f) => (
              <span key={f.id} class={`fd-st ${f.passed ? 'bad' : ''}`} data-ferry-item={f.id}>
                {txShort(L, [f.shortZh, f.shortEn])} {f.cutStr} {f.passed ? '✕' : '✓'}
              </span>
            ))
          )}
          <button type="button" class="fd-night-btn" data-nightfall onClick={onNightfall}>
            <IconLantern size={11} /> {txShort(L, ['渔排点灯', 'Nightfall'])}
          </button>
          <button type="button" onClick={() => (ferryExpanded.value = true)}>
            {txShort(L, ['详情 ▾', 'More ▾'])}
          </button>
        </div>
      ) : (
        <div class="fd-panel">
          <div class="fd-head">
            <span class="mono">
              {tx(L, ['行程关联船班参照', 'Active Ferry & Boat Cutoffs'])} · {fmtT(activeT, cal.dayLabels)}
            </span>
            <button type="button" onClick={() => (ferryExpanded.value = false)} aria-label="close">
              ×
            </button>
          </div>
          <div class="fd-rows">
            {ferries.map((f) => (
              <div key={f.id} class={`fd-row ${f.passed ? 'gone' : ''} ${!f.inRoute ? 'inactive' : ''}`}>
                <span>
                  {isNonZhLang(L) ? f.nameEn : f.nameZh}
                  {!f.inRoute && <em class="fd-skip-tag">{tx(L, ['未在行程', 'Not in plan'])}</em>}
                </span>
                <b class="mono">{f.cutStr}</b>
                <small class="mono">{f.inRoute ? fmtCountdown(f.leftMin, L) : tx(L, ['已跳过', 'Skipped'])}</small>
              </div>
            ))}
          </div>
          <div class="fd-acts">
            <button type="button" class="fd-night-act" data-nightfall onClick={onNightfall}>
              <IconLantern size={12} /> {tx(L, ['18:08 渔排点灯剧场', '18:08 Raft Lights'])}
            </button>
          </div>
          <div class="fd-foot">
            <button type="button" onClick={() => (sheet.value = 'tide')}>
              <IconWave size={13} /> {tx(L, ['打开12月潮汐与赶海水尺', 'Open Dec Tide Calendar'])}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
