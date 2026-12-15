import { money, tx, txBi, txShort } from '../i18n/dict';
import { isNonZhLang } from '../i18n/multilingual';
import { dayOf, fmtT, hm } from '../core/time';
import { DIURNAL_PRESETS, getDiurnalState } from '../core/diurnal';
import { itemAt, legDistanceKm, legProgress } from '../core/planner';
import {
  PLANNER,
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
import {
  IconChevronLeft,
  IconChevronRight,
  IconLantern,
  IconMoon,
  IconPause,
  IconPlay,
  IconSun,
  IconSunset,
} from './Icons';

export function CruiseControls({ onNextCruise }: { onNextCruise: () => void }) {
  const L = lang.value;
  return (
    <>
      <button
        type="button"
        onClick={() => (cruiseFollow.value = !cruiseFollow.value)}
        class={cruiseFollow.value ? 'on' : ''}
      >
        {cruiseFollow.value ? txShort(L, ['跟随', 'Follow']) : txShort(L, ['自由', 'Free'])}
      </button>
      <button
        type="button"
        onClick={() => (cruiseSpeed.value = cruiseSpeed.value === 1 ? 2 : cruiseSpeed.value === 2 ? 0.5 : 1)}
      >
        {cruiseSpeed.value}×
      </button>
      <button type="button" onClick={onNextCruise} aria-label={tx(L, ['下一站', 'Next'])}>
        <IconChevronRight size={14} />
      </button>
    </>
  );
}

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
  const curDay = dayOf(t);
  const sun = cal.sunDays[curDay] || cal.sunDays[0];
  const diurnal = getDiurnalState(t, sun.sunrise, sun.sunset);

  const legDestLabel = (toId: string): string => {
    const pt = PLANNER.points.get(toId);
    if (!pt) return toId;
    if ('card_title_zh' in pt) return txBi(L, [pt.card_title_zh, pt.card_title_en]);
    return txBi(L, [pt.name_zh, pt.name_en]);
  };

  const nowLabel =
    cur.type === 'leg'
      ? `${txBi(L, [cur.x.mode_zh, cur.x.mode_en])} → ${legDestLabel(cur.x.to)}`
      : cur.type === 'night'
        ? txBi(L, [cur.x.name_zh, cur.x.name_en])
        : txBi(L, [cur.x.card_title_zh, cur.x.card_title_en]);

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

  // Compute sunrise / sunset markers across the 48h range [cal.start, cal.end]
  const totalSpan = Math.max(1, cal.end - cal.start);
  const sunTicks: { pct: number; kind: 'rise' | 'set'; label: string }[] = [];
  for (let d = 0; d < 3; d++) {
    const riseT = d * 1440 + hm(cal.sunDays[d].sunrise);
    const setT = d * 1440 + hm(cal.sunDays[d].sunset);
    if (riseT >= cal.start && riseT <= cal.end) {
      sunTicks.push({ pct: ((riseT - cal.start) / totalSpan) * 100, kind: 'rise', label: cal.sunDays[d].sunrise });
    }
    if (setT >= cal.start && setT <= cal.end) {
      sunTicks.push({ pct: ((setT - cal.start) / totalSpan) * 100, kind: 'set', label: cal.sunDays[d].sunset });
    }
  }

  const jumpToDiurnalPreset = (todMin: number) => {
    // Pick Day 2 (full 24h) for dawn/noon/sunset/rafts/night, or Day 2 02:00 for starlight
    let target = 1440 + todMin;
    if (target < cal.start) target += 1440;
    if (target > cal.end) target -= 1440;
    setTimeClamped(target, false);
  };

  const PhaseIcon =
    diurnal.phase === 'dawn' || diurnal.phase === 'golden'
      ? IconSunset
      : diurnal.phase === 'dusk'
        ? IconLantern
        : diurnal.phase === 'night' || diurnal.phase === 'midnight'
          ? IconMoon
          : IconSun;

  return (
    <>
      {playing && (
        <div id="cruiseHud" class="cruise-hud">
          <div class="ch-row mono">
            <span>{fmtT(t, cal.dayLabels)}</span>
            <span>{km.toFixed(1)} km</span>
            <span>≈¥{money(spend)}</span>
            <CruiseControls onNextCruise={onNextCruise} />
          </div>
          <div class="ch-title">{nowLabel}</div>
        </div>
      )}

      <footer class="timeline">
        <div class="tl-left">
          <div class="tl-clock-group">
            <span id="clock" class="clock mono">
              {fmtT(t, cal.dayLabels)}
            </span>
            <span class="tl-phase" data-diurnal-phase={diurnal.phase} style={{ '--ph-color': diurnal.badgeColor } as Record<string, string>}>
              <PhaseIcon size={12} />
              {txBi(L, [diurnal.labelZh, diurnal.labelEn])}
            </span>
          </div>
          <div class="tl-btns">
            <button type="button" id="play" class={`tl-btn ${playing ? 'on' : ''}`} onClick={onToggleCruise} aria-label={playing ? 'Pause' : 'Play'}>
              {playing ? <IconPause size={13} /> : <IconPlay size={13} />}
            </button>
            <button type="button" class="tl-btn" onClick={() => stepStop(-1)} aria-label="Previous stop">
              <IconChevronLeft size={14} />
            </button>
            <button type="button" class="tl-btn" onClick={() => stepStop(1)} aria-label="Next stop">
              <IconChevronRight size={14} />
            </button>
          </div>
        </div>

        <div class="tl-slider-wrap">
          <div class="tl-ruler-track">
            <div class="tl-sky-strip" aria-hidden="true" />
            {sunTicks.map((tk, i) => (
              <span
                key={i}
                class={`tl-sun-tick ${tk.kind}`}
                style={{ left: `${tk.pct.toFixed(2)}%` }}
                title={`${tk.kind === 'rise' ? 'Sunrise' : 'Sunset'} ${tk.label}`}
              />
            ))}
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
          </div>
          <div class="tl-days mono">
            <span>
              D1 {cal.dayLabels[0]} {cal.dates[0]}
            </span>
            <span class="tl-diurnal-quick">
              {DIURNAL_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  data-diurnal-jump={p.id}
                  onClick={() => jumpToDiurnalPreset(p.tod)}
                  title={`${p.time} ${isNonZhLang(L) ? p.en : p.zh}`}
                >
                  {p.time}
                </button>
              ))}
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
