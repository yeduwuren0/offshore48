import { useRef, useState } from 'preact/hooks';
import { hhmm } from '../core/time';
import type { CoastChart, JournalStop } from '../core/coastTrace';
import { useHorizontalSwipe } from './useHorizontalSwipe';
import { CoastMap } from './CoastMap';
import { IconChevronLeft, IconChevronRight, IconPin } from './Icons';

type Props = {
  chart: CoastChart;
  dates: readonly string[];
  onVisit: (id: string) => void;
};

export function JournalRoute({ chart, dates, onVisit }: Props) {
  const { en, days, labels } = chart;
  const [day, setDay] = useState(-1);
  const [picked, setPicked] = useState<JournalStop | null>(null);
  const [hovered, setHovered] = useState<JournalStop | null>(null);
  const section = useRef<HTMLElement>(null);
  const map = useRef<HTMLDivElement>(null);
  const visible = day < 0 ? chart.stops : days[day].stops;
  const active = hovered ?? picked;
  const switchDay = (d: number) => {
    setDay(d);
    setPicked(null);
    setHovered(null);
    // Keep the day controls within reach after collapsing a long itinerary.
    const container = section.current?.closest('.journal-finale');
    if (container && section.current && section.current.getBoundingClientRect().top < container.getBoundingClientRect().top + 40)
      section.current.scrollIntoView({ block: 'start' });
  };
  const select = (s: JournalStop | null, fromMap = false) => {
    setPicked(s);
    setHovered(null);
    const box = map.current?.getBoundingClientRect();
    const frame = section.current?.closest('.journal-finale')?.getBoundingClientRect();
    if (s && box && frame && (box.bottom < frame.top + 115 || box.top > frame.bottom))
      map.current?.scrollIntoView({ block: 'center' });
    else if (s && fromMap && box && frame && box.height < frame.height - 172) {
      const row = section.current?.querySelector<HTMLButtonElement>(`[data-journal-stop="${CSS.escape(s.x.id)}"]`);
      const bounds = row?.getBoundingClientRect();
      if (bounds && (bounds.bottom > frame.bottom || bounds.top < (bounds.left < box.right ? box.bottom : frame.top + 118)))
        row?.scrollIntoView({ block: 'nearest' });
    }
  };
  const step = (dir: number) => {
    if (!visible.length) return;
    const i = picked ? visible.indexOf(picked) : dir < 0 ? 0 : -1;
    select(visible[(i + dir + visible.length) % visible.length], true);
  };
  const selectPlace = (visits: JournalStop[]) => {
    const current = picked ? visits.indexOf(picked) : -1;
    select(visits.length === 1 && current === 0 ? null : visits[(current + 1) % visits.length], true);
  };
  const swipe = useHorizontalSwipe(delta => switchDay(Math.min(2, Math.max(-1, day + delta))));

  return (
    <section class="jf-route-box" ref={section}>
      <div class="jf-route-head">
        <h4>{en ? 'Along the Coast' : '沿海三日'}{!en && <em>Along the Coast</em>}</h4>
        <div class="jf-days" role="group" aria-label={en ? 'View by day' : '按天查看计划路线'}>
          {(en ? ['All', 'Day 1', 'Day 2', 'Day 3'] : ['全程', '第一天', '第二天', '第三天']).map((label, i) => (
            <button key={i} type="button" data-journal-day={i - 1} aria-pressed={day === i - 1}
              onClick={() => switchDay(i - 1)}
              onKeyDown={e => {
                if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
                e.preventDefault();
                const next = (i + (e.key === 'ArrowRight' ? 1 : 3)) % 4;
                section.current?.querySelector<HTMLButtonElement>(`[data-journal-day="${next - 1}"]`)?.focus();
                switchDay(next - 1);
              }}>{label}</button>
          ))}
        </div>
      </div>
      <div class="jf-itinerary">
        <div class="jf-chart" ref={map}>
          <div class="jf-atlas" onClick={e => {
            // The label and its actual dot both pick the place. For nearby
            // piers choose the nearest anchor rather than overlapping hit boxes.
            if (e.target !== e.currentTarget) return;
            const rect = e.currentTarget.getBoundingClientRect();
            let hit: JournalStop[] = [];
            let distance = 19;
            for (const l of labels) {
              const visits = l.members.filter(s => day < 0 || s.day === day);
              const diff = Math.hypot(e.clientX - rect.left - l.anchor.xPos * rect.width / 520,
                e.clientY - rect.top - l.anchor.yPos * rect.height / 520);
              if (visits.length && diff < distance) { hit = visits; distance = diff; }
            }
            if (hit.length) selectPlace(hit);
          }} {...swipe}>
            <CoastMap chart={chart} day={day} />
            {labels.map(l => {
              const visits = l.members.filter(s => day < 0 || s.day === day);
              if (!visits.length) return null;
              const current = picked ? visits.indexOf(picked) : -1;
              const next = visits[(current + 1) % visits.length];
              return <button key={l.anchor.x.id} type="button" data-journal-place={l.anchor.x.id} class="jf-place-hit"
                aria-label={l.title + ' · ' + next.name + ' ' + hhmm(next.a)}
                style={{ left: l.x / 5.2 + '%', top: l.y / 5.2 + '%', width: l.w / 5.2 + '%' }}
                onClick={() => selectPlace(visits)} />;
            })}
            {active && <span class="jf-marker" aria-hidden="true" data-chart-pin={active.x.id}
              style={{ left: active.xPos / 5.2 + '%', top: active.yPos / 5.2 + '%' }} />}
          </div>
          <div class="jf-reader">
            <button type="button" disabled={!visible.length} aria-label={en ? 'Previous stop' : '上一站'} data-journal-prev onClick={() => step(-1)}>
              <IconChevronLeft size={17} />
            </button>
            <div aria-live="polite" aria-atomic="true">
              {active ? <button type="button" data-journal-visit={active.x.id} onClick={() => onVisit(active.x.id)}>
                <span class="mono">{hhmm(active.a)}</span><b>{active.name}</b>
                <small>{en ? 'View' : '详情'}<IconChevronRight size={11} /></small>
              </button> : <span><IconPin size={14} /> {visible.length ? (en ? 'Select a stop to locate it' : '点选地名或站点，查看位置') : (en ? 'Free day' : '当天未安排景点')}</span>}
            </div>
            <button type="button" disabled={!visible.length} aria-label={en ? 'Next stop' : '下一站'} data-journal-next onClick={() => step(1)}>
              <IconChevronRight size={17} />
            </button>
          </div>
        </div>
        <div class={`jf-times ${day >= 0 ? 'jf-single' : ''}`}>
          {days.filter(d => day < 0 || d.day === day).map(d => (
            <div key={d.day} class="jf-day-group" data-day-group={d.day}>
              <h5><em>Day 0{d.day + 1}</em><b>{d.title}</b><small class="mono">{dates[d.day]}</small></h5>
              <ol>
                {d.stops.map(s => (
                  <li key={s.x.id}>
                    <button type="button" data-journal-stop={s.x.id} aria-pressed={s === picked}
                      class={active === s ? 'is-current' : ''}
                      onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(s); }}
                      onPointerLeave={() => setHovered(null)}
                      onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setHovered(s); }}
                      onBlur={() => setHovered(null)}
                      onClick={() => select(picked === s ? null : s)}>
                      <time class="mono">{hhmm(s.a)}</time>
                      <span>{s.name}
                        {day >= 0 && <small>{en ? 'Until ' : '预计停留至 '}{hhmm(s.b)}
                          {s.b > s.a && ` · ${Math.round(s.b - s.a)} ${en ? 'min' : '分钟'}`}</small>}
                      </span>
                      <IconPin size={14} />
                    </button>
                  </li>
                ))}
              </ol>
              {!d.stops.length && <p>{en ? 'No scheduled visits' : '当天未安排景点'}</p>}
            </div>
          ))}
          {day >= 0 && visible.length > 0 && (
            <div class="jf-day-note">
              <b>{en ? 'On the way' : '当天路程'}</b>
              <span class="mono">{days[day].km.toFixed(1)} km · {Math.round(days[day].travel)} {en ? 'min' : '分钟'}</span>
              {days[day].modes.has('ferry') && <p>{en ? 'Confirm the return boat before setting out.' : '上船前，先问清返程船的时间和接人地点。'}</p>}
              {days[day].modes.has('cable') && <p>{en ? 'Check the cable car schedule before departure.' : '出发前，记得确认当天缆车的运行时间。'}</p>}
            </div>
          )}
        </div>
      </div>
      <div class="jf-map-note">
        <span class="jf-legend">{en ? 'By land' : '公路与步行'}</span>
        {days.some(d => (day < 0 || day === d.day) && d.wet) && <span class="jf-legend wet">{en ? 'Ferry / cable' : '渡轮与缆车'}</span>}
        <span>{en ? 'Planned times · No GPS tracking' : '时间为预计到站时间，未记录定位'}</span>
      </div>
    </section>
  );
}
