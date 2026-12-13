import { money, tx } from '../i18n/dict';
import { fmtT } from '../core/time';
import { itemAt, legDistanceKm, legProgress } from '../core/planner';
import {
  activeChain,
  calendar,
  cruiseFollow,
  cruiseHudTime,
  cruiseOn,
  cruiseSpeed,
  currentTime,
  lang,
  setTimeClamped,
  stepStop,
  tier,
} from '../application/state';

export function Timeline({
  onToggleCruise,
  onNextCruise,
}: {
  onToggleCruise: () => void;
  onNextCruise: () => void;
}) {
  const L = lang.value;
  const cal = calendar.value;
  const playing = cruiseOn.value;
  const t = playing ? cruiseHudTime.value : currentTime.value;
  const ch = activeChain.value;
  const cur = itemAt(ch, t);

  const nowLabel =
    cur.type === 'leg'
      ? `${L === 'en' ? cur.x.mode_en : cur.x.mode_zh} → ${cur.x.to}`
      : cur.type === 'night'
        ? L === 'en'
          ? cur.x.name_en
          : cur.x.name_zh
        : L === 'en'
          ? cur.x.card_title_en
          : cur.x.card_title_zh;

  // Cumulative km & spend for Cruise HUD
  let km = 0;
  let spend = 0;
  const comf = tier.value === 'comfort';
  for (const it of ch) {
    if (it.type === 'leg') {
      km += legDistanceKm(it.x) * legProgress(it.x, t);
      if (t >= it.x.depart) spend += comf ? it.x.cost.max : it.x.cost.min;
    } else if (it.type === 'night' && t >= it.x.start) {
      spend += comf ? it.x.cost.max : it.x.cost.min;
    } else if (it.type === 'stop' && it.x.kind === 'stop' && t >= it.x.arrive) {
      for (const c of it.x.costs || []) spend += comf ? c.max : c.optional || c.water ? 0 : c.min;
    }
  }

  return (
    <>
      {playing && (
        <div id="cruiseHud" class="cruise-hud">
          <div class="ch-row mono">
            <span>{fmtT(t, cal.dayLabels)}</span>
            <span>{km.toFixed(1)} km</span>
            <span>≈¥{money(spend)}</span>
            <button
              type="button"
              onClick={() => (cruiseFollow.value = !cruiseFollow.value)}
              class={cruiseFollow.value ? 'on' : ''}
            >
              {cruiseFollow.value ? tx(L, ['跟随', 'Follow']) : tx(L, ['自由', 'Free'])}
            </button>
            <button
              type="button"
              onClick={() => (cruiseSpeed.value = cruiseSpeed.value === 1 ? 2 : cruiseSpeed.value === 2 ? 0.5 : 1)}
            >
              {cruiseSpeed.value}×
            </button>
            <button type="button" onClick={onNextCruise} aria-label="Next">
              ⏭
            </button>
          </div>
          <div class="ch-title">{nowLabel}</div>
        </div>
      )}

      <footer class="timeline">
        <div class="tl-left">
          <span id="clock" class="clock mono">
            {fmtT(t, cal.dayLabels)}
          </span>
          <div class="tl-btns">
            <button type="button" id="play" class={`tl-btn ${playing ? 'on' : ''}`} onClick={onToggleCruise}>
              {playing ? '❚❚' : '▶'}
            </button>
            <button type="button" class="tl-btn" onClick={() => stepStop(-1)} aria-label="Previous stop">
              ‹
            </button>
            <button type="button" class="tl-btn" onClick={() => stepStop(1)} aria-label="Next stop">
              ›
            </button>
          </div>
        </div>

        <div class="tl-slider-wrap">
          <input
            type="range"
            class="tl-range"
            aria-label="48 hour timeline"
            min={cal.start}
            max={cal.end}
            step={5}
            value={Math.round(t)}
            onInput={(e) => {
              const v = Number((e.currentTarget as HTMLInputElement).value);
              setTimeClamped(v, false);
            }}
          />
          <div class="tl-days mono">
            <span>
              D1 {cal.dayLabels[0]} {cal.dates[0]}
            </span>
            <span>
              D2 {cal.dayLabels[1]} {cal.dates[1]}
            </span>
            <span>
              D3 {cal.dayLabels[2]} {cal.dates[2]}
            </span>
          </div>
        </div>

        <div class="tl-now">{nowLabel}</div>
      </footer>
    </>
  );
}
