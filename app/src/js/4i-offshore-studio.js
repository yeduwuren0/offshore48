// ---------------------------------------------------------------- v9 Offshore Studio: Ferry Flipboard, OTA 22:00 Counterfactual, 18:08 Nightfall Theater, Dec Tide Calendar & Gauge, Student ID 3D Flip, Boarding Pass Tear
let _ferryOpen = false;
let _otaReceipt = false;
let _studioTimer = 0;
let _depOpen = false;

const TIDE_DEC_2026 = {
  '12-01': { type: '小潮', range: 0.82, low: '13:00', ok: false },
  '12-02': { type: '小潮', range: 0.82, low: '13:00', ok: false },
  '12-03': { type: '小潮', range: 0.75, low: '12:30', ok: false },
  '12-04': { type: '小潮', range: 0.70, low: '12:00', ok: false },
  '12-05': { type: '小潮最小', range: 0.65, low: '12:00', ok: false },
  '12-06': { type: '转大潮', range: 1.10, low: '08:00', ok: 'marginal' },
  '12-07': { type: '大潮', range: 1.25, low: '07:30', ok: true },
  '12-08': { type: '大潮', range: 1.33, low: '07:00', ok: true },
  '12-09': { type: '大潮', range: 1.42, low: '07:00', ok: true, note_zh: '冬月初一·本旬最佳', note_en: 'Best tide window' },
  '12-10': { type: '大潮', range: 1.38, low: '08:00', ok: true },
  '12-11': { type: '大潮', range: 1.30, low: '09:00', ok: true },
  '12-12': { type: '中潮', range: 1.15, low: '10:00', ok: 'marginal' },
  '12-13': { type: '中潮', range: 1.07, low: '11:00', ok: false },
  '12-14': { type: '中潮', range: 1.05, low: '11:00', ok: false },
  '12-15': { type: '中潮', range: 1.07, low: '11:00', ok: false },
  '12-16': { type: '小潮', range: 0.90, low: '12:00', ok: false },
  '12-17': { type: '小潮', range: 0.85, low: '12:30', ok: false },
  '12-18': { type: '小潮', range: 0.80, low: '13:00', ok: false, note_zh: '行程周五日', note_en: 'Trip Day 1 (FRI)' },
  '12-19': { type: '转大潮', range: 1.05, low: '12:00', ok: 'marginal', note_zh: '行程周六日', note_en: 'Trip Day 2 (SAT)' },
  '12-20': { type: '大潮', range: 1.25, low: '09:00', ok: true, note_zh: '行程周日·大潮转旺', note_en: 'Trip Day 3 (SUN) · Spring starts' },
  '12-21': { type: '大潮', range: 1.35, low: '07:30', ok: true },
  '12-22': { type: '大潮', range: 1.45, low: '06:30', ok: true },
  '12-23': { type: '大潮最大', range: 1.55, low: '06:00', ok: true, note_zh: '冬月十五·全月最大潮', note_en: 'Month max tide' },
  '12-24': { type: '大潮', range: 1.50, low: '07:00', ok: true },
  '12-25': { type: '大潮', range: 1.40, low: '08:00', ok: true },
  '12-26': { type: '中潮', range: 1.20, low: '09:00', ok: 'marginal' },
  '12-27': { type: '中潮', range: 1.10, low: '10:00', ok: false },
  '12-28': { type: '小潮', range: 0.90, low: '11:30', ok: false },
  '12-29': { type: '中潮', range: 1.16, low: '11:00', ok: false },
  '12-30': { type: '小潮', range: 0.88, low: '12:00', ok: false },
  '12-31': { type: '小潮', range: 0.84, low: '12:30', ok: false },
};

const SUN_DEC_2026 = [
  ['12-01', '06:55', '18:02'], ['12-05', '06:58', '18:03'], ['12-09', '07:00', '18:03'],
  ['12-13', '07:02', '18:05'], ['12-17', '07:04', '18:06'], ['12-21', '07:06', '18:08'],
  ['12-25', '07:08', '18:10'], ['12-31', '07:11', '18:14'],
];

function sunForDec(dk) {
  let hit = SUN_DEC_2026[0];
  for (const r of SUN_DEC_2026) { if (dk >= r[0]) hit = r; }
  return { sunrise: hit[1], sunset: hit[2] };
}

function toggleFerryDock(force) {
  _ferryOpen = force != null ? !!force : !_ferryOpen;
  if (_ferryOpen) {
    if (typeof _exploreOpen !== 'undefined') _exploreOpen = false;
    _depOpen = false;
    renderDepPop();
  }
  if (!_ferryOpen && state.otaMode) {
    state.otaMode = false;
    _otaReceipt = false;
    if (typeof markCvDirty === 'function') markCvDirty();
  }
  renderFerryDock();
  if (typeof renderStoryFork === 'function') renderStoryFork();
  if (typeof renderMapbar === 'function') renderMapbar();
}

function depTimeOptionsHtml(cur) {
  const slots = [];
  for (let m = 360; m <= 1200; m += 30) {
    slots.push(pad(Math.floor(m / 60)) + ':' + pad(m % 60));
  }
  if (cur && !slots.includes(cur)) { slots.push(cur); slots.sort(); }
  return slots.map((tm) => `<option value="${tm}"${tm === cur ? ' selected' : ''}>${tm}</option>`).join('');
}

const TRIP_SCENARIOS = [
  { id: 'classic_fri', date: '2026-12-18', time: '14:00', tr: 'taxi',  pax: 2, preset: 'classic',    zh: '🎓 周五下课经典', en: '🎓 Fri After Class' },
  { id: 'spring_car',  date: '2026-12-20', time: '09:00', tr: 'car',   pax: 4, preset: 'classic',    zh: '🌊 大潮自驾4人',   en: '🌊 Spring Tide Car×4' },
  { id: 'budget_bus',  date: '2026-12-18', time: '14:00', tr: 'bus',   pax: 1, preset: 'classic',    zh: '🎒 穷游公交独行', en: '🎒 Solo Bus Budget' },
  { id: 'coast_ebike', date: '2026-12-19', time: '10:00', tr: 'ebike', pax: 2, preset: 'lighthouse', zh: '🛵 环湾电驴灯塔', en: '🛵 E-bike Lighthouse' },
];

function applyScenario(id) {
  const sc = TRIP_SCENARIOS.find((x) => x.id === id);
  if (!sc) return;
  if (typeof state.skipped !== 'undefined') state.skipped.clear();
  state.transport = sc.tr;
  state.party = sc.pax;
  if (typeof selectPreset === 'function' && state.preset !== sc.preset) selectPreset(sc.preset);
  applyDeparture(sc.date, sc.time, { keepT: false });
  if (typeof sndBell === 'function') sndBell();
  if (typeof showMapToast === 'function' && typeof computeBudget === 'function') {
    const b = computeBudget(), alerts = typeof evalScheduleAlerts === 'function' ? evalScheduleAlerts() : [];
    showMapToast(tx([`${sc.zh}：轻装 ¥${b.lean.total}/人${alerts.length ? ` · ⚠ ${alerts.length} 项冲突` : ' · ✓ 完美成行'}`, `${sc.en}: Lean ¥${b.lean.total}/pp${alerts.length ? ` · ⚠ ${alerts.length} alert(s)` : ' · ✓ Smooth'}`]));
  }
}

