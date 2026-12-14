import { useEffect, useRef, useState } from 'preact/hooks';
import {
  activeChain, activePlan, budget, calendar, editableDays, lang, preset,
  selectPresetAction, settings, soundOn, syncUrlHash, toastMsg, updateSettings,
} from '../application/state';
import { TRANSPORT_MODES } from '../core/budget';
import { dayOf, hhmm, isValidDepDateTime } from '../core/time';
import { COPY, range, tx, txShort } from '../i18n/dict';
import { isNonZhLang } from '../i18n/multilingual';
import { playSoftTick, toggleOceanSound } from '../platform/sound';
import { CoastMark, Icon, Ship } from './boarding/Marks';
import { Harbour } from './boarding/Harbour';
import { Breaker, PortStamp, useDeparture, type Departure } from './boarding/Departure';
import './boarding/boarding.css';
import './boarding/motion.css';

const routes = [
  ['classic', COPY.routeClassic, ['分界洲岛 · 疍家渔排 · 跨海索道', 'Fenjiezhou · Tanka rafts · Cable car']],
  ['lighthouse', COPY.routeLight, ['香水湾 · 清水湾灯塔 · 英州夜市', 'Bays · Lighthouse · Night market']],
  ['windy', COPY.routeWindy, ['陵水酸粉 · 老温鹅肉 · 新村夜市', 'Suanfen · Goose · Xincun market']],
] as const;

// The link and the on-page control override the OS only for this visit.
function useCoverMotion() {
  const [preference] = useState(() => matchMedia('(prefers-reduced-motion: reduce)'));
  const [reduced, setReduced] = useState(preference.matches);
  const [choice, setChoice] = useState<boolean | null>(() => {
    const query = new URLSearchParams(location.search);
    if (query.get('motion') === '0') return false;
    if (query.get('motion') === '1' || query.get('demo') === '1' || location.protocol === 'file:') return true;
    return null;
  });
  useEffect(() => {
    if (choice !== null) return;
    const sync = () => setReduced(preference.matches);
    preference.addEventListener('change', sync);
    return () => preference.removeEventListener('change', sync);
  }, [preference, choice]);
  const motion = choice ?? !reduced;
  return { motion, toggleMotion: () => setChoice(!motion) };
}

