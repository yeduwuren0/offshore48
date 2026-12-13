import { useEffect, useRef, useState } from 'preact/hooks';
import photosRaw from '../generated/photos.json';
import { COPY, money, range, tx } from '../i18n/dict';
import {
  STUDENT_SAVINGS,
  TIDE_DEC_2026,
  getStampInfo,
  sunForDec,
} from '../core/studio';
import { hhmm, hm } from '../core/time';
import {
  PLANNER,
  ROUTE_DATA,
  activeChain,
  budget,
  calendar,
  cardStopId,
  focusStop,
  goToStop,
  lang,
  lightboxState,
  preset,
  selectPresetAction,
  settings,
  sheet,
  showToast,
  stampedStops,
  studentDiscountPreview,
  tickedChecks,
  tier,
  updateSettings,
} from '../application/state';
import { speakText } from '../platform/speech';
import {
  downloadCanvasPng,
  printDoubleSidedPass,
  renderBoardingPassBack,
  renderBoardingPassFront,
  renderPostcard,
} from '../platform/exporter';
import type { PhotoSet, TransportMode } from '../core/types';

const PHOTOS = photosRaw as unknown as PhotoSet;

const PREP_ITEMS: [string, string, string, string][] = [
  ['住宿护照登记', 'Passport lodging check', '县城可先询陵水迎宾馆，新村可先询迎海酒店；订前确认外宾护照登记、房态与价格。', 'Confirm foreign passport registration, availability & rates before booking.'],
  ['外卡绑支付', 'Foreign card on Alipay / WeChat', '绝大多数摊位只收扫码；提前用护照和 Visa/Mastercard 绑定支付宝/微信。', 'Bind Visa/Mastercard in Alipay & WeChat Pay ahead of the trip.'],
  ['备小额现金', 'Small CNY cash', '早市渔民与老字号粉店偶有现金找零更顺，两人合备 ¥200–300 零钱。', 'Carry ¥200–300 in small notes for dawn harbour stalls.'],
  ['流量与离线兜底', 'Data & offline map', '叫网约车需流量；无信号时本页离线地图、司机卡与核实清单可照常使用。', 'Mobile data needed for ride-hailing; this map & driver card work offline.'],
  ['实体护照原件', 'Physical passport at gates', '分界洲岛与南湾猴岛外籍购票验票请携带护照原件，出行前向景区确认。', 'Carry original passport and confirm foreign-guest ticketing rules ahead.'],
  ['紧急联络备忘', 'Emergency numbers', '报警 110 · 急救 120 · 海南旅游服务热线 12345 · 陵水县人民医院 24h 急诊。', 'Police 110 · Ambulance 120 · Hainan Hotline 12345 · County Hospital ER 24h.'],
];

function collectOpenFields() {
  const open: { kindZh: string; kindEn: string; labelZh: string; labelEn: string; id: string }[] = [];
  for (const s of ROUTE_DATA.stops) {
    if (s.kind === 'stop') {
      if (s.hours && !['verified', 'likely'].includes(s.hours.confidence || '')) {
        open.push({ kindZh: '营业', kindEn: 'Hours', labelZh: s.card_title_zh, labelEn: s.card_title_en, id: s.id });
      }
      for (const c of s.costs || []) {
        if (!['verified', 'likely'].includes(c.confidence || '')) {
          open.push({ kindZh: '开销', kindEn: 'Cost', labelZh: `${s.card_title_zh}·${c.label_zh}`, labelEn: `${s.card_title_en} · ${c.label_en}`, id: s.id });
        }
      }
    }
    if (s.coord && !['verified', 'likely'].includes(s.coord.confidence || '')) {
      open.push({ kindZh: '位置', kindEn: 'Pin', labelZh: s.card_title_zh || s.name_zh, labelEn: s.card_title_en || s.name_en, id: s.id });
    }
  }
  for (const l of ROUTE_DATA.legs) {
    if (l.mode !== 'walk' && l.cost && !['verified', 'likely'].includes(l.cost.confidence || '')) {
      open.push({ kindZh: '路费', kindEn: 'Fare', labelZh: `${l.from}→${l.to}`, labelEn: `${l.from}→${l.to}`, id: l.id });
    }
  }
  for (const n of ROUTE_DATA.nights) {
    if (n.coord && !['verified', 'likely'].includes(n.coord.confidence || '')) {
      open.push({ kindZh: '位置', kindEn: 'Pin', labelZh: n.name_zh, labelEn: n.name_en, id: n.id });
    }
    if (n.cost && !['verified', 'likely'].includes(n.cost.confidence || '')) {
      open.push({ kindZh: '住宿', kindEn: 'Lodging', labelZh: n.name_zh, labelEn: n.name_en, id: n.id });
    }
  }
  return open;
}

const OPEN_FIELDS = collectOpenFields();

const ALL_PHOTOS = Object.values(PHOTOS.items);

