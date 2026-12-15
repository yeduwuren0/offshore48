import { range, tx } from '../../i18n/dict';
import {
  PLANNER,
  budget,
  cardSection,
  cardStopId,
  editableDays,
  focusStop,
  lang,
  preset,
  seaBranchBudgets,
  settings,
  showToast,
  switchSeaBranch,
  type CardSection,
} from '../../application/state';
import { speakText } from '../../platform/speech';
import { IconCar, IconShip, IconTicket, IconVolume } from '../Icons';

export function DriverCardSheetContent({
  bigCard,
  onToggleBig,
  onClose,
}: {
  bigCard: boolean;
  onToggleBig: () => void;
  onClose: () => void;
}) {
  const L = lang.value;
  const sec = cardSection.value;
  const dStop = (cardStopId.value && PLANNER.getStop(cardStopId.value)) || focusStop.value;
  const pax = settings.value.party;
  const addr = dStop.address_zh || dStop.name_zh;
  const b = budget.value;
  const sb = seaBranchBudgets.value;

  const activeIds = new Set(editableDays.value.flat());
  const isCustom = preset.value === 'custom';
  const isMainRaft = activeIds.has('S08');
  const isTonightShore = !activeIds.has('S08') && preset.value !== 'windy' && (activeIds.has('S08a') || activeIds.has('S08b'));
  const isNoBoat = preset.value === 'windy';

  const sections: { id: CardSection; zh: string; en: string }[] = [
    { id: 'driver', zh: '给司机看', en: 'To Driver' },
    { id: 'order', zh: '英文点单', en: 'Order Food' },
    { id: 'ticket', zh: '护照购票', en: 'Passport & Tickets' },
    { id: 'ferry', zh: '确认回程 / 不坐船', en: 'Return Boat / No Boat' },
  ];

  const driverPhrases = [
    {
      tag: tx(L, ['给司机 / 问路', 'TO DRIVER']),
      zh:
        pax === 1
          ? `师傅您好，我这边 1 位，请送到「${addr}」，谢谢！`
          : `师傅您好，我们一共 ${pax} 位，请送到「${addr}」，谢谢！`,
      en:
        pax === 1
          ? `Hello driver, 1 passenger going to "${dStop.name_en}" (${addr}). Thank you!`
          : `Hello driver, ${pax} of us going to "${dStop.name_en}" (${addr}). Thank you!`,
    },
    {
      tag: tx(L, ['抵达提醒 / 下车点', 'DROP-OFF']),
      zh: `请问可以在「${dStop.name_zh}」正门或最近下客点停一下吗？非常感谢！`,
      en: `Could you drop ${pax === 1 ? 'me' : 'us'} off at the main entrance or nearest drop-off for "${dStop.name_en}"? Thank you!`,
    },
  ];

  const orderPhrases = [
    {
      tag: tx(L, ['先问清总价再下单', 'CONFIRM TOTAL FIRST']),
      zh: `老板您好！请问海鲜是按斤称还是按份算？下单前可以帮${pax === 1 ? '我' : '我们'}先写清楚总价吗？`,
      en: 'Hello! Is seafood priced by weight (jin) or per dish? Could you write down the total price before cooking?',
    },
    {
      tag: tx(L, ['陵水酸粉 / 夜市点单', 'ORDERING SUANFEN / SNACKS']),
      zh:
        pax === 1
          ? '请给我来 1 份陵水酸粉，少辣（或辣椒另放），不要香菜，谢谢！'
          : pax === 2
            ? '请给我们来 2 份陵水酸粉，一份微辣、一份不辣，不要香菜（或另放辣椒），谢谢！'
            : `请给我们来 ${pax} 份陵水酸粉，微辣和不辣各一半（或辣椒另放），不要香菜，谢谢！`,
      en:
        pax === 1
          ? 'Please give me 1 bowl of Lingshui sour rice noodles — mild (or chili on the side), no cilantro. Thank you!'
          : pax === 2
            ? 'Please give us 2 bowls of Lingshui sour rice noodles — one mild, one non-spicy, chili on the side. Thank you!'
            : `Please give us ${pax} bowls of Lingshui sour rice noodles — half mild, half non-spicy (chili on the side). Thank you!`,
    },
    {
      tag: tx(L, ['忌口 / 过敏提示', 'DIETARY / ALLERGY']),
      zh:
        pax === 1
          ? '请问这道菜里有花生、贝类或猪肉吗？我不太能吃辣，清淡一点就好。'
          : '请问这道菜里有花生、贝类或猪肉吗？我朋友不吃太辣，清淡一点就好。',
      en:
        pax === 1
          ? 'Does this dish contain peanuts, shellfish, or pork? I prefer mild / non-spicy food.'
          : 'Does this dish contain peanuts, shellfish, or pork? My friend prefers mild / non-spicy food.',
    },
  ];

  const ticketPhrases = [
    {
      tag: tx(L, ['景区窗口 · 护照购票', 'PASSPORT TICKETING']),
      zh: `您好，${pax === 1 ? '我持外国护照（原件）和黎安试验区在读证明' : '我朋友持外国护照（原件）和黎安试验区在读证明'}，请问可以现场窗口买票并验证入园吗？`,
      en:
        pax === 1
          ? 'Hello, I have a foreign passport (original) and Li’an campus enrolment letter. Can I buy & validate tickets at the counter?'
          : 'Hello, my friend has a foreign passport (original) and Li’an campus enrolment letter. Can we buy & validate tickets at the counter?',
    },
    {
      tag: tx(L, ['询问学生优惠资格', 'STUDENT DISCOUNT CHECK']),
      zh: `请问外国护照搭配中国高校学生证/在读证明，今天能否享受学生优惠价？如果不适用，${pax === 1 ? '我买成人票' : '我们买成人票'}。`,
      en: 'Does a foreign passport with a Chinese university student ID qualify for the student rate today? If not, adult tickets are fine.',
    },
  ];

  const ferryPhrases = [
    {
      tag: tx(L, ['17:00 前确认渔排回程船', 'CONFIRM 19:10 RETURN BOAT']),
      zh:
        pax === 1
          ? '您好，我这边 1 位（持外国护照）今晚想上渔排吃饭，请问几点从哪个码头接？19:10 返程船确定开吗？往返船费怎么算？'
          : `您好，我们 ${pax} 位今晚想上渔排吃饭（有外籍朋友持护照），请问几点从哪个码头接？19:10 返程船确定开吗？往返船费怎么算？`,
      en:
        pax === 1
          ? 'Hello, 1 guest (foreign passport holder) plans to dine on the rafts tonight. Which pier for pickup, is the 19:10 return boat confirmed, and what is the round-trip boat fee?'
          : `Hello, ${pax} of us (including a foreign passport holder) plan to dine on the rafts tonight. Which pier for pickup, is the 19:10 return boat confirmed, and what is the round-trip boat fee?`,
    },
    {
      tag: tx(L, ['确认分界洲/猴岛末班', 'CONFIRM LAST FERRY / CABLE']),
      zh: `请问今天天气正常吗？分界洲离岛末班船 / 猴岛末班缆车最晚几点？${pax === 1 ? '我' : '我们'}想提前留足时间。`,
      en: 'Is sea weather normal today? What is the actual last ferry off Fenjiezhou / last Monkey Island cable car today?',
    },
  ];

  const activePhrases =
    sec === 'driver'
      ? driverPhrases
      : sec === 'order'
        ? orderPhrases
        : sec === 'ticket'
          ? ticketPhrases
          : ferryPhrases;

  return (
    <div class="driver-sheet" data-roommate-hub>
      <h3 id="sheetTitle">
        <IconCar size={16} /> {tx(L, ['国际室友现场沟通卡', 'Roommate Quick-Talk & Help Card'])}
      </h3>

      <div class="dcard-tabs" role="tablist">
        {sections.map((s) => (
          <button
            key={s.id}
            type="button"
            role="tab"
            data-card-tab={s.id}
            class={sec === s.id ? 'on' : ''}
            onClick={() => (cardSection.value = s.id)}
          >
            {tx(L, [s.zh, s.en])}
          </button>
        ))}
      </div>

      <div class="dcard-bar">
        <button type="button" data-card-big onClick={onToggleBig}>
          {bigCard ? tx(L, ['标准字号', 'Normal Size']) : tx(L, ['放大递给对方看', 'Large Full-Screen Text'])}
        </button>
        <span class="mono dcard-cur-stop">{dStop.card_title_zh} · {pax}p</span>
      </div>

      {sec === 'driver' && (
        <div class="dcard-addr">
          <small>{tx(L, ['给司机看 · 目的地中文地址', 'SHOW DRIVER · CHINESE DESTINATION'])}</small>
          <div class="dcard-zh">{addr}</div>
          <div class="dcard-en">{dStop.name_en}</div>
          {dStop.coord.precision !== 'exact' && <div class="location-hint">
            {tx(L, ['图钉仅供参考，出发前请确认入口、集合点或接驳码头。', 'Reference pin only. Confirm the entrance or meeting point before leaving.'])}
          </div>}
        </div>
      )}

      {sec === 'ticket' && (
        <div class="rm-ticket-box" data-rm-ticket-guide>
          <div class="rmt-head">
            <IconTicket size={14} /> <b>{tx(L, ['外籍护照购票与学生证核实通道', 'Foreign Passport & Student Discount Verification'])}</b>
          </div>
          <ul>
            <li>
              <b>{tx(L, ['分界洲岛', 'Fenjiezhou Island'])}</b>：{tx(L, ['带护照原件走人工窗口；学生优惠估省 ¥56–81（外籍学生证资格未公示）。核实电话 ', 'Bring original passport for staffed counter; est. student saving ¥56–81 (unverified for foreign IDs). Call '])}
              <span class="mono">0898-31817777</span>
            </li>
            <li>
              <b>{tx(L, ['南湾猴岛', 'Nanwan Monkey Island'])}</b>：{tx(L, ['成人参考 ¥154 / 官网产品页学生价 ¥120（非窗口确认价）。核实电话 ', 'Adult ref ¥154 / online student listing ¥120 (confirm at counter). Call '])}
              <span class="mono">0898-83360902</span>
            </li>
            <li>
              <b>{tx(L, ['海南疍家博物馆', 'Tanka Museum'])}</b>：{tx(L, ['免费，公众号实名预约，外籍护照请先咨询登记方式。电话 ', 'Free; WeChat booking required — confirm foreign passport entry at '])}
              <span class="mono">0898-83363118</span>
            </li>
            <li>
              <b>{tx(L, ['必带四件套', 'Bring 4 items'])}</b>：{tx(L, ['护照原件 + 校园卡 + 英文在读证明 + 学院公章', 'Original Passport + Campus ID + Enrolment Letter + Official Seal'])}
            </li>
          </ul>
        </div>
      )}

      {sec === 'ferry' && (
        <div class="rm-ferry-box" data-rm-ferry-switch>
          <div class="rmt-head">
            <IconShip size={14} /> <b>{tx(L, ['回程船没确认 / 我不想坐船？一键切换', 'Return Boat Unconfirmed / Prefer No Boats?'])}</b>
          </div>
          <p class="rmf-note">
            {tx(L, [
              '渔排核实电话：蓝湾碧波 +86 133 8988 8456。若当天 17:00 前未确认 19:10 回程船，或不想坐船，可直接在此切换方案（预算、船班与核实清单将同步更新）：',
              'Raft contact: Lanwan Bibo +86 133 8988 8456. If the 19:10 return boat isn’t confirmed by 17:00, or if you prefer no boats, switch below (budget, ferry alerts & checklist sync live):',
            ])}
          </p>
          <div class="rmf-choices">
            <button
              type="button"
              data-sea-choice="main"
              class={isMainRaft ? 'on' : ''}
              onClick={() => {
                switchSeaBranch('main');
                onClose();
              }}
            >
              <b>{isCustom ? tx(L, ['保留当前路线', 'Keep Custom Plan']) : tx(L, ['保留原计划', 'Keep Plan'])}</b>
              <small>{sb.mainHasRafts ? tx(L, ['登渔排吃晚饭', 'Dine on floating rafts']) : tx(L, ['保留手动添加的站点', 'Keep your stops'])}</small>
              <span class="mono">{range(sb.main[0], sb.main[1])}</span>
            </button>
            <button
              type="button"
              data-sea-choice="tonight_shore"
              class={isTonightShore ? 'on' : ''}
              onClick={() => {
                switchSeaBranch('tonight_shore');
                onClose();
              }}
            >
              <b>{tx(L, ['今晚改在岸上吃', 'Eat Ashore Tonight'])}</b>
              <small>{tx(L, ['保留分界洲与其他行程，改看日落、逛夜市', 'Keep Fenjiezhou & other days; pier sunset + night market'])}</small>
              <span class="mono">{range(sb.tonight_shore[0], sb.tonight_shore[1])}</span>
            </button>
            <button
              type="button"
              data-sea-choice="alt"
              class={isNoBoat ? 'on' : ''}
              onClick={() => {
                switchSeaBranch('alt');
                onClose();
              }}
            >
              <b>{tx(L, ['全程不坐船 · 岸上吃货', 'No Boats All Trip'])}</b>
              <small>{tx(L, ['0 渡轮 0 索道，同步更新预算与清单', '0 ferries, 0 cableway; synced budget & checklist'])}</small>
              <span class="mono">{range(sb.alt[0], sb.alt[1])}</span>
            </button>
          </div>
          <div class="rmf-cur mono">
            {tx(L, ['当前人均预算', 'Current est. / pp'])}: <b>{range(b.lean.total, b.comfort.total)}</b>
          </div>
        </div>
      )}

      {activePhrases.map((ph, idx) => (
        <div key={`${sec}-${idx}`} class="dcard-phrase">
          <div class="dcard-tag">{ph.tag}</div>
          <div class="dcard-zh">{ph.zh}</div>
          <div class="dcard-en">{ph.en}</div>
          <button
            type="button"
            onClick={() => speakText(`dcard:${sec}:${idx}`, ph.zh, 'zh-CN', L, showToast)}
          >
            <IconVolume size={13} /> {tx(L, ['中文朗读', 'Speak Chinese'])}
          </button>
        </div>
      ))}
    </div>
  );
}
