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
    <button class="btn" data-dl="story">📱 ${tx(['导出 9:16 竖版分享卡（小红书/IG）', 'Export 9:16 Story Card (IG/XHS)'])}</button>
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
    const c = kind === 'front'
      ? await renderPassFront(passOpts)
      : kind === 'story' && typeof renderShareCard916 === 'function'
        ? await renderShareCard916(passOpts)
        : await renderPassBack(passOpts);
    const { url: imgUrl } = typeof canvasToBlobUrl === 'function' ? await canvasToBlobUrl(c) : { url: c.toDataURL('image/png') };
    const filename = kind === 'story' ? 'offshore48-story-9x16.png' : `offshore48-pass-${kind}.png`;
    if (typeof saveOrShowPng === 'function') {
      saveOrShowPng(imgUrl, filename, kind === 'story' ? '长按上方 9:16 分享卡即可保存发布' : '长按上方船票图即可保存到手机相册', 'Long-press image above to save');
    } else {
      const a = document.createElement('a');
      a.href = imgUrl; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
    }
    toast.textContent = kind === 'front'
      ? tx(['船票已备好。断网也能看，揣好出发。', 'Boarding pass ready. Works offline, ready to go.'])
      : kind === 'story'
        ? tx(['9:16 竖版分享卡已生成，可直接发小红书 / IG Story。', '9:16 vertical story card ready for sharing.'])
        : tx([`${R.verify_checklist.length} 项核实清单已备好，出发前逐项打勾。`, `${R.verify_checklist.length}-item checklist ready. Tick them off before you leave.`]);
  } catch (err) { toast.textContent = String(err); }
}
// A4: both faces as images in a print-only container, one per page (browsers print canvases, not the live map)
let _printBlobUrls = [];
async function printPass() {
  const [cf, cb] = [await renderPassFront(passOpts), await renderPassBack(passOpts)];
  let box = $('#printbox');
  if (!box) { box = document.createElement('div'); box.id = 'printbox'; document.body.appendChild(box); }
  for (const u of _printBlobUrls) if (typeof _revokeIfBlob === 'function') _revokeIfBlob(u);
  _printBlobUrls = [];
  box.innerHTML = '';
  for (const c of [cf, cb]) {
    const { url } = typeof canvasToBlobUrl === 'function' ? await canvasToBlobUrl(c) : { url: c.toDataURL('image/png') };
    _printBlobUrls.push(url);
    const im = new Image(); im.src = url; await im.decode(); box.appendChild(im);
  }
  window.print();
}