const RM_ME_OPTS = [
  ['sunset', '看日落', 'Sunset'],
  ['market', '逛夜市', 'Markets'],
  ['budget', '省预算', 'Budget'],
  ['culture', '深人文', 'Culture'],
];
const RM_MATE_OPTS = [
  ['seasick', '怕晕船', 'No Boats'],
  ['rafts',   '登渔排', 'Rafts'],
  ['photo',   '拍大片', 'Scenic'],
  ['noodles', '吃地道', 'Local Food'],
];

function applyRoommateMatch() {
  const me = state.rmMe || 'sunset', mate = state.rmMate || 'seasick';
  if (typeof state.skipped !== 'undefined') state.skipped.clear();
  let preset = 'classic', tr = 'taxi', date = '2026-12-18', time = '14:00', pax = 2, noteZh = '', noteEn = '';
  if (mate === 'seasick') {
    preset = me === 'sunset' ? 'lighthouse' : 'windy';
    tr = me === 'budget' ? 'bus' : 'taxi';
    noteZh = me === 'sunset'
      ? '室友怕晕船 × 你想看日落 → 已切「灯塔慢游」，去清水湾灯塔看日落，全程不上晃船'
      : '室友怕晕船 → 已切「岸上吃货备选」，保留沿岸美食与人文，避开海上颠簸';
    noteEn = me === 'sunset'
      ? 'Seasick mate × Sunset → Lighthouse shore loop for Clearwater sunset, no rough boats'
      : 'Seasick mate → Switched to Shoreline Plan B with coastal markets & zero boat swell';
  } else if (me === 'budget') {
    preset = 'classic'; tr = 'bus'; date = '2026-12-18'; time = '11:00';
    noteZh = '省预算优先级 → 已切「县城公交」并对齐11:00早发班次，同时标出晚班停运提醒';
    noteEn = 'Budget priority → Local Bus mode from 11:00 with evening bus cutoff guardrails';
  } else if (me === 'sunset' && mate === 'photo') {
    preset = 'lighthouse'; tr = 'car'; date = '2026-12-20'; time = '09:00';
    noteZh = '日落 × 拍大片 → 已切「大潮日自驾环游」，经香水湾到清水湾灯塔拍日落';
    noteEn = 'Sunset × Scenic → Spring-tide rental car on Lighthouse route for bay & sunset shots';
  } else if (me === 'market' || mate === 'noodles') {
    preset = 'windy'; tr = 'ebike'; date = '2026-12-18'; time = '14:00';
    noteZh = '逛夜市 × 吃地道 → 已切「短途电瓶车+长途打车护航」，串联新村早晚市与酸粉老店';
    noteEn = 'Night markets × Foodie → E-bike short hops (+auto cab for >16km) across food alleys';
  } else {
    preset = 'classic'; tr = 'taxi'; date = '2026-12-18'; time = '14:00';
    noteZh = '深人文 × 登渔排 → 已锁定海上疍家文化黄金动线，含非遗馆+博物馆+夕照渔排';
    noteEn = 'Culture × Rafts → Classic heritage corridor (Li brocade, Tanka Museum & Sunset Rafts)';
  }
  state.transport = tr;
  state.party = pax;
  if (typeof selectPreset === 'function' && state.preset !== preset) selectPreset(preset);
  applyDeparture(date, time, { keepT: false });
  _depOpen = false;
  renderDepPop();
  if (typeof renderMapbar === 'function') renderMapbar();
  if (typeof sndBell === 'function') sndBell();
  if (typeof showMapToast === 'function') showMapToast(tx([noteZh, noteEn]));
  if (typeof goStop === 'function') goStop(preset === 'lighthouse' ? 'P_qingshui-lighthouse' : preset==='windy'?'S08a':'S08', true);
}

function depSummaryLine() {
  const alerts = typeof evalScheduleAlerts === 'function' ? evalScheduleAlerts() : [];
  const dKey = state.depDate.slice(5);
  const td = TIDE_DEC_2026[dKey];
  const tideTxt = td ? ` · ${td.range.toFixed(2)}m${td.ok === true ? ' ✦' : ''}` : '';
  const warnTxt = alerts.length
    ? ` · ⚠ ${alerts.length}${tx(['项提醒', ' alerts'])}`
    : ` · ${tx(['按当前资料预计营业中', 'Est. within hours'])}`;
  return { warn: alerts.length, text: `${DAYS[0]} ${DATES[0]} ${state.depTime}${tideTxt}${warnTxt}` };
}

function toggleDepPop(force) {
  _depOpen = force != null ? !!force : !_depOpen;
  if (_depOpen) {
    _ferryOpen = false;
    if (typeof _exploreOpen !== 'undefined') _exploreOpen = false;
  }
  renderDepPop();
  renderFerryDock();
  if (typeof renderStoryFork === 'function') renderStoryFork();
  if (typeof renderMapbar === 'function') renderMapbar();
}

