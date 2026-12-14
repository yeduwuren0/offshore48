import { useEffect, useRef, useState } from 'preact/hooks';
import { COPY, biSub, range, tx, txBi, txShort } from '../../i18n/dict';
import { isNonZhLang } from '../../i18n/multilingual';
import { fmtT, hhmm } from '../../core/time';
import {
  activeChain,
  budget,
  calendar,
  cruiseOn,
  currentItem,
  filmMode,
  focusStop,
  lang,
  presentationMode,
  rulerOn,
  showNotes,
  soundOn,
  userLoc,
} from '../../application/state';
import type { ChainItem } from '../../core/types';
import {
  IconFilm,
  IconFit,
  IconLocate,
  IconPin,
  IconRuler,
  IconSliders,
  IconVolume,
  IconWave,
} from '../Icons';

export function ActiveRouteHud({ activeT }: { activeT: number }) {
  const L = lang.value;
  const ch = activeChain.value;
  const cal = calendar.value;
  const curIt = currentItem.value;
  const curStop = focusStop.value;
  const nodes = ch.filter((c): c is Exclude<ChainItem, { type: 'leg' }> => c.type !== 'leg');
  const curIdx = nodes.findIndex((c) => c.x.id === curStop.id);
  const nextEntry =
    curIdx >= 0
      ? nodes.slice(curIdx + 1).find((c) => c.type === 'night' || (c.type === 'stop' && c.x.kind !== 'end') || c.type === 'stop') ?? null
      : null;
  const nextTitle = nextEntry
    ? nextEntry.type === 'night'
      ? isNonZhLang(L)
        ? nextEntry.x.name_en
        : nextEntry.x.name_zh
      : isNonZhLang(L)
        ? nextEntry.x.card_title_en
        : nextEntry.x.card_title_zh
    : '';
  const nextTime = nextEntry
    ? nextEntry.type === 'night'
      ? hhmm(nextEntry.x.start)
      : hhmm(nextEntry.x.visitStart ?? nextEntry.x.arrive)
    : '';
  const leftMin = Math.max(0, Math.round(cal.end - activeT));
  const leftH = Math.floor(leftMin / 60);
  const leftM = leftMin % 60;
  const leftStr = isNonZhLang(L) ? `${leftH}h ${leftM}m left` : `余 ${leftH}h${String(leftM).padStart(2, '0')}m`;

  return (
    <div class="route-nav-hud mono" data-nav-hud>
      <span class="rnh-cur">
        <em>{curIt.type === 'leg' ? txShort(L, ['前往', 'TO']) : txShort(L, ['当前', 'NOW'])}</em>
        <b>{isNonZhLang(L) ? curStop.card_title_en : curStop.card_title_zh}</b>
      </span>
      {nextEntry && (
        <span class="rnh-next">
          → <em>{txShort(L, ['下一站', 'NEXT'])}</em> <b>{nextTitle}</b> <small>{nextTime}</small>
        </span>
      )}
      <span class="rnh-left">{leftStr}</span>
    </div>
  );
}

export function PresentationOverlay({ activeT }: { activeT: number }) {
  const L = lang.value;
  const curStop = focusStop.value;
  const b = budget.value;
  const cal = calendar.value;

  return (
    <div class="present-hud" data-present-hud>
      <div class="ph-top">
        <div class="ph-kpi mono">
          <span>OFFSHORE 48H · {fmtT(activeT, cal.dayLabels)}</span>
          <strong>{range(b.lean.total, b.comfort.total)}</strong>
        </div>
        <button
          type="button"
          class="ph-exit"
          data-present-exit
          onClick={() => (presentationMode.value = false)}
        >
          {tx(L, ['退出投屏 (Esc)', 'Exit Stage (Esc)'])}
        </button>
      </div>
      <div class="ph-stage-caption">
        <div class="ph-title-zh">
          {curStop.no ? `${curStop.no} · ` : ''}
          {curStop.name_zh}
        </div>
        <div class="ph-title-en">{curStop.name_en}</div>
        <p class="ph-sub-zh">{curStop.one_liner_zh}</p>
        <p class="ph-sub-en">{curStop.one_liner_en}</p>
      </div>
    </div>
  );
}

export function MapToolsBar({
  onFit,
  onLocate,
  onToggleRuler,
  onToggleFilm,
  onToggleSound,
}: {
  onFit: () => void;
  onLocate: () => void;
  onToggleRuler: () => void;
  onToggleFilm: () => void;
  onToggleSound: () => void;
}) {
  const L = lang.value;
  const playing = cruiseOn.value;
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDown = (e: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  const activeToolCount =
    (rulerOn.value ? 1 : 0) + (filmMode.value && playing ? 1 : 0) + (soundOn.value ? 1 : 0);

  return (
    <div class="map-floating" ref={menuRef}>
      <button type="button" onClick={onFit}>
        <IconFit size={13} /> <span>{txShort(L, COPY.fitBtn)}{biSub(L, 'Fit') && <em class="mf-en">Fit</em>}</span>
      </button>
      <button type="button" class={userLoc.value ? 'on' : ''} onClick={onLocate}>
        <IconLocate size={13} /> <span>{txShort(L, COPY.locateBtn)}{biSub(L, 'GPS') && <em class="mf-en">GPS</em>}</span>
      </button>
      <button
        type="button"
        data-tools-menu
        class={menuOpen || activeToolCount > 0 ? 'on' : ''}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
        onClick={() => setMenuOpen((v) => !v)}
      >
        <IconSliders size={13} />{' '}
        <span>
          {txShort(L, ['工具箱', 'Tools'])}
          {activeToolCount > 0 ? ` (${activeToolCount})` : ' ▾'}
        </span>
      </button>

      {menuOpen && (
        <div class="map-tools-popover" role="menu" data-tools-popover>
          <button
            type="button"
            role="menuitem"
            data-ruler-btn
            class={rulerOn.value ? 'on' : ''}
            onClick={() => {
              onToggleRuler();
              setMenuOpen(false);
            }}
          >
            <IconRuler size={13} /> <span>{txBi(L, ['地图测距', 'Distance Ruler'])}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-notes-btn
            class={showNotes.value ? 'on' : ''}
            onClick={() => (showNotes.value = !showNotes.value)}
          >
            <IconPin size={13} /> <span>{txBi(L, ['室友贴士标注', 'Roommate Tips'])}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-film-btn
            class={filmMode.value && playing ? 'on' : ''}
            onClick={() => {
              onToggleFilm();
              setMenuOpen(false);
            }}
          >
            <IconFilm size={13} />{' '}
            <span>{filmMode.value && playing ? txBi(L, ['退出微电影', 'Exit Film']) : txBi(L, ['48H 微电影巡航', '48H Film Cruise'])}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-sound-btn
            class={soundOn.value ? 'on' : ''}
            onClick={onToggleSound}
          >
            {soundOn.value ? <IconVolume size={13} /> : <IconWave size={13} />}{' '}
            <span>{soundOn.value ? txBi(L, ['南海潮声：开', 'Ocean Surf: On']) : txBi(L, ['南海潮声环境音', 'Ocean Surf Audio'])}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            data-present-btn
            class={presentationMode.value ? 'on' : ''}
            onClick={() => {
              presentationMode.value = !presentationMode.value;
              setMenuOpen(false);
            }}
          >
            <IconFit size={13} /> <span>{txBi(L, ['决赛投屏模式', 'Stage Presentation'])}</span>
          </button>
        </div>
      )}
    </div>
  );
}
