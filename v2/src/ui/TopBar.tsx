import { COPY, range, tx } from '../i18n/dict';
import { STUDENT_SAVINGS, buildShareSummary } from '../core/studio';
import {
  ROUTE_DATA,
  activeChain,
  basemap,
  budget,
  calendar,
  lang,
  offlineReady,
  onlineHdTiles,
  settings,
  sheet,
  showToast,
  studentDiscountPreview,
  syncUrlHash,
} from '../application/state';
import type { BasemapMode, Lang } from '../core/types';

export function TopBar({
  onBasemap,
  onToggleOnlineHd,
}: {
  onBasemap: (m: BasemapMode) => void;
  onToggleOnlineHd: () => void;
}) {
  const L = lang.value;
  const b = budget.value;
  const bm = basemap.value;
  const s = settings.value;
  const cal = calendar.value;
  const stu = studentDiscountPreview.value;
  const lo = Math.max(0, b.lean.total - (stu ? STUDENT_SAVINGS.max : 0));
  const hi = Math.max(lo, b.comfort.total - (stu ? STUDENT_SAVINGS.min : 0));

  const setLang = (next: Lang) => {
    lang.value = next;
    syncUrlHash();
  };

  const handleShare = async () => {
    syncUrlHash();
    const summary = buildShareSummary({
      chain: activeChain.value,
      budget: b,
      settings: s,
      dates: cal.dates,
      lang: L,
      studentPreview: stu,
      url: location.href,
    });
    try {
      await navigator.clipboard.writeText(summary);
      showToast(tx(L, ['已复制行程摘要与分享链接，可直接发给室友', 'Copied itinerary summary & share link']));
    } catch {
      showToast(tx(L, ['已更新地址栏分享链接，可复制发送给室友', 'Share URL updated in address bar']));
    }
  };

  return (
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark mono">LA·48H</span>
        <div class="brand-title">
          <strong>{COPY.brandZh}</strong>
          <span>{COPY.brandEn}</span>
        </div>
        {offlineReady.value && <span class="pill-ok">{tx(L, COPY.offlineReady)}</span>}
      </div>

      <div class="stats">
        <button type="button" class="stat" onClick={() => (sheet.value = sheet.value === 'cost' ? null : 'cost')}>
          <small>{stu ? tx(L, ['人均(含学生估)', 'pp (est. stu)']) : tx(L, COPY.perPerson)}</small>
          <b class="mono">{range(lo, hi)}</b>
        </button>
        <button type="button" class="stat" onClick={() => (sheet.value = sheet.value === 'check' ? null : 'check')}>
          <small>{tx(L, COPY.checkBtn)}</small>
          <b class="mono">
            {ROUTE_DATA.meta.verify.firm}/{ROUTE_DATA.meta.verify.total}
          </b>
        </button>
        <button
          type="button"
          class="stat"
          data-open-settings
          onClick={() => (sheet.value = sheet.value === 'settings' ? null : 'settings')}
        >
          <small>{tx(L, ['出发 / 偏好', 'Trip setup'])}</small>
          <b class="mono">
            {s.depDate.slice(5)} {s.depTime} · {s.party}p
          </b>
        </button>
      </div>

      <div class="tools">
        <div class="seg" role="group" aria-label="Basemap">
          {([
            ['chart', COPY.bmChart],
            ['sat', COPY.bmSat],
            ['topo', COPY.bmTopo],
          ] as const).map(([m, label]) => (
            <button
              key={m}
              type="button"
              data-bm-btn={m}
              class={bm === m ? 'on' : ''}
              onClick={() => onBasemap(m)}
            >
              {tx(L, label)}
            </button>
          ))}
          {bm !== 'chart' && (
            <button
              type="button"
              class={`hd-pill ${onlineHdTiles.value ? 'on' : ''}`}
              title={tx(L, ['联网时叠加高清瓦片，断网自动回退本地底图', 'Stream online HD tiles when connected'])}
              onClick={onToggleOnlineHd}
            >
              HD
            </button>
          )}
        </div>

        <div class="seg" role="group" aria-label="Language">
          {([
            ['zh', '中'],
            ['bi', '双语'],
            ['en', 'EN'],
          ] as const).map(([code, label]) => (
            <button
              key={code}
              type="button"
              data-l={code}
              class={L === code ? 'on' : ''}
              onClick={() => setLang(code)}
            >
              {label}
            </button>
          ))}
        </div>

        <button type="button" class="tbtn" onClick={() => (sheet.value = 'photos')}>
          {tx(L, COPY.photosBtn)}
        </button>
        <button type="button" class="tbtn" data-open-tide onClick={() => (sheet.value = sheet.value === 'tide' ? null : 'tide')}>
          🌊 {tx(L, ['潮汐', 'Tide'])}
        </button>
        <button type="button" class="tbtn" data-share-plan onClick={handleShare}>
          ↗ {tx(L, ['分享', 'Share'])}
        </button>
        <button type="button" class="tbtn cta" onClick={() => (sheet.value = 'pass')}>
          {tx(L, COPY.passBtn)}
        </button>
      </div>
    </header>
  );
}