function renderDepPop() {
  const pop = $('#deppop');
  if (!pop) return;
  if (!_depOpen || state.sheet || state.lens) { pop.hidden = true; return; }
  pop.hidden = false;
  syncFloatingTops();
  const alerts = typeof evalScheduleAlerts === 'function' ? evalScheduleAlerts() : [];
  const td0 = TIDE_DEC_2026[state.depDate.slice(5)];
  const td2 = TIDE_DEC_2026[DATES[2].replace('·', '-')];
  const bud = typeof computeBudget === 'function' ? computeBudget() : { lean: { total: 803 }, comfort: { total: 1705 } };
  const custom = state.depDate !== '2026-12-18' || state.depTime !== '14:00' || state.transport !== 'taxi' || state.party !== 2 || state.preset !== 'classic';
  const alertHtml = alerts.length
    ? alerts.slice(0, 3).map((a) => `<div class="dp-al">⚠ ${esc(state.lang === 'en' ? a.en : a.zh)}</div>`).join('')
    : `<div class="dp-ok">✓ ${tx(['按当前资料，预计各站均在营业时段内（出发前仍需核对关键船班与门票）', 'Estimated within hours on current data (still verify ferry & entry rules)'])}</div>`;
  const trBtns = ['taxi', 'car', 'bus', 'ebike'].map((k) => {
    const m = typeof TRANSPORT_MODES !== 'undefined' ? TRANSPORT_MODES[k] : { shortZh: k, shortEn: k };
    return `<button type="button" class="${state.transport === k ? 'on' : ''}" data-pop-tr="${k}">${tx([m.shortZh, m.shortEn])}</button>`;
  }).join('');
  const paxBtns = [1, 2, 4].map((n) => `<button type="button" class="${state.party === n ? 'on' : ''}" data-pop-pax="${n}">${n}${tx(['人', 'p'])}</button>`).join('');
  const scenBtns = TRIP_SCENARIOS.map((sc) => {
    const active = state.depDate === sc.date && state.depTime === sc.time && state.transport === sc.tr && state.party === sc.pax && state.preset === sc.preset;
    return `<button type="button" class="${active ? 'on' : ''}" data-pop-scen="${sc.id}">${esc(tx([sc.zh, sc.en]))}</button>`;
  }).join('');
  const rmMeBtns = RM_ME_OPTS.map(([k, zh, en]) => `<button type="button" class="${state.rmMe === k ? 'on' : ''}" data-rm-me="${k}">${tx([zh, en])}</button>`).join('');
  const rmMateBtns = RM_MATE_OPTS.map(([k, zh, en]) => `<button type="button" class="${state.rmMate === k ? 'on' : ''}" data-rm-mate="${k}">${tx([zh, en])}</button>`).join('');

  pop.innerHTML =
    `<div class="fd-head"><span class="fd-tag mono">TRIP STUDIO · ${tx(['出发与交通', 'PLANNER'])}</span><b class="mono">${DAYS[0]} ${DATES[0]} ${state.depTime}</b><button id="depClose" aria-label="close">×</button></div>` +
    `<div class="dp-inputs">` +
      `<label><span>${tx(['出发日期', 'Date'])}</span><input type="date" id="popDepDate" value="${state.depDate}"></label>` +
      `<label><span>${tx(['出发时刻', 'Time'])}</span><select id="popDepTime">${depTimeOptionsHtml(state.depTime)}</select></label>` +
    `</div>` +
    `<div class="dp-chips d3">` +
      `<button type="button" class="${state.depDate === '2026-12-09' ? 'on' : ''}" data-dep-d="2026-12-09">12·09 ${tx(['大潮', 'Spring'])}</button>` +
      `<button type="button" class="${state.depDate === '2026-12-18' ? 'on' : ''}" data-dep-d="2026-12-18">12·18 ${tx(['赛事日', 'Event'])}</button>` +
      `<button type="button" class="${state.depDate === '2026-12-20' ? 'on' : ''}" data-dep-d="2026-12-20">12·20 ${tx(['周日大潮', 'Sun Tide'])}</button>` +
    `</div>` +
    `<div class="dp-chips d4">` +
      `<button type="button" class="${state.depTime === '09:00' ? 'on' : ''}" data-dep-t="09:00">09:00 ${tx(['晨发', 'AM'])}</button>` +
      `<button type="button" class="${state.depTime === '11:00' ? 'on' : ''}" data-dep-t="11:00">11:00 ${tx(['午间', 'Noon'])}</button>` +
      `<button type="button" class="${state.depTime === '14:00' ? 'on' : ''}" data-dep-t="14:00">14:00 ${tx(['经典', 'Default'])}</button>` +
      `<button type="button" class="${state.depTime === '16:00' ? 'on' : ''}" data-dep-t="16:00">16:00 ${tx(['傍晚', 'Late'])}</button>` +
    `</div>` +
    `<div class="dp-sec mono">${tx(['出行方式与人数（车费与房费即时重算）', 'TRANSPORT & GROUP SIZE (COSTS UPDATE)'])}</div>` +
    `<div class="dp-chips d4">${trBtns}</div>` +
    `<div class="dp-chips d3">${paxBtns}</div>` +
    `<div class="dp-sec mono">${tx(['一键测试剧本', 'QUICK SCENARIOS'])}</div>` +
    `<div class="dp-scen">${scenBtns}</div>` +
    `<details class="dp-rm"><summary>🤝 ${tx(['中外室友偏好共创配对（点此调解分歧）', 'Roommate Preference Matcher'])}</summary>` +
      `<div class="dp-rm-row"><small>${tx(['我希望', 'Local'])}</small><div class="dp-chips d4">${rmMeBtns}</div></div>` +
      `<div class="dp-rm-row"><small>${tx(['国际室友', 'Roomie'])}</small><div class="dp-chips d4">${rmMateBtns}</div></div>` +
      `<button type="button" id="rmApplyBtn" class="dp-rm-go">✦ ${tx(['生成双人妥协路线并定位', 'Match & Apply Route'])}</button>` +
    `</details>` +
    `<div class="dp-meta mono">${tx(['轻装', 'Lean'])} ¥${money(bud.lean.total)} · ${tx(['舒适', 'Comf'])} ¥${money(bud.comfort.total)}/${tx(['人', 'pp'])}${td0 ? ` · ${tx(['潮差', 'Tide'])} ${td0.range.toFixed(2)}m` : ''}${td2 ? `→${td2.range.toFixed(2)}m` : ''}</div>` +
    `<div class="dp-alerts">${alertHtml}</div>` +
    (custom ? `<button type="button" id="depReset" class="fd-fix" style="margin-top:7px">${tx(['↺ 恢复推荐默认（FRI 12·18 14:00 · 网约车 · 2人）', '↺ Reset Default (FRI 12·18 14:00 · Cab · 2p)'])}</button>` : '');
  $('#depClose').onclick = () => toggleDepPop(false);
  const pd = $('#popDepDate'), pt = $('#popDepTime');
  if (pd) pd.onchange = () => applyDeparture(pd.value, pt ? pt.value : state.depTime);
  if (pt) pt.onchange = () => applyDeparture(pd ? pd.value : state.depDate, pt.value);
  pop.querySelectorAll('[data-dep-d]').forEach((b) => { b.onclick = () => applyDeparture(b.dataset.depD, state.depTime); });
  pop.querySelectorAll('[data-dep-t]').forEach((b) => { b.onclick = () => applyDeparture(state.depDate, b.dataset.depT); });
  pop.querySelectorAll('[data-pop-tr]').forEach((b) => { b.onclick = () => { if (typeof setTransport === 'function') setTransport(b.dataset.popTr); }; });
  pop.querySelectorAll('[data-pop-pax]').forEach((b) => { b.onclick = () => { if (typeof setParty === 'function') setParty(+b.dataset.popPax); }; });
  pop.querySelectorAll('[data-pop-scen]').forEach((b) => { b.onclick = () => applyScenario(b.dataset.popScen); });
  pop.querySelectorAll('[data-rm-me]').forEach((b) => { b.onclick = () => { state.rmMe = b.dataset.rmMe; renderDepPop(); const d = pop.querySelector('.dp-rm'); if (d) d.open = true; }; });
  pop.querySelectorAll('[data-rm-mate]').forEach((b) => { b.onclick = () => { state.rmMate = b.dataset.rmMate; renderDepPop(); const d = pop.querySelector('.dp-rm'); if (d) d.open = true; }; });
  const rma = $('#rmApplyBtn');
  if (rma) rma.onclick = () => applyRoommateMatch();
  const rst = $('#depReset');
  if (rst) rst.onclick = () => {
    state.transport = 'taxi'; state.party = 2;
    if (typeof state.skipped !== 'undefined') state.skipped.clear();
    if (typeof selectPreset === 'function' && state.preset !== 'classic') selectPreset('classic');
    applyDeparture('2026-12-18', '14:00');
  };
}