function Headline({ motion, toggleMotion }: { motion: boolean; toggleMotion: () => void }) {
  const L = lang.value;
  const en = isNonZhLang(L);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!moreOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreOpen(false);
    };
    document.addEventListener('pointerdown', onDocDown);
    return () => document.removeEventListener('pointerdown', onDocDown);
  }, [moreOpen]);

  const pickLang = (code: 'zh' | 'bi' | 'en' | 'ja' | 'ko' | 'fr') => {
    lang.value = code;
    setMoreOpen(false);
    syncUrlHash();
  };

  return (
    <>
      <div class="coast-nav">
        <div class="coast-logo">
          <CoastMark />
          <div>{txShort(L, ['海南 · 陵水', 'HAINAN · LINGSHUI'])}<small>LINGSHUI, HAINAN</small></div>
        </div>
        <div class="coast-lang" role="group" aria-label="语言 / Language" ref={moreRef}>
          <Icon name="globe" />
          {([['zh', '中'], ['bi', '双语'], ['en', 'EN']] as const).map(([code, label]) => (
            <button key={code} type="button" aria-pressed={L === code} onClick={() => pickLang(code)}>{label}</button>
          ))}
          <button
            type="button"
            class="coast-lang-more"
            data-cover-lang-more
            aria-pressed={L === 'ja' || L === 'ko' || L === 'fr'}
            aria-expanded={moreOpen}
            aria-haspopup="menu"
            onClick={() => setMoreOpen((v) => !v)}
          >
            {L === 'ja' ? '日本語' : L === 'ko' ? '한국어' : L === 'fr' ? 'FR' : '日/한/FR'} ▾
          </button>
          {moreOpen && (
            <div class="coast-lang-menu" role="menu">
              {([
                ['ja', '日本語'],
                ['ko', '한국어'],
                ['fr', 'Français'],
              ] as const).map(([code, label]) => (
                <button
                  key={code}
                  type="button"
                  role="menuitem"
                  aria-pressed={L === code}
                  onClick={() => pickLang(code)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
      <div class="coast-heading">
        <div class="coast-english" lang={en ? L : 'en'}>{txShort(L, [COPY.brandEn, COPY.brandEn])}</div>
        <h1 lang="zh-CN" aria-label={COPY.brandZh}>
          离岸<span>48<svg viewBox="0 0 210 24" aria-hidden="true">
            <path d="M3 18Q77 -7 205 8L168 9 196 13Q112 8 7 23L27 18Z" fill="currentColor" />
          </svg></span>小时
        </h1>
        <p class="coast-tagline">
          {L === 'ja'
            ? '黎安キャンパス発・48時間の陵水海辺の旅へ'
            : L === 'ko'
              ? '리안 캠퍼스에서 출발 · 48시간 링수이 해안 여행'
              : L === 'fr'
                ? 'Départ du campus Li’an · 48 heures sur la côte de Lingshui'
                : L === 'en'
                  ? "Setting sail from Li’an Campus · 48 hours along Lingshui’s coast"
                  : L === 'bi'
                    ? '自黎安校园启程 · 48h along Lingshui’s coast'
                    : '自黎安校园启程 · 携室友赴一场陵水山海之约'}
        </p>
      </div>
      <div class="coast-controls">
        <button class="coast-audio" type="button" aria-pressed={soundOn.value}
          onClick={() => { soundOn.value = toggleOceanSound(); }}>
          <Icon name={soundOn.value ? 'sound' : 'muted'} />
          {txShort(L, ['潮声', 'Surf'])}
          <span aria-hidden="true">{[4, 9, 14, 8, 16, 10, 6, 11, 5].map((height, i) => (
            <i key={i} style={{ height: height + 'px', animationDelay: i * -0.37 + 's' }} />
          ))}</span>
        </button>
        <button type="button" class="coast-motion" onClick={toggleMotion}
          aria-pressed={motion} aria-label={tx(L, ['封面和转场动效', 'Cover and transition effects'])}>
          <Icon name={motion ? 'pause' : 'play'} />
          {motion ? txShort(L, ['关闭动效', 'Disable motion']) : txShort(L, ['播放动效', 'Play motion'])}
        </button>
      </div>
    </>
  );
}

function Preferences({ open, toggle }: { open: boolean; toggle: () => void }) {
  const s = settings.value;
  const L = lang.value;
  const en = isNonZhLang(L);
  const transport = TRANSPORT_MODES[s.transport];
  const date = new Intl.DateTimeFormat(en ? 'en-GB' : 'zh-CN', {
    month: 'short', day: 'numeric', weekday: 'short', timeZone: 'UTC',
  }).format(new Date(s.depDate));

  return (
    <div class="coast-prefs">
      <button type="button" class="coast-setup" aria-expanded={open} onClick={toggle}>
        <Icon name="calendar" />
        <span>{date} {s.depTime}</span>
        <span>{s.party}{en ? (s.party === 1 ? ' guest' : ' guests') : ' 人'}</span>
        <span>{en ? transport.shortEn : transport.shortZh}</span>
        <strong>
          <Icon name={open ? 'tick' : 'tune'} />
          <b>{open ? txShort(L, ['完成', 'Done']) : txShort(L, ['调整', 'Edit'])}</b>
        </strong>
      </button>
      {open && <div class="coast-fields">
        <label>
          {tx(L, ['出发日期', 'Departure date'])}
          <input type="date" value={s.depDate} min="2020-01-01" max="2035-12-31"
            onChange={({ currentTarget: el }) => {
              if (isValidDepDateTime(el.value, s.depTime)) updateSettings({ depDate: el.value });
              else el.value = s.depDate;
            }} />
        </label>
        <label>
          {tx(L, ['出发时间', 'Time'])}
          <input type="time" value={s.depTime}
            onChange={({ currentTarget: el }) => {
              if (isValidDepDateTime(s.depDate, el.value)) updateSettings({ depTime: el.value });
              else el.value = s.depTime;
            }} />
        </label>
        <div role="group" aria-label={tx(L, ['同行人数', 'Group size'])}>
          {[1, 2, 3, 4].map(party => (
            <button type="button" key={party} data-bp-pax={party} aria-pressed={s.party === party}
              onClick={() => updateSettings({ party })}>
              {party}{en ? (party === 1 ? ' guest' : ' guests') : ' 人'}
            </button>
          ))}
        </div>
        <div role="group" aria-label={tx(L, ['交通方式', 'Transport'])}>
          {(['taxi', 'car', 'bus', 'ebike'] as const).map(transport => (
            <button type="button" key={transport} aria-pressed={s.transport === transport}
              onClick={() => updateSettings({ transport })}>
              {en ? TRANSPORT_MODES[transport].shortEn : TRANSPORT_MODES[transport].shortZh}
            </button>
          ))}
        </div>
      </div>}
    </div>
  );
}

function Ticket({ depart }: { depart: (mode: Departure) => void }) {
  const [editing, setEditing] = useState(false);
  const L = lang.value;
  const en = isNonZhLang(L);
  const cal = calendar.value;
  const b = budget.value;
  const end = activeChain.value.at(-1)!.a;
  const day = dayOf(end);
  const weekday = en ? cal.dayLabels[day] : '周' + '一二三四五六日'[cal.weekdays[day] - 1];
  const omitted = activePlan.value.omitted ?? [];
  return (
    <section class="coast-ticket" aria-label={tx(L, ['登船票', 'Boarding pass'])}>
      <header>
        <Ship />
        {!en && <b>登船票</b>}
        <span>Boarding Pass</span>
        <div class="coast-barcode mono">{txShort(L, ['黎安校园出发', "FROM LI'AN"])}</div>
      </header>
      <div class="coast-body">
        <div class="coast-intro">
          <h2>{editing ? txShort(L, ['出发设置', 'Trip settings']) : txShort(L, ['选择你的路线', 'Choose your route'])}</h2>
          <span class="mono">{cal.dates[0]} — {cal.dates[2]}</span>
        </div>
        {!editing && <div class="coast-routes" role="group" aria-label={tx(L, ['路线', 'Routes'])}>
          {routes.map(([key, label, description]) => (
            <button type="button" key={key} data-route={key} aria-pressed={preset.value === key}
              onClick={() => {
                if (preset.value === key) return;
                selectPresetAction(key, true);
                if (preset.value === key) {
                  toastMsg.value = null;
                  playSoftTick();
                }
              }}>
              <span class="coast-art" />
              <span class="coast-caption">
                <strong>{txShort(L, label)}</strong>
                {L === 'bi' && <em lang="en">{label[1]}</em>}
                <small>{txShort(L, description)}</small>
              </span>
              <span class="coast-check"><Icon name="tick" /></span>
            </button>
          ))}
        </div>}
        <Preferences open={editing} toggle={() => setEditing(!editing)} />
        {preset.value === 'custom' && <p>{tx(L, COPY.routeCustom)}</p>}
        {!!omitted.length && <p role="status">{tx(L, ['时间有限，已略过 ', 'Skipped for time · '])}{omitted.join(en ? ', ' : '、')}</p>}
        {toastMsg.value && <p role="alert">{toastMsg.value}</p>}
      </div>
      <div class="coast-rip" aria-hidden="true" />
      <div class="coast-stub">
        <dl aria-live="polite" aria-atomic="true">
          <div><dt>{txShort(L, ['全程站点', 'Stops'])}</dt><dd>{editableDays.value.flat().length}{!en && <small> 站</small>}</dd></div>
          <div><dt>{txShort(L, ['预计返校', 'Back on campus'])}</dt><dd><small>{weekday} </small>{hhmm(end)}</dd></div>
          <div><dt>{txShort(L, ['预计人均', 'Est. per person'])}</dt><dd>{range(b.lean.total, b.comfort.total)}</dd></div>
        </dl>
        <div class="coast-actions">
          <button type="button" id="sail" onClick={() => depart('sail')}>
            {txShort(L, [COPY.sailBtn[0], 'Play the trip'])}<Icon name="arrow" />
          </button>
          <button type="button" id="browse" onClick={() => depart('browse')}>
            <Icon name="map" />{txShort(L, COPY.browseBtn)}
          </button>
        </div>
      </div>
      <PortStamp />
    </section>
  );
}

export function LaunchCard({ onSail }: { onSail: () => void }) {
  const { motion, toggleMotion } = useCoverMotion();
  const { modal, visible, depart, departure } = useDeparture(onSail, motion);

  if (!visible) return null;
  return (
    <dialog id="launch" class="coast" ref={modal} data-motion={motion ? 'on' : 'off'}
      data-depart={departure} lang={isNonZhLang(lang.value) ? lang.value : 'zh-CN'}
      aria-label={tx(lang.value, [COPY.brandZh, COPY.brandEn])}
      onKeyDown={event => {
        event.stopPropagation();
        if (event.target === modal.current && !event.ctrlKey && !event.metaKey && !event.altKey &&
            !event.repeat && event.key.toLowerCase() === 'p') depart('sail');
      }}
      onCancel={event => { event.preventDefault(); depart('browse'); }}>
      <div class="coast-poster">
        <Harbour motion={motion} paused={departure !== null} />
        <Headline motion={motion} toggleMotion={toggleMotion} />
        <Ticket depart={depart} />
      </div>
      {departure === 'sail' && <Breaker />}
      {departure === 'browse' && <div class="coast-porthole" aria-hidden="true" />}
    </dialog>
  );
}