function defaultPhotoIdForStop(stopId: string): string {
  const list = PHOTOS.stops[stopId];
  if (list && list.length > 0 && PHOTOS.items[list[0]]) return list[0];
  if (PHOTOS.items['fjz-1']) return 'fjz-1';
  if (PHOTOS.items['daidai-sunrise']) return 'daidai-sunrise';
  return ALL_PHOTOS[0]?.id || '';
}

function StudentIdFlipCard() {
  const L = lang.value;
  const [flipState, setFlipState] = useState<'front' | 'win' | 'refused'>('front');
  const [tries, setTries] = useState(0);
  const flipped = flipState !== 'front';

  const handleFlip = () => {
    const nextTries = tries + 1;
    setTries(nextTries);
    if (flipState === 'front') setFlipState(nextTries % 2 === 1 ? 'win' : 'refused');
    else setFlipState(flipState === 'win' ? 'refused' : 'win');
  };

  return (
    <div class="stu-wrap">
      <div class="stu-head">
        <b>🎓 {tx(L, ['国际学生证 · 窗口翻盖验票模拟', 'Intl Student ID · Ticket Counter Flip'])}</b>
        <span class="mono">{tx(L, ['不计入保底预算', 'Excluded from base'])}</span>
      </div>
      <button
        type="button"
        data-stu-flip
        class={`stu-card ${flipped ? 'flipped' : ''} ${flipState === 'win' ? 'win' : flipState === 'refused' ? 'ref' : ''}`}
        onClick={handleFlip}
        aria-pressed={flipped}
      >
        <div class="stu-face front">
          <div class="stu-top mono">
            <span>LI&apos;AN PILOT ZONE · STUDENT PASS</span>
            <span>PASSPORT + ENROLMENT</span>
          </div>
          <div class="stu-nm">{tx(L, ['Amara · 点击翻卡模拟景区窗口验票 ↗', 'Amara · Tap to simulate ticket-office check ↗'])}</div>
          <div class="stu-sub mono">{L === 'en' ? STUDENT_SAVINGS.detailEn : STUDENT_SAVINGS.detailZh}</div>
        </div>
        <div class="stu-face back">
          <div class={`stu-stamp mono ${flipState === 'win' ? 'ok' : 'no'}`}>
            {flipState === 'win' ? 'STUDENT ✓  -¥90–115' : 'UNVERIFIED / REFUSED'}
          </div>
          <div class="stu-res">
            {flipState === 'win'
              ? tx(L, [
                  '模拟通过：若分界洲与猴岛均适用学生价，估算可省 ¥90–115；请现场携带四件套向窗口确认。再次点击可切换结果。',
                  'Simulated pass: if eligible at both parks, est. ¥90–115 saved; confirm at the ticket window. Tap again to toggle.',
                ])
              : tx(L, [
                  '模拟未通过：两景区均未公开说明外国学生证与护照替代细则，出发前请致电或现场核验。再次点击可切换结果。',
                  'Simulated decline: neither park publishes foreign student-card rules; verify before purchase. Tap again to toggle.',
                ])}
          </div>
        </div>
      </button>
      <div class="stu-foot">
        <span class="mono">
          {tx(L, ['四件套：护照原件 + 校园卡 + 英文在读证明 + 公章 · 已试 ', 'Bring 4 items: Passport + Campus ID + Enrolment + Seal · flips '])}
          {tries}
        </span>
        <label class="stu-chk">
          <input
            type="checkbox"
            checked={studentDiscountPreview.value}
            onChange={(e) => (studentDiscountPreview.value = (e.currentTarget as HTMLInputElement).checked)}
          />
          <span>{tx(L, ['顶栏预算试算减免', 'Preview in header budget'])}</span>
        </label>
      </div>
    </div>
  );
}