function speakPhraseZh(txt, btn) {
  const picked = typeof pickSpeechVoice === 'function'
    ? pickSpeechVoice('zh-CN')
    : { ok: ('speechSynthesis' in window) && typeof SpeechSynthesisUtterance !== 'undefined', reason: 'unsupported', voice: null };
  if (!picked.ok) {
    if (typeof showMapToast === 'function') {
      showMapToast(picked.reason === 'no-voice'
        ? tx(['当前设备未安装中文系统语音包，可直接点击「放大递卡」给司机/老板看', 'No Chinese system voice on this device — tap Large Text to show directly'])
        : tx(['当前浏览器暂不支持语音朗读，可直接点击「放大递卡」给司机/老板看', 'Voice unavailable in this browser — tap Large Text to show directly']));
    }
    return;
  }
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(txt);
    u.lang = 'zh-CN';
    if (picked.voice) u.voice = picked.voice;
    u.rate = 0.92;
    if (btn) {
      btn.classList.add('speaking');
      u.onend = u.onerror = () => btn.classList.remove('speaking');
    }
    window.speechSynthesis.speak(u);
  } catch (err) {
    if (btn) btn.classList.remove('speaking');
    if (typeof showMapToast === 'function') showMapToast(tx(['当前浏览器暂不支持语音朗读，可直接点击「放大递卡」给司机/老板看', 'Voice unavailable in this browser — tap Large Text to show directly']));
  }
}

function driverCardSheet(stopId) {
  const s = byId[stopId] || focusItem();
  if (!s) return '<button class="x" data-close aria-label="close">×</button>';
  const list = chain().filter((c) => (c.type === 'stop' || c.type === 'gate') && c.x && c.x.kind !== 'end').map((c) => c.x);
  const idx = list.findIndex((x) => x.id === s.id);
  const prevS = idx > 0 ? list[idx - 1] : null;
  const nextS = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const pax = state.party || 2;
  const tmObj = typeof TRANSPORT_MODES !== 'undefined' ? (TRANSPORT_MODES[state.transport] || TRANSPORT_MODES.taxi) : { zh: '网约车', en: 'Ride-hail' };
  const l = legInto(s.id);
  const addr = s.address_zh || s.name_zh || '';
  const nameZh = s.name_zh || s.card_title_zh || s.id;
  const th = s.themes || [];
  const isFerry = s.id === 'G1' || s.id === 'S06' || s.id === 'S07' || s.id === 'S08' || s.id === 'G3' || s.id === 'S11';
  const isFood = th.includes('food') || th.includes('night_market') || ['S03', 'S05', 'S08b', 'S09', 'S10', 'S12'].includes(s.id);
  const isCoast = th.includes('beach') || th.includes('nature') || s.id === 'S02' || s.id === 'S14';
  const phrases = [
    {
      tag_zh: '司机/问路', tag_en: 'TO DRIVER / DIRECTIONS',
      zh: `师傅您好，我们一共 ${pax} 位，请送到「${addr || nameZh}」，谢谢！`,
      en: `Hello driver, ${pax} of us going to "${nameZh}" (${addr || 'pinned address'}). Thank you!`,
    },
    s.id === 'S08' ? {
      tag_zh: '确认回程', tag_en: 'RETURN BOAT',
      zh: `我们共 ${pax} 人。今晚 19:10 能接我们回岸吗？在哪个码头上船？往返怎么收费？`,
      en: `There are ${pax} of us. Can you take us back at 7:10 pm? Which pier should we use, and how much is the round trip?`,
    } : s.id === 'S07' ? {
      tag_zh: '入馆预约', tag_en: 'MUSEUM ENTRY',
      zh: '请问持外国护照怎么预约参观？到哪里验票？',
      en: 'How do I book with a foreign passport, and where is the ticket check?',
    } : isFerry ? {
      tag_zh: '码头/窗口核验', tag_en: 'PIER / TICKET COUNTER',
      zh: `请问去对岸的末班回程船（或缆车）今天几点停？我们 ${pax} 个人用护照和在读证明能现场买票吗？`,
      en: `What time is today's last return boat/cable? Can ${pax} of us buy tickets with a passport + student ID?`,
    } : isFood ? {
      tag_zh: '点单防辣', tag_en: 'ORDERING / DIETARY',
      zh: `老板您好，给我们来 ${pax} 份招牌，微辣、不要香菜！能用手机扫码点吗？`,
      en: `${pax} house specials please — mild spice, no cilantro! Can we scan QR to order?`,
    } : isCoast ? {
      tag_zh: '海湾租借/赶海', tag_en: 'SHORE / SAFETY',
      zh: `请问这里今天涨退潮安全吗？我们一共 ${pax} 位，怎么收费、有没有救生衣或冲水处？`,
      en: `Is it safe for wading/tides right now? ${pax} of us — what's the fee & where are life vests/showers?`,
    } : {
      tag_zh: '入馆/预约确认', tag_en: 'ENTRY / HOURS',
      zh: `您好，我们 ${pax} 位学生过来参观，今天最晚几点停止入场、护照可以直接登记吗？`,
      en: `Hi, ${pax} students visiting — when is last entry today and can we register with passports?`,
    },
    {
      tag_zh: '校园应急回程', tag_en: 'RETURN TO CAMPUS',
      zh: `麻烦回程把我们送回「陵水黎安国际教育创新试验区主大门」，一共 ${pax} 个人。`,
      en: `For return: "Lingshui Li'an International Education Innovation Pilot Zone Main Gate" (${pax} riders).`,
    },
  ];
  const g = s.coord ? s.coord.gcj02 : null;
  const amapUrl = g ? `https://uri.amap.com/marker?position=${g.lng},${g.lat}&name=${encodeURIComponent(addr || nameZh)}&src=offshore48&coordinate=gaode&callnative=1` : '';
  if (s.id === 'S05') phrases.splice(2, 0, {
    tag_zh: '先问配料', tag_en: 'CHECK INGREDIENTS',
    zh: '这碗酸粉里有哪些配料？有沙虫干吗？可以分开放吗？',
    en: 'What goes into the noodles? Are there dried sandworms? Could you put the toppings on the side?',
  });
  const alertLine = isFerry && !['S07','S08'].includes(s.id)
    ? `<div class="dcard-warn">⚠ ${tx(['行程参考 · 呆呆岛末班 17:00 · 分界洲按 18:00 前离岛安排 · 南湾猴岛 16:50 停止入园', 'Planning times · Daidai last boat 17:00 · Leave Fenjiezhou by 18:00 · Nanwan Monkey Island last entry 16:50'])}</div>`
    : '';
  const phHtml = phrases.map((ph) =>
    `<div class="dcard-ph crop-card">` +
      `<div class="dcp-top"><span class="mono">${tx([ph.tag_zh, ph.tag_en])}</span><button type="button" class="dcp-spk" data-speak-zh="${esc(ph.zh)}">🔊 ${tx(['朗读', 'Speak'])}</button></div>` +
      `<div class="dcp-zh">${esc(ph.zh)}</div>` +
      `<div class="dcp-en">${esc(ph.en)}</div>` +
    `</div>`
  ).join('');

  return `<button class="x" data-close aria-label="close">×</button>` +
    `<div class="dcard-top mono"><span>DRIVER & COUNTER FLASHCARD · 司乘与点单大字递卡</span>` +
      `<div class="dcard-nav"><button type="button" class="dcard-big-btn" data-dcard-big>${tx(['放大递卡', 'Large Text'])}</button>${prevS ? `<button type="button" data-card-stop="${prevS.id}">← ${esc(prevS.no || '▸')}</button>` : ''}${nextS ? `<button type="button" data-card-stop="${nextS.id}">${esc(nextS.no || '▸')} →</button>` : ''}</div>` +
    `</div>` +
    `<h3 id="sheetTitle" class="dcard-title">${esc(nameZh)}</h3>` +
    `<div class="dcard-en">${esc(s.name_en || s.card_title_en || '')}</div>` +
    (addr ? `<div class="dcard-addr">📍 ${esc(addr)}</div>` : '') +
    `<div class="dcard-meta mono">` +
      `<span>🚕 ${tx([tmObj.zh, tmObj.en])}</span>` +
      `<span>👥 ${pax}${tx(['人同行', ' travellers'])}</span>` +
      (l ? `<span>⏱ ${esc(state.lang === 'en' ? l.mode_en : l.mode_zh)} · ${l.planned_min}min · ${l.cost.max ? range(l.cost.min, l.cost.max) : tx(['免费', 'Free'])}</span>` : '') +
    `</div>` +
    alertLine +
    `<div class="dcard-list">${phHtml}</div>` +
    (amapUrl ? `<div class="dcard-foot"><a class="btn pri" target="_blank" rel="noopener noreferrer" href="${amapUrl}">🧭 ${tx(['高德地图直接打开终点', 'Open in Amap Live Nav'])} ↗</a></div>` : '');
}

