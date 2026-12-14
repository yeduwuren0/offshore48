import { biSub, tx } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import {
  activeChain,
  goToStop,
  lang,
  routeVerification,
  tickedChecks,
} from '../../application/state';
import { IconGlobe, IconLock } from '../Icons';

const BASE_PREP_ITEMS: [string, string, string, string][] = [
  ['住宿护照登记', 'Passport lodging check', '县城可先询陵水迎宾馆，新村可先询迎海酒店；订前确认外宾护照登记、房态与价格。', 'Confirm foreign passport registration, availability & rates before booking.'],
  ['外卡绑支付', 'Foreign card on Alipay / WeChat', '绝大多数摊位只收扫码；提前用护照和 Visa/Mastercard 绑定支付宝/微信。', 'Bind Visa/Mastercard in Alipay & WeChat Pay ahead of the trip.'],
  ['备小额现金', 'Small CNY cash', '早市渔民与老字号粉店偶有现金找零更顺，两人合备 ¥200–300 零钱。', 'Carry ¥200–300 in small notes for dawn harbour stalls.'],
  ['流量与离线兜底', 'Data & offline map', '叫网约车需流量；无信号时本页离线地图、司机卡与核实清单可照常使用。', 'Mobile data needed for ride-hailing; this map & driver card work offline.'],
  ['紧急联络备忘', 'Emergency numbers', '报警 110 · 急救 120 · 海南旅游服务热线 12345 · 陵水县人民医院 24h 急诊。', 'Police 110 · Ambulance 120 · Hainan Hotline 12345 · County Hospital ER 24h.'],
];

export function ChecklistSheetContent({
  onJumpStop,
  onClose,
}: {
  onJumpStop: (id: string) => void;
  onClose: () => void;
}) {
  const L = lang.value;
  const ver = routeVerification.value;
  const ticked = tickedChecks.value;
  const hasWaterStop = activeChain.value.some((c) => c.type === 'leg' && (c.x.mode === 'ferry' || c.x.mode === 'cable'));

  const prepItems: [string, string, string, string][] = [
    ...BASE_PREP_ITEMS.slice(0, 4),
    hasWaterStop
      ? [
          '实体护照原件',
          'Physical passport at gates',
          '分界洲岛与南湾猴岛外籍购票验票请携带护照原件，出行前向景区确认。',
          'Carry original passport and confirm foreign-guest ticketing rules ahead.',
        ]
      : [
          '实体护照随身带',
          'Carry original passport',
          '当前为全陆路无船行程，但酒店外宾登记与博物馆预约核验仍需护照原件。',
          'Current plan is 100% overland (no ferries), but carry your passport for hotel & museum check-in.',
        ],
    BASE_PREP_ITEMS[4],
  ];

  const activeIds = new Set(ver.checklist.map((item) => item.id));
  const tickedActiveCount = [...ticked].filter((id) => activeIds.has(id)).length;

  const toggleCheck = (id: string) => {
    const next = new Set(ticked);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    tickedChecks.value = next;
  };

  return (
    <div data-checklist-sheet>
      <h3 id="sheetTitle">{tx(L, ['出发前核实清单', 'Confirm Before You Go'])}</h3>
      <p class="lead" data-verify-summary>
        {isNonZhLang(L) ? ver.lineEn : ver.lineZh}
      </p>
      {biSub(L, ver.lineEn) && <p class="lead bi-en">{ver.lineEn}</p>}
      <div class="chk-progress mono" data-chk-progress>
        {tx(L, ['当前路线待确认任务', 'Route tasks confirmed'])}: <b>{tickedActiveCount}</b> / {ver.checklist.length}
      </div>
      <div class="chk-list">
        {ver.checklist.map((item) => {
          const on = ticked.has(item.id);
          return (
            <label key={item.id} class={`chk-item ${on ? 'done' : ''}`}>
              <input type="checkbox" data-chk={item.id} checked={on} onChange={() => toggleCheck(item.id)} />
              <div>
                <div class="chk-title">
                  <span class={`imp ${item.impact}`}>{item.impact.toUpperCase()}</span>{' '}
                  {isNonZhLang(L) ? item.item_en : item.item_zh}
                  {biSub(L, item.item_en) && <span class="bi-en">{item.item_en}</span>}
                </div>
                <small>{isNonZhLang(L) ? item.how_en : item.how_zh}</small>
                {biSub(L, item.how_en) && <small class="bi-en">{item.how_en}</small>}
                {item.channel_zh && (
                  <small class="mono chk-chan">
                    {tx(L, ['核实渠道', 'Verify via'])}: {isNonZhLang(L) ? item.channel_en || item.channel_zh : item.channel_zh}
                  </small>
                )}
              </div>
            </label>
          );
        })}
      </div>

      <details class="chk-raw">
        <summary>
          {tx(L, [`展开 ${ver.openFields.length} 项待核字段明细`, `View ${ver.openFields.length} fields to verify`])}
        </summary>
        <ul>
          {ver.openFields.map((o, idx) => (
            <li key={idx}>
              <span class="mono">{tx(L, [o.kindZh, o.kindEn])}</span>{' '}
              <button
                type="button"
                class="link-btn"
                onClick={() => {
                  onClose();
                  goToStop(o.id);
                  onJumpStop(o.id);
                }}
              >
                {isNonZhLang(L) ? o.labelEn : o.labelZh}
              </button>
            </li>
          ))}
        </ul>
      </details>

      <details class="rm-prep" open>
        <summary><IconGlobe size={14} /> {tx(L, ['国际室友行前核对清单', 'Foreign Roommate Pre-Trip Checklist'])}</summary>
        <ol>
          {prepItems.map(([tz, te, bz, be], i) => (
            <li key={i}>
              <b>{tx(L, [tz, te])}</b> — {tx(L, [bz, be])}
            </li>
          ))}
        </ol>
      </details>

      <p class="privacy-note">
        <IconLock size={13} />{' '}
        {tx(L, [
          '隐私与离线承诺：所有定位、路线编辑与船票/明信片合成均仅在您的浏览器本机运行，零个人数据上传。',
          'Privacy & offline guarantee: Geolocation, route editing, and pass/postcard rendering run locally in your browser with zero data upload.',
        ])}
      </p>
    </div>
  );
}
