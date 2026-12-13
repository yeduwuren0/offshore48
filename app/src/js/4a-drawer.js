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
$('#drawer').addEventListener('click', e => {
  if (e.target.closest('[data-home-card]')) { e.stopPropagation();
    for (const it of chain()) {
      if (it.type === 'stop' && STAMP_CODES[it.x.id] && it.x.arrive <= state.t) stampStop(it.x.id, true);
    }
    openPostcardSheet(); }
});
function stopView(s) {
  const L = state.lang, it = itemAt(state.t), l = legInto(s.id), gate = s.kind === 'gate';
  let out = photoHero(s) || stopScenicBanner(s);
  if (it.type === 'leg') {
    out += `<div class="enroute">${ico(modeIcon(it.x.mode))}<span>${tx(UI.enroute)} · ${esc(L === 'en' ? it.x.mode_en : it.x.mode_zh)}</span><b id="enroutePct" style="margin-left:auto">${Math.round(legProgress(it.x, state.t) * 100)}%</b></div>`;
  }
  const num = s.no ? stopNo(s) : ico('anchor').replace('class="ico"', 'class="ico big"');
  out += `<div class="st-head"><div class="st-no">${num}</div><div class="st-name">
      ${L !== 'en' ? `<h2>${esc(s.name_zh)}</h2>` : ''}${L !== 'zh' ? `<div class="en-t">${esc(s.name_en)}</div>` : ''}</div></div>`;
  if (s.id === 'S13') {
    out += `<div class="home-note"><b>Amara</b><p>${tx(['下次，换我带你去我的家乡。','Next time, let me show you my hometown.'])}</p>${L==='bi'?'<i>Next time, let me show you my hometown.</i>':''}<button type="button" class="btn pri" data-home-card>${tx(['集章生成航海明信片','Make a stamped postcard'])}</button></div>`;
  }
  const span = s.kind==='end' || s.arrive === s.depart ? fmtT(s.arrive) : `${fmtT(s.arrive)}–${hhmm(s.depart)}`;
  const skip = state.skipped.has(s.id), imp = typeof delayImpactFor === 'function' ? delayImpactFor(s.id) : null;
  const skipBtn = s.kind==='stop' ? `<button class="skipbtn" data-edit-day="${dayOf(s.arrive)}" data-after="${s.id}">${tx(['＋ 在此后添加','＋ Add after'])}</button><button class="skipbtn" data-ed="${s.id}:del">${tx(['移除','Remove'])}</button>` : '';
  const hasStamp = state.stamped && state.stamped.has(s.id);
  const stampBtn = !STAMP_CODES[s.id] ? '' : `<button type="button" class="stampbtn${hasStamp ? ' done' : ''}" data-stamp="${s.id}" aria-pressed="${hasStamp}" title="${tx(['点击切换或取消盖章', 'Click to stamp or undo'])}">${hasStamp ? tx(['✓ 已盖章 · 取消', '✓ Stamped · Undo']) : '★ ' + tx(UI.stampBtn)}</button>`;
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
  if (s.branch && !state.customChain) {
    out += `<div class="branchbar"><span>${tx(['周六海况', 'Saturday sea'])}</span>` +
      `<button data-branch="main" class="${state.branch === 'main' ? 'on' : ''}">${tx(UI.seaCalm)}</button>` +
      `<button data-branch="alt" class="${state.branch === 'alt' ? 'on' : ''}">${tx(UI.seaWind)}</button></div>`;
  }
  if (s.visitStart>s.arrive) out += `<div class="hoursline">${tx(['抵达后自由活动，计划开始时间 ','Free time until '])}${hhmm(s.visitStart)}</div>`;
  out += hoursLine(s);
  if (s.id === 'S02') {
    out += '<details class="coast-note"><summary>'+tx(['再看一处 · 岭仔村的水下草原','Nearby · Lingzai’s underwater meadows'])+
      '</summary><p>'+tx(['从黎安潟湖的岸边望出去，水下也有一片草原。岭仔村的村民参与种海草、巡护和监测。修复项目在 50 亩自然恢复区设置了围栏。请在开放岸线观景，不进入修复区。',
      'Seagrass grows beneath Li’an Lagoon. Lingzai villagers help plant it and monitor its recovery. View the lagoon from the public shore and stay outside the restoration area.'])+
      '</p><a href="https://www.shanshui.org/sub_project/8459/" target="_blank" rel="noopener noreferrer">'+tx(['山水自然保护中心 · 项目记录','Shan Shui Conservation Center'])+' ↗</a></details>';
  }
  const extra = {S02:'lian-seagrass-reserve',S06:'xiangshui-bay',S07:'xincun-mangrove-wetland-park',S08:'xincun-night-market',S11:'daidai-island'}[s.id];
  const nearby = extra && POIS.find(p=>p.id===extra);
  if (nearby) out += '<button class="coast-link" data-look="'+extra+'">'+tx(['沿途可选 · ','Explore nearby · '])+esc(L==='en'?nearby.name_en:nearby.name_zh)+' ↗</button>';
  if(s.id==='S07') out += '<button class="coast-link" data-reply>'+tx(['把家乡的故事写给室友','Write to your roommate about home'])+' ↗</button>';
  if (s.id === 'S07' || s.id === 'S05') {
    const museum = s.id === 'S07';
    const href = museum ? 'https://news.nefu.edu.cn/info/1003/142512.htm' : 'https://news.haiwainet.cn/n/2025/0614/c3541093-32870418.html';
    const context = museum
      ? ['来自五国的 12 名留学生曾在这里交流家乡与海的故事。你家乡的人怎样靠水生活？', 'Twelve students from five countries shared coastal traditions here. How do people make a living by the water back home?']
      : ['来海南工作的麦克第一次吃陵水酸粉，最意外的是沙虫干。每家配料不同，点单卡可以帮你先问。', 'Mike, a guide in Hainan, was surprised by the dried sandworms in his first bowl. Recipes vary. Use the order card to ask first.'];
    out += sec(tx(['海边见闻', 'Local stories']), '<p class="guide">' + esc(tx(context)) + ' <a target="_blank" rel="noopener noreferrer" href="' + href + '">' + (museum ? tx(['东北林业大学报道', 'NEFU report']) : tx(['人民日报海外版', 'People’s Daily Overseas'])) + ' ↗</a></p>');
  }
  if (!gate && s.kind === 'stop' && (s.roommate_en || s.guide_zh)) {
    const locTip = (state.lang === 'en' ? s.guide_en : s.guide_zh).split(/[。！.!？?]/)[0];
    const story = {
      S02: ['刚才还在学校，一转身就赶上了潟湖的日落。','We just left campus, and here we are watching the sun set over the lagoon.'],
      S05: ['第一口酸粉，我先不放黄灯笼辣椒。','I’ll try my first bite of sour noodles without the yellow chilli.'],
      S06: ['我带了护照。我们先去窗口问问怎么买票吧。','I’ve got my passport. Can we ask at the ticket window?'],
      S08: ['我想记住这片屋顶，明早从缆车上找找看。','I’ll remember those rooftops. Let’s look for them from the cable car tomorrow.'],
      S11: state.branch === 'alt' ? ['从缆车上能看见昨晚散步的岸边吗？','Can we see the shore where we walked last night?'] : ['看，那一排屋顶！昨晚我们就在那儿吃饭。','Look at those rooftops! That’s where we had dinner last night.']
    }[s.id];
    const rmTxt = story ? tx(story) : s.roommate_en || s.one_liner_en || '';
    const mn = s.costs.reduce((a, c) => a + c.min, 0), mx = s.costs.reduce((a, c) => a + c.max, 0);
    const usd = mx > 0 ? `<span class="duo-usd">¥${mn}${mx > mn ? '–' + mx : ''} ≈ $${Math.round(mn / 7.25)}${mx > mn ? '–$' + Math.round(mx / 7.25) : ''}</span>` : `<span class="duo-usd">Free</span>`;
    const friction = {
      S05: ['外宾提示：老店扫码为主，提前绑好支付宝/微信外卡或备现金', 'Amara tip: Set up mobile payments or bring cash'],
      S06: ['护照购票方式待确认，请带好原件，提前咨询牛岭码头窗口', 'Amara tip: Bring your passport and check ticket options at the pier'],
      S08: ['外宾提示：海鲜多按「斤 (500g)」报价，下单前一定问清单价再加工', 'Amara tip: Seafood is priced per jin (500g) — confirm price before cooking'],
      S11: ['请先询问窗口能否用护照购票、国际学生证能否享受优惠', 'Amara tip: Ask about passport tickets and student discounts'],
    }[s.id];
    out += `<div class="duo-chat">` +
      (locTip ? `<div class="duo-row"><span class="duo-av loc">${tx(['向导', 'Local'])}</span><div class="duo-msg">${esc(locTip)}${usd}</div></div>` : '') +
      (rmTxt ? `<div class="duo-row"><span class="duo-av rm">${tx(['室友 Amara', 'Amara'])}</span><div class="duo-msg en">“${esc(rmTxt)}”${story && L==='bi' ? `<div class="story-translation">${esc(story[1])}</div>` : ''}${friction ? `<div class="duo-fric">${esc(tx(friction))}</div>` : ''}</div></div>` : '') +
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
    if (s.roommate_en && (tag || ['S02','S05','S06','S08','S11'].includes(s.id))) out += sec(tx(UI.note), `<div class="note"><p>${esc(s.roommate_en)}</p>${tag}<div class="sig"><span>${tx(UI.roommateSig)}</span><span>${s.no || ''}</span></div></div>`);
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
  out += `<div class="re-tools"><button data-edit-day="${dayOf(state.t)}">＋ ${tx(['增删景点 · 调整顺序','Edit stops'])}</button>${routeHistory.length?`<button data-route-undo>↶ ${tx(['撤销','Undo'])}</button>`:''}</div>`;
  out += typeof drawerMissionStrip === 'function' ? drawerMissionStrip() : '';
  if(state.customChain) {
    const title=tx(({classic:UI.routeClassic,custom:UI.routeCustom,lighthouse:UI.routeLight,windy:UI.routeWindy})[state.preset]);
    out += `<div class="sub">${title} · ${tx(['预计返校','Return'])} ${hhmm(chain().at(-1).a)} · ${state.party} ${tx(['人同行','travellers'])}</div>`;
  } else out += L === 'bi' ? `<p style="margin:4px 0 2px">${esc(M.subtitle_zh)}</p><div class="sub">${esc(M.subtitle_en)}</div>` : `<div class="sub">${esc(L === 'zh' ? M.subtitle_zh : M.subtitle_en)}</div>`;
  if (!state.customChain) out += `<p class="party">${tx(UI.party)}</p>`;
  if (POIS.length) {
    out += `<div class="log-actions"><button class="log-opt" data-opt-route>✦ ${tx(['智能顺路优化', 'Smart optimize'])}</button>` +
      (state.preset !== 'classic' ? `<button class="log-opt" data-preset="classic">${tx(UI.resetPreset)}</button>` : '') + `</div>`;
  }
  const activeStops = chain().filter((c) => c.type === 'stop' && c.x.kind === 'stop' && !state.skipped.has(c.x.id));
  if (!activeStops.length) {
    out += `<div class="empty-route"><p>${esc(tx(UI.emptyRoute))}</p><button class="btn pri" data-preset="classic">${tx(UI.resetRoute)}</button></div>`;
  } else if (state.skipped.size) {
    out += `<div class="skip-summary"><span>${tx([`已跳过 ${state.skipped.size} 站`, `${state.skipped.size} skipped`])}</span><button data-reset-skip>${tx(UI.resetRoute)}</button></div>`;
  }
  out += `<div class="log-scroll-hint">↓ ${tx(['向下滚动翻阅三天画报，左侧海图自动跟随聚焦当天航线', 'Scroll through the 3 chapters below — the map glides along each day'])}</div>`;
  const chapters = getEditableDayLists().map((ids,d)=>{
    const points=ids.map(id=>byId[id]);
    const anchor=['P_qingshui-lighthouse','P_xiangshui-bay','S02','S08','S08a','S10'].find(id=>ids.includes(id))||ids[0];
    const key=byId[anchor];
    return {anchor:anchor||['S00','N1','N2'][d],zh:key?.card_title_zh||'自由安排',en:key?.card_title_en||'Free time',
      subZh:points.map(p=>p.card_title_zh).join(' → '),subEn:points.map(p=>p.card_title_en).join(' · ')};
  });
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
      `</button><button class="re-day-add" data-edit-day="${d}">＋ ${tx(['给这一天加景点','Add a stop'])}</button>`;
    for (const it of chain()) {
      if (dayOf(it.a) !== d || it.type === 'gate') continue;
      const cl = it === cur ? ' cur' : '';
      if (it.type === 'stop') {
        const s = it.x, sk = state.skipped.has(s.id) ? ' skipped' : '';
        const ops = s.kind === 'stop' ? `<span class="li-ops"><button data-ed="${s.id}:up" aria-label="move up">↑</button><button data-ed="${s.id}:dn" aria-label="move down">↓</button><button data-ed="${s.id}:del" aria-label="remove">${tx(["移除","Remove"])}</button></span>` : '';
        out += `<div class="li-row">${`<button class="li${cl}${sk}" data-go="${s.id}"><span class="tm">${hhmm(s.arrive)}</span><span class="no">${stopNo(s)}</span><span class="nm">${L === 'en' ? esc(s.card_title_en) : esc(s.card_title_zh)}${L === 'bi' ? `<small>${esc(s.card_title_en)}</small>` : ''}${s.branch ? `<em class="br">${tx(s.branch.role === 'main' ? UI.mainPlan : UI.altPlan)}</em>` : ''}${sk ? `<em class="br">${tx(UI.skippedStop)}</em>` : ''}${s.visitStart>s.arrive?`<small>${hhmm(s.visitStart)} ${tx(["开始游览","visit starts"])}</small>`:""}</span></button>`}${ops}</div>`;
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
    const avail = POIS.filter((p) => !activeIds.has(poiKey(p.id)) && !offshoreOnly.has(poiKey(p.id)));
    if (avail.length) {
      out += `<details class="addpoi"><summary>${tx(UI.addStopBtn)} (${avail.length})</summary><div class="addpoi-list">` +
        avail.map((p) => `<button data-poi-add="${esc(p.id)}"><b>+ ${esc(L === 'en' ? p.name_en : p.name_zh)}</b><small>${esc((L==='en'?p.one_liner_en:p.one_liner_zh) || '')}</small></button>`).join('') +
        `</div></details>`;
    }
  }
  if (state.preset === 'custom') {
    out += `<div style="margin-top:10px"><button class="btn" data-preset="classic" style="width:100%">${tx(UI.resetPreset)}</button></div>`;
  }
  out += typeof photoCreditsLink === 'function' ? `<div class="sec"><h4>${tx(['实景照片', 'Place photos'])}</h4><p class="basis">${tx(['作者、原始图片及授权见图片来源。', 'Open photo credits for the authors, original images and licences.'])}</p>${photoCreditsLink()}</div>` : '';
  return out + `<p class="basis" style="margin-top:16px">${esc(zh_en(M.verify, 'definition'))}</p></div>`;
}