function drawerMissionStrip() {
  const td0 = TIDE_DEC_2026[DATES[0].replace('·', '-')], td2 = TIDE_DEC_2026[DATES[2].replace('·', '-')];
  const tmObj = typeof TRANSPORT_MODES !== 'undefined' ? (TRANSPORT_MODES[state.transport] || TRANSPORT_MODES.taxi) : { shortZh: '打车', shortEn: 'Cab' };
  const tideFoot = (td0 && td2)
    ? `${DATES[0]} ${td0.type} ${td0.range.toFixed(2)}m → ${DATES[2]} ${td2.type} ${td2.range.toFixed(2)}m`
    : `${DAYS[0]} ${DATES[0]} ${state.depTime} → ${DAYS[2]} ${DATES[2]} ${hhmm(END)}`;
  return `<div class="dm-strip crop-card">` +
    `<div class="dm-bar mono"><span>48H · ${DAYS[0]} ${DATES[0]} ${state.depTime} · ${tx([tmObj.shortZh, tmObj.shortEn])} ${state.party}${tx(['人', 'p'])}</span><button type="button" class="dm-dep" data-studio="dep">${tx(['改出发/交通', 'Trip Setup'])}</button></div>` +
    `<div class="dm-btns">` +
      `<button class="dm-btn" data-studio="ota">▶ ${tx(['OTA 22:00 避坑', 'OTA 22:00 Replay'])}</button>` +
      `<button class="dm-btn" data-studio="night">🌆 ${tx(['18:08 渔排点灯', '18:08 Rafts'])}</button>` +
      `<button class="dm-btn" data-studio="tide">🌊 ${tx(['潮汐与学生证', 'Tides & ID'])}</button>` +
    `</div>` +
    `<div class="dm-foot mono"><span>${esc(tideFoot)}</span><b>${td2 ? td2.range.toFixed(2) + 'm' : '48H'} ✦</b></div>` +
  `</div>`;
}

function syncFloatingTops() {
  const bar = $('#mapbar');
  if (!bar) return;
  const isMob = mobile();
  const y = isMob ? '' : Math.max(54, bar.offsetTop + bar.offsetHeight + 6) + 'px';
  for (const id of ['#ferrydock', '#deppop', '#explorepop', '#ghostcard']) {
    const el = $(id);
    if (el) el.style.top = y;
  }
}

