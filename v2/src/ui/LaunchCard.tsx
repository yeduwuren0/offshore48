import { COPY, range, tx } from '../i18n/dict';
import { TRANSPORT_MODES } from '../core/budget';
import {
  budget,
  calendar,
  editableDays,
  lang,
  launched,
  preset,
  selectPresetAction,
  settings,
  updateSettings,
} from '../application/state';
import type { TransportMode } from '../core/types';

export function LaunchCard({ onSail }: { onSail: () => void }) {
  if (launched.value) return null;
  const L = lang.value;
  const s = settings.value;
  const cal = calendar.value;
  const b = budget.value;
  const p = preset.value;
  const count = editableDays.value.flat().length;

  return (
    <div id="launch" class="launch-backdrop">
      <div class="launch-card">
        <div class="launch-head">
          <span class="mono">LA·48H · BOARDING PASS · v2 WebGL</span>
          <span class="mono">
            {cal.dates[0]} – {cal.dates[2]}
          </span>
        </div>
        <h1>
          {COPY.brandZh} <span>{COPY.brandEn}</span>
        </h1>
        <p class="launch-sub">
          {tx(L, [
            '从黎安校园出发，带国际室友玩转陵水 48 小时：实时按天编排路线、预算、接驳与离线船票。',
            '48 hours in Lingshui from Li’an Campus: edit stops by day, check fares, ferries, and offline passes.',
          ])}
        </p>

        <div class="preset-row">
          {([
            ['classic', COPY.routeClassic],
            ['lighthouse', COPY.routeLight],
            ['windy', COPY.routeWindy],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              class={`pill-btn ${p === key ? 'on' : ''}`}
              onClick={() => selectPresetAction(key, true)}
            >
              {tx(L, label)}
            </button>
          ))}
        </div>

        <div class="launch-summary mono">
          <span>
            {count} {tx(L, COPY.stopsUnit)}
          </span>
          <span>
            {tx(L, COPY.perPerson)} {range(b.lean.total, b.comfort.total)}
          </span>
          <span>
            {s.party} {tx(L, ['人', 'p'])} · {L === 'en' ? TRANSPORT_MODES[s.transport].shortEn : TRANSPORT_MODES[s.transport].shortZh}
          </span>
        </div>

        <details class="plan-options">
          <summary>
            {tx(L, ['调整出发日期、人数与交通方式', 'Adjust departure, party size & transport'])} ({s.depDate} {s.depTime} · {s.party}p)
          </summary>
          <div class="opt-grid">
            <label>
              <span>{tx(L, ['出发日期', 'Date'])}</span>
              <input
                type="date"
                value={s.depDate}
                onChange={(e) => updateSettings({ depDate: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <label>
              <span>{tx(L, ['出发时刻', 'Time'])}</span>
              <input
                type="time"
                value={s.depTime}
                onChange={(e) => updateSettings({ depTime: (e.currentTarget as HTMLInputElement).value })}
              />
            </label>
            <div class="opt-chips">
              {[1, 2, 3, 4].map((pax) => (
                <button
                  key={pax}
                  type="button"
                  data-bp-pax={pax}
                  class={s.party === pax ? 'on' : ''}
                  onClick={() => updateSettings({ party: pax })}
                >
                  {pax} {tx(L, ['人', 'p'])}
                </button>
              ))}
            </div>
            <div class="opt-chips">
              {(['taxi', 'car', 'bus', 'ebike'] as TransportMode[]).map((tr) => (
                <button
                  key={tr}
                  type="button"
                  class={s.transport === tr ? 'on' : ''}
                  onClick={() => updateSettings({ transport: tr })}
                >
                  {L === 'en' ? TRANSPORT_MODES[tr].shortEn : TRANSPORT_MODES[tr].shortZh}
                </button>
              ))}
            </div>
          </div>
        </details>

        <div class="launch-actions">
          <button id="sail" type="button" class="btn-primary" onClick={onSail}>
            ▶ {tx(L, COPY.sailBtn)}
          </button>
          <button id="browse" type="button" class="btn-secondary" onClick={() => (launched.value = true)}>
            {tx(L, COPY.browseBtn)}
          </button>
        </div>
      </div>
    </div>
  );
}
