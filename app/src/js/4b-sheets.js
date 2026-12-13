// ---------------------------------------------------------------- sheets: costs (two tiers + full range), checklist
function tierBar(cat, B) {
  const lo = B.lean.by_cat[cat], hi = B.comfort.by_cat[cat];
  const mx = Math.max(1, ...Object.values(B.comfort.by_cat));
  return `<span class="barw"><i style="left:0;width:${(lo / mx) * 100}%"></i><i class="span" style="left:${(lo / mx) * 100}%;width:${((hi - lo) / mx) * 100}%"></i></span>`;
}
function costSheet() {
  const L = state.lang, C = R.cost_summary.categories, T = M.tiers, sel = state.tier;
  const B = typeof computeBudget === 'function' ? computeBudget() : { lean: T.lean, comfort: T.comfort };
  const liveLegs = chain().filter((c) => c.type === 'leg').map((c) => c.x);
  let out = `<button class="x" data-close aria-label="close">×</button><h3 id="sheetTitle">${L === 'en' ? 'Cost sheet' : '花费清单'}${L === 'bi' ? '<span class="en">Cost sheet</span>' : ''}</h3>`;
  out += `<p class="lead">${esc(zh_en(T, 'formula'))}</p>`;
  out += `<div class="tiers"><button class="tier${sel === 'lean' ? ' on' : ''}" data-tier="lean"><small>${tx(['轻装', 'Lean'])}</small><b>¥${money(B.lean.total)}</b></button>
    <button class="tier${sel === 'comfort' ? ' on' : ''}" data-tier="comfort"><small>${tx(['舒适', 'Comfort'])}</small><b>¥${money(B.comfort.total)}</b></button>
    <div class="tier span"><small>${tx(['全区间', 'Full range'])}</small><b>${range(B.lean.total, B.comfort.total)}</b></div></div>`;
  out += `<p class="basis">${esc(zh_en(T, 'party'))} ${esc(zh_en(T, 'student_note'))}</p>`;
  const tmObj = typeof TRANSPORT_MODES !== 'undefined' ? (TRANSPORT_MODES[state.transport] || TRANSPORT_MODES.taxi) : { zh: '网约车', en: 'Ride-hail' };
  const modeDiff = state.transport !== 'taxi' || state.party !== 2;
  if (state.branch === 'alt' || state.skipped.size || modeDiff) {
    out += `<p class="basis">${state.branch === 'alt' ? tx(['当前行程包含岸上备选站。', 'Includes shoreline stops.']) : ''}` +
      `${modeDiff ? tx([` 当前按「${tmObj.zh} · ${state.party}人」重新核算路费与房费。`, ` Calculated for ${tmObj.en} · ${state.party} traveller(s).`]) : ''}` +
      `${state.skipped.size ? tx([` 已跳过 ${state.skipped.size} 站（仅扣除本站消费，车船段仍保守计入）。`, ` ${state.skipped.size} stop(s) skipped (on-site spend removed; transport kept).`]) : ''}</p>`;
  }
  for (const k of Object.keys(C)) {
    const c = C[k], v = B[sel].by_cat[k];
    let itemsHtml = '';
    if (state.customChain || modeDiff || state.branch === 'alt') {
      const list = [];
      const nodeLab = (n) => (!n ? '00' : n.id[0] === 'N' ? (L === 'en' ? 'Night ' : '宿') + n.id.slice(1) : n.no || (n.kind === 'gate' ? '▸' : '00'));
      for (const it of chain()) {
        if (it.type === 'leg' && k === 'transport') {
          const x = it.x; list.push({ label_zh: `${x.mode_zh} · ${nodeLab(byId[x.from])}→${nodeLab(byId[x.to])}`, label_en: `${x.mode_en} · ${nodeLab(byId[x.from])}→${nodeLab(byId[x.to])}`, min: x.cost.min, max: x.cost.max, confidence: x.cost.confidence });
        } else if (it.type === 'night' && k === 'lodging') {
          list.push({ label_zh: `${it.x.name_zh} (${state.party}人)`, label_en: `${it.x.name_en} (${state.party}p)`, min: it.x.cost.min, max: it.x.cost.max, confidence: it.x.cost.confidence });
        } else if (it.type === 'stop' && it.x.kind === 'stop' && !state.skipped.has(it.x.id)) {
          for (const co of it.x.costs || []) if ((co.category || 'tickets') === k) list.push({ label_zh: `${it.x.card_title_zh} · ${co.label_zh}`, label_en: `${it.x.card_title_en} · ${co.label_en}`, min: co.min, max: co.max, confidence: co.confidence, optional: co.optional });
        }
      }
      itemsHtml = list.map((i) => `<li class="${i.optional && sel === 'lean' ? 'skip' : ''}"><span>${esc(L === 'en' ? i.label_en : i.label_zh)}${i.optional ? ' <em>' + tx(['可选', 'optional']) + '</em>' : ''}</span><span>${i.confidence !== 'verified' ? badge(i.confidence) : ''}</span><span class="rg">${i.confidence === 'estimate' ? '≈' : ''}${range(i.min, i.max)}</span></li>`).join('');
    } else {
      itemsHtml = c.items.map((i) => {
        const sk = state.skipped.has(i.ref) || (state.branch === 'alt' && ['S08', 'L11', 'L12'].includes(i.ref));
        return `<li class="${(i.optional && sel === 'lean') || sk ? 'skip' : ''}"><span>${esc(L === 'en' ? i.label_en : i.label_zh)}${i.optional ? ' <em>' + tx(['可选', 'optional']) + '</em>' : ''}${sk ? ' <em>' + tx(UI.skippedStop) + '</em>' : ''}</span><span>${i.confidence !== 'verified' ? badge(i.confidence) : ''}</span><span class="rg">${i.confidence === 'estimate' ? '≈' : ''}${range(i.min, i.max)}</span></li>`;
      }).join('');
    }
    out += `<details class="cat"><summary><span class="nm">${bi(c.label_zh, c.label_en)}</span><span class="rg">¥${money(v)} <small>/ ${range(B.lean.by_cat[k], B.comfort.by_cat[k])}</small></span>${tierBar(k, B)}</summary><ul>${itemsHtml}</ul></details>`;
  }
  out += `<div class="sec"><h4>${tx(UI.legsTable)}</h4><div class="tablewrap"><table class="legs"><thead><tr><th>${L === 'en' ? 'TIME' : '时刻'}</th><th>${L === 'en' ? 'FROM → TO' : '起 → 止'}</th><th>${L === 'en' ? 'MODE' : '方式'}</th><th>${L === 'en' ? 'PLAN' : '计划'}</th><th>¥/${L === 'en' ? 'pp' : '人'}</th></tr></thead><tbody>`;
  for (const l of liveLegs) {
    const a = byId[l.from], b = byId[l.to], lab = (n) => (n.id[0] === 'N' ? (L === 'en' ? 'Night ' : '宿') + n.id.slice(1) : n.no || '▸'), c = l.cost;
    out += `<tr data-go="${l.id}"><td class="m">${fmtT(l.depart)}</td><td class="m">${lab(a)} → ${lab(b)}</td><td>${esc(L === 'en' ? l.mode_en : l.mode_zh)}</td><td class="m">${l.planned_min}′</td><td class="m">${c.max === 0 ? '0' : (c.confidence === 'estimate' ? '≈' : '') + range(c.min, c.max).slice(1)}</td></tr>`;
  }
  out += '</tbody></table></div></div>';
  if (typeof studentIdWidget === 'function') out += studentIdWidget();
  out += `<div class="chk-raw-wrap">`;
  const openFields = [];
  const addOpen = (kindZh, kindEn, labelZh, labelEn, basisZh, basisEn, goId) => {
    openFields.push({ kindZh, kindEn, labelZh, labelEn, basisZh, basisEn, goId });
  };
  for (const s of R.stops) {
    if (s.kind === 'stop') {
      if (s.hours && !['verified', 'likely'].includes(s.hours.confidence)) {
        addOpen('营业', 'Hours', s.card_title_zh, s.card_title_en, s.hours.basis_user_zh || s.hours.display_zh, s.hours.basis_user_en || s.hours.display_en, s.id);
      }
      for (const c of s.costs || []) {
        if (!['verified', 'likely'].includes(c.confidence)) {
          addOpen('开销', 'Cost', `${s.card_title_zh}·${c.label_zh}`, `${s.card_title_en} · ${c.label_en}`, c.basis_user_zh, c.basis_user_en, s.id);
        }
      }
    }
    if (s.coord && !['verified', 'likely'].includes(s.coord.confidence)) {
      addOpen('位置', 'Pin', s.card_title_zh || s.name_zh, s.card_title_en || s.name_en, s.coord.basis_user_zh, s.coord.basis_user_en, s.id);
    }
  }
  for (const l of R.legs) {
    if (l.mode !== 'walk' && l.cost && !['verified', 'likely'].includes(l.cost.confidence)) {
      const a = byId[l.from], b = byId[l.to];
      addOpen('路费', 'Fare', `${a ? a.card_title_zh : l.from}→${b ? b.card_title_zh : l.to}`, `${a ? a.card_title_en : l.from} → ${b ? b.card_title_en : l.to}`, l.cost.basis_user_zh, l.cost.basis_user_en, l.id);
    }
  }
  for (const n of R.nights) {
    if (n.coord && !['verified', 'likely'].includes(n.coord.confidence)) {
      addOpen('位置', 'Pin', n.name_zh, n.name_en, n.coord.basis_user_zh, n.coord.basis_user_en, n.id);
    }
    if (n.cost && !['verified', 'likely'].includes(n.cost.confidence)) {
      addOpen('住宿', 'Lodging', n.name_zh, n.name_en, n.cost.basis_user_zh, n.cost.basis_user_en, n.id);
    }
  }
  if (openFields.length) {
    out += `<details class="chk-raw"><summary>${tx([`展开 ${openFields.length} 项待核字段明细`, `View ${openFields.length} fields to verify`])}</summary><ul>` +
      openFields.map((o) => `<li><span class="chk-rk mono">${tx([o.kindZh, o.kindEn])}</span><button type="button" class="chk-rl" data-go="${esc(o.goId)}">${esc(L === 'en' ? o.labelEn : o.labelZh)}</button><small>${esc((L === 'en' ? o.basisEn : o.basisZh) || '')}</small></li>`).join('') +
      `</ul></details>`;
  }
  const prepItems = [
    ['住宿护照登记', 'Passport lodging check', '县城可先询陵水迎宾馆，新村可先询迎海酒店。两家均公开欢迎各国客人，订前确认护照登记、房态与价格。', 'Guesthouse of Lingshui and Yinghai Hotel list international guests as welcome. Confirm passport registration, availability and rates.'],
    ['外卡绑支付', 'Foreign card on Alipay / WeChat', '绝大多数摊位只收扫码；提前用护照和 Visa/Mastercard 绑定支付宝/微信（单笔免3%手续费上限 ¥200）。', 'Almost all stalls take QR pay only — bind Visa/Mastercard in Alipay & WeChat Pay ahead.'],
    ['备小额人民币现金', 'Small CNY cash', '海鲜早市渔民与老字号粉店偶有现金找零更顺，两人合备 ¥200–300 零钱。', 'Carry ¥200–300 in small notes for harbour morning stalls or no-signal backup.'],
    ['境外流量 / eSIM', 'Data / eSIM ready', '海岛码头及离线时也可靠本页兜底，有流量才能实时叫网约车。', 'Active mobile data is needed to hail cabs live (this map works offline if signal drops).'],
    ['打车与沟通递卡', 'Didi EN & Driver Card', '滴滴可切英文界面；不爱拼地址时点每站「出示给司机/老板」放大给本地人看。', 'Use Didi in English and tap Driver Card on any stop to show large Chinese text.'],
    ['实体护照购票', 'Physical passport at gates', '分界洲岛与南湾猴岛的外籍证件流程待确认。带好护照原件，提前向景区咨询。', 'Check passport ticketing with both parks in advance and carry the original document.'],
    ['紧急联络备忘', 'Emergency numbers', '报警 110 · 急救 120 · 海南旅游服务热线 12345 · 陵水县人民医院急诊 24h 接诊。', 'Police 110 · Ambulance 120 · Hainan Service Hotline 12345 · County Hospital ER 24h.'],
    ['海南免签政策提示', 'Hainan visa-free notice', '海南对多国实施免签入境便利（适用国家与停留天数以国家移民管理局最新公告为准）。', 'Check NIA official rules for eligible passports and stay limits under Hainan visa-free entry.'],
    ['防晒与防晕船', 'Sun & seasickness prep', '日间海面紫外线强、分界洲及渔排渡船约 15–20 分钟，敏感者提前备晕船贴或切「岸上方案」。', 'Bring reef-safe sunscreen; boat hops take 15–20 min (switch to Shoreline Plan in wind).'],
    ['离线备份船票', 'Save offline pass', '出发前点顶部「印一张船票」导出正反面 PNG 或保存本页至桌面，海岸无网照常查看。', 'Export the Boarding Pass PNGs or save this single HTML file locally before heading out.'],
  ];
  out += `<details class="rm-prep" open><summary>🌍 ${tx(['和国际室友一起核对的 10 件事', 'Foreign Roommate Pre-Trip 10 (Friction Checklist)'])}</summary><ol>` +
    prepItems.map(([tz, te, bz, be]) => `<li><b>${esc(tx([tz, te]))}</b><span>${esc(tx([bz, be]))}</span></li>`).join('') +
    `</ol></details>` +
    `<p class="chk-note">🔒 ${tx([
      '隐私与离线承诺：所有定位、行程编辑与明信片合成均仅在您的浏览器本机运行；页面通过 CSP（connect-src \'none\'）从技术层面确保不会上传任何个人数据。',
      'Privacy & offline guarantee: Geolocation, route editing and postcard rendering run locally in your browser only; Content Security Policy (connect-src \'none\') ensures zero data upload.',
    ])}</p></div>`;
  return out;
}
// the reader's own confirmations: session only, nothing is stored on the device
const ticked = new Set();
function chkProgress() {
  const tot = R.verify_checklist.length, n = R.verify_checklist.filter((c) => ticked.has(c.id)).length;
  return `<div class="chkprog"><span>${tx(['已确认的任务组', 'Task groups you confirmed'])} <b>${n}</b> / ${tot}</span><span class="vbar2"><i style="width:${(n / tot) * 100}%"></i></span></div>`;
}
function checkSheet() {
  const L = state.lang, V = M.verify;
  const hiCount = R.verify_checklist.filter((c) => c.impact === 'high').length;
  let out = `<button class="x" data-close aria-label="close">×</button><h3 id="sheetTitle">${L === 'en' ? 'Confirm before you go' : '出发前核实清单'}${L === 'bi' ? '<span class="en">Confirm before you go</span>' : ''}</h3>`;
  out += `<p class="lead">${tx(UI.checkLead)}</p><p class="basis">${esc(zh_en(V, 'line'))} · ${esc(zh_en(V, 'definition'))}</p>${chkProgress()}`;
  out += `<p class="chk-note">${tx([`清单按出行问题组织成 ${R.verify_checklist.length} 组核实任务。顶栏的 ${V.open} 项按路线数据字段计数，明细在清单底部。`, `Work through ${R.verify_checklist.length} groups of trip checks. The header counts ${V.open} individual route data fields, listed below the checklist.`])}</p>`;
  out += `<p class="chk-note">${tx([`先确认最上面 ${hiCount} 项红标（变动会影响后续整段行程），其余可边走边看。`, `Confirm the top ${hiCount} high-impact items first (they affect downstream stops); others can wait until arrival.`])}</p>`;
  const groups = [
    ['high', '🔴 优先确认 · 变动会影响后续行程（船班 / 门票 / 外宾住宿）', 'Priority · affects downstream schedule (ferries / tickets / passport stay)'],
    ['medium', '🟡 建议行前确认 · 场馆闭馆日与最新营业窗口', 'Recommended before leaving · closures & opening hours'],
    ['low', '⚪ 现场随看 · 餐饮价格与导航名称', 'Check on site · meal prices & pin names'],
  ];
  for (const [lvl, zhTitle, enTitle] of groups) {
    const items = R.verify_checklist.filter((c) => c.impact === lvl);
    if (!items.length) continue;
    out += `<div class="chk-sec ${lvl}">${tx([zhTitle, enTitle])}</div>`;
    for (const c of items) {
      const refs = c.refs.map((r) => `<button data-go="${r}" aria-label="${esc(r)}">${refLabel(r)}</button>`).join('');
      const on = ticked.has(c.id);
      const stCls = c.status || '';
      const stBadge = stCls === 'verified'
        ? `<span class="chk-st verified">✓ ${esc(c.checked_at || M.checked_at)} ${tx(['已核对来源', 'Source checked'])}</span>`
        : stCls === 'likely'
          ? `<span class="chk-st likely">≈ ${esc(c.checked_at || M.checked_at)} ${tx(['有新佐证', 'Sourced'])}</span>`
          : stCls === 'check'
            ? `<span class="chk-st check">☎ ${esc(c.checked_at || M.checked_at)} ${tx(['仍需电询', 'Call ahead'])}</span>`
            : '';
      const srcLink = c.source_url && !c.source_url.includes('so.toutiao.com/search')
        ? `<div class="chk-src">${tx(['依据：', 'Source: '])}<a href="${esc(c.source_url)}" target="_blank" rel="noopener noreferrer">${esc(c.source_title || c.source_url)} ↗</a></div>`
        : '';
      out += `<div class="chk${on ? ' done' : ''}"><div class="imp ${c.impact}">${tx(UI.impact[c.impact])}<div class="refs">${refs}</div></div><div>
        <div class="t">${L === 'en' ? esc(c.item_en) : esc(c.item_zh)}${L === 'bi' ? `<span class="en">${esc(c.item_en)}</span>` : ''}${stBadge}</div>
        <details class="check-evidence"><summary>${tx(['怎么核实？查看依据和联系方式', 'How to check and who to contact'])}</summary><div class="est-line">${tx(['核查记录', 'Verification notes'])} · ${esc(zh_en(c, 'our_estimate'))}</div>
        <div class="h">${esc(zh_en(c, 'how'))}</div>
        ${c.when_zh ? `<div class="h when">${esc(L === 'en' ? c.when_en : c.when_zh)}</div>` : ''}
        <div class="c">${esc(zh_en(c, 'channel'))}${srcLink}</div></details>
        <div class="tickrow"><label class="tick"><input type="checkbox" data-chk="${c.id}"${on ? ' checked' : ''}><span>${tx(['我已确认这一项', 'I have confirmed this'])}</span></label>
        ${c.leg ? `<button class="jump" data-leg="${c.leg}">${tx(['看这一段', 'Show this leg'])} →</button>` : ''}</div></div></div>`;
    }
  }
  out += `<div class="chk-raw-wrap">`;
  const openFields = [];
  const addOpen = (kindZh, kindEn, labelZh, labelEn, basisZh, basisEn, goId) => {
    openFields.push({ kindZh, kindEn, labelZh, labelEn, basisZh, basisEn, goId });
  };
  for (const s of R.stops) {
    if (s.kind === 'stop') {
      if (s.hours && !['verified', 'likely'].includes(s.hours.confidence)) {
        addOpen('营业', 'Hours', s.card_title_zh, s.card_title_en, s.hours.basis_user_zh || s.hours.display_zh, s.hours.basis_user_en || s.hours.display_en, s.id);
      }
      for (const c of s.costs || []) {
        if (!['verified', 'likely'].includes(c.confidence)) {
          addOpen('开销', 'Cost', `${s.card_title_zh}·${c.label_zh}`, `${s.card_title_en} · ${c.label_en}`, c.basis_user_zh, c.basis_user_en, s.id);
        }
      }
    }
    if (s.coord && !['verified', 'likely'].includes(s.coord.confidence)) {
      addOpen('位置', 'Pin', s.card_title_zh || s.name_zh, s.card_title_en || s.name_en, s.coord.basis_user_zh, s.coord.basis_user_en, s.id);
    }
  }
  for (const l of R.legs) {
    if (l.mode !== 'walk' && l.cost && !['verified', 'likely'].includes(l.cost.confidence)) {
      const a = byId[l.from], b = byId[l.to];
      addOpen('路费', 'Fare', `${a ? a.card_title_zh : l.from}→${b ? b.card_title_zh : l.to}`, `${a ? a.card_title_en : l.from} → ${b ? b.card_title_en : l.to}`, l.cost.basis_user_zh, l.cost.basis_user_en, l.id);
    }
  }
  for (const n of R.nights) {
    if (n.coord && !['verified', 'likely'].includes(n.coord.confidence)) {
      addOpen('位置', 'Pin', n.name_zh, n.name_en, n.coord.basis_user_zh, n.coord.basis_user_en, n.id);
    }
    if (n.cost && !['verified', 'likely'].includes(n.cost.confidence)) {
      addOpen('住宿', 'Lodging', n.name_zh, n.name_en, n.cost.basis_user_zh, n.cost.basis_user_en, n.id);
    }
  }
  if (openFields.length) {
    out += `<details class="chk-raw"><summary>${tx([`展开 ${openFields.length} 项待核字段明细`, `View ${openFields.length} fields to verify`])}</summary><ul>` +
      openFields.map((o) => `<li><span class="chk-rk mono">${tx([o.kindZh, o.kindEn])}</span><button type="button" class="chk-rl" data-go="${esc(o.goId)}">${esc(L === 'en' ? o.labelEn : o.labelZh)}</button><small>${esc((L === 'en' ? o.basisEn : o.basisZh) || '')}</small></li>`).join('') +
      `</ul></details>`;
  }
  const prepItems = [
    ['住宿护照登记', 'Passport lodging check', '县城可先询陵水迎宾馆，新村可先询迎海酒店。两家均公开欢迎各国客人，订前确认护照登记、房态与价格。', 'Guesthouse of Lingshui and Yinghai Hotel list international guests as welcome. Confirm passport registration, availability and rates.'],
    ['外卡绑支付', 'Foreign card on Alipay / WeChat', '绝大多数摊位只收扫码；提前用护照和 Visa/Mastercard 绑定支付宝/微信（单笔免3%手续费上限 ¥200）。', 'Almost all stalls take QR pay only — bind Visa/Mastercard in Alipay & WeChat Pay ahead.'],
    ['备小额人民币现金', 'Small CNY cash', '海鲜早市渔民与老字号粉店偶有现金找零更顺，两人合备 ¥200–300 零钱。', 'Carry ¥200–300 in small notes for harbour morning stalls or no-signal backup.'],
    ['境外流量 / eSIM', 'Data / eSIM ready', '海岛码头及离线时也可靠本页兜底，有流量才能实时叫网约车。', 'Active mobile data is needed to hail cabs live (this map works offline if signal drops).'],
    ['打车与沟通递卡', 'Didi EN & Driver Card', '滴滴可切英文界面；不爱拼地址时点每站「出示给司机/老板」放大给本地人看。', 'Use Didi in English and tap Driver Card on any stop to show large Chinese text.'],
    ['实体护照购票', 'Physical passport at gates', '分界洲岛与南湾猴岛的外籍证件流程待确认。带好护照原件，提前向景区咨询。', 'Check passport ticketing with both parks in advance and carry the original document.'],
    ['紧急联络备忘', 'Emergency numbers', '报警 110 · 急救 120 · 海南旅游服务热线 12345 · 陵水县人民医院急诊 24h 接诊。', 'Police 110 · Ambulance 120 · Hainan Service Hotline 12345 · County Hospital ER 24h.'],
    ['海南免签政策提示', 'Hainan visa-free notice', '海南对多国实施免签入境便利（适用国家与停留天数以国家移民管理局最新公告为准）。', 'Check NIA official rules for eligible passports and stay limits under Hainan visa-free entry.'],
    ['防晒与防晕船', 'Sun & seasickness prep', '日间海面紫外线强、分界洲及渔排渡船约 15–20 分钟，敏感者提前备晕船贴或切「岸上方案」。', 'Bring reef-safe sunscreen; boat hops take 15–20 min (switch to Shoreline Plan in wind).'],
    ['离线备份船票', 'Save offline pass', '出发前点顶部「印一张船票」导出正反面 PNG 或保存本页至桌面，海岸无网照常查看。', 'Export the Boarding Pass PNGs or save this single HTML file locally before heading out.'],
  ];
  out += `<details class="rm-prep" open><summary>🌍 ${tx(['和国际室友一起核对的 10 件事', 'Foreign Roommate Pre-Trip 10 (Friction Checklist)'])}</summary><ol>` +
    prepItems.map(([tz, te, bz, be]) => `<li><b>${esc(tx([tz, te]))}</b><span>${esc(tx([bz, be]))}</span></li>`).join('') +
    `</ol></details>` +
    `<p class="chk-note">🔒 ${tx([
      '隐私与离线承诺：所有定位、行程编辑与明信片合成均仅在您的浏览器本机运行；页面通过 CSP（connect-src \'none\'）从技术层面确保不会上传任何个人数据。',
      'Privacy & offline guarantee: Geolocation, route editing and postcard rendering run locally in your browser only; Content Security Policy (connect-src \'none\') ensures zero data upload.',
    ])}</p></div>`;
  return out;
}
function refLabel(r) {
  if (r[0] === 'L') return r;
  if (r[0] === 'N') return (state.lang === 'en' ? 'Night ' : '宿') + r.slice(1);
  const s = byId[r];
  return s.no || (s.kind === 'gate' ? '▸' : r);
}
// ---------------------------------------------------------------- top bar
function renderTop() {
  const L = state.lang, T = M.tiers, V = M.verify;
  const B = typeof computeBudget === 'function' ? computeBudget() : { lean: T.lean, comfort: T.comfort };
  const n = chain().filter((c) => c.type === 'stop' && c.x.kind === 'stop' && !state.skipped.has(c.x.id)).length;
  const tmObj = typeof TRANSPORT_MODES !== 'undefined' ? (TRANSPORT_MODES[state.transport] || TRANSPORT_MODES.taxi) : { zh: '网约车', en: 'Ride-hail', shortZh: '打车', shortEn: 'Cab' };
  const modeCustom = state.transport !== 'taxi' || state.party !== 2;
  const customNote = (state.preset!=='classic' || state.branch === 'alt' || state.skipped.size || modeCustom)
    ? [
        state.preset!=='classic' ? tx(({custom:UI.routeCustom,windy:UI.routeWindy,lighthouse:UI.routeLight})[state.preset]) : state.branch === 'alt' ? tx(['岸上晚餐', 'Shore dinner']) : '',
        modeCustom ? `${state.party}${tx(['人', 'p'])}·${tx([tmObj.shortZh, tmObj.shortEn])}` : '',
        state.skipped.size ? tx([`略 ${state.skipped.size} 站`, `-${state.skipped.size}`]) : '',
      ].filter(Boolean).join(' · ')
    : `${esc(zh_en(T, 'party'))} ${L === 'en' ? 'Full range' : '全区间'} ${range(B.lean.total, B.comfort.total)}`;
  $('#stats').innerHTML =
    `<div class="stat"><b>${n}</b><small>${L === 'en' ? 'stops · 2 nights' : '站 · 2 夜'}</small></div>` +
    `<button class="stat tiersbtn" id="statCost" title="${esc(zh_en(T, 'formula'))}"><b>${tx(['轻装', 'Lean'])} ¥${money(B.lean.total)} · ${tx(['舒适', 'Comfort'])} ¥${money(B.comfort.total)}</b><small>${customNote}</small></button>` +
    `<button class="stat ver" id="statVer" title="${esc(zh_en(V, 'definition'))}"><b>${V.firm} ${tx(['项有依据', 'sourced'])} · ${V.open} ${tx(['项待核', 'to confirm'])}</b><span class="vbar2"><i style="width:${(V.firm / V.total) * 100}%"></i></span></button>`;
  $('#btnPrint').textContent = tx(['印船票','Print pass']);
  $('#btnCost').textContent = tx(UI.cost);
  $('#btnCost').classList.toggle('on', state.sheet === 'cost');
  $('#prev').textContent = tx(UI.prev); $('#next').textContent = tx(UI.next); $('#zFit').textContent = tx(UI.fit);
  document.querySelectorAll('#langSeg button').forEach((b) => b.classList.toggle('on', b.dataset.l === L));
  $('#app').dataset.lang = L;
  document.documentElement.lang = L === 'en' ? 'en' : 'zh-CN';
  $('#statCost').onclick = () => openSheet('cost');
  $('#statVer').onclick = () => openSheet('check');
  $('#btnPrint').onclick = () => openSheet('pass');
}
function where() {
  const it = itemAt(state.t);
  if (it.type === 'leg') {
    const l = it.x, p = legProgress(l, state.t), a = ll(byId[l.from]), b = ll(byId[l.to]);
    return [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p];
  }
  return ll(it.x);
}
function updateClock() {
  $('#clock').textContent = fmtT(state.t);
  const it = itemAt(state.t), ph = phaseName(state.t);
  let s;
  if (it.type === 'leg') s = `${tx(UI.enroute)} · ${state.lang === 'en' ? it.x.mode_en : it.x.mode_zh}`;
  else if (it.type === 'night') s = `${tx(UI.sleeping)} · ${state.lang === 'en' ? it.x.name_en : it.x.name_zh}`;
  else s = `${it.x.no ? it.x.no + ' · ' : ''}${nameOf(it.x)}`;
  $('#nowline').textContent = tx(ph) + ' · ' + s;
  const [lng, lat] = where();
  $('#pos').textContent = dm(lat, 'N', 'S') + ' ' + dm(lng, 'E', 'W');
  const tr = $('#track');
  if (tr) { tr.setAttribute('aria-valuenow', Math.round(state.t)); tr.setAttribute('aria-valuetext', fmtT(state.t) + ' · ' + s); }
}
