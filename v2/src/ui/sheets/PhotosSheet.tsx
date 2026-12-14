import { useHorizontalSwipe } from '../useHorizontalSwipe';
import { PhotoPreview } from '../PhotoPreview';
import { useEffect, useRef } from 'preact/hooks';
import photosRaw from '../../generated/photos.json';
import { biSub, tx } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { lang, lightboxState } from '../../application/state';
import type { PhotoSet } from '../../core/types';

const PHOTOS = photosRaw as unknown as PhotoSet;

export function PhotosSheetContent() {
  const L = lang.value;
  return (
    <div>
      <h3 id="sheetTitle">{tx(L, ['图片来源总表（17 张实景）', 'Photo Credits (17 Real-Place Photos)'])}</h3>
      <p class="lead">
        {tx(L, [
          '16 张来自 Wikimedia Commons（CC BY / CC BY-SA），1 张黎安潟湖空间站影像来自 NASA 公共领域。',
          '16 photos from Wikimedia Commons (CC BY / CC BY-SA) and 1 ISS photograph from NASA Public Domain.',
        ])}
      </p>
      <div class="ph-grid">
        {Object.entries(PHOTOS.stops).flatMap(([sid, ids]) =>
          ids.map((id, idx) => {
            const p = PHOTOS.items[id];
            if (!p) return null;
            return (
              <div key={id} class="ph-card">
                <button
                  type="button"
                  class="phc-open"
                  data-ph-open={sid}
                  onClick={() => (lightboxState.value = { stopId: sid, index: idx })}
                >
                  <PhotoPreview photo={p} alt={isNonZhLang(L) ? p.ce : p.cz} />
                </button>
                <div class="ph-cap">
                  {isNonZhLang(L) ? p.ce : p.cz}
                  {biSub(L, p.ce) && <span class="bi-en">{p.ce}</span>}
                </div>
                <small>
                  <a href={p.src} target="_blank" rel="noopener noreferrer">
                    {p.line}
                  </a>{' '}
                  · {p.nasa ? 'NASA Public Domain' : p.lic}
                </small>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export function PhotoLightbox() {
  const dlgRef = useRef<HTMLDialogElement>(null);
  const st = lightboxState.value;
  const L = lang.value;

  useEffect(() => {
    const dlg = dlgRef.current;
    if (!dlg) return;
    if (st && !dlg.open) dlg.showModal();
    else if (!st && dlg.open) dlg.close();
  }, [st]);

  const ids = st ? PHOTOS.stops[st.stopId] || [] : [];
  const count = st?.album?.length ?? ids.length;
  const step = (delta: number) => {
    if (!st || count < 2) return;
    lightboxState.value = { ...st, index: (st.index + delta + count) % count };
  };
  const swipe = useHorizontalSwipe(step);
  const p = st && (st.album?.[st.index] ?? PHOTOS.items[ids[st.index] || ids[0]]);
  if (!st || !p) return <dialog ref={dlgRef} id="photoDialog" class="photo-dialog" />;

  return (
    <dialog
      ref={dlgRef}
      id="photoDialog"
      class="photo-dialog"
      aria-labelledby="photoDialogTitle"
      onClick={e => {
        if (e.target !== e.currentTarget) return;
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          lightboxState.value = null;
      }}
      onCancel={(e) => {
        e.preventDefault();
        lightboxState.value = null;
      }}
      onKeyDown={(e) => {
        if (count > 1 && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
          e.preventDefault();
          step(e.key === 'ArrowRight' ? 1 : -1);
        }
      }}
    >
      <div class="ph-dlg-top">
        <h2 id="photoDialogTitle">{isNonZhLang(L) ? p.ce : p.cz}</h2>
        <button type="button" aria-label={isNonZhLang(L) ? 'Close photo' : '关闭大图'} onClick={() => (lightboxState.value = null)}>
          ×
        </button>
      </div>
      <div class="ph-dlg-stage" {...swipe} key={p.id}
        style={{ aspectRatio: `${p.w} / ${p.h}`, width: `min(100%, ${70 * p.w / p.h}dvh)` }}>
        <PhotoPreview photo={p} alt="" priority />
        <img class="ph-dlg-img" src={p.u} alt={isNonZhLang(L) ? p.ce : p.cz}
          onLoad={e => e.currentTarget.classList.add('is-ready')} />
      </div>
      <div class="ph-dlg-foot">
        <small>
          {p.line} · {p.nasa ? 'NASA Public Domain' : p.lic}
        </small>
        {count > 1 && (
          <div class="ph-dlg-nav">
            <button type="button" aria-label={isNonZhLang(L) ? 'Previous photo' : '上一张'} onClick={() => step(-1)}>
              ‹
            </button>
            <span class="mono">
              {st.index + 1} / {count}
            </span>
            <button type="button" aria-label={isNonZhLang(L) ? 'Next photo' : '下一张'} onClick={() => step(1)}>
              ›
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
