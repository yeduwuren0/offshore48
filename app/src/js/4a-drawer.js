// ---------------------------------------------------------------- stop drawer content
const fmtMin = (m) => (m == null ? '' : m + ' min');
function focusItem() {
  const it = itemAt(state.t);
  if (it.type === 'leg') return byId[it.x.to];
  return it.x;
}
// status chip: distinguishes expected-open / open / closing soon / last entry passed / closed (Sol M2)
function statusChip(s) {
  if (s.kind === 'origin' || s.kind === 'end') return '';
  const st = stopStatus(s, state.t), en = state.lang === 'en';
  const when = (t) => {
    const same = dayOf(t) === dayOf(state.t), next = dayOf(t) === dayOf(state.t) + 1;
    return (same ? tx(['今日', 'today']) : next ? tx(['明日', 'tomorrow']) : DAYS[dayOf(t)]) + ' ' + hhmm(t);
  };
  if (st.kind === 'closed') return `<span class="chip closed">${ico('lock')}${tx(['此刻已打烊', 'Closed now'])}${st.next != null ? ' · ' + when(st.next) + (en ? ' reopens' : ' 再开') : ''}</span>`;
  if (st.kind === 'lastEntry') return `<span class="chip closed">${ico('lock')}${tx(['已过停止入场时间', 'Last entry has passed'])}</span>`;
  if (st.sub) return `<span class="chip soon"><i class="d"></i>${tx(['场地开放', 'Place open'])} · ${esc(en ? st.sub.label_en : st.sub.label_zh)}${tx(['预计已收', ' probably closed'])}</span>`;
  if (st.soon) return `<span class="chip soon"><i class="d"></i>${Math.max(1, Math.round(st.closeIn))} ${tx(['分钟后打烊', 'min to closing'])}</span>`;
  if (st.kind === 'expected') return `<span class="chip est"><i class="d"></i>${tx(['预计营业（估计时段）', 'Expected open (estimated hours)'])}</span>`;
  return `<span class="chip open"><i class="d"></i>${tx(['此刻营业中', 'Open now'])}</span>`;
}
function hoursLine(s) {
  if (s.kind === 'origin' || s.kind === 'end') return '';
  const h = s.hours, arrOpen = openAt(h, s.arrive), sure = h.confidence === 'verified' || h.confidence === 'likely';
  const tick = arrOpen ? (sure ? `<span class="ok">${tx(['到达时在营业时间内 ✓', 'Open on arrival ✓'])}</span>` : `<span class="soft">${tx(['按估计时段，到达时应在营业', 'Inside the estimated hours on arrival'])}</span>`) : '';
  return `<div class="hoursline">${tx(UI.hours)} · ${esc(zh_en(h, 'display'))} ${sure ? '' : badge(h.confidence)} ${tick}</div>`;
}
function posCard(n) {
  const c = n.coord, sys = state.coord, v = c[sys], v84 = c.wgs84, exact = c.precision === 'exact';
  const body = exact ? `<div class="v small">${v.lat.toFixed(5)}°N<br>${v.lng.toFixed(5)}°E</div>`
    : `<div class="v small soft">${tx(['约 · 近似位置', '≈ approximate'])}<br>${v.lat.toFixed(3)}°N ${v.lng.toFixed(3)}°E</div>`;
  const addr = n.address_zh ? `<div class="s addr">${esc(state.lang === 'en' ? n.address_en : n.address_zh)}</div>` : '';
  // Direct real-map launch: exact/street pins go to GCJ-02 marker; areas search by verified address/name; plus direct OSM coordinate view
  const g = c.gcj02, nm = encodeURIComponent(n.address_zh || n.name_zh || '');
  const kw = encodeURIComponent('海南陵水 ' + (n.address_zh || n.name_zh || ''));
  const amapUrl = (c.precision === 'exact' || c.precision === 'street')
    ? `https://uri.amap.com/marker?position=${g.lng},${g.lat}&name=${nm}&src=offshore48&coordinate=gaode&callnative=1`
    : `https://uri.amap.com/search?keyword=${kw}&city=469028&src=offshore48&callnative=1`;
  const osmUrl = `https://www.openstreetmap.org/?mlat=${v84.lat.toFixed(5)}&mlon=${v84.lng.toFixed(5)}#map=16/${v84.lat.toFixed(5)}/${v84.lng.toFixed(5)}`;
  const nav = `<a class="navlink" target="_blank" rel="noopener noreferrer" href="${amapUrl}">${tx(['高德实时导航', 'Amap live'])} ↗</a>` +
    `<a class="navlink" style="margin-left:8px" target="_blank" rel="noopener noreferrer" href="${osmUrl}">${tx(['OSM 实景', 'OSM map'])} ↗</a>`;
  return `<div class="card"><div class="k">${ico('pin')}${tx(UI.coord)}</div>${body}${approxTag(c.precision)}
    <div class="csw"><button data-cs="wgs84" class="${sys === 'wgs84' ? 'on' : ''}">WGS84</button><button data-cs="gcj02" class="${sys === 'gcj02' ? 'on' : ''}">GCJ-02</button></div>${addr}${nav}</div>`;
}
function legCard(l) {
  if (!l) return `<div class="card"><div class="k">${ico('taxi')}${tx(UI.lastLeg)}</div><div class="v">—</div><div class="s">${tx(['出发点', 'Starting point'])}</div></div>`;
  const c = l.cost, est = c.confidence === 'estimate' ? `<span class="est" title="${esc(zh_en(c, 'basis_user'))}">≈</span>` : '';
  const v = c.max === 0 ? tx(['免费', 'Free']) : est + range(c.min, c.max);
  return `<div class="card"><div class="k">${ico(modeIcon(l.mode))}${tx(UI.lastLeg)}</div><div class="v">${v}</div>
    <div class="s">${esc(state.lang === 'en' ? l.mode_en : l.mode_zh)} · ${tx(UI.planned)} <span class="live-min" data-leg="${l.id}">${l.planned_min}</span> min</div></div>`;
}
function spendCard(s) {
  const mn = s.costs.reduce((a, c) => a + c.min, 0), mx = s.costs.reduce((a, c) => a + c.max, 0), anyEst = s.costs.some((c) => c.confidence === 'estimate');
  const v = s.costs.length ? (anyEst ? '≈' : '') + range(mn, mx) : '¥0';
  const sub = s.costs.map((c) => (state.lang === 'en' ? c.label_en : c.label_zh)).join(' + ') || '—';
  return `<div class="card"><div class="k">${ico('coin')}${tx(UI.here)}</div><div class="v">${v}</div><div class="s">${esc(sub)}</div></div>`;
}
const sec = (title, body) => `<div class="sec"><h4>${title}</h4>${body}</div>`;
function transportStripHtml(l) {
  if (!l || typeof TRANSPORT_MODES === 'undefined') return '';
  const modes = ['taxi', 'car', 'bus', 'ebike'];
  const paxList = [1, 2, 4];
  const mBtns = modes.map((k) => {
    const m = TRANSPORT_MODES[k];
    return `<button type="button" class="${state.transport === k ? 'on' : ''}" data-set-transport="${k}">${tx([m.shortZh, m.shortEn])}</button>`;
  }).join('');
  const pBtns = paxList.map((n) => `<button type="button" class="${state.party === n ? 'on' : ''}" data-set-party="${n}">${n}${tx(['人', 'p'])}</button>`).join('');
  return `<div class="tr-bar">` +
    `<div class="tr-grp" role="group" aria-label="${tx(['出行方式', 'Transport mode'])}">${mBtns}</div>` +
    `<div class="tr-pax" role="group" aria-label="${tx(['同行人数', 'Party size'])}">${pBtns}</div>` +
  `</div>`;
}
function legDetail(l) {
  if (!l) return '';
  const sc = l.schedule ? `<p class="basis"><b>${tx(['班次', 'Schedule'])}</b> · ${badge(l.schedule.status)} ${esc(state.lang === 'en' ? l.schedule.en : l.schedule.zh)}</p>` : '';
  const note = (state.lang === 'en' ? l.note_en : l.note_zh) ? `<p class="guide ${state.lang === 'en' ? 'en' : ''}">${esc(state.lang === 'en' ? l.note_en : l.note_zh)}</p>` : '';
  const srcs = (l.sources || []).map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a> · ${esc(x.accessed)}</li>`).join('');
  const srcBox = srcs ? `<details class="more legsrc"><summary>${tx(['交通费用出处', 'Fare sources'])} (${l.sources.length})</summary><ul class="srcs">${srcs}</ul></details>` : '';
  return `<div class="legdetail">${transportStripHtml(l)}<p class="basis"><b>${esc(state.lang === 'en' ? l.mode_en : l.mode_zh)}</b> · ${esc(zh_en(l.cost, 'basis_user'))}</p>${sc}${note}${srcBox}</div>`;
}
function stopScenicBanner(s) {
  if (!s || !s.coord) return '';
  const v = s.coord.wgs84;
  const tag = s.view_sunset
    ? `☀ ${SUN_DAYS[dayOf(s.arrive)].sunset} ${tx(['日落窗', 'SUNSET'])}`
    : s.kind === 'gate'
      ? `⚓ ${tx(['换乘闸口', 'TRANSFER'])}`
      : `${tx(['实景 · ', 'AERIAL · '])}${s.no ? '#' + s.no : tx(['起点', 'START'])}`;
  return `<div class="scenic-banner" data-aerial-stop="${s.id}">` +
    `<canvas class="scenic-cv" width="440" height="96" aria-hidden="true"></canvas>` +
    `<div class="scenic-hud mono"><span class="sc-coord">${esc(dm(v.lat, 'N', 'S'))} ${esc(dm(v.lng, 'E', 'W'))}</span><span class="sc-tag">${esc(tag)}</span></div>` +
  `</div>`;
}
function refreshScenicCanvas() {
  if (typeof paintStopAerial !== 'function') return;
  document.querySelectorAll('#drawer [data-aerial-stop]').forEach((host) => {
    const s = byId[host.dataset.aerialStop];
    const cv = host.matches('canvas') ? host : host.querySelector('.scenic-cv');
    if (s && cv) paintStopAerial(cv, s);
  });
}
function stopView(s) {
  const L = state.lang, it = itemAt(state.t), l = legInto(s.id), gate = s.kind === 'gate';
  let out = stopScenicBanner(s);
  if (it.type === 'leg') {
    out += `<div class="enroute">${ico(modeIcon(it.x.mode))}<span>${tx(UI.enroute)} · ${esc(L === 'en' ? it.x.mode_en : it.x.mode_zh)}</span><b id="enroutePct" style="margin-left:auto">${Math.round(legProgress(it.x, state.t) * 100)}%</b></div>`;
  }
  const num = s.no ? stopNo(s) : ico('anchor').replace('class="ico"', 'class="ico big"');
  out += `<div class="st-head"><div class="st-no">${num}</div><div class="st-name">
      ${L !== 'en' ? `<h2>${esc(s.name_zh)}</h2>` : ''}${L !== 'zh' ? `<div class="en-t">${esc(s.name_en)}</div>` : ''}</div></div>`;
  const span = s.arrive === s.depart ? fmtT(s.arrive) : `${fmtT(s.arrive)}–${hhmm(s.depart)}`;
  const skip = state.skipped.has(s.id), imp = typeof delayImpactFor === 'function' ? delayImpactFor(s.id) : null;
  const skipBtn = s.kind === 'stop' ? `<button class="skipbtn${skip ? ' skipped' : ''}" data-skip="${s.id}">${skip ? tx(UI.restoreStop) : '✓ ' + tx(UI.inRoute)}</button>` : '';
  const hasStamp = state.stamped && state.stamped.has(s.id);
  const stampBtn = `<button type="button" class="stampbtn${hasStamp ? ' done' : ''}" data-stamp="${s.id}" aria-pressed="${hasStamp}" title="${tx(['点击切换或取消盖章', 'Click to stamp or undo'])}">${hasStamp ? tx(['✓ 已盖章 · 取消', '✓ Stamped · Undo']) : '★ ' + tx(UI.stampBtn)}</button>`;
  out += `<div class="when"><span class="chip mono">${span}</span><span id="statusChip">${statusChip(s)}</span>${gate ? `<span class="chip">${tx(UI.gate)}</span>` : ''}${stampBtn}${skipBtn}</div>`;
  const showVoice = !gate && (s.one_liner_zh || s.one_liner_en);
  if (showVoice || s.kind === 'stop' || s.kind === 'gate') {
    const spZ = typeof _speakingKey !== 'undefined' && _speakingKey === s.id + ':zh';
    const spE = typeof _speakingKey !== 'undefined' && _speakingKey === s.id + ':en';
    const voiceBtns = showVoice
      ? `<span class="vb-lbl mono">🎙 ${tx(['导览', 'VOICE'])}</span>` +
        `<button class="voice-btn${spZ ? ' on' : ''}" data-voice="${s.id}:zh">ZH ${spZ ? '■' : '▶'}</button>` +
        `<button class="voice-btn${spE ? ' on' : ''}" data-voice="${s.id}:en">EN ${spE ? '■' : '▶'}</button>`
      : `<span class="vb-lbl mono">${tx(['沟通递卡', 'PHRASE CARD'])}</span>`;
    const cardBtn = `<button type="button" class="dcard-trigger" data-driver-card="${s.id}">🪧 ${tx(['出示给司机/老板', 'Driver Card'])}</button>`;
    out += `<div class="voice-bar">${voiceBtns}${cardBtn}</div>`;
  }
  if (state.delay > 0 && s.kind === 'stop') {
    const arr2 = fmtT(s.arrive + state.delay);
    if (imp) out += `<div class="delay-alert ${imp.kind}"><b>+${state.delay}m</b> · ${esc(L === 'en' ? imp.en : imp.zh)}</div>`;
    else out += `<div class="delay-alert ok"><b>+${state.delay}m</b> · ${tx([`顺延至 ${arr2} 到达，仍在营业窗口内`, `Shifted to ${arr2}, still inside hours`])}</div>`;
  }
  if (s.branch) {
    out += `<div class="branchbar"><span>${tx(['周六海况', 'Saturday sea'])}</span>` +
      `<button data-branch="main" class="${state.branch === 'main' ? 'on' : ''}">${tx(UI.seaCalm)}</button>` +
      `<button data-branch="alt" class="${state.branch === 'alt' ? 'on' : ''}">${tx(UI.seaWind)}</button></div>`;
  }
  out += hoursLine(s);
  if (!gate && s.kind === 'stop' && (s.roommate_en || s.guide_zh)) {
    const locTip = (state.lang === 'en' ? s.guide_en : s.guide_zh).split(/[。！.!？?]/)[0];
    const rmTxt = s.roommate_en || s.one_liner_en || '';
    const mn = s.costs.reduce((a, c) => a + c.min, 0), mx = s.costs.reduce((a, c) => a + c.max, 0);
    const usd = mx > 0 ? `<span class="duo-usd">¥${mn}${mx > mn ? '–' + mx : ''} ≈ $${Math.round(mn / 7.25)}${mx > mn ? '–$' + Math.round(mx / 7.25) : ''}</span>` : `<span class="duo-usd">Free</span>`;
    const friction = {
      S05: ['外宾提示：老店扫码为主，提前绑好支付宝/微信外卡或备 ¥30 现金', 'Amara tip: QR pay or cash only — link foreign card in Alipay first'],
      S06: ['外宾提示：线上常限身份证，持护照原件到牛岭码头窗口购票', 'Amara tip: OTA needs Chinese ID — bring passport to pier ticket window'],
      S08: ['外宾提示：海鲜多按「斤 (500g)」报价，下单前一定问清单价再加工', 'Amara tip: Seafood is priced per jin (500g) — confirm price before cooking'],
      S11: ['外宾提示：景区窗口持护照购买，国际学生证是否半价现场先问', 'Amara tip: Buy with passport at counter; ask if foreign student ID qualifies'],
    }[s.id];
    out += `<div class="duo-chat">` +
      (locTip ? `<div class="duo-row"><span class="duo-av loc">${tx(['向导', 'Local'])}</span><div class="duo-msg">${esc(locTip)}${usd}</div></div>` : '') +
      (rmTxt ? `<div class="duo-row"><span class="duo-av rm">${tx(['Amara·室友', 'Amara·Roomie'])}</span><div class="duo-msg en">“${esc(rmTxt.split(/[.!]/)[0].trim())}.”${friction ? `<div class="duo-fric">${esc(tx(friction))}</div>` : ''}</div></div>` : '') +
    `</div>`;
  }
  out += `<div class="cards">${legCard(l)}${gate ? '' : spendCard(s)}${posCard(s)}</div>`;
  out += legDetail(l);
  if (gate) {
    out += sec(tx(['这里要做什么', 'What happens here']), `<p class="guide ${L === 'en' ? 'en' : ''}">${esc(L === 'en' ? s.transfer_note_en : s.transfer_note_zh)}</p>`);
  } else {
    if (L !== 'en' && s.one_liner_zh) out += `<p class="one">${esc(s.one_liner_zh)}</p>`;
    if (L !== 'zh' && s.one_liner_en) out += `<p class="one en">${esc(s.one_liner_en)}</p>`;
    out += sec(tx(UI.guide), L === 'en' ? `<p class="guide en">${esc(s.guide_en)}</p>` : `<p class="guide">${esc(s.guide_zh)}</p>`);
    const tag = s.culture_tag ? `<button class="tag" aria-expanded="false" data-tag>${esc(s.culture_tag.en)} · ${esc(s.culture_tag.zh)}</button><div class="gloss" hidden>${esc(s.culture_tag.gloss_en)}</div>` : '';
    if (s.roommate_en) out += sec(tx(UI.note), `<div class="note"><p>${esc(s.roommate_en)}</p>${tag}<div class="sig"><span>${tx(UI.roommateSig)}</span><span>${s.no || ''}</span></div></div>`);
    const ethics = {
      S11: ['不投喂猕猴、不强行凑近合影，保持安全距离；若有动物表演可自主选择不观看。', 'Do not feed or pose closely with wild macaques; you may skip animal shows if uncomfortable.'],
      S08: ['渔排上有常住渔民家庭，拍人物前请先微笑征得同意；拒买砗磲、珊瑚、玳瑁等保护制品（出境违法）。', 'Families live on these rafts — ask before photographing people, and never buy giant clam/coral/tortoiseshell souvenirs.'],
      S08a: ['渔港拍摄人物请先礼貌示意；注意潮水湿滑，勿随手将塑料垃圾丢入潟湖。', 'Ask politely before photographing fishers along the pier and keep plastics out of the lagoon.'],
      S01: ['欣赏或选购黎锦时可请教手工织造与机织区别，尊重手艺人定价。', 'Ask kindly about hand-loomed vs machine-woven Li brocade and respect artisan pricing.'],
    }[s.id];
    if (ethics) {
      out += `<div class="eth-box"><b>🌿 ${tx(['负责任与文化礼仪提示', 'Respectful Travel Note'])}</b><p>${esc(tx(ethics))}</p></div>`;
    }
    if (s.costs.length) {
      const rows = s.costs.map((c) => `<li><span>${esc(L === 'en' ? c.label_en : c.label_zh)} ${c.confidence !== 'verified' ? badge(c.confidence) : ''}</span><span>${c.confidence === 'estimate' ? '≈' : ''}${range(c.min, c.max)}</span></li>`).join('');
      const bases = s.costs.map((c) => `<p class="basis">${esc(zh_en(c, 'basis_user'))}${c.student_save ? ' <em>' + esc(L === 'en' ? c.student_save.en : c.student_save.zh) + '</em>' : ''}</p>`).join('');
      out += sec(tx(UI.costs), `<ul class="costlist">${rows}</ul>${bases}`);
    }
  }
  out += footnote(s, l);
  out += navRow(s);
  return out;
}
function footnote(n, l) {
  const L = state.lang, c = n.coord, cf = n.kind === 'gate' ? n.hours.confidence : n.poi_confidence || n.cost.confidence;
  const srcs = (n.sources || []).map((x) => `<li><a href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">${esc(x.title)}</a> · ${esc(x.accessed)}</li>`).join('');
  const hrs = n.hours ? `<p class="basis"><b>${tx(UI.hours)}</b> · ${esc(zh_en(n.hours, 'basis_user'))}</p>` : '';
  const exact = c.precision === 'exact';
  const coords = `<p class="basis"><b>${tx(UI.coord)}</b> · ${esc(tx(PREC[c.precision]))} · ${esc(zh_en(c, 'basis_user'))}${exact ? `<br><span class="mono">WGS84 ${c.wgs84.lat}, ${c.wgs84.lng} · GCJ-02 ${c.gcj02.lat}, ${c.gcj02.lng}</span>` : ''}</p>`;
  const badgeTxt = exact ? badge(cf) : `<span class="badge estimate">${esc(tx(['≈ 位置示意', '≈ Indicative position']))}</span>`;
  const issueTitle = encodeURIComponent(`[现场纠错] ${n.no || n.id} ${n.name_zh || ''}`.trim());
  const issueBody = encodeURIComponent(`站点：${n.name_zh || ''} (${n.id})\n坐标：${c.wgs84.lat.toFixed(5)}, ${c.wgs84.lng.toFixed(5)}\n需更新的信息（营业时间/票价/末班船/位置）：\n`);
  const fbUrl = `https://github.com/yeduwuren0/offshore48/issues/new?title=${issueTitle}&body=${issueBody}`;
  return `<div class="foot"><div class="vbar">${badgeTxt}<span>${tx(UI.checked)} ${esc(n.checked_at || M.checked_at)}</span><a class="fb-link" href="${fbUrl}" target="_blank" rel="noopener noreferrer">📍 ${tx(['现场信息有变？反馈纠错', 'Report field update'])} ↗</a></div>
    <details class="more"><summary>${tx(UI.sources)}</summary><ul class="srcs">${srcs}</ul>${hrs}${coords}</details></div>`;
}
function navRow(n) {
  const list = chain().map((c) => c.x).filter((x) => numbered(x) && x.kind !== 'end' && x.no || x.kind === 'end'), i = list.findIndex((s) => s.id === n.id);
  const pv = i > 0 ? list[i - 1] : null, nx = i >= 0 && i < list.length - 1 ? list[i + 1] : null;
  const lab = (s) => `${s.kind === 'end' ? '00' : s.no} ${esc(nameOf(s))}`;
  return `<div class="navrow">${pv ? `<button data-go="${pv.id}">← ${lab(pv)}</button>` : '<span></span>'}${nx ? `<button data-go="${nx.id}">${lab(nx)} →</button>` : '<span></span>'}</div>`;
}
function nightView(n) {
  const L = state.lang, c = n.cost, l = legInto(n.id);
  let out = `<div class="st-head"><div class="st-no">${ico('moon').replace('class="ico"', 'class="ico big"')}</div><div class="st-name">
    ${L !== 'en' ? `<h2>${esc(n.name_zh)}</h2>` : ''}${L !== 'zh' ? `<div class="en-t">${esc(n.name_en)}</div>` : ''}</div></div>
    <div class="when"><span class="chip mono">${fmtT(n.start)} → ${fmtT(n.end)}</span></div>
    <div class="cards">${legCard(l)}<div class="card"><div class="k">${ico('coin')}${tx(['住宿', 'Lodging'])}</div><div class="v">≈${range(c.min, c.max)}</div><div class="s">${esc(zh_en(n, 'tier'))}</div></div>${posCard(n)}</div>
    ${l ? transportStripHtml(l) : ''}
    <p class="${L === 'en' ? 'one en' : 'one'}">${esc(L === 'en' ? n.note_en : n.note_zh)}</p>
    <p class="basis">${esc(zh_en(c, 'basis_user'))}</p>`;
  return out + footnote(n, l);
}
function logView() {
  const L = state.lang, T = M.tiers;
  let out = `<div class="log"><h3>${L === 'en' ? 'Offshore 48 Hours' : '离岸48小时'}</h3>`;
  out += typeof drawerMissionStrip === 'function' ? drawerMissionStrip() : '';
  out += L === 'bi' ? `<p style="margin:4px 0 2px">${esc(M.subtitle_zh)}</p><div class="sub">${esc(M.subtitle_en)}</div>` : `<div class="sub">${esc(L === 'zh' ? M.subtitle_zh : M.subtitle_en)}</div>`;
  out += `<p class="party">${tx(UI.party)}</p>`;
  if (POIS.length) {
    out += `<div class="log-actions"><button class="log-opt" data-opt-route>✦ ${tx(['智能顺路优化', 'Smart optimize'])}</button>` +
      (state.preset !== 'classic' ? `<button class="log-opt" data-preset="classic">${tx(UI.resetPreset)}</button>` : '') + `</div>`;
  }
  const activeStops = chain().filter((c) => c.type === 'stop' && c.x.kind === 'stop' && !state.skipped.has(c.x.id));
  if (!activeStops.length) {
    out += `<div class="empty-route"><p>${esc(tx(UI.emptyRoute))}</p><button class="btn pri" data-reset-skip>${tx(UI.resetRoute)}</button></div>`;
  } else if (state.skipped.size) {
    out += `<div class="skip-summary"><span>${tx([`已跳过 ${state.skipped.size} 站`, `${state.skipped.size} skipped`])}</span><button data-reset-skip>${tx(UI.resetRoute)}</button></div>`;
  }
  out += `<div class="log-scroll-hint">↓ ${tx(['向下滚动翻阅三天画报，左侧海图自动跟随聚焦当天航线', 'Scroll through the 3 chapters below — the map glides along each day'])}</div>`;
  const chapters = [
    { anchor: 'S02', zh: '周五 · 黎安看日落', en: "Friday · Li'an Sunset", subZh: '海归小镇 → 非遗黎锦 → 潟湖落日 → 滨河南夜市', subEn: 'Returnee Town · Li Brocade · Lagoon Sunset · Night Market' },
    { anchor: 'S08', zh: '周六 · 坐船上岛', en: 'Saturday · Island & Rafts', subZh: '陵水酸粉 → 分界洲岛（18:30 末班）→ 疍家渔排入夜点灯', subEn: 'Sour Noodles · Fenjiezhou (18:30 cutoff) · Tanka Raft Lights' },
    { anchor: 'S10', zh: '周日 · 清晨逛渔港', en: 'Sunday · Harbor & Cableway', subZh: '渔港海鲜早市 → 南湾猴岛跨海索道 → 回到黎安校园', subEn: 'Fish Port Market · Monkey Is. Cableway · Back to Campus' },
  ];
  const cur = itemAt(state.t);
  for (let d = 0; d < 3; d++) {
    const ch = chapters[d];
    const dayCount = chain().filter((c) => dayOf(c.a) === d && c.type === 'stop' && c.x.kind === 'stop').length;
    const isAct = state.scrollDay === d;
    out += `<div class="day${isAct ? ' active-day' : ''}" data-day="${d}">` +
      `<button type="button" class="day-hero" data-focus-day="${d}" aria-label="${esc(tx([ch.zh, ch.en]))}">` +
        `<canvas class="scenic-cv day-cv" width="440" height="84" data-aerial-stop="${ch.anchor}" aria-hidden="true"></canvas>` +
        `<div class="dh-scrim"></div>` +
        `<div class="dh-body">` +
          `<div class="dh-top mono"><span>DAY ${d + 1} · ${DAYS[d]} ${DATES[d]}</span><span>${dayCount} ${tx(['站', 'STOPS'])}</span></div>` +
          `<div class="dh-title">${tx([ch.zh, ch.en])}</div>` +
          `<div class="dh-sub">${tx([ch.subZh, ch.subEn])}</div>` +
        `</div>` +
      `</button>`;
    for (const it of chain()) {
      if (dayOf(it.a) !== d || it.type === 'gate') continue;
      const cl = it === cur ? ' cur' : '';
      if (it.type === 'stop') {
        const s = it.x, sk = state.skipped.has(s.id) ? ' skipped' : '';
        const ops = s.kind === 'stop' ? `<span class="li-ops"><button data-ed="${s.id}:up" aria-label="move up">↑</button><button data-ed="${s.id}:dn" aria-label="move down">↓</button><button data-ed="${s.id}:del" aria-label="remove">×</button></span>` : '';
        out += `<div class="li-row">${`<button class="li${cl}${sk}" data-go="${s.id}"><span class="tm">${hhmm(s.arrive)}</span><span class="no">${stopNo(s)}</span><span class="nm">${L === 'en' ? esc(s.card_title_en) : esc(s.card_title_zh)}${L === 'bi' ? `<small>${esc(s.card_title_en)}</small>` : ''}${s.branch ? `<em class="br">${tx(s.branch.role === 'main' ? UI.mainPlan : UI.altPlan)}</em>` : ''}${sk ? `<em class="br">${tx(UI.skippedStop)}</em>` : ''}</span></button>`}${ops}</div>`;
      } else if (it.type === 'leg') {
        const l = it.x, c = l.cost;
        out += `<button type="button" class="li leg" data-go="${l.id}"><span class="tm"></span><span>${ico(modeIcon(l.mode))}</span><span class="nm">${esc(L === 'en' ? l.mode_en : l.mode_zh)} · ${tx(UI.planned)} ${l.planned_min} min${c.max ? ' · ' + (c.confidence === 'estimate' ? '≈' : '') + range(c.min, c.max) : ''}</span></button>`;
      } else {
        const n = it.x;
        out += `<button class="li nightrow" data-go="${n.id}"><span class="tm">${hhmm(n.start)}</span><span>${ico('moon')}</span><span class="nm">${esc(L === 'en' ? n.name_en : n.name_zh)} · ≈${range(n.cost.min, n.cost.max)}</span></button>`;
      }
    }
    out += '</div>';
  }
  if (POIS.length) {
    const activeIds = new Set(chain().map((c) => c.x.id));
    const avail = POIS.filter((p) => !activeIds.has('P_' + p.id));
    if (avail.length) {
      out += `<details class="addpoi"><summary>${tx(UI.addStopBtn)} (${avail.length})</summary><div class="addpoi-list">` +
        avail.map((p) => `<button data-poi-add="${esc(p.id)}"><b>+ ${esc(L === 'en' ? p.name_en : p.name_zh)}</b><small>${esc(p.one_liner_zh || '')}</small></button>`).join('') +
        `</div></details>`;
    }
  }
  if (state.preset === 'custom') {
    out += `<div style="margin-top:10px"><button class="btn" data-preset="classic" style="width:100%">${tx(UI.resetPreset)}</button></div>`;
  }
  return out + `<p class="basis" style="margin-top:16px">${esc(zh_en(M.verify, 'definition'))}</p></div>`;
}