let _lastFerryKey = '';
function renderFerryDock() {
  const dock = $('#ferrydock');
  if (!dock) return;
  const hideDock = (mobile() && !_ferryOpen) || _depOpen || state.lens || (typeof _exploreOpen !== 'undefined' && _exploreOpen) || state.sheet;
  if (hideDock) { dock.hidden = true; _lastFerryKey = 'hidden'; return; }
  const wasHidden = dock.hidden;
  dock.hidden = false;
  if (wasHidden) syncFloatingTops();
  const m = tod(state.t);
  const fGone = m >= hm('18:00'), dGone = m >= hm('17:00'), mGone = m >= hm('16:50');
  const key = [_ferryOpen ? 1 : 0, dGone ? 1 : 0, fGone ? 1 : 0, mGone ? 1 : 0, _otaReceipt ? 1 : 0, state.otaMode ? 1 : 0, state.lang, _ferryOpen ? fmtT(state.t) : ''].join('|');
  if (key === _lastFerryKey && !wasHidden) return;
  _lastFerryKey = key;
  if (!_ferryOpen) {
    dock.className = 'fd-mini';
    dock.innerHTML =
      `<span class="fd-tag mono">${tx(['船班参考', 'FERRY PLANNER'])}</span>` +
      `<span class="fdm-st mono${dGone ? ' bad' : ''}">${tx(['呆呆', 'Daidai'])} 17:00 ${dGone ? '✕' : '✓'}</span>` +
      `<span class="fdm-st mono${fGone ? ' bad' : ''}">${tx(['分界洲 18:00（保守）', 'Fenjiezhou 18:00 plan'])} ${fGone ? '✕' : '✓'}</span>` +
      `<button class="fd-btn ota" data-ota-replay>▶ ${tx(['OTA 22:00对照', 'OTA Replay'])}</button>` +
      `<button class="fd-btn night" data-nightfall>🌆 ${tx(['渔排点灯', 'Nightfall'])}</button>` +
      `<button class="fd-btn" data-fd-expand>${tx(['展开 ▾', 'More ▾'])}</button>`;
    return;
  }
  dock.className = 'fd-full';
  const rows = [
    { name_zh: '南湾猴岛 · 停止入园', name_en: 'Nanwan Monkey Island · Last Entry', cut: hm('16:50'), cutStr: '16:50' },
    { name_zh: '呆呆岛 · 末班离岛船', name_en: 'Daidai · Last Boat', cut: hm('17:00'), cutStr: '17:00' },
    { name_zh: '分界洲 · 保守离岛时间', name_en: 'Fenjiezhou · Plan to Leave By', cut: hm('18:00'), cutStr: '18:00' },
  ];
  const anyGone = rows.some((r) => m >= r.cut);
  const flapRows = rows.map((r) => {
    const gone = m >= r.cut;
    const status = gone ? tx(['已到参考时点', 'AT OR PAST']) : tx(['未到参考时点', 'BEFORE']);
    return `<div class="fd-row${gone ? ' gone' : ''}"><div class="fd-nm">${esc(state.lang === 'en' ? r.name_en : r.name_zh)}</div><div class="fd-tm mono">${r.cutStr}</div><div class="fd-st mono">${esc(status)}</div></div>`;
  }).join('');

  const advice = m >= hm('18:00')
    ? tx(['已到分界洲 18:00 保守离岛参考时点。当天末班及开航情况请查景区公告。尚未上岛可改去夜市。', 'The timeline has reached our 18:00 target for leaving Fenjiezhou. Check the park notice for today’s last boat and service status. If you’re still on shore, try the night market.'])
    : m >= hm('17:00')
      ? tx(['时间轴已到呆呆岛 17:00 末班参考时点。尚未上岛可改去清水湾自由灯塔看日落。', 'The timeline has reached Daidai’s listed 17:00 last boat. If you’re still on shore, try the Freedom Lighthouse at Clearwater Bay for sunset.'])
      : tx(['按时间轴对照上述参考时间。当天班次与入园时间请查景区公告。', 'Compare the selected time with the planning times above. Check park notices for today’s sailings and admission hours.']);

  const receipt = _otaReceipt ? `<div class="fd-receipt crop-card">
    <div class="fdr-h"><span class="badge estimate">${tx(['旧攻略损失回执', 'OTA 22:00 LOSS RECEIPT'])}</span><span class="fdr-ok">${tx(['VS 照我们走 · 18:08 日落 ✓', 'VS OUR ROUTE · 18:08 ✓'])}</span></div>
    <div class="fdr-grid mono">
      <div><small>${tx(['滞留耗时', 'STRANDED'])}</small><b>+4h 00m</b></div>
      <div><small>${tx(['额外车费', 'EXTRA CAB'])}</small><b>+¥60–90</b></div>
      <div><small>${tx(['错过点位', 'MISSED'])}</small><b>2 ${tx(['站', 'STOPS'])}</b></div>
    </div>
    <p class="fdr-note">${tx(['情景模拟按旧攻略的 22:00 末班出发，设定为 20:50 抵达牛岭码头时闸门已锁，且已错过 19:10 的 88 路末班。损失为情景估算。', 'This simulation follows an older guide’s 22:00 ferry listing. In the scenario, the gate is locked when you reach Niuling Pier at 20:50 and you’ve missed the 19:10 last Bus 88. Losses are estimates.'])}</p>
    <button class="fd-fix" data-ota-reset>${tx(['✓ 切回「照我们走」17:50 登渔排看日落', '✓ Switch to Our Plan (17:50 Sunset Rafts)'])}</button>
  </div>` : '';

  dock.innerHTML =
    `<div class="fd-head"><span class="fd-tag mono">${tx(['船班参考', 'FERRY PLANNER'])}</span><b class="mono">${fmtT(state.t)}</b><button data-fd-close aria-label="close">×</button></div>` +
    `<div class="fd-board">${flapRows}</div>` +
    `<p class="fd-adv${anyGone ? ' warn' : ''}">${esc(advice)}</p>` +
    `<div class="fd-acts">` +
      `<button id="otaReplayBtn" class="fd-btn ota${state.otaMode ? ' on' : ''}" data-ota-replay>${tx(['▶ 按旧攻略 22:00 走一遍', '▶ Replay OTA 22:00'])}</button>` +
      `<button id="nightfallBtn" class="fd-btn night" data-nightfall>${tx(['🌆 18:08 渔排入夜剧场', '🌆 18:08 Raft Lights'])}</button>` +
    `</div>` +
    receipt;
}

function runOtaReplay() {
  touch();
  if (typeof cruiseStop === 'function') cruiseStop();
  state.otaMode = true;
  _otaReceipt = true;
  _ferryOpen = true;
  if (typeof renderMapbar === 'function') renderMapbar();
  renderFerryDock();
  if (typeof sndBell === 'function') sndBell();
  // Focus Fenjiezhou Pier & Island channel
  const c = camFor(boundsOf(['G1', 'S06'].filter((id) => P[id])), mobile() ? { l: 40, r: 40, t: 90, b: 120 } : { l: 240, r: 220, t: 100, b: 140 }, 30);
  tweenCam(c, 750);
  setT(1440 + hm('17:45'));
  const red = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  clearTimeout(_studioTimer);
  _studioTimer = setTimeout(() => { animateT(1440 + hm('21:55'), red ? 0 : 3200); }, 120);
}

function runNightfallTheater() {
  touch();
  if (typeof cruiseStop === 'function') cruiseStop();
  state.otaMode = false;
  _otaReceipt = false;
  if (typeof renderFerryDock === 'function') renderFerryDock();
  state.tab = 'stop'; state.follow = false;
  if (mobile()) setDock('peek', true);
  const verse = document.getElementById('harbourVerse');
  verse.innerHTML = '<small>' + tx(['新村港　/　日落模拟','XINCUN HARBOUR　/　SIMULATION']) + '</small><br>' +
    tx(['“明早从缆车上，还能认出这片屋顶吗？”','“Will we spot these roofs from the cable car tomorrow?”']) +
    '<i> Amara</i>';
  document.body.classList.add('harbour-evening');
  clearTimeout(runNightfallTheater.fade);
  runNightfallTheater.fade = setTimeout(() => document.body.classList.remove('harbour-evening'), 6600);
  if (P.S08) tweenCam({ cx: P.S08[0], cy: P.S08[1], s: mobile() ? 12 : 17 }, 800);
  setT(1440 + hm('17:44'));
  const red = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  clearTimeout(_studioTimer);
  _studioTimer = setTimeout(() => { animateT(1440 + hm('18:36'), red ? 0 : 3600); }, 120);
}

