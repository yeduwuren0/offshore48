// ---------------------------------------------------------------- boarding pass dialog + download + A4 print
const nowTone = () => (paletteAt(state.t).dark > 0.5 ? 'night' : paletteAt(state.t).gold > 0.5 ? 'sunset' : 'salt');
function passSheet() {
  const L = state.lang, o = passOpts;
  const B = typeof computeBudget === 'function' ? computeBudget() : { lean: M.tiers.lean, comfort: M.tiers.comfort };
  const seg = (name, vals) => vals.map(([v, zh, en]) => `<button data-pass="${name}:${v}" class="${o[name] === v ? 'on' : ''}">${L === 'en' ? en : zh}</button>`).join('');
  return `<button class="x" data-close aria-label="close">×</button><h3 id="sheetTitle">${tx(['离岸 48H 登船证 · 离线生成', 'Offshore 48H Boarding Pass · Offline'])}</h3>
  <div class="passgrid"><div class="passprev"><canvas id="passFront" width="270" height="480"></canvas><canvas id="passBack" width="270" height="480"></canvas></div>
  <div class="passopts">
    <label>${tx(['同行者署名（选填）', 'Travellers (optional)'])}<input id="passNames" type="text" maxlength="28" value="${esc(o.names)}" placeholder="Lin &amp; Maya"></label>
    <div class="opt"><span>${tx(['票面语言', 'Language'])}</span><div class="seg2">${seg('lang', [['bi', '双语', 'Bilingual'], ['zh', '中文', '中文'], ['en', 'EN', 'EN']])}</div></div>
    <div class="opt"><span>${tx(['海图底色', 'Chart tone'])}</span><div class="seg2">${seg('tone', [['salt', '海盐白', 'Salt'], ['sunset', '落日赭', 'Sunset'], ['night', '夜航蓝', 'Night']])}</div></div>
    <div class="opt"><span>${tx(['票面预算', 'Budget tier'])}</span><div class="seg2">${seg('tier', [['lean', `轻装 ¥${money(B.lean.total)}`, `Lean ¥${money(B.lean.total)}`], ['comfort', `舒适 ¥${money(B.comfort.total)}`, `Comfort ¥${money(B.comfort.total)}`]])}</div></div>
    <div class="row"><button class="btn pri" data-dl="front">${tx(['下载正面船票 PNG', 'Download front (PNG)'])}</button><button class="btn" data-dl="back">${tx(['下载背面·核实清单 PNG', 'Download back checklist (PNG)'])}</button></div>
    <button class="btn" data-dl="print">${tx(['打印 A4 正反折叠版', 'Print A4 double-sided'])}</button>
    <p class="basis" id="passToast" role="status"></p></div></div>`;
}
window.passClick = (e) => {
  const pb = e.target.closest('[data-pass]');
  if (pb) { const [k, v] = pb.dataset.pass.split(':'); passOpts[k] = v; const sc = $('#sheet').scrollTop; openSheetRefresh(); $('#sheet').scrollTop = sc; paintPassPreview(); return true; }
  const dl = e.target.closest('[data-dl]');
  if (dl) { doDownload(dl.dataset.dl); return true; }
  return false;
};
async function paintPassPreview() {
  const f = $('#passFront'), b = $('#passBack');
  if (!f) return;
  const names = $('#passNames'); if (names) names.oninput = () => { passOpts.names = names.value; clearTimeout(paintPassPreview.t); paintPassPreview.t = setTimeout(paintPassPreview, 200); };
  const [cf, cb] = [await renderPassFront(passOpts), await renderPassBack(passOpts)];
  for (const [dst, src] of [[f, cf], [b, cb]]) { const g = dst.getContext('2d'); g.clearRect(0, 0, dst.width, dst.height); g.drawImage(src, 0, 0, dst.width, dst.height); }
}
async function doDownload(kind) {
  const toast = $('#passToast');
  try {
    if (kind === 'print') { await printPass(); return; }
    const c = kind === 'front' ? await renderPassFront(passOpts) : await renderPassBack(passOpts);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = `offshore48-pass-${kind}.png`; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast.textContent = kind === 'front' ? tx(['船票已存到本地。断网也能看，揣好出发。', 'Boarding pass saved. Works offline, ready to go.']) : tx([`${R.verify_checklist.length} 项核实清单已存图，出发前逐项打勾。`, `${R.verify_checklist.length}-item checklist saved. Tick them off before you leave.`]);
  } catch (err) { toast.textContent = String(err); }
}
// A4: both faces as images in a print-only container, one per page (browsers print canvases, not the live map)
async function printPass() {
  const [cf, cb] = [await renderPassFront(passOpts), await renderPassBack(passOpts)];
  let box = $('#printbox');
  if (!box) { box = document.createElement('div'); box.id = 'printbox'; document.body.appendChild(box); }
  box.innerHTML = '';
  for (const c of [cf, cb]) { const im = new Image(); im.src = c.toDataURL('image/png'); await im.decode(); box.appendChild(im); }
  window.print();
}
