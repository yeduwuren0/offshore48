import { useEffect, useRef, useState } from 'preact/hooks';
import photosRaw from '../generated/photos.json';
import { COPY, money, range, tx } from '../i18n/dict';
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
  settings,
  sheet,
  showToast,
  tickedChecks,
  tier,
} from '../application/state';
import { speakText } from '../platform/speech';
import {
  downloadCanvasPng,
  printDoubleSidedPass,
  renderBoardingPassBack,
  renderBoardingPassFront,
  renderPostcard,
} from '../platform/exporter';
import type { PhotoSet } from '../core/types';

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

function PassAndPostcardContent() {
  const L = lang.value;
  const [names, setNames] = useState('Lin & Amara');
  const [msg, setMsg] = useState(L === 'en' ? 'Next time, show me your hometown.' : '下次，换你带我去你的家乡。');
  const frontRef = useRef<HTMLCanvasElement>(null);
  const backRef = useRef<HTMLCanvasElement>(null);
  const pcRef = useRef<HTMLCanvasElement>(null);

  const ch = activeChain.value;
  const b = budget.value;
  const s = settings.value;
  const cal = calendar.value;
  const firstPhoto = Object.values(PHOTOS.items)[0];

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
  }, [names, L, ch, b, s, cal.dates]);

  useEffect(() => {
    let alive = true;
    renderPostcard({
      message: msg,
      stopTitle: L === 'en' ? focusStop.value.card_title_en : focusStop.value.card_title_zh,
      photo: firstPhoto,
      lang: L,
    }).then((pc) => {
      if (!alive || !pcRef.current) return;
      const g = pcRef.current.getContext('2d')!;
      g.clearRect(0, 0, pcRef.current.width, pcRef.current.height);
      g.drawImage(pc, 0, 0, pcRef.current.width, pcRef.current.height);
    });
    return () => {
      alive = false;
    };
  }, [msg, L, focusStop.value]);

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
      photo: firstPhoto,
      lang: L,
    });
    await downloadCanvasPng(pc, 'offshore48-postcard.png');
  };
  const doPrint = () =>
    printDoubleSidedPass(
      renderBoardingPassFront({ names, lang: L, chain: ch, budget: b, settings: s, dates: cal.dates }),
      renderBoardingPassBack(ROUTE_DATA, L)
    );

  return (
    <div class="pass-sheet">
      <h3 id="sheetTitle">{tx(L, ['离岸 48H 登船证与明信片 · 离线导出', 'Boarding Pass & Postcard · Offline Export'])}</h3>
      <div class="pass-grid">
        <div class="pass-previews">
          <canvas ref={frontRef} width={225} height={400} />
          <canvas ref={backRef} width={225} height={400} />
        </div>
        <div class="pass-form">
          <label>
            <span>{tx(L, ['同行者署名', 'Traveller names'])}</span>
            <input type="text" maxLength={28} value={names} onInput={(e) => setNames((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <div class="pass-btns">
            <button type="button" class="btn-primary" onClick={dlFront}>
              {tx(L, ['下载正面船票 PNG', 'Download Front PNG'])}
            </button>
            <button type="button" onClick={dlBack}>
              {tx(L, ['下载背面清单 PNG', 'Download Back PNG'])}
            </button>
            <button type="button" onClick={doPrint}>
              🖨 {tx(L, ['打印 A4 正反版', 'Print A4 Double-Sided'])}
            </button>
          </div>
          <hr />
          <label>
            <span>{tx(L, ['航海明信片留言', 'Postcard message'])}</span>
            <input id="pcText" type="text" maxLength={58} value={msg} onInput={(e) => setMsg((e.currentTarget as HTMLInputElement).value)} />
          </label>
          <canvas ref={pcRef} id="pcCanvas" width={360} height={240} class="pc-preview" />
          <button type="button" data-pc-dl onClick={dlPostcard}>
            ✉ {tx(L, ['导出明信片 PNG', 'Export Postcard PNG'])}
          </button>
        </div>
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
      <div id="sheet" class={`sheet ${bigCard && active === 'card' ? 'dcard-big' : ''}`} role="dialog" aria-modal="true" aria-labelledby="sheetTitle">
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
          </div>
        )}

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
