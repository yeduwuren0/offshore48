// ---------------------------------------------------------------- place photos (Wikimedia Commons and NASA)
// Data comes from build.js (#photosData JSON block or window.PHOTOS), parsed lazily on first use.
let _phCache = null;
function getPH() {
  if (_phCache) return _phCache;
  if (window.PHOTOS) { _phCache = window.PHOTOS; return _phCache; }
  const node = document.getElementById('photosData');
  if (node && node.textContent) {
    try { _phCache = window.PHOTOS = JSON.parse(node.textContent); return _phCache; } catch (_) {}
  }
  _phCache = { total: 0, stops: {}, items: {} };
  return _phCache;
}
const _phIdx = {};
const phList = (sid) => (getPH().stops[sid] || []).map((id) => getPH().items[id]).filter(Boolean);
const phUsed = () => Object.keys(getPH().items).length;
const phLicense = (p) => p.nasa ? tx(['NASA 公共领域', 'NASA public domain']) : p.lic;
const phTitle = (sid) => byId[sid] || POIS.find((p) => 'P_' + p.id === sid);
const phCap = (p) => {
  const L = state.lang;
  return L === 'en' ? esc(p.ce) : L === 'zh' ? esc(p.cz) : `${esc(p.cz)}<span class="en ph-cap-en">${esc(p.ce)}</span>`;
};
const phFlag = (p) => {
  if (!p.fz && !p.fe) return '';
  const L = state.lang;
  return L === 'en' ? p.fe : L === 'zh' ? p.fz : `${p.fz} · ${p.fe}`;
};
function phCreditLine(p) {
  const line = state.lang === 'en' || p.nasa ? p.line : '摄影：' + p.line.replace(/^Photo:\s*/, '');
  const link = `<a class="ph-src" href="${esc(p.src)}" target="_blank" rel="noopener noreferrer">${esc(line)}</a>`;
  return link + ` · <a class="ph-lic" href="${esc(p.lu)}" target="_blank" rel="noopener noreferrer">${esc(phLicense(p))}</a>`;
}
function phInner(sid, i) {
  const list = phList(sid), n = list.length, p = list[i];
  const flag = phFlag(p), s = byId[sid];
  const bar = n > 1
    ? `<div class="ph-bar">` +
        `<button type="button" class="ph-nav" data-ph-step="-1" aria-label="${esc(tx(['上一张照片', 'Previous photo']))}">‹</button>` +
        `<div class="ph-dots" role="group" aria-label="${esc(tx(['选择照片', 'Choose photo']))}">` +
          list.map((_, k) => `<button type="button" tabindex="-1" class="ph-dot${k === i ? ' on' : ''}" data-ph-go="${k}" aria-label="${esc(tx([`第 ${k + 1} 张`, `Photo ${k + 1}`]))}"${k === i ? ' aria-current="true"' : ''}></button>`).join('') +
        `</div><span class="ph-count mono" aria-hidden="true">${i + 1}/${n}</span>` +
        `<button type="button" class="ph-nav" data-ph-step="1" aria-label="${esc(tx(['下一张照片', 'Next photo']))}">›</button>` +
      `</div>`
    : '';
  const sun = s && s.view_sunset ? `<div class="ph-sun mono">☀ ${esc(SUN_DAYS[dayOf(s.arrive)].sunset)} ${esc(tx(['日落窗', 'SUNSET']))}</div>` : '';
  return `<button type="button" class="ph-frame" data-ph-open="${esc(sid)}" data-ph-index="${i}" aria-haspopup="dialog" aria-label="${esc(tx(['查看大图', 'Enlarge photo']) + ' · ' + tx([p.cz, p.ce]))}">` +
      `<img class="ph-img" src="${p.u}" width="${p.w}" height="${p.h}" alt="" decoding="async" draggable="false"><span class="ph-enlarge" aria-hidden="true">${esc(tx(['查看大图', 'Enlarge']))}</span></button>` +
    bar +
    `<figcaption class="ph-meta">` +
      sun +
      `<div class="ph-cap">${phCap(p)}</div>` +
      (flag ? `<div class="ph-flag">${esc(flag)}</div>` : '') +
      `<div class="ph-credit">${phCreditLine(p)} <button type="button" class="ph-all" data-open-photos>${esc(tx(['图片来源总表', 'All photo credits']))}</button></div>` +
    `</figcaption>`;
}
function photoHero(s) {
  if (!s || !phList(s.id).length) return '';
  const n = phList(s.id).length;
  const i = Math.min(_phIdx[s.id] || 0, n - 1);
  return `<figure class="ph-hero" data-ph-stop="${esc(s.id)}">${phInner(s.id, i)}</figure>`;
}
function phGo(fig, to) {
  const sid = fig.dataset.phStop, n = phList(sid).length;
  if (n < 2) return;
  const i = ((to % n) + n) % n;
  _phIdx[sid] = i;
  const ae = document.activeElement;
  let sel = null;
  if (ae && fig.contains(ae)) {
    if (ae.dataset.phStep != null) sel = `[data-ph-step="${ae.dataset.phStep}"]`;
    else if (ae.dataset.phGo != null) sel = `[data-ph-go="${i}"]`;
    else if (ae.classList.contains('ph-frame')) sel = '.ph-frame';
    else if (ae.dataset.openPhotos != null) sel = '[data-open-photos]';
  }
  fig.innerHTML = phInner(sid, i);
  if (sel) { const t = fig.querySelector(sel); if (t) t.focus({ preventScroll: true }); }
}
// ---------------------------------------------------------------- credits sheet
function photoCreditsLink() {
  if (!phUsed()) return '';
  return `<div class="log-actions"><button type="button" class="log-opt" data-open-photos>📷 ${esc(tx(['图片来源', 'Photo credits']))} · ${phUsed()}</button></div>`;
}
function photoSheet() {
  const L = state.lang, used = phUsed();
  let out = `<button class="x" data-close aria-label="close">×</button><h3 id="sheetTitle">${L === 'en' ? 'Photo credits' : '图片来源'}${L === 'bi' ? '<span class="en">Photo credits</span>' : ''}</h3>`;
  out += `<p class="lead">${esc(tx([
    `共 ${used} 张实景照片，来自 Wikimedia Commons（CC BY、CC BY-SA）和 NASA（公共领域）。`,
    `${used} place photos from Wikimedia Commons (CC BY and CC BY-SA) and NASA (public domain).`,
  ]))}</p>`;
  out += `<p class="phc-note">${esc(tx([
    '为支持离线浏览，照片按原比例缩小至长边 1200 像素以内并转为 WebP。逐张署名及许可见下。',
    'For offline viewing, photos were proportionally resized to at most 1200 pixels on the longest side and converted to WebP. Individual credits and licences are listed below.',
  ]))}</p>`;
  out += '<p class="phc-note">'+tx(['环境声来自异地现场录音，均经剪辑循环（CC0）。','Ambient recordings from other cities, edited and looped (CC0).'])+
    ' <a href="https://freesound.org/people/Archos/sounds/521602/" target="_blank" rel="noopener">Archos · Shenzhen</a> / '+
    '<a href="https://freesound.org/people/polymorpheva/sounds/91392/" target="_blank" rel="noopener">polymorpheva · Wan Chai</a></p>';
  const phData = getPH();
  for (const [sid, ids] of Object.entries(phData.stops)) {
    const s = phTitle(sid);
    if (!s || !ids.length) continue;
    out += `<h4 class="phc-h"><span class="mono">${esc(s.no || '')}</span> ${esc(L === 'en' ? s.name_en : s.name_zh)}</h4><ul class="phc-list">`;
    for (const [i, id] of ids.entries()) {
      const p = phData.items[id], flag = phFlag(p);
      out += `<li class="phc-item"><button type="button" class="phc-open" data-ph-open="${esc(sid)}" data-ph-index="${i}" aria-haspopup="dialog" aria-label="${esc(tx(['查看大图', 'Enlarge photo']) + ' · ' + tx([p.cz, p.ce]))}"><img class="phc-th" src="${p.u}" width="${p.w}" height="${p.h}" alt="" decoding="async" loading="lazy"></button><div class="phc-tx">` +
        `<div class="phc-cap">${phCap(p)}</div>` +
        (flag ? `<div class="ph-flag">${esc(flag)}</div>` : '') +
        `<div class="phc-meta">${p.yr ? esc(p.yr) + ' · ' : ''}${phCreditLine(p)}${p.sa ? ` <span class="phc-sa">${esc(tx(['相同方式共享', 'ShareAlike']))}</span>` : ''}</div>` +
      `</div></li>`;
    }
    out += '</ul>';
  }
  return out;
}
function bindPhotos() {
  const dr = $('#drawer');
  const dialog = document.createElement('dialog');
  dialog.id = 'photoDialog';
  dialog.className = 'ph-dialog';
  dialog.setAttribute('aria-labelledby', 'photoDialogTitle');
  document.body.append(dialog);
  let opener, gallery, index;

  function displayPhoto() {
    const p = gallery[index];
    const img = dialog.querySelector('.ph-dialog-img');
    img.src = p.u;
    img.width = p.w;
    img.height = p.h;
    img.alt = tx([p.cz, p.ce]);
    dialog.querySelector('.ph-dialog-caption').innerHTML = phCap(p);
    dialog.querySelector('.ph-dialog-credit').innerHTML = phCreditLine(p);
    dialog.querySelector('.ph-dialog-count').textContent = `${index + 1} / ${gallery.length}`;
  }

  function advancePhoto(offset) {
    index = (index + offset + gallery.length) % gallery.length;
    displayPhoto();
  }

  document.addEventListener('click', (e) => {
    const button = e.target.closest('[data-ph-open]');
    if (!button) return;
    const sid = button.dataset.phOpen;
    gallery = phList(sid);
    if (!gallery.length) return;
    index = Number(button.dataset.phIndex) || 0;
    opener = button;
    const place = phTitle(sid);
    dialog.innerHTML = `<div class="ph-dialog-top"><h2 id="photoDialogTitle">${esc(place ? tx([place.name_zh, place.name_en]) : tx(['实景照片', 'Place photos']))}</h2>` +
      `<button type="button" autofocus data-ph-close aria-label="${esc(tx(['关闭大图', 'Close photo viewer']))}">×</button></div>` +
      `<img class="ph-dialog-img" alt="" decoding="async" draggable="false">` +
      `<div class="ph-dialog-caption" aria-live="polite"></div><div class="ph-dialog-credit ph-credit"></div>` +
      (gallery.length > 1 ? `<div class="ph-dialog-nav"><button type="button" data-ph-dialog-step="-1" aria-label="${esc(tx(['上一张照片', 'Previous photo']))}">‹</button>` +
        `<span class="ph-dialog-count mono"></span><button type="button" data-ph-dialog-step="1" aria-label="${esc(tx(['下一张照片', 'Next photo']))}">›</button></div>` :
        `<span class="ph-dialog-count" hidden></span>`);
    displayPhoto();
    dialog.showModal();
  });

  dialog.addEventListener('click', (e) => {
    if (e.target.closest('[data-ph-close]')) { dialog.close(); return; }
    const step = e.target.closest('[data-ph-dialog-step]');
    if (step) { advancePhoto(Number(step.dataset.phDialogStep)); return; }
    if (e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
    }
  });
  dialog.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (gallery.length < 2 || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    e.preventDefault();
    advancePhoto(e.key === 'ArrowRight' ? 1 : -1);
  });
  dialog.addEventListener('close', () => {
    if (opener?.isConnected) opener.focus({ preventScroll: true });
  });

  dr.addEventListener('click', (e) => {
    if (e.target.closest('[data-open-photos]')) { openSheet('photos'); return; }
    const fig = e.target.closest('.ph-hero');
    if (!fig) return;
    const st = e.target.closest('[data-ph-step]');
    if (st) { phGo(fig, (_phIdx[fig.dataset.phStop] || 0) + +st.dataset.phStep); return; }
    const go = e.target.closest('[data-ph-go]');
    if (go) phGo(fig, +go.dataset.phGo);
  });
  dr.addEventListener('keydown', (e) => {
    const fig = e.target.closest && e.target.closest('.ph-hero');
    if (!fig || !e.target.closest('.ph-frame,.ph-bar')) return;
    const cur = _phIdx[fig.dataset.phStop] || 0;
    let to = null;
    if (e.key === 'ArrowRight') to = cur + 1;
    else if (e.key === 'ArrowLeft') to = cur - 1;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = phList(fig.dataset.phStop).length - 1;
    if (to == null) return;
    e.preventDefault(); e.stopPropagation(); // keep the global arrow keys (previous/next stop) for the rest of the page
    phGo(fig, to);
  });
}