function studentIdWidget() {
  const st = state.studentFlip;
  const tries = state.studentTries || 0;
  const isWin = st === 'win', isRef = st === 'refused';
  const flipped = isWin || isRef;
  return `<div class="stu-wrap crop-card">
    <div class="stu-head"><b>${tx(['国际学生证 · 窗口翻盖试运', 'Intl Student ID · Ticket Counter Flip'])}</b><span class="mono">${tx(['彩蛋不计入保底预算', 'Excluded from base budget'])}</span></div>
    <button id="stuCard" class="stu-card${flipped ? ' flipped' : ''}${isWin ? ' win' : ''}${isRef ? ' ref' : ''}" data-stu-flip aria-pressed="${flipped}">
      <div class="stu-face front">
        <div class="stu-top mono"><span>LI'AN PILOT ZONE · PASS</span><span>PASSPORT + ENROLMENT</span></div>
        <div class="stu-nm">${tx(['Amara · 点击模拟窗口验票', 'Amara · Simulate a ticket check'])} ↗</div>
        <div class="stu-sub mono">${tx(['分界洲参考优惠约省 ¥56–81 · 猴岛成人参考 ¥154、官网学生价 ¥120· 合计估算省 ¥90–115', 'Fenjiezhou estimated saving ¥56–81 · Monkey Island ¥154 adult estimate, ¥120 listed student fare · estimated total ¥90–115'])}</div>
      </div>
      <div class="stu-face back">
        <div class="stu-stamp mono ${isWin ? 'ok' : 'no'}">${isWin ? 'STUDENT ✓' : 'REFUSED'}</div>
        <div class="stu-res">${isWin
          ? tx(['模拟通过。若两站优惠均适用，公开价估算可省 ¥90–115；猴岛¥120为官网产品页优惠价，不是窗口确认价。外国学生证资格待核，优惠不计入预算。', 'Simulation only. If eligible at both parks, public-price estimates suggest ¥90–115 savings; Monkey Island ¥120 is the official product-page fare, not a confirmed counter fare. Foreign student-card eligibility is unverified; discounts are excluded from the budget.'])
          : tx(['模拟未通过。两处景区均未公开说明外国学生证资格或护照替代证件流程；请先向窗口核验。点击可切换模拟结果。', 'Simulation declined. Neither park publicly explains foreign student-card eligibility or passport alternatives. Check with the ticket office; tap to switch the simulated result.'])}</div>
      </div>
    </button>
    <div class="stu-kit mono">${tx(['四件套清单：护照原件 + 校园卡 + 英文在读证明 + 学校公章 · 试过 ', 'Bring 4 items: Passport + Campus ID + Enrolment Letter + Seal · flips '])}${tries}</div>
  </div>`;
}

const TIDE_TYPE_EN = { '小潮': 'Neap', '小潮最小': 'Min Neap', '转大潮': 'Rising Tide', '大潮': 'Spring Tide', '大潮最大': 'Max Spring', '中潮': 'Moderate' };

function tideGaugeSvgHtml(m) {
  const waterY = Math.round(92 - ((m - 0.65) / 0.90) * 52);
  const exposed = m <= 1.05;
  return `<svg class="td-svg" viewBox="0 0 320 112" aria-hidden="true">
    <rect width="320" height="112" fill="var(--shallow)" opacity=".55"/>
    <path d="M0 96 L95 76 L158 84 L218 68 L320 96 V112 H0 Z" fill="#C9A875"/>
    <circle cx="118" cy="79" r="3" fill="#B3261A"/><circle cx="136" cy="83" r="2.5" fill="#1E7A72"/>
    <rect x="228" y="34" width="66" height="8" rx="1" fill="#8A5A3C"/><line x1="240" y1="42" x2="240" y2="96" stroke="#5A4230" stroke-width="2"/><line x1="282" y1="42" x2="282" y2="96" stroke="#5A4230" stroke-width="2"/>
    <rect x="0" y="${waterY}" width="320" height="${112 - waterY}" fill="var(--teal)" opacity=".52"/>
    <line x1="0" y1="${waterY}" x2="320" y2="${waterY}" stroke="var(--ink)" stroke-width="1.4" stroke-dasharray="4 3"/>
    <text x="10" y="${Math.max(16, waterY - 5)}" font-size="10" font-family="monospace" fill="var(--ink)">${m.toFixed(2)}m · ${exposed ? tx(['滩涂礁石露出 · 赶海开放', 'Reef flats exposed · Tidepool OK']) : tx(['高潮水位 · 宜坐船登渔排', 'High water · Rafts & ferries'])}</text>
  </svg>`;
}

function tideSheet() {
  const dk = state.tideDate || '12-18';
  const info = TIDE_DEC_2026[dk] || TIDE_DEC_2026['12-18'];
  const sun = sunForDec(dk);
  const lm = hm(info.low);
  const winStr = `${hhmm(lm - 120)}–${hhmm(lm + 60)}`;
  const daysHtml = Array.from({ length: 31 }, (_, i) => {
    const key = '12-' + pad(i + 1);
    const td = TIDE_DEC_2026[key];
    const cls = ['td-day', td.ok === true ? 'spring' : td.ok === 'marginal' ? 'marg' : '', key === dk ? 'on' : ''].filter(Boolean).join(' ');
    return `<button class="${cls}" data-tide-d="${key}"><b>${i + 1}</b><small>${td.range.toFixed(2)}</small></button>`;
  }).join('');

  const m = state.tideMeters != null ? +state.tideMeters : info.range;
  const typeLbl = state.lang === 'en' ? (TIDE_TYPE_EN[info.type] || info.type) : info.type;

  return `<button class="x" data-close aria-label="close">×</button>
    <h3 id="sheetTitle">${tx(['2026年12月 陵水真实潮汐与赶海水尺', 'Dec 2026 Lingshui Tide Calendar & Gauge'])}${state.lang === 'bi' ? '<span class="en">31-Day Spring/Neap Tides</span>' : ''}</h3>
    <p class="lead">${tx(['黎安港/新村港半日潮平均潮差仅 0.36 m，仅大潮日（12/7–11、12/20–25）露出岭仔村海草礁石。', 'Only spring-tide days (Dec 7–11, 20–25) fully expose Lingzai seagrass & coral reefs.'])}</p>
    <div class="td-hero crop-card">
      <div><small class="mono">${dk} · ${esc(typeLbl)}${info.note_zh ? ' · ' + tx([info.note_zh, info.note_en]) : ''}</small><b class="td-big mono">${info.range.toFixed(2)} m</b></div>
      <div class="td-meta mono">
        <span>${tx(['赶海窗口', 'Tidepool'])}: <b>${info.ok ? winStr : tx(['小潮无窗口', 'None (Neap)'])}</b></span>
        <span>${tx(['日出/日落', 'Sun'])}: <b>${sun.sunrise} / ${sun.sunset}</b></span>
      </div>
      <span class="badge ${info.ok === true ? 'verified' : info.ok === 'marginal' ? 'likely' : 'estimate'}">${info.ok === true ? tx(['✦ 大潮赶海成立', '✦ Spring Tide OK']) : info.ok === 'marginal' ? tx(['临界过渡日', 'Marginal']) : tx(['不建议赶海', 'Not Ideal'])}</span>
    </div>
    <div class="td-cal" role="grid" aria-label="2026-12">${daysHtml}</div>
    <div class="td-gauge crop-card">
      <div class="tdg-top"><b>${tx(['拖动潮汐水尺 · 看海水漫过渔排', 'Drag Tide Gauge (0.65m – 1.55m)'])}</b><span class="mono" id="tideRead">${m.toFixed(2)} m</span></div>
      ${tideGaugeSvgHtml(m)}
      <input id="tideSlider" type="range" min="0.65" max="1.55" step="0.05" value="${m.toFixed(2)}" aria-label="Tide height">
      <div class="td-cap">${tx(['示意剖面 · 依据爱潮汐表 2026-12 天文潮模型，非精确淹没预报。', 'Schematic section derived from astronomical tide table; indicative only.'])}</div>
    </div>
    ${studentIdWidget()}`;
}

