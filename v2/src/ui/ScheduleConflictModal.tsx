import { tx } from '../i18n/dict';
import { lang, resolveScheduleConflict, scheduleConflict } from '../application/state';

export function ScheduleConflictModal({ inDialog = false }: { inDialog?: boolean }) {
  const conf = scheduleConflict.value;
  if (!conf) return null;
  const L = lang.value;
  return (
    <div
      class={`conflict-overlay ${inDialog ? 'in-dialog' : ''}`}
      role="dialog"
      aria-modal="true"
      data-schedule-conflict
      onClick={(e) => {
        if (e.target === e.currentTarget) e.stopPropagation();
      }}
    >
      <div class="conflict-card">
        <div class="cf-head">
          <strong>{tx(L, ['行程时间冲突 · 已保留你的自定义编辑', 'Schedule Conflict · Custom Edits Protected'])}</strong>
          <button type="button" class="cf-x" onClick={() => resolveScheduleConflict('cancel')} aria-label="close">
            ×
          </button>
        </div>
        <p class="cf-reason">{conf.reason}</p>
        {conf.stagedRemovedNames.length > 0 && (
          <p class="cf-note" data-conflict-staged>
            {tx(L, [
              `已暂存移除：${conf.stagedRemovedNames.join('、')}（全部冲突解决后统一应用，点击取消将保留原行程）`,
              `Staged removals: ${conf.stagedRemovedNames.join(', ')} (applied together once resolved; Cancel keeps original route)`,
            ])}
          </p>
        )}
        <p class="cf-note">
          {tx(L, [
            `冲突景点：D${conf.conflictDay + 1}「${conf.conflictStopNameZh}」。为避免覆盖你之前的删改，请选择处理方式：`,
            `Conflicting stop: D${conf.conflictDay + 1} "${conf.conflictStopNameEn}". To protect your previous edits, choose how to proceed:`,
          ])}
        </p>
        <div class="cf-actions">
          {conf.autoAdjustedDays && (() => {
            const allOmitted = [...conf.stagedRemovedNames, ...conf.autoOmittedNames];
            return (
              <button
                type="button"
                class="btn-primary"
                data-conflict-auto
                onClick={() => resolveScheduleConflict('auto')}
              >
                {tx(L, [
                  `自动调整（保留删改${allOmitted.length ? `，移除：${allOmitted.join('、')}` : ''}）`,
                  `Auto-adjust (keep edits${allOmitted.length ? `, omit: ${allOmitted.join(', ')}` : ''})`,
                ])}
              </button>
            );
          })()}
          {conf.conflictStopId && (
            <button
              type="button"
              class="btn-secondary"
              data-conflict-remove
              onClick={() => resolveScheduleConflict('remove')}
            >
              {tx(L, [`仅移除冲突景点「${conf.conflictStopNameZh}」`, `Remove "${conf.conflictStopNameEn}" only`])}
            </button>
          )}
          <button
            type="button"
            class="btn-ghost"
            data-conflict-cancel
            onClick={() => resolveScheduleConflict('cancel')}
          >
            {tx(L, ['取消此次修改', 'Cancel Change'])}
          </button>
        </div>
      </div>
    </div>
  );
}
