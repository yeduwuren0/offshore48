import { useMemo } from 'preact/hooks';
import { tx, txShort } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { dayOf, hhmm } from '../../core/time';
import { fmtCountdown, getTripFerries, type TripFerry } from '../../core/studio';
import { activeChain, calendar, ferryExpanded, lang, sheet } from '../../application/state';
import { IconLantern, IconShip, IconWave } from '../Icons';

const labels = {
  monkey: { reference: ['停止入园', 'Last entry'], plan: ['计划游览', 'Planned visit'] },
  daidai: { reference: ['末班离岛船参考', 'Last ferry estimate'], plan: ['计划离岛', 'Planned departure'] },
  fjz: { reference: ['离岛参考', 'Leave by'], plan: ['计划离岛', 'Planned departure'] },
  rafts: { reference: ['再次确认回程船', 'Reconfirm boat'], plan: ['计划返程', 'Planned return'] },
} as const;

function brief(f: TripFerry, en: boolean) {
  if (f.phase === 'finished') return en ? 'Past' : '已过时段';
  if (f.phase === 'visiting') return en ? 'Visit' : '游览时段';
  if (f.phase === 'review') return en ? 'Review' : '待核对';
  if (f.id === 'rafts') return (en ? 'Confirm ' : '确认 ') + f.cutStr;
  if (f.id === 'monkey') return (en ? 'Entry ' : '入园 ') + hhmm(f.start);
  return (en ? 'Leave ' : '离岛 ') + hhmm(f.end);
}

function status(f: TripFerry, en: boolean): string {
  switch (f.phase) {
    case 'previous':
    case 'future': return '';
    case 'finished': return en ? 'Past scheduled time' : '已过计划时段';
    case 'visiting': return en ? 'Scheduled visit' : '计划游览中';
    case 'review': return en ? 'Check timing' : '请核对安排';
    case 'due': return f.id === 'rafts' ? (en ? 'Reconfirm now' : '现在确认回程船') : (en ? 'Planned departure now' : '已到计划离岛时间');
    case 'elapsed': return en ? 'Check return boat' : '已过确认时点，请核实';
    case 'upcoming': {
      const left = fmtCountdown(f.actionIn, en ? 'en' : 'zh');
      if (f.id === 'rafts') return en ? `Reconfirm in ${left}` : `距再次确认 ${left}`;
      if (f.id === 'monkey') return en ? `Entry in ${left}` : `距计划入园 ${left}`;
      return en ? `Depart in ${left}` : `距计划离岛 ${left}`;
    }
  }
}

function FerryRow({ f, en }: { f: TripFerry; en: boolean }) {
  const text = labels[f.id];
  const schedule = f.id === 'monkey' ? `${hhmm(f.start)}–${hhmm(f.end)}` : hhmm(f.end);
  const hint = status(f, en);
  return (
    <div class="fd-row" data-ferry-row={f.id} data-phase={f.phase}>
      <div class="fd-row-top">
        <b>{en ? f.nameEn : f.nameZh}</b>
        {hint && <span class="fd-status">{hint}</span>}
      </div>
      <div class="fd-times">
        <span>{text.plan[en ? 1 : 0]} <strong class="mono">{schedule}</strong></span>
        <span>{text.reference[en ? 1 : 0]} <b class="mono">{f.cutStr}</b></span>
      </div>
    </div>
  );
}

export function FerryDock({ activeT, onNightfall }: { activeT: number; onNightfall: () => void }) {
  const L = lang.value;
  const en = isNonZhLang(L);
  const cal = calendar.value;
  const chain = activeChain.value;
  const minute = Math.round(activeT);
  const today = dayOf(minute);
  const ferries = useMemo(() => getTripFerries(minute, chain), [minute, chain]);
  const previous = ferries.filter(f => f.phase === 'previous');
  const current = ferries.filter(f => f.phase !== 'previous');
  const nearestDay = current.filter(f => f.scheduledDay === current[0].scheduledDay);
  const weekday = (d: number) => en ? cal.dayLabels[d] : '周' + '一二三四五六日'[cal.weekdays[d] - 1];
  const date = (d: number) => cal.dates[d].replace('·', '/') + ' ' + weekday(d);
  const empty = ferries.length ? (en ? 'No more reminders' : '本次行程无后续提醒')
    : (en ? 'No relevant stops' : '行程内无相关站点');
  const groups = (items: TripFerry[]) => cal.dates.map((_, day) => {
    const rows = items.filter(f => f.scheduledDay === day);
    if (!rows.length) return null;
    return (
      <div key={day} class="fd-group" data-ferry-day={day}>
        <div class="fd-date">{date(day)}<span>{en ? `Day ${day + 1}` : `第 ${day + 1} 天`}</span></div>
        {rows.map(f => <FerryRow key={f.id} f={f} en={en} />)}
      </div>
    );
  });

  return (
    <div class={`ferry-dock ${ferryExpanded.value ? 'open' : ''}`} data-ferry-dock>
      {!ferryExpanded.value ? (
        <div class="fd-mini mono">
          <span class="fd-tag"><IconShip size={11} /> {txShort(L, ['入园与船班', 'Trips'])}</span>
          {!current.length && <span class="fd-st fd-clear" data-ferry-clear>{empty}</span>}
          {nearestDay.map((f, i) => (
            <span key={f.id} data-ferry-item={f.id} data-phase={f.phase} class="fd-st">
              {i === 0 && <b>{weekday(f.scheduledDay)} </b>}
              {en ? f.shortEn : f.shortZh} {brief(f, en)}
            </span>
          ))}
          <button type="button" class="fd-night-btn" data-nightfall onClick={onNightfall}>
            <IconLantern size={11} /> {txShort(L, ['渔排点灯', 'Nightfall'])}
          </button>
          <button type="button" data-ferry-expand onClick={() => (ferryExpanded.value = true)}>
            {txShort(L, ['详情 ▾', 'More ▾'])}
          </button>
        </div>
      ) : (
        <div class="fd-panel">
          <div class="fd-head">
            <div>
              <strong><IconShip size={15} /> {txShort(L, ['入园与船班参考', 'Entry & ferry reminders'])}</strong>
              <div data-ferry-clock>{en ? 'Trip time' : '行程时间'} · {date(today)} <b class="mono">{hhmm(minute)}</b></div>
            </div>
            <button type="button" onClick={() => (ferryExpanded.value = false)} aria-label={en ? 'Close' : '关闭'}>×</button>
          </div>
          {current.length ? groups(current) : <div class="fd-empty">{empty}</div>}
          {previous.length > 0 && (
            <details key={today} class="fd-history">
              <summary>{en ? `Previous days (${previous.length})` : `此前行程（${previous.length} 项）`}</summary>
              {groups(previous)}
            </details>
          )}
          <p class="fd-note">{en ? 'Planned times only. Check with the venue or boat operator.' : '按行程时间推算，实际入园与船班请向景区或船家确认。'}</p>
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