function toggleLocateMe() {
  if (state.userLoc) {
    state.userLoc = null;
    if (typeof renderMapbar === 'function') renderMapbar();
    if (typeof markCvDirty === 'function') markCvDirty(true);
    if (typeof showMapToast === 'function') showMapToast(tx(['已关闭现场定位', 'Location pin hidden']));
    return;
  }
  const applyLoc = (lat, lng, simulated) => {
    state.userLoc = { lat, lng, simulated };
    let near = null, bestKm = Infinity;
    for (const s of stops) {
      if (!s.coord || !s.coord.wgs84 || s.kind === 'end') continue;
      const d = typeof haversineKm === 'function' ? haversineKm(lng, lat, s.coord.wgs84.lng, s.coord.wgs84.lat) : 0;
      if (d < bestKm) { bestKm = d; near = s; }
    }
    const [mx, my] = project(lng, lat);
    if (typeof tweenCam === 'function' && typeof clampCam === 'function') {
      tweenCam(clampCam({ cx: mx, cy: my, s: Math.max(cam.s, 7.5) }), 650);
    }
    if (typeof renderMapbar === 'function') renderMapbar();
    if (typeof markCvDirty === 'function') markCvDirty(true);
    const nearTxt = near ? `${esc(nameOf(near))} (${bestKm.toFixed(1)} km)` : '新村码头';
    const prefix = simulated ? tx(['📍 模拟现场·新村码头', '📍 Demo pos · Xincun Pier']) : tx(['📍 现场实时定位', '📍 Live GPS']);
    const cutHint = tx(['行程参考 · 呆呆岛末班 17:00 / 分界洲按 18:00 前离岛安排', 'Planning times · Daidai last boat 17:00 / Leave Fenjiezhou by 18:00']);
    if (typeof showMapToast === 'function') showMapToast(`${prefix} · ${tx(['距', 'Nearest'])} ${nearTxt} · ${cutHint}`);
  };
  if (typeof navigator !== 'undefined' && navigator.geolocation && typeof navigator.geolocation.getCurrentPosition === 'function') {
    let settled = false;
    const fallbackTimer = setTimeout(() => {
      if (!settled) { settled = true; applyLoc(18.41227, 109.97588, true); }
    }, 4600);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        const la = pos.coords.latitude, ln = pos.coords.longitude;
        if (la >= 18.2 && la <= 18.75 && ln >= 109.75 && ln <= 110.35) applyLoc(la, ln, false);
        else applyLoc(18.41227, 109.97588, true);
      },
      () => {
        if (settled) return;
        settled = true;
        clearTimeout(fallbackTimer);
        applyLoc(18.41227, 109.97588, true);
      },
      { enableHighAccuracy: false, timeout: 4500, maximumAge: 60000 }
    );
  } else {
    applyLoc(18.41227, 109.97588, true);
  }
}

function wireBoardingStub() {
  const stub = document.getElementById('bpStub');
  if (!stub || stub.dataset.bound) return;
  stub.dataset.bound = '1';
  let startX = 0, startY = 0, dragging = false;
  const triggerTear = () => {
    if (stub.dataset.torn) return;
    stub.dataset.torn = '1';
    stub.style.transform = "";
    stub.classList.add('torn');
    if (typeof sndBell === 'function') sndBell();
    setTimeout(() => { touch(); if (typeof cruiseStart === 'function') cruiseStart(); }, 220);
  };
  stub.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    dragging = true;
    startX = e.clientX; startY = e.clientY;
    stub.setPointerCapture(e.pointerId);
  });
  stub.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = Math.max(0, e.clientX - startX), dy = Math.max(0, e.clientY - startY);
    const pull = Math.min(72, Math.hypot(dx, dy));
    stub.style.transform = `translate(${(pull * 0.35).toFixed(1)}px, ${(pull * 0.55).toFixed(1)}px) rotate(${(pull * 0.08).toFixed(1)}deg)`;
  });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    const pull = Math.hypot(Math.max(0, e.clientX - startX), Math.max(0, e.clientY - startY));
    if (pull >= 36) triggerTear();
    else stub.style.transform = '';
  };
  stub.addEventListener('pointerup', endDrag);
  stub.addEventListener('pointercancel', endDrag);
  stub.addEventListener('click', (e) => { e.stopPropagation(); triggerTear(); });
  stub.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); triggerTear(); }
  });
}

function bindStudio() {
  const fd = $('#ferrydock');
  if (fd) {
    fd.addEventListener('click', (e) => {
      e.stopPropagation();
      if (e.target.closest('[data-fd-close]')) { toggleFerryDock(false); return; }
      if (e.target.closest('[data-fd-expand]')) { toggleFerryDock(true); return; }
      if (e.target.closest('[data-ota-replay]')) { runOtaReplay(); return; }
      if (e.target.closest('[data-nightfall]')) { runNightfallTheater(); return; }
      if (e.target.closest('[data-ota-reset]')) {
        state.otaMode = false; _otaReceipt = false;
        if (typeof markCvDirty === 'function') markCvDirty();
        renderFerryDock();
        state.tab = 'stop'; state.follow = false;
  if (mobile()) setDock('peek', true);
  const verse = document.getElementById('harbourVerse');
  verse.innerHTML = '<small>' + tx(['新村港　/　日落模拟','XINCUN HARBOUR　/　SIMULATION']) + '</small><br>' +
    tx(['“明早从缆车上，还能认出这片屋顶吗？”','“Will we spot these roofs from the cable car tomorrow?”']) +
    '<i> Amara</i>';
  document.body.classList.add('harbour-evening');
  clearTimeout(runNightfallTheater.fade);
  runNightfallTheater.fade = setTimeout(() => document.body.classList.remove('harbour-evening'), 6600);
  if (P.S08) tweenCam({ cx: P.S08[0], cy: P.S08[1], s: 8.5 }, 750);
        setT(1440 + hm('17:50'));
      }
    });
  }
  const sh = $('#sheet');
  if (sh) {
    sh.addEventListener('input', (e) => {
      if (e.target.id === 'tideSlider') {
        state.tideMeters = +e.target.value;
        const rd = sh.querySelector('#tideRead');
        if (rd) rd.textContent = state.tideMeters.toFixed(2) + ' m';
        const svg = sh.querySelector('.td-svg');
        if (svg) svg.outerHTML = tideGaugeSvgHtml(state.tideMeters);
      }
    });
  }
}
