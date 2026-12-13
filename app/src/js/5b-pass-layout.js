// ---------------------------------------------------------------- boarding pass layout: front and back
function frame(ctx, P_) {
  ctx.fillStyle = P_.bg; ctx.fillRect(0, 0, PASS.w, PASS.h);
  ctx.strokeStyle = P_.ink; ctx.lineWidth = 2; ctx.strokeRect(24, 24, 1032, 1872);
  ctx.strokeStyle = P_.coast; ctx.lineWidth = 0.75; ctx.strokeRect(32, 32, 1016, 1856);
}
function head(ctx, P_, L, back) {
  const m = PASS.m;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillStyle = P_.ink; ctx.font = `600 52px ${FZ}`;
  const title = back ? (L === 'en' ? 'Confirm before you go' : '出发前核实清单') : L === 'en' ? 'Offshore 48 Hours' : '离岸48小时';
  ctx.fillText(fit(ctx, title, 700, 52, FZ, 36), m, 114);
  ctx.fillStyle = P_.ink2; ctx.font = `italic 22px ${FN}`;
  ctx.fillText(back ? 'BOARDING PASS · BACK · pre-departure checklist' : 'OFFSHORE 48 HOURS · BOARDING PASS', m, 150);
  ctx.font = `16px ${FM}`; ctx.fillText(back ? 'Tick each line after you have asked.' : "LI'AN ⇄ LINGSHUI · 18°24′N 110°01′E", m, 182);
  ctx.fillStyle = P_.ink; ctx.fillRect(m, 210, 968, 2);
  // stamp
  ctx.save(); ctx.translate(900, 118); ctx.rotate(-0.044);
  ctx.strokeStyle = P_.teal; ctx.lineWidth = 2.5; ctx.strokeRect(-112, -52, 224, 104);
  ctx.fillStyle = P_.teal; ctx.textAlign = 'center'; ctx.font = `500 21px ${FM}`;
  ctx.fillText(`${M.verify.firm} SOURCED`, 0, -14); ctx.fillText(`${M.verify.open} TO CONFIRM`, 0, 14); ctx.font = `14px ${FM}`; ctx.fillText('CHECKED ' + M.checked_at, 0, 38);
  ctx.restore(); ctx.textAlign = 'left';
}
async function renderPassFront(opts) {
  await document.fonts.ready;
  const P_ = TONES[opts.tone], L = opts.lang, c = cv(PASS.w, PASS.h), ctx = c.getContext('2d'), m = PASS.m, zh = L !== 'en', en = L !== 'zh';
  frame(ctx, P_); head(ctx, P_, L, false);
  // voyage strip
  const B = typeof computeBudget === 'function' ? computeBudget() : { lean: M.tiers.lean, comfort: M.tiers.comfort };
  const names = opts.names.trim() || (L === 'en' ? state.party + (state.party === 1 ? ' traveller' : ' travellers') : state.party + ' 人同行');
  const tot = B[opts.tier].total, tlabel = opts.tier === 'lean' ? tx0(L, ['轻装', 'Lean']) : tx0(L, ['舒适', 'Comfort']);
  const activeCount = chain().filter((c) => c.type === 'stop' && c.x.kind === 'stop' && !state.skipped.has(c.x.id)).length;
  const cols = [[L === 'en' ? 'TRAVELLERS' : '同行者 TRAVELLERS', names], ['VOYAGE   ' + DATES[0], `${DAYS[0]} ${hhmm(START)} → ${DAYS[2]} ${hhmm(END)}`], [L === 'en' ? 'STOPS' : '行程 STOPS', activeCount + (L === 'en' ? ' stops · 2 nights' : ' 站 · 2 夜')], [L === 'en' ? 'EST. PER PERSON' : '人均 EST.', `${tlabel} ¥${money(tot)}`]];
  cols.forEach(([k, v], i) => {
    const x = m + i * 242;
    if (i) { ctx.fillStyle = P_.rule; ctx.fillRect(x - 12, 224, 1, 76); }
    ctx.fillStyle = P_.ink2; ctx.font = `13px ${FM}`; ctx.fillText(k, x, 246);
    ctx.fillStyle = i === 3 ? P_.accent : P_.ink; ctx.font = fit(ctx, v, 222, i === 3 ? 28 : 22, i === 0 ? FS : FM, 14) && ctx.font; ctx.fillText(fit(ctx, v, 222, i === 3 ? 28 : 22, i === 0 ? FS : FM, 14), x, 284);
  });
  ctx.fillStyle = P_.rule; ctx.fillRect(m, 312, 968, 1);
  drawMiniMap(ctx, m, 328, 968, 370, P_);
  // itinerary: numbered stops only, plus the two nights; 3 day headers
  const rows = [];
  for (let d = 0; d < 3; d++) {
    rows.push({ day: d });
    for (const it of chain0()) {
      if (dayOf(it.a) !== d) continue;
      if (it.type === 'stop' && it.x.kind === 'stop') rows.push({ s: it.x }); else if (it.type === 'night') rows.push({ n: it.x });
    }
  }
  let y = 722;
  ctx.textBaseline = 'alphabetic';
  const dayName = [
    [`${DAYS[0]} ${DATES[0]} · 黎安 → 陵水县城`, `${DAYS[0]} ${DATES[0]} · Li'an → county town`],
    [`${DAYS[1]} ${DATES[1]} · 分界洲岛 → 新村`, `${DAYS[1]} ${DATES[1]} · Fenjiezhou → Xincun`],
    [`${DAYS[2]} ${DATES[2]} · 早市 → 猴岛 → 回程`, `${DAYS[2]} ${DATES[2]} · market → Monkey Island → home`],
  ];
  const nDays = 3, nStops = rows.filter((r) => r.s).length, nNights = rows.filter((r) => r.n).length;
  const baseH = nDays * 34 + nStops * (L === 'bi' ? 44 : 36) + nNights * 36;
  const rowScale = baseH > 730 ? 730 / baseH : 1;
  const rowH = Math.round(44 * rowScale), stepS = Math.round(36 * rowScale), dayH = Math.round(34 * rowScale);
  for (const r of rows) {
    if (r.day != null) {
      ctx.fillStyle = P_.row; ctx.fillRect(m, y - 26, 968, 34); ctx.fillStyle = P_.accent; ctx.font = `600 17px ${FM}`;
      ctx.fillText(L === 'en' ? dayName[r.day][1] : dayName[r.day][0], m + 12, y - 3); y += dayH; continue;
    }
    if (r.s) {
      const s = r.s, l = legInto(s.id), sk = state.skipped.has(s.id);
      ctx.save(); if (sk) ctx.globalAlpha = 0.4;
      ctx.fillStyle = P_.ink2; ctx.font = `18px ${FM}`; ctx.fillText(hhmm(s.arrive), m + 6, y);
      ctx.strokeStyle = P_.ink; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.arc(m + 112, y - 6, 13, 0, 7); if (s.coord.precision !== 'exact' || sk) ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = P_.ink; ctx.font = `500 13px ${FM}`; ctx.textAlign = 'center'; ctx.fillText(s.no, m + 112, y - 1); ctx.textAlign = 'left';
      ctx.fillStyle = P_.ink; const t1 = (L === 'en' ? s.card_title_en : s.card_title_zh) + (sk ? (L === 'en' ? ' (skipped)' : '（已跳过）') : '');
      ctx.font = `600 20px ${L === 'en' ? FN : FS}`; ctx.fillText(fit(ctx, t1, 420, 20, L === 'en' ? FN : FS, 14), m + 140, y);
      if (L === 'bi') { ctx.fillStyle = P_.ink2; ctx.font = `italic 15px ${FN}`; ctx.fillText(fit(ctx, s.card_title_en, 420, 15, FN, 11), m + 140, y + 17); }
      ctx.fillStyle = P_.ink2; ctx.font = `15px ${FS}`;
      if (l) ctx.fillText(fit(ctx, (L === 'en' ? l.mode_en : l.mode_zh) + ' ' + l.planned_min + ' min', 230, 15, FS, 11), m + 580, y);
      const mn = sk ? 0 : s.costs.reduce((a, q) => a + (q.optional || q.water ? 0 : q.min), 0), mx = sk ? 0 : s.costs.reduce((a, q) => a + q.max, 0);
      ctx.fillStyle = P_.ink; ctx.font = `17px ${FM}`; ctx.textAlign = 'right'; ctx.fillText(mx ? (s.costs.some((q) => q.confidence === 'estimate') ? '≈' : '') + (mn === mx ? '¥' + mx : '¥' + mn + '–' + mx) : '¥0', m + 968, y); ctx.textAlign = 'left';
      ctx.restore();
    } else {
      const n = r.n; ctx.fillStyle = P_.ink2; ctx.font = `18px ${FM}`; ctx.fillText(hhmm(n.start), m + 6, y);
      ctx.fillStyle = P_.ink2; ctx.beginPath(); ctx.arc(m + 112, y - 6, 8, 0.5, 5.8); ctx.fill();
      ctx.font = `600 19px ${L === 'en' ? FN : FS}`; ctx.fillStyle = P_.ink; ctx.fillText(fit(ctx, L === 'en' ? n.name_en : n.name_zh, 420, 19, L === 'en' ? FN : FS, 14), m + 140, y);
      ctx.fillStyle = P_.ink; ctx.font = `17px ${FM}`; ctx.textAlign = 'right'; ctx.fillText('≈¥' + n.cost.min + '–' + n.cost.max, m + 968, y); ctx.textAlign = 'left';
    }
    ctx.fillStyle = P_.rule; ctx.fillRect(m, y + (r.s && L === 'bi' ? Math.min(26, Math.max(12, rowH - 18)) : 12), 968, 1);
    y += r.s && L === 'bi' ? rowH : stepS;
  }
  tearStub(ctx, P_, L);
  return c;
}
const chain0 = () => chain();
const tx0 = (L, p) => (L === 'en' ? p[1] : p[0]);
function tearStub(ctx, P_, L) {
  const m = PASS.m, y0 = 1480;
  ctx.fillStyle = P_.bg; ctx.beginPath(); ctx.arc(24, y0, 18, -1.57, 1.57); ctx.fill(); ctx.beginPath(); ctx.arc(1056, y0, 18, 1.57, 4.71); ctx.fill();
  ctx.strokeStyle = P_.ink2; ctx.setLineDash([8, 6]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(44, y0); ctx.lineTo(1036, y0); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = P_.ink2; ctx.font = `13px ${FM}`; ctx.fillText('✂ TEAR HERE', m, y0 - 10);
  const T = M.tiers, B = typeof computeBudget === 'function' ? computeBudget() : { lean: T.lean, comfort: T.comfort }, sx = m, sw = 560;
  const cats = [['transport', '交通', 'Transport'], ['food', '餐饮', 'Food'], ['tickets', '门票与体验', 'Tickets & activities'], ['lodging', '住宿', 'Lodging']];
  const mx = Math.max(1, ...Object.values(B.comfort.by_cat));
  cats.forEach(([k, z, e], i) => {
    const yy = 1530 + i * 46, lo = B.lean.by_cat[k], hi = B.comfort.by_cat[k];
    ctx.fillStyle = P_.ink; ctx.font = `17px ${FS}`; ctx.fillText(L === 'en' ? e : z, sx, yy);
    ctx.fillStyle = P_.rule; ctx.fillRect(sx + 150, yy - 14, 250, 14);
    ctx.fillStyle = P_.ink; ctx.fillRect(sx + 150, yy - 14, 250 * lo / mx, 14);
    ctx.fillStyle = P_.warm; ctx.globalAlpha = 0.65; ctx.fillRect(sx + 150 + 250 * lo / mx, yy - 14, 250 * (hi - lo) / mx, 14); ctx.globalAlpha = 1;
    ctx.fillStyle = P_.ink; ctx.font = `16px ${FM}`; ctx.textAlign = 'right'; ctx.fillText(`¥${lo}–${hi}`, sx + sw, yy); ctx.textAlign = 'left';
  });
  ctx.fillStyle = P_.ink; ctx.font = `600 20px ${FM}`; ctx.fillText(`${tx0(L, ['轻装', 'LEAN'])} ¥${money(B.lean.total)}   ·   ${tx0(L, ['舒适', 'COMFORT'])} ¥${money(B.comfort.total)}`, sx, 1736);
  ctx.fillStyle = P_.ink2; ctx.font = `14px ${FS}`; wrapText(ctx, L === 'en' ? 'Per person for this party of ' + state.party + '.' : '本次 ' + state.party + ' 人同行，按人均估算。', sw, 20, sx, 1764, 2);
  // right box: top 3 open items + real scannable offline QR code
  const bx = 648, by = 1498, bw = 376, bh = 218;
  ctx.fillStyle = P_.note; ctx.fillRect(bx, by, bw, bh); ctx.strokeStyle = P_.warm; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.strokeRect(bx, by, bw, bh); ctx.setLineDash([]);
  ctx.fillStyle = P_.warm; ctx.font = `700 15px ${FS}`; ctx.fillText(L === 'en' ? 'FOUR PRIORITY CHECKS' : '出发前先确认这 4 件事', bx + 14, by + 28);
  const priorities = [
    ['分界洲岛能用护照买票、入园吗？','Can I enter Fenjiezhou with a passport?'],
    ['渔排晚饭后，19:10 有回程船吗？','Is the 19:10 boat back running?'],
    ['县城宾馆能登记外国护照吗？','Does the town hotel accept passports?'],
    ['新村住宿能登记外国护照吗？','Does the Xincun stay accept passports?']
  ];
  ctx.fillStyle = P_.ink; ctx.font = `14px ${FS}`;
  let yy = by + 56;
  priorities.forEach((pair, i) => { ctx.fillText((i + 1) + '. ' + pair[L === 'en' ? 1 : 0], bx + 14, yy + 34 * i, bw - 28); });
  ctx.fillStyle = P_.ink2; ctx.font = `13px ${FM}`; ctx.fillText(L === 'en' ? `Full ${R.verify_checklist.length}-item list on the back` : `完整 ${R.verify_checklist.length} 项见背面`, 56, 1850);
  const qr = window.PASS_QR;
  if (qr && qr.size && qr.bits) {
    const qSize = 116, qx = 908, qy = 1724, mod = qSize / (qr.size + 4);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(qx, qy, qSize, qSize);
    ctx.strokeStyle = P_.ink; ctx.lineWidth = 1; ctx.strokeRect(qx, qy, qSize, qSize);
    ctx.fillStyle = '#111827';
    for (let r = 0; r < qr.size; r++) {
      for (let c2 = 0; c2 < qr.size; c2++) {
        if (qr.bits[r * qr.size + c2] === '1') {
          ctx.fillRect(qx + (c2 + 2) * mod, qy + (r + 2) * mod, Math.ceil(mod * 1.02), Math.ceil(mod * 1.02));
        }
      }
    }
    ctx.fillStyle = P_.ink; ctx.font = `600 14px ${FS}`;
    ctx.fillText(L === 'en' ? 'SCAN LIVE MAP' : '扫码开实景互动地图', bx, 1762);
    ctx.fillStyle = P_.ink2; ctx.font = `13px ${FM}`;
    ctx.fillText('yeduwuren0.github.io/offshore48', bx, 1786);
    ctx.fillText('offshore48 · Bing / Esri / OSM', bx, 1850);
  } else {
    ctx.textAlign = 'right'; ctx.fillText('offshore48 · Bing / Esri / OSM contributors', 1024, 1850); ctx.textAlign = 'left';
  }
}
async function renderPassBack(opts) {
  await document.fonts.ready;
  const P_ = TONES[opts.tone], L = opts.lang, c = cv(PASS.w, PASS.h), ctx = c.getContext('2d'), m = PASS.m;
  frame(ctx, P_); head(ctx, P_, L, true);
  const items = R.verify_checklist, rowH = Math.min(106, Math.floor(1560 / items.length));
  let y = 252;
  items.forEach((it, i) => {
    ctx.strokeStyle = P_.ink; ctx.lineWidth = 2; ctx.strokeRect(m, y - 20, 22, 22);
    const col = it.impact === 'high' ? P_.accent : it.impact === 'medium' ? P_.warm : P_.ink2;
    ctx.fillStyle = col; ctx.font = `600 13px ${FM}`; ctx.fillText(it.impact.toUpperCase(), m + 40, y - 5);
    ctx.fillStyle = P_.ink; ctx.font = `600 19px ${L === 'en' ? FN : FS}`;
    ctx.fillText(fit(ctx, L === 'en' ? it.item_en : it.item_zh, 800, 19, L === 'en' ? FN : FS, 13), m + 110, y - 4);
    ctx.fillStyle = P_.ink2; ctx.font = `15px ${L === 'en' ? FN : FS}`;
    const how = (L === 'en' ? it.how_en : it.how_zh); wrapText(ctx, how, 820, 20, m + 110, y + 20, 2);
    ctx.font = `13px ${FM}`; ctx.fillStyle = P_.ink; ctx.fillText(fit(ctx, L === 'en' ? it.channel_en : it.channel_zh, 820, 13, FM, 10), m + 110, y + rowH - 40);
    ctx.fillStyle = P_.rule; ctx.fillRect(m, y + rowH - 28, 968, 1);
    y += rowH;
  });
  ctx.fillStyle = P_.ink2; ctx.font = `14px ${FM}`; ctx.fillText(`CHECKED ${M.checked_at} · ${M.verify.firm} sourced · ${M.verify.open} to confirm`, 56, 1850);
  return c;
}

async function renderShareCard916(opts) {
  await document.fonts.ready;
  const P_ = TONES[opts.tone] || TONES.salt, L = opts.lang, c = cv(1080, 1920), ctx = c.getContext('2d'), m = 56;
  frame(ctx, P_);
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left';
  ctx.fillStyle = P_.teal; ctx.font = `600 18px ${FM}`;
  ctx.fillText("OFFSHORE 48 HOURS · 陵水离岸周末路线卡", m, 92);
  ctx.fillStyle = P_.ink; ctx.font = `600 56px ${FZ}`;
  ctx.fillText(L === 'en' ? 'My Offshore 48H' : '我的离岸 48 小时', m, 154);

  // Stamp top-right
  ctx.save(); ctx.translate(908, 118); ctx.rotate(-0.044);
  ctx.strokeStyle = P_.teal; ctx.lineWidth = 2.5; ctx.strokeRect(-114, -46, 228, 92);
  ctx.fillStyle = P_.teal; ctx.textAlign = 'center'; ctx.font = `500 20px ${FM}`;
  ctx.fillText(`${M.verify.firm} SOURCED`, 0, -10);
  ctx.fillText(`${M.verify.open} TO CONFIRM`, 0, 18);
  ctx.restore(); ctx.textAlign = 'left';

  const B = typeof computeBudget === 'function' ? computeBudget() : { lean: M.tiers.lean, comfort: M.tiers.comfort };
  const names = (opts.names || '').trim() || (L === 'en' ? 'Lin & Amara' : '我与国际室友 Amara');
  const activeCount = chain().filter((q) => q.type === 'stop' && q.x.kind === 'stop' && !state.skipped.has(q.x.id)).length;
  const tmObj = typeof TRANSPORT_MODES !== 'undefined' ? (TRANSPORT_MODES[state.transport] || TRANSPORT_MODES.taxi) : { shortZh: '打车', shortEn: 'Cab' };
  ctx.fillStyle = P_.ink2; ctx.font = `18px ${FS}`;
  ctx.fillText(fit(ctx, `${names} · ${DAYS[0]} ${DATES[0]} ${hhmm(START)} 出发 · ${activeCount}站2夜 · ${state.party}人${tmObj.shortZh}`, 960, 18, FS, 14), m, 194);
  ctx.fillStyle = P_.ink; ctx.fillRect(m, 212, 968, 2);

  drawMiniMap(ctx, m, 232, 968, 520, P_);

  ctx.fillStyle = P_.ink2; ctx.font = `600 16px ${FM}`;
  ctx.fillText('3-DAY COASTAL HIGHLIGHTS · 三日海岸核心切片', m, 796);
  const cards = [
    ['DAY 1 · 周五 · 黎安日落', '海归小镇 · 非遗馆 · 18:07 黎安潟湖日落 · 滨河南夜市', "Li'an Returnee Town · Li Brocade · Lagoon Sunset · Night Market"],
    ['DAY 2 · 周六 · 坐船上岛', '陵水酸粉 · 分界洲岛（18:00保守参考）· 18:08 渔排点灯', 'Sour Noodles · Fenjiezhou Ferry Plan · 18:08 Raft Lights'],
    ['DAY 3 · 周日 · 清晨逛渔港', '新村港海鲜早市 · 南湾猴岛跨海索道 · Vibes 返程', 'Dawn Fish Market · Monkey Island Cableway · Campus Return'],
  ];
  let cy = 816;
  for (const [hdr, zhSub, enSub] of cards) {
    ctx.fillStyle = P_.row; ctx.fillRect(m, cy, 968, 108);
    ctx.fillStyle = P_.accent; ctx.fillRect(m, cy, 6, 108);
    ctx.fillStyle = P_.ink; ctx.font = `600 22px ${FS}`;
    ctx.fillText(hdr, m + 22, cy + 36);
    ctx.fillStyle = P_.ink2; ctx.font = `17px ${FS}`;
    ctx.fillText(fit(ctx, L === 'en' ? enSub : zhSub, 920, 17, FS, 13), m + 22, cy + 68);
    if (L === 'bi') {
      ctx.font = `italic 14px ${FN}`;
      ctx.fillText(fit(ctx, enSub, 920, 14, FN, 11), m + 22, cy + 92);
    }
    cy += 122;
  }

  // Quote & budget block
  ctx.fillStyle = P_.note; ctx.fillRect(m, 1200, 968, 250);
  ctx.fillStyle = P_.warm; ctx.fillRect(m, 1200, 8, 250);
  ctx.fillStyle = P_.ink; ctx.font = `italic 28px ${FN}`;
  const qEnd = wrapText(ctx, '“Can you spot the rooftops from the cable car? We had dinner there last night.”', 900, 38, m + 30, 1252, 3);
  ctx.fillStyle = P_.accent; ctx.font = `600 32px ${FM}`;
  ctx.fillText(`轻装 ¥${money(B.lean.total)}/人   ·   舒适 ¥${money(B.comfort.total)}/人`, m + 30, Math.max(1372, qEnd + 36));
  ctx.fillStyle = P_.ink2; ctx.font = `16px ${FS}`;
  ctx.fillText('含交通、餐饮、船票与两晚住宿预估 · 断网单文件秒开，出发前逐项可核对', m + 30, Math.max(1414, qEnd + 74));

  // Tear line & QR footer
  ctx.strokeStyle = P_.ink2; ctx.setLineDash([8, 6]); ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(m, 1492); ctx.lineTo(1024, 1492); ctx.stroke(); ctx.setLineDash([]);
  ctx.fillStyle = P_.ink; ctx.font = `600 28px ${FZ}`;
  ctx.fillText('扫码打开实景互动海图 · 同款 48 小时周末', m, 1564);
  ctx.fillStyle = P_.ink2; ctx.font = `18px ${FM}`;
  ctx.fillText('https://yeduwuren0.github.io/offshore48/', m, 1608);
  ctx.fillStyle = P_.ink2; ctx.font = `16px ${FS}`;
  ctx.fillText('支持「2.5D 巡航 / 出发时刻实时重排 / OTA 末班船避坑 / 9:16 分享卡导出」', m, 1648);
  ctx.fillText('offshore48 · Imagery © Bing Aerial / Esri Topo / OSM contributors', m, 1848);

  const qr = window.PASS_QR;
  if (qr && qr.size && qr.bits) {
    const qSize = 216, qx = 808, qy = 1528, mod = qSize / (qr.size + 4);
    ctx.fillStyle = '#FFFFFF'; ctx.fillRect(qx, qy, qSize, qSize);
    ctx.strokeStyle = P_.ink; ctx.lineWidth = 1.5; ctx.strokeRect(qx, qy, qSize, qSize);
    ctx.fillStyle = '#111827';
    for (let r = 0; r < qr.size; r++) {
      for (let c2 = 0; c2 < qr.size; c2++) {
        if (qr.bits[r * qr.size + c2] === '1') {
          ctx.fillRect(qx + (c2 + 2) * mod, qy + (r + 2) * mod, Math.ceil(mod * 1.02), Math.ceil(mod * 1.02));
        }
      }
    }
    ctx.fillStyle = P_.ink; ctx.textAlign = 'center'; ctx.font = `600 14px ${FS}`;
    ctx.fillText('扫码体验路线', qx + qSize / 2, qy + qSize + 24);
    ctx.textAlign = 'left';
  }
  return c;
}