function PassAndPostcardContent() {
  const L = lang.value;
  const [names, setNames] = useState('Lin & Amara');
  const [msg, setMsg] = useState(L === 'en' ? 'Next time, show me your hometown.' : '下次，换你带我去你的家乡。');
  const [photoId, setPhotoId] = useState<string>(() => defaultPhotoIdForStop(focusStop.value.id));
  const [zoomSide, setZoomSide] = useState<'front' | 'back' | null>(null);
  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const pcRef = useRef<HTMLCanvasElement>(null);
  const zoomRef = useRef<HTMLCanvasElement>(null);

  const ch = activeChain.value;
  const b = budget.value;
  const s = settings.value;
  const cal = calendar.value;
  const selectedPhoto = PHOTOS.items[photoId] || ALL_PHOTOS[0];
  const stopCount = ch.filter((c) => c.type === 'stop' && c.x.kind === 'stop').length;
  const stampSeals = [...stampedStops.value]
    .map((id) => PLANNER.getStop(id))
    .filter((x): x is NonNullable<typeof x> => Boolean(x))
    .map((x) => getStampInfo(x));

  const wishPresets =
    L === 'en'
      ? ['Next time, show me your hometown.', 'North 18° · Lagoon sunset & sea cableway.', '48 hours offshore in Lingshui, Hainan.']
      : ['下次，换你带我去你的家乡。', '北纬18°的玻璃海、双潟湖日落与跨海索道。', '从黎安出发，离岸48小时的南海记忆。'];

  useEffect(() => {
    const cf = renderBoardingPassFront({ names, lang: L, chain: ch, budget: b, settings: s, dates: cal.dates });
    const cb = renderBoardingPassBack(ROUTE_DATA, L);
    if (frontRef.current) {
      const g = frontRef.current.getContext('2d')!;
      g.clearRect(0, 0, frontRef.current.width, frontRef.current.height);
      g.drawImage(cf, 0, 0, frontRef.current.width, frontRef.current.height);
    }
    if (backRef.current) {
      const g = backRef.current.getContext('2d')!;
      g.clearRect(0, 0, backRef.current.width, backRef.current.height);
      g.drawImage(cb, 0, 0, backRef.current.width, backRef.current.height);
    }
    if (zoomSide && zoomRef.current) {
      const src = zoomSide === 'front' ? cf : cb;
      const g = zoomRef.current.getContext('2d')!;
      g.clearRect(0, 0, zoomRef.current.width, zoomRef.current.height);
      g.drawImage(src, 0, 0, zoomRef.current.width, zoomRef.current.height);
    }
  }, [names, L, ch, b, s, cal.dates, zoomSide]);

  useEffect(() => {
    let alive = true;
    renderPostcard({
      message: msg,
      stopTitle: L === 'en' ? focusStop.value.card_title_en : focusStop.value.card_title_zh,
      photo: selectedPhoto,
      lang: L,
      stamps: stampSeals,
    }).then((pc) => {
      if (!alive || !pcRef.current) return;
      const g = pcRef.current.getContext('2d')!;
      g.clearRect(0, 0, pcRef.current.width, pcRef.current.height);
      g.drawImage(pc, 0, 0, pcRef.current.width, pcRef.current.height);
    });
    return () => {
      alive = false;
    };
  }, [msg, L, focusStop.value, stampedStops.value, photoId]);

  const dlFront = () =>
    downloadCanvasPng(
      renderBoardingPassFront({ names, lang: L, chain: ch, budget: b, settings: s, dates: cal.dates }),
      'offshore48-pass-front.png'
    );
  const dlBack = () => downloadCanvasPng(renderBoardingPassBack(ROUTE_DATA, L), 'offshore48-pass-back.png');
  const dlPostcard = async () => {
    const pc = await renderPostcard({
      message: msg,
      stopTitle: L === 'en' ? focusStop.value.card_title_en : focusStop.value.card_title_zh,
      photo: selectedPhoto,
      lang: L,
      stamps: stampSeals,
    });
    await downloadCanvasPng(pc, 'offshore48-postcard.png');
  };
  const doPrint = () =>
    printDoubleSidedPass(
      renderBoardingPassFront({ names, lang: L, chain: ch, budget: b, settings: s, dates: cal.dates }),
      renderBoardingPassBack(ROUTE_DATA, L)
    );

  return (
    <div class="pass-studio">
      <div class="ps-top">
        <div>
          <span class="ps-eyebrow mono">OFFSHORE 48H · PRINT &amp; EXPORT STUDIO</span>
          <h3 id="sheetTitle">{tx(L, ['登船证与航海明信片工作室', 'Boarding Pass & Postcard Studio'])}</h3>
        </div>
        <div class="ps-pills mono">
          <span>{stopCount} {tx(L, COPY.stopsUnit)}</span>
          <span>{range(b.lean.total, b.comfort.total)}</span>
          <span>⚓ {stampSeals.length} {tx(L, ['枚印章', 'stamps'])}</span>
        </div>
      </div>

      {/* Section 1: Double-Sided Boarding Pass */}
      <section class="studio-card">
        <div class="sc-head">
          <h4>🎫 {tx(L, ['双面登船证（含可扫二维码与15项清单）', 'Double-Sided Boarding Pass (QR + 15-Item Back)'])}</h4>
          <small>{tx(L, ['点击票面可放大预览 · 720×1280 高清导出', 'Click preview to enlarge · 720×1280 PNG'])}</small>
        </div>
        <div class="pass-row">
          <div class="pass-previews">
            <button type="button" class="ticket-thumb" onClick={() => setZoomSide('front')}>
              <canvas ref={frontRef} width={270} height={480} />
              <span>{tx(L, ['正面 · 行程与二维码', 'Front · Route & QR'])}</span>
            </button>
            <button type="button" class="ticket-thumb" onClick={() => setZoomSide('back')}>
              <canvas ref={backRef} width={270} height={480} />
              <span>{tx(L, ['背面 · 核实清单', 'Back · Checklist'])}</span>
            </button>
          </div>
          <div class="pass-controls">
            <label class="ps-field">
              <span>{tx(L, ['同行者署名（实时印上票面）', 'Traveller names (printed live on pass)'])}</span>
              <input
                type="text"
                maxLength={28}
                value={names}
                onInput={(e) => setNames((e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            <div class="ps-meta-strip mono">
              <span>{cal.dates[0]} – {cal.dates[2]}</span>
              <span>DEP {s.depTime}</span>
              <span>{s.party} PAX</span>
            </div>
            <div class="pass-btns">
              <button type="button" class="btn-primary" onClick={dlFront}>
                ↓ {tx(L, ['下载正面船票 PNG', 'Download Front PNG'])}
              </button>
              <button type="button" onClick={dlBack}>
                ↓ {tx(L, ['下载背面清单 PNG', 'Download Back PNG'])}
              </button>
              <button type="button" onClick={doPrint}>
                🖨 {tx(L, ['打印 A4 正反版', 'Print A4 Double-Sided'])}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Collectible Postcard Studio with 17-Photo Picker */}
      <section class="studio-card">
        <div class="sc-head">
          <h4>✉ {tx(L, ['航海纪念明信片（17张实景任选 + 集章盖印）', 'Coastal Postcard Studio (17 Real Photos + Seals)'])}</h4>
          <small>
            {stampSeals.length > 0
              ? tx(L, [`已自动盖入 ${stampSeals.length} 枚朱红港口印章`, `${stampSeals.length} crimson port seal(s) stamped`])
              : tx(L, ['在景点详情点击「打卡盖章」可盖入专属港口印章', 'Stamp stops in the drawer to add crimson port seals'])}
          </small>
        </div>
        <div class="postcard-row">
          <div class="pc-stage">
            <canvas ref={pcRef} id="pcCanvas" width={450} height={300} class="pc-preview" />
          </div>
          <div class="pc-controls">
            <div class="ps-field">
              <span>{tx(L, ['选择明信片实景配图（17 张）', 'Pick postcard photo (17 real places)'])}</span>
              <div class="pc-photo-strip" role="listbox" aria-label="Postcard photos">
                {ALL_PHOTOS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    class={`pc-thumb ${p.id === selectedPhoto?.id ? 'on' : ''}`}
                    title={L === 'en' ? p.ce : p.cz}
                    onClick={() => setPhotoId(p.id)}
                  >
                    <img src={p.u} alt={L === 'en' ? p.ce : p.cz} loading="lazy" />
                  </button>
                ))}
              </div>
            </div>
            <label class="ps-field">
              <span>{tx(L, ['手写体留言', 'Postcard message'])}</span>
              <input
                id="pcText"
                type="text"
                maxLength={58}
                value={msg}
                onInput={(e) => setMsg((e.currentTarget as HTMLInputElement).value)}
              />
            </label>
            <div class="pc-wishes">
              {wishPresets.map((w, i) => (
                <button key={i} type="button" onClick={() => setMsg(w)}>
                  {w.slice(0, 14)}…
                </button>
              ))}
            </div>
            <button type="button" class="pc-dl-btn" data-pc-dl onClick={dlPostcard}>
              ✉ {tx(L, ['导出高清明信片 PNG (1200×800)', 'Export HD Postcard PNG (1200×800)'])}
            </button>
          </div>
        </div>
      </section>

      {zoomSide && (
        <div class="ticket-zoom-backdrop" onClick={() => setZoomSide(null)}>
          <div class="ticket-zoom-box" onClick={(e) => e.stopPropagation()}>
            <canvas ref={zoomRef} width={420} height={746} />
            <button type="button" class="btn-primary" onClick={() => setZoomSide(null)}>
              {tx(L, ['关闭放大预览', 'Close Preview'])}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TideSheetContent() {
  const L = lang.value;
  const [dayKey, setDayKey] = useState('12-18');
  const info = TIDE_DEC_2026[dayKey] || TIDE_DEC_2026['12-18'];
  const [meters, setMeters] = useState<number>(info.range);
  const sun = sunForDec(dayKey);
  const lowM = hm(info.low);
  const winStr = `${hhmm(lowM - 120)}–${hhmm(lowM + 60)}`;
  const waterY = Math.round(92 - ((meters - 0.65) / 0.9) * 52);
  const exposed = meters <= 1.05;

  return (
    <div class="tide-sheet">
      <h3 id="sheetTitle">{tx(L, ['2026年12月 陵水潮汐与赶海水尺', 'Dec 2026 Lingshui Tide Calendar & Gauge'])}</h3>
      <p class="lead">
        {tx(L, [
          '黎安港/新村港半日潮平均潮差仅 0.36 m，仅大潮日（12/7–11、12/20–25）露出岭仔村海草礁石。',
          'Only spring-tide days (Dec 7–11, 20–25) fully expose Lingzai seagrass & coral reefs.',
        ])}
      </p>
      <div class="td-hero">
        <div>
          <small class="mono">
            {dayKey} · {L === 'en' ? info.typeEn : info.type}
            {info.noteZh ? ` · ${L === 'en' ? info.noteEn : info.noteZh}` : ''}
          </small>
          <b class="td-big mono">{info.range.toFixed(2)} m</b>
        </div>
        <div class="td-meta mono">
          <span>
            {tx(L, ['赶海窗口', 'Tidepool'])}: <b>{info.ok ? winStr : tx(L, ['小潮无窗口', 'None (Neap)'])}</b>
          </span>
          <span>
            {tx(L, ['日出 / 日落', 'Sunrise / Sunset'])}: <b>{sun.sunrise} / {sun.sunset}</b>
          </span>
        </div>
        <span class={`st-chip ${info.ok === true ? 'ok' : 'closed'}`}>
          {info.ok === true
            ? tx(L, ['✦ 大潮赶海成立', '✦ Spring Tide OK'])
            : info.ok === 'marginal'
              ? tx(L, ['临界过渡日', 'Marginal'])
              : tx(L, ['不建议赶海', 'Not Ideal'])}
        </span>
      </div>

      <div class="td-cal" role="grid" aria-label="2026-12">
        {Object.entries(TIDE_DEC_2026).map(([k, td]) => (
          <button
            key={k}
            type="button"
            class={`td-day ${td.ok === true ? 'spring' : td.ok === 'marginal' ? 'marg' : ''} ${k === dayKey ? 'on' : ''}`}
            onClick={() => {
              setDayKey(k);
              setMeters(td.range);
            }}
          >
            <b>{Number(k.slice(3))}</b>
            <small class="mono">{td.range.toFixed(2)}</small>
          </button>
        ))}
      </div>

      <div class="td-gauge">
        <div class="tdg-top">
          <b>{tx(L, ['拖动水尺 · 观察礁石露面与渔排水位', 'Drag Tide Gauge (0.65m – 1.55m)'])}</b>
          <span class="mono">{meters.toFixed(2)} m</span>
        </div>
        <svg class="td-svg" viewBox="0 0 320 112" aria-hidden="true">
          <rect width="320" height="112" fill="#d9eef5" />
          <path d="M0 96 L95 76 L158 84 L218 68 L320 96 V112 H0 Z" fill="#c9a875" />
          <circle cx="118" cy="79" r="3" fill="#b9381c" />
          <circle cx="136" cy="83" r="2.5" fill="#0e7c7b" />
          <rect x="228" y="34" width="66" height="8" rx="1" fill="#8a5a3c" />
          <line x1="240" y1="42" x2="240" y2="96" stroke="#5a4230" stroke-width="2" />
          <line x1="282" y1="42" x2="282" y2="96" stroke="#5a4230" stroke-width="2" />
          <rect x="0" y={waterY} width="320" height={112 - waterY} fill="#0e7c7b" opacity="0.52" />
          <line x1="0" y1={waterY} x2="320" y2={waterY} stroke="#0b2634" stroke-width="1.4" stroke-dasharray="4 3" />
          <text x="10" y={Math.max(16, waterY - 5)} font-size="10" font-family="monospace" fill="#0b2634">
            {meters.toFixed(2)}m · {exposed ? tx(L, ['滩涂礁石露出 · 赶海开放', 'Reefs exposed · Tidepool OK']) : tx(L, ['高潮水位 · 宜坐船登渔排', 'High water · Rafts & ferries'])}
          </text>
        </svg>
        <input
          type="range"
          min="0.65"
          max="1.55"
          step="0.05"
          value={meters.toFixed(2)}
          onInput={(e) => setMeters(Number((e.currentTarget as HTMLInputElement).value))}
        />
      </div>

      <StudentIdFlipCard />
    </div>
  );
}

function TripSettingsContent() {
  const L = lang.value;
  const s = settings.value;
  const p = preset.value;
  return (
    <div class="settings-sheet">
      <h3 id="sheetTitle">{tx(L, ['出发设置与室友偏好匹配', 'Trip Setup & Roommate Matcher'])}</h3>
      <p class="lead">
        {tx(L, [
          '修改出发日期、时间、人数或交通方式后，全行程时间轴、日落窗口与人均预算将实时重算。',
          'Adjust departure date, time, party size, or transport — schedule, sunsets, and budget recalculate live.',
        ])}
      </p>

      <div class="opt-grid">
        <label>
          <span>{tx(L, ['出发日期', 'Start date'])}</span>
          <input
            type="date"
            value={s.depDate}
            onChange={(e) => updateSettings({ depDate: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <label>
          <span>{tx(L, ['出发时间', 'Depart time'])}</span>
          <input
            type="time"
            value={s.depTime}
            onChange={(e) => updateSettings({ depTime: (e.currentTarget as HTMLInputElement).value })}
          />
        </label>
        <div class="opt-chips">
          <span>{tx(L, ['同行人数', 'Party'])}:</span>
          {[1, 2, 3, 4, 6].map((n) => (
            <button key={n} type="button" class={s.party === n ? 'on' : ''} onClick={() => updateSettings({ party: n })}>
              {n}p
            </button>
          ))}
        </div>
        <div class="opt-chips">
          <span>{tx(L, ['交通方式', 'Transport'])}:</span>
          {([
            ['taxi', ['打车', 'Taxi']],
            ['car', ['自驾', 'Car']],
            ['bus', ['公交', 'Bus']],
            ['ebike', ['小电驴', 'E-bike']],
          ] as [TransportMode, [string, string]][]).map(([mode, lbl]) => (
            <button
              key={mode}
              type="button"
              class={s.transport === mode ? 'on' : ''}
              onClick={() => updateSettings({ transport: mode })}
            >
              {tx(L, lbl)}
            </button>
          ))}
        </div>
      </div>

      <div class="matcher-box">
        <h4>🧭 {tx(L, ['室友偏好一键匹配路线', 'Roommate Style Matcher'])}</h4>
        <div class="matcher-grid">
          <button type="button" class={p === 'classic' ? 'on' : ''} onClick={() => selectPresetAction('classic')}>
            <b>{tx(L, ['山海全景摄影派', 'Classic Island & Cableway'])}</b>
            <small>{tx(L, ['分界洲岛 + 疍家渔排 + 猴岛跨海索道', 'Fenjiezhou + Tanka Rafts + Sea Cableway'])}</small>
          </button>
          <button type="button" class={p === 'lighthouse' ? 'on' : ''} onClick={() => selectPresetAction('lighthouse')}>
            <b>{tx(L, ['慢节奏灯塔日落派', 'Slow Coast & Lighthouse'])}</b>
            <small>{tx(L, ['清水湾自由灯塔 + 海岸咖啡 + 不赶早', 'Freedom Lighthouse + seaside cafes + easy pace'])}</small>
          </button>
          <button type="button" class={p === 'windy' ? 'on' : ''} onClick={() => selectPresetAction('windy')}>
            <b>{tx(L, ['岸上吃货 / 防晕船派', 'Shoreline Foodie / No Boats'])}</b>
            <small>{tx(L, ['全陆路夜市酸粉 + 椰林美食，无离岛船风险', '100% overland markets & eats, zero ferry risk'])}</small>
          </button>
        </div>
      </div>

      <div class="stu-box">
        <label class="stu-toggle">
          <input
            type="checkbox"
            checked={studentDiscountPreview.value}
            onChange={(e) => (studentDiscountPreview.value = (e.currentTarget as HTMLInputElement).checked)}
          />
          <span>
            🎓 {tx(L, ['顶栏预算试算学生证优惠（估省 ¥90–115）', 'Preview student-ID discount in header budget (est. -¥90–115)'])}
          </span>
        </label>
        <small>{L === 'en' ? STUDENT_SAVINGS.detailEn : STUDENT_SAVINGS.detailZh}</small>
      </div>
    </div>
  );
}

export function Sheets({ onJumpStop }: { onJumpStop: (id: string) => void }) {
  const active = sheet.value;
  const L = lang.value;
  const [bigCard, setBigCard] = useState(false);

  if (!active) return null;

  const close = () => {
    setBigCard(false);
    sheet.value = null;
  };

  const b = budget.value;
  const selTier = tier.value;
  const cats = ROUTE_DATA.cost_summary.categories;
  const maxCat = Math.max(1, ...Object.values(b.comfort.by_cat));

  const dStop = (cardStopId.value && PLANNER.getStop(cardStopId.value)) || focusStop.value;
  const pax = settings.value.party;
  const addr = dStop.address_zh || dStop.name_zh;
  const driverPhrases = [
    {
      tag: tx(L, ['给司机 / 问路', 'TO DRIVER']),
      zh: `师傅您好，我们一共 ${pax} 位，请送到「${addr}」，谢谢！`,
      en: `Hello driver, ${pax} of us going to "${dStop.name_en}" (${addr}). Thank you!`,
    },
    {
      tag: tx(L, ['码头 / 窗口购票', 'TICKET COUNTER']),
      zh: `请问今天末班返程船（或缆车）几点停？我们 ${pax} 人持护照和在读证明能否现场买票？`,
      en: `When is today's last return boat/cable car? Can ${pax} of us buy tickets with passports & student ID?`,
    },
    {
      tag: tx(L, ['餐厅点单 / 确认费用', 'AT RESTAURANT']),
      zh: `请问海鲜是按斤算还是按份算？点单前可以帮我们先写清楚总价吗？`,
      en: 'Is seafood priced by weight or per dish? Could you write down the total before cooking?',
    },
  ];

  const ticked = tickedChecks.value;
  const toggleCheck = (id: string) => {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    tickedChecks.value = next;
  };

  return (
    <div class="sheet-backdrop" onClick={(e) => e.target === e.currentTarget && close()}>
      <div
        id="sheet"
        class={`sheet ${bigCard && active === 'card' ? 'dcard-big' : ''} ${active === 'pass' || active === 'postcard' ? 'sheet-wide' : ''}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="sheetTitle"
      >
        <button type="button" class="sheet-close" onClick={close} aria-label={tx(L, COPY.close)}>
          ×
        </button>

        {active === 'cost' && (
          <div>
            <h3 id="sheetTitle">{tx(L, ['花费清单', 'Cost Sheet'])}</h3>
            <p class="lead">{L === 'en' ? ROUTE_DATA.meta.tiers.formula_en : ROUTE_DATA.meta.tiers.formula_zh}</p>
            <div class="tier-row">
              <button type="button" class={selTier === 'lean' ? 'on' : ''} onClick={() => (tier.value = 'lean')}>
                <small>{tx(L, COPY.lean)}</small>
                <b class="mono">¥{money(b.lean.total)}</b>
              </button>
              <button type="button" class={selTier === 'comfort' ? 'on' : ''} onClick={() => (tier.value = 'comfort')}>
                <small>{tx(L, COPY.comfort)}</small>
                <b class="mono">¥{money(b.comfort.total)}</b>
              </button>
              <div class="tier-range">
                <small>{tx(L, ['全区间', 'Range'])}</small>
                <b class="mono">{range(b.lean.total, b.comfort.total)}</b>
              </div>
            </div>
            {(['transport', 'food', 'tickets', 'lodging'] as const).map((k) => {
              const lo = b.lean.by_cat[k], hi = b.comfort.by_cat[k];
              return (
                <div key={k} class="cat-bar-row">
                  <div class="cat-bar-top">
                    <span>{L === 'en' ? cats[k].label_en : cats[k].label_zh}</span>
                    <b class="mono">{range(lo, hi)}</b>
                  </div>
                  <div class="cat-track">
                    <i style={{ left: '0%', width: `${(lo / maxCat) * 100}%` }} />
                    <i class="span" style={{ left: `${(lo / maxCat) * 100}%`, width: `${((hi - lo) / maxCat) * 100}%` }} />
                  </div>
                </div>
              );
            })}
            <StudentIdFlipCard />
          </div>
        )}

        {active === 'tide' && <TideSheetContent />}
        {active === 'settings' && <TripSettingsContent />}

        {active === 'check' && (
          <div>
            <h3 id="sheetTitle">{tx(L, ['出发前核实清单', 'Confirm Before You Go'])}</h3>
            <p class="lead">{L === 'en' ? ROUTE_DATA.meta.verify.line_en : ROUTE_DATA.meta.verify.line_zh}</p>
            <div class="chk-progress mono">
              {tx(L, ['已确认任务组', 'Confirmed'])}: <b>{ticked.size}</b> / {ROUTE_DATA.verify_checklist.length}
            </div>
            <div class="chk-list">
              {ROUTE_DATA.verify_checklist.map((item) => {
                const on = ticked.has(item.id);
                return (
                  <label key={item.id} class={`chk-item ${on ? 'done' : ''}`}>
                    <input type="checkbox" data-chk={item.id} checked={on} onChange={() => toggleCheck(item.id)} />
                    <div>
                      <div class="chk-title">
                        <span class={`imp ${item.impact}`}>{item.impact.toUpperCase()}</span>{' '}
                        {L === 'en' ? item.item_en : item.item_zh}
                      </div>
                      <small>{L === 'en' ? item.how_en : item.how_zh}</small>
                    </div>
                  </label>
                );
              })}
            </div>

            <details class="chk-raw">
              <summary>
                {tx(L, [`展开 ${OPEN_FIELDS.length} 项待核字段明细`, `View ${OPEN_FIELDS.length} fields to verify`])}
              </summary>
              <ul>
                {OPEN_FIELDS.map((o, idx) => (
                  <li key={idx}>
                    <span class="mono">{tx(L, [o.kindZh, o.kindEn])}</span>{' '}
                    <button
                      type="button"
                      class="link-btn"
                      onClick={() => {
                        close();
                        goToStop(o.id);
                        onJumpStop(o.id);
                      }}
                    >
                      {L === 'en' ? o.labelEn : o.labelZh}
                    </button>
                  </li>
                ))}
              </ul>
            </details>

            <details class="rm-prep" open>
              <summary>🌍 {tx(L, ['国际室友行前核对清单', 'Foreign Roommate Pre-Trip Checklist'])}</summary>
              <ol>
                {PREP_ITEMS.map(([tz, te, bz, be], i) => (
                  <li key={i}>
                    <b>{tx(L, [tz, te])}</b> — {tx(L, [bz, be])}
                  </li>
                ))}
              </ol>
            </details>

            <p class="privacy-note">
              🔒{' '}
              {tx(L, [
                '隐私与离线承诺：所有定位、路线编辑与船票/明信片合成均仅在您的浏览器本机运行，零个人数据上传。',
                'Privacy & offline guarantee: Geolocation, route editing, and pass/postcard rendering run locally in your browser with zero data upload.',
              ])}
            </p>
          </div>
        )}

        {active === 'photos' && (
          <div>
            <h3 id="sheetTitle">{tx(L, ['图片来源总表（17 张实景）', 'Photo Credits (17 Real-Place Photos)'])}</h3>
            <p class="lead">
              {tx(L, [
                '16 张来自 Wikimedia Commons（CC BY / CC BY-SA），1 张黎安潟湖空间站影像来自 NASA 公共领域。',
                '16 photos from Wikimedia Commons (CC BY / CC BY-SA) and 1 ISS photograph from NASA Public Domain.',
              ])}
            </p>
            <div class="ph-grid">
              {Object.entries(PHOTOS.stops).flatMap(([sid, ids]) =>
                ids.map((id, idx) => {
                  const p = PHOTOS.items[id];
                  if (!p) return null;
                  return (
                    <div key={id} class="ph-card">
                      <button
                        type="button"
                        class="phc-open"
                        data-ph-open={sid}
                        onClick={() => (lightboxState.value = { stopId: sid, index: idx })}
                      >
                        <img src={p.u} alt={L === 'en' ? p.ce : p.cz} loading="lazy" />
                      </button>
                      <div class="ph-cap">{L === 'en' ? p.ce : p.cz}</div>
                      <small>
                        <a href={p.src} target="_blank" rel="noopener noreferrer">
                          {p.line}
                        </a>{' '}
                        · {p.nasa ? 'NASA Public Domain' : p.lic}
                      </small>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        )}

        {active === 'card' && (
          <div class="driver-sheet">
            <h3 id="sheetTitle">
              🚕 {tx(L, ['双语司机与现场沟通卡', 'Bilingual Driver & Local Card'])} — {dStop.name_zh}
            </h3>
            <div class="dcard-bar">
              <button type="button" onClick={() => setBigCard(!bigCard)}>
                {bigCard ? tx(L, ['标准字号', 'Normal Size']) : tx(L, ['放大递卡给司机看', 'Large Text for Driver'])}
              </button>
            </div>
            <div class="dcard-addr">
              <small>{tx(L, ['目的地地址', 'DESTINATION'])}</small>
              <div class="dcard-zh">{addr}</div>
              <div class="dcard-en">{dStop.name_en}</div>
            </div>
            {driverPhrases.map((ph, idx) => (
              <div key={idx} class="dcard-phrase">
                <div class="dcard-tag">{ph.tag}</div>
                <div class="dcard-zh">{ph.zh}</div>
                <div class="dcard-en">{ph.en}</div>
                <button
                  type="button"
                  onClick={() => speakText(`dcard:${idx}`, ph.zh, 'zh-CN', L, showToast)}
                >
                  🔊 {tx(L, ['中文朗读', 'Speak Chinese'])}
                </button>
              </div>
            ))}
          </div>
        )}

        {(active === 'pass' || active === 'postcard') && <PassAndPostcardContent />}
      </div>
    </div>
  );
}

export function PhotoLightbox() {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const st = lightboxState.value;
  const L = lang.value;

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (st && !dlg.open) dlg.showModal();
    else if (!st && dlg.open) dlg.close();
  }, [st]);

  if (!st) return <dialog ref={dlgRef} id="photoDialog" class="photo-dialog" />;
  const ids = PHOTOS.stops[st.stopId] || [];
  const p = PHOTOS.items[ids[st.index] || ids[0]];
  if (!p) return <dialog ref={dlgRef} id="photoDialog" class="photo-dialog" />;

  const step = (delta: number) => {
    const next = (st.index + delta + ids.length) % ids.length;
    lightboxState.value = { stopId: st.stopId, index: next };
  };

  return (
    <dialog
      ref={dlgRef}
      id="photoDialog"
      class="photo-dialog"
      onCancel={(e) => {
        e.preventDefault();
        lightboxState.value = null;
      }}
      onKeyDown={(e) => {
        if (ids.length > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
          e.preventDefault();
          step(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}
    >
      <div class="ph-dlg-top">
        <h2 id="photoDialogTitle">{L === 'en' ? p.ce : p.cz}</h2>
        <button type="button" onClick={() => (lightboxState.value = null)}>
          ×
        </button>
      </div>
      <img class="ph-dlg-img" src={p.u} alt={L === 'en' ? p.ce : p.cz} />
      <div class="ph-dlg-foot">
        <small>
          {p.line} · {p.nasa ? 'NASA Public Domain' : p.lic}
        </small>
        {ids.length > 1 && (
          <div class="ph-dlg-nav">
            <button type="button" onClick={() => step(-1)}>
              ‹
            </button>
            <span class="mono">
              {st.index + 1} / {ids.length}
            </span>
            <button type="button" onClick={() => step(1)}>
              ›
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
