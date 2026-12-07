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
    out += `<p class="basis">${state.branch === 'alt' ? tx(['当前按「大风停航·岸上备选」计算。', 'Calculated for Windy Plan B (shoreline).']) : ''}` +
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
  return out;
}
// the reader's own confirmations: session only, nothing is stored on the device
const ticked = new Set();
function chkProgress() {
  const tot = R.verify_checklist.length, n = R.verify_checklist.filter((c) => ticked.has(c.id)).length;
  return `<div class="chkprog"><span>${tx(['我已确认', 'Confirmed by me'])} <b>${n}</b> / ${tot}</span><span class="vbar2"><i style="width:${(n / tot) * 100}%"></i></span></div>`;
}
function checkSheet() {
  const L = state.lang, V = M.verify;
  let out = `<button class="x" data-close aria-label="close">×</button><h3 id="sheetTitle">${L === 'en' ? 'Confirm before you go' : '出发前核实清单'}${L === 'bi' ? '<span class="en">Confirm before you go</span>' : ''}</h3>`;
  out += `<p class="lead">${tx(UI.checkLead)}</p><p class="basis">${esc(zh_en(V, 'line'))} · ${esc(zh_en(V, 'definition'))}</p>${chkProgress()}`;
  for (const c of R.verify_checklist) {
    const refs = c.refs.map((r) => `<button data-go="${r}" aria-label="${esc(r)}">${refLabel(r)}</button>`).join('');
    const on = ticked.has(c.id);
    out += `<div class="chk${on ? ' done' : ''}"><div class="imp ${c.impact}">${tx(UI.impact[c.impact])}<div class="refs">${refs}</div></div><div>
      <div class="t">${L === 'en' ? esc(c.item_en) : esc(c.item_zh)}${L === 'bi' ? `<span class="en">${esc(c.item_en)}</span>` : ''}</div>
      <div class="est-line">${tx(['我们的估计', 'Our estimate'])}: ${esc(zh_en(c, 'our_estimate'))}</div>
      <div class="h">${esc(zh_en(c, 'how'))}</div>
      ${c.when_zh ? `<div class="h when">${esc(L === 'en' ? c.when_en : c.when_zh)}</div>` : ''}
      <div class="c">${esc(zh_en(c, 'channel'))}</div>
      <div class="tickrow"><label class="tick"><input type="checkbox" data-chk="${c.id}"${on ? ' checked' : ''}><span>${tx(['我已确认这一项', 'I have confirmed this'])}</span></label>
      ${c.leg ? `<button class="jump" data-leg="${c.leg}">${tx(['看这一段', 'Show this leg'])} →</button>` : ''}</div></div></div>`;
  }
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
  const customNote = (state.branch === 'alt' || state.skipped.size || modeCustom)
    ? [
        state.branch === 'alt' ? tx(['大风备选', 'Plan B']) : '',
        modeCustom ? `${state.party}${tx(['人', 'p'])}·${tx([tmObj.shortZh, tmObj.shortEn])}` : '',
        state.skipped.size ? tx([`略 ${state.skipped.size} 站`, `-${state.skipped.size}`]) : '',
      ].filter(Boolean).join(' · ')
    : `${esc(zh_en(T, 'party'))} ${L === 'en' ? 'Full range' : '全区间'} ${range(B.lean.total, B.comfort.total)}`;
  $('#stats').innerHTML =
    `<div class="stat"><b>${n}</b><small>${L === 'en' ? 'stops · 2 nights' : '站 · 2 夜'}</small></div>` +
    `<button class="stat tiersbtn" id="statCost" title="${esc(zh_en(T, 'formula'))}"><b>${tx(['轻装', 'Lean'])} ¥${money(B.lean.total)} · ${tx(['舒适', 'Comfort'])} ¥${money(B.comfort.total)}</b><small>${customNote}</small></button>` +
    `<button class="stat ver" id="statVer" title="${esc(zh_en(V, 'definition'))}"><b>${V.firm} ${tx(['项有依据', 'sourced'])} · ${V.open} ${tx(['项待电询', 'to confirm'])}</b><span class="vbar2"><i style="width:${(V.firm / V.total) * 100}%"></i></span></button>`;
  $('#btnPrint').textContent = tx(UI.print);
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
