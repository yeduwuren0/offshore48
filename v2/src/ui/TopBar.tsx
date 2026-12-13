import { COPY, range, tx } from '../i18n/dict';
import {
  ROUTE_DATA,
  basemap,
  budget,
  editableDays,
  editorOpen,
  lang,
  offlineReady,
  sheet,
  syncUrlHash,
} from '../application/state';
import type { BasemapMode, Lang } from '../core/types';

export function TopBar({ onBasemap }: { onBasemap: (m: BasemapMode) => void }) {
  const L = lang.value;
  const b = budget.value;
  const stopsCount = editableDays.value.flat().length;
  const bm = basemap.value;

  const setLang = (next: Lang) => {
    lang.value = next;
    syncUrlHash();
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
          <small>{tx(L, COPY.perPerson)}</small>
          <b class="mono">{range(b.lean.total, b.comfort.total)}</b>
        </button>
        <button type="button" class="stat" onClick={() => (sheet.value = sheet.value === 'check' ? null : 'check')}>
          <small>{tx(L, COPY.checkBtn)}</small>
          <b class="mono">
            {ROUTE_DATA.meta.verify.firm}/{ROUTE_DATA.meta.verify.total}
          </b>
        </button>
        <button type="button" class="stat" onClick={() => (editorOpen.value = true)}>
          <small>{tx(L, ['行程', 'Plan'])}</small>
          <b class="mono">
            {stopsCount} {tx(L, COPY.stopsUnit)}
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
        <button type="button" class="tbtn cta" onClick={() => (sheet.value = 'pass')}>
          {tx(L, COPY.passBtn)}
        </button>
      </div>
    </header>
  );
}
