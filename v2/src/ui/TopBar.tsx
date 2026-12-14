import { useEffect, useRef, useState } from 'preact/hooks';
import { COPY, biSub, range, tx, txBi, txShort } from '../i18n/dict';
import { LANG_META, isNonZhLang } from '../i18n/multilingual';
import { STUDENT_SAVINGS, buildShareSummary } from '../core/studio';
import {
  activeChain,
  basemap,
  budget,
  calendar,
  cardSection,
  cardStopId,
  currentShareUrl,
  editorOpen,
  focusStop,
  forcedOffline,
  lang,
  mobileMoreOpen,
  offlineReady,
  onlineHdTiles,
  presentationMode,
  routeVerification,
  settings,
  sheet,
  showToast,
  smartTab,
  studentDiscountPreview,
  syncUrlHash,
} from '../application/state';
import type { BasemapMode, Lang } from '../core/types';
import {
  IconCar,
  IconEdit,
  IconFit,
  IconJournal,
  IconMore,
  IconPhoto,
  IconShare,
  IconSliders,
  IconSparkles,
  IconTicket,
  IconWave,
} from './Icons';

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
  const ver = routeVerification.value;
  const stu = studentDiscountPreview.value;
  const lo = Math.max(0, b.lean.total - (stu ? STUDENT_SAVINGS.max : 0));
  const hi = Math.max(lo, b.comfort.total - (stu ? STUDENT_SAVINGS.min : 0));

  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const [toolsOpen, setToolsOpen] = useState(false);
  const langMenuRef = useRef<HTMLDivElement>(null);
  const toolsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!langMenuOpen && !toolsOpen) return;
    const onDocDown = (e: PointerEvent) => {
      if (langMenuRef.current && !langMenuRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
      if (toolsRef.current && !toolsRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setLangMenuOpen(false);
        setToolsOpen(false);
      }
    };
    document.addEventListener('pointerdown', onDocDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDocDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [langMenuOpen, toolsOpen]);

  const setLang = (next: Lang) => {
    lang.value = next;
    setLangMenuOpen(false);
    syncUrlHash();
  };

  const cycleMobileLang = () => {
    const order: Lang[] = ['bi', 'en', 'zh', 'ja', 'ko', 'fr'];
    setLang(order[(order.indexOf(L) + 1) % order.length]);
  };
  const currentLangMeta = LANG_META.find((m) => m.code === L) ?? LANG_META[1];

  const handleShare = async () => {
    syncUrlHash();
    const shareUrl = currentShareUrl.value;
    const summary = buildShareSummary({
      chain: activeChain.value,
      budget: b,
      settings: s,
      dates: cal.dates,
      lang: L,
      studentPreview: stu,
      url: shareUrl,
    });
    try {
      await navigator.clipboard.writeText(summary);
      showToast(tx(L, ['已复制专属行程链接（室友打开即可还原相同路线）', 'Copied shareable route link (restores exact trip)']));
    } catch {
      showToast(tx(L, ['已更新专属分享链接，可直接复制发送给室友', 'Shareable route URL ready in address bar']));
    }
  };

  return (
    <header class="topbar">
      <div class="brand">
        <span class="brand-mark mono">LA·48H</span>
        <div class="brand-title">
          <strong>{txShort(L, [COPY.brandZh, COPY.brandEn])}</strong>
          <span>{isNonZhLang(L) ? 'Lingshui, Hainan' : COPY.brandEn}</span>
        </div>
        {forcedOffline.value ? (
          <span class="pill-ok pill-offline" data-offline-badge>
            {txBi(L, ['强制离线', 'Offline Only'])}
          </span>
        ) : (
          offlineReady.value && <span class="pill-ok">{txBi(L, COPY.offlineReady)}</span>
        )}
      </div>

      <div class="stats">
        <button type="button" class="stat" data-stat-budget onClick={() => (sheet.value = sheet.value === 'cost' ? null : 'cost')}>
          <small>{stu ? txBi(L, ['人均(含学生估)', 'pp (est. stu)']) : txBi(L, COPY.perPerson)}</small>
          <b class="mono">{range(lo, hi)}</b>
        </button>
        <button type="button" class="stat" data-stat-verify onClick={() => (sheet.value = sheet.value === 'check' ? null : 'check')}>
          <small>{txBi(L, COPY.checkBtn)}</small>
          <b class="mono">
            {ver.firm}/{ver.total}
          </b>
        </button>
        <button
          type="button"
          class="stat"
          data-open-settings
          onClick={() => (sheet.value = sheet.value === 'settings' ? null : 'settings')}
        >
          <small>{txBi(L, ['出发 / 偏好', 'Setup'])}</small>
          <b class="mono">
            {s.depDate.slice(5)} {s.depTime} · {s.party}p
          </b>
        </button>
      </div>

      {/* Compact Mobile Top-Right Actions (<=820px only) */}
      <div class="mob-top-actions">
        <button type="button" class="mob-lang-pill" onClick={cycleMobileLang}>
          {currentLangMeta.short}
        </button>
        <button
          type="button"
          class={`mob-more-btn ${mobileMoreOpen.value ? 'on' : ''}`}
          data-mobile-more
          aria-label={tx(L, ['更多工具', 'More tools'])}
          onClick={() => (mobileMoreOpen.value = !mobileMoreOpen.value)}
        >
          <IconMore size={18} />
        </button>
      </div>

      {/* Streamlined Desktop TopBar: Basemap, Language, Edit, Tools Dropdown, Share, Boarding Pass */}
      <div class="tools">
        <div class="seg bm-seg" role="group" aria-label="Basemap">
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
              {txShort(L, label)}
            </button>
          ))}
          {bm !== 'chart' && !forcedOffline.value && (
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

        <div class="seg lang-seg" role="group" aria-label="Language" ref={langMenuRef}>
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
          <button
            type="button"
            class={`lang-more-btn ${L === 'ja' || L === 'ko' || L === 'fr' ? 'on' : ''}`}
            data-lang-more
            aria-expanded={langMenuOpen}
            aria-haspopup="menu"
            onClick={() => setLangMenuOpen((v) => !v)}
          >
            {L === 'ja' ? '日本語' : L === 'ko' ? '한국어' : L === 'fr' ? 'FR' : '日/한/FR'} ▾
          </button>
          {langMenuOpen && (
            <div class="lang-popover" role="menu" data-lang-popover>
              {([
                ['ja', '日本語', 'Japanese'],
                ['ko', '한국어', 'Korean'],
                ['fr', 'Français', 'French'],
              ] as const).map(([code, native, sub]) => (
                <button
                  key={code}
                  type="button"
                  role="menuitem"
                  data-l={code}
                  class={L === code ? 'on' : ''}
                  onClick={() => setLang(code)}
                >
                  <span>{native}</span>
                  <small>{sub}</small>
                </button>
              ))}
            </div>
          )}
        </div>

        <button
          type="button"
          class="tbtn top-edit-btn"
          data-top-edit
          onClick={() => (editorOpen.value = true)}
        >
          <IconEdit size={14} />
          <span class="tbtn-lbl">
            {txShort(L, ['编辑路线', 'Edit'])}
            {biSub(L, 'Edit') && <em>Edit</em>}
          </span>
        </button>

        <div class="tools-menu-wrap" ref={toolsRef}>
          <button
            type="button"
            class={`tbtn ${toolsOpen ? 'on' : ''}`}
            data-top-tools
            aria-expanded={toolsOpen}
            aria-haspopup="menu"
            onClick={() => setToolsOpen((v) => !v)}
          >
            <IconSliders size={14} />
            <span class="tbtn-lbl">
              {txShort(L, ['工具', 'Tools'])} ▾
              {biSub(L, 'More') && <em>Tools</em>}
            </span>
          </button>
          {toolsOpen && (
            <div class="top-tools-popover" role="menu" data-top-tools-menu>
              <div class="tools-compact-only tools-compact-bm" role="group" aria-label={tx(L, ['底图切换', 'Basemap'])}>
                {([
                  ['chart', COPY.bmChart],
                  ['sat', COPY.bmSat],
                  ['topo', COPY.bmTopo],
                ] as const).map(([m, label]) => (
                  <button
                    key={`cm-${m}`}
                    type="button"
                    data-compact-bm={m}
                    class={bm === m ? 'on' : ''}
                    onClick={() => {
                      onBasemap(m);
                      setToolsOpen(false);
                    }}
                  >
                    {txShort(L, label)}
                  </button>
                ))}
                {bm !== 'chart' && !forcedOffline.value && (
                  <button
                    type="button"
                    class={`hd-pill ${onlineHdTiles.value ? 'on' : ''}`}
                    onClick={() => {
                      onToggleOnlineHd();
                      setToolsOpen(false);
                    }}
                  >
                    HD
                  </button>
                )}
              </div>
              <button
                type="button"
                role="menuitem"
                class="tools-compact-only"
                data-compact-verify
                onClick={() => {
                  sheet.value = sheet.value === 'check' ? null : 'check';
                  setToolsOpen(false);
                }}
              >
                <IconSliders size={14} />
                <span>
                  {txBi(L, COPY.checkBtn)} ({ver.firm}/{ver.total})
                </span>
              </button>
              <button
                type="button"
                role="menuitem"
                class="tools-compact-only"
                data-compact-share
                onClick={() => {
                  setToolsOpen(false);
                  void handleShare();
                }}
              >
                <IconShare size={14} />
                <span>{txBi(L, ['分享专属路线链接', 'Share Route Link'])}</span>
              </button>
              <hr class="tools-compact-only tools-compact-sep" />
              <button
                type="button"
                role="menuitem"
                data-open-smart
                onClick={() => {
                  smartTab.value = 'whatif';
                  sheet.value = 'smart';
                  setToolsOpen(false);
                }}
              >
                <IconSparkles size={14} />
                <span>{txBi(L, ['智能规划 / 如果…', 'Smart Planner'])}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                data-open-roommate
                onClick={() => {
                  cardStopId.value = focusStop.value.id;
                  cardSection.value = 'driver';
                  sheet.value = 'card';
                  setToolsOpen(false);
                }}
              >
                <IconCar size={14} />
                <span>{txBi(L, ['国际室友沟通卡', 'Roommate Help Card'])}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                data-open-photos
                onClick={() => {
                  sheet.value = 'photos';
                  setToolsOpen(false);
                }}
              >
                <IconPhoto size={14} />
                <span>{txBi(L, ['17 张实景图库', '17 Real Photos'])}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                data-open-tide
                onClick={() => {
                  sheet.value = 'tide';
                  setToolsOpen(false);
                }}
              >
                <IconWave size={14} />
                <span>{txBi(L, ['12月潮汐与学生证', 'Tide & Student ID'])}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                data-open-journal
                onClick={() => {
                  sheet.value = 'journal';
                  setToolsOpen(false);
                }}
              >
                <IconJournal size={14} />
                <span>{txBi(L, ['48H 旅行手账', 'Travel Journal'])}</span>
              </button>
              <button
                type="button"
                role="menuitem"
                data-top-present
                class={presentationMode.value ? 'on' : ''}
                onClick={() => {
                  presentationMode.value = !presentationMode.value;
                  setToolsOpen(false);
                }}
              >
                <IconFit size={14} />
                <span>{txBi(L, ['决赛投屏模式', 'Stage Presentation'])}</span>
              </button>
            </div>
          )}
        </div>

        <button type="button" class="tbtn top-share-btn" data-share-plan onClick={handleShare}>
          <IconShare size={14} />
          <span class="tbtn-lbl">
            {txShort(L, ['分享', 'Share'])}
            {biSub(L, 'Share') && <em>Share</em>}
          </span>
        </button>
        <button type="button" class="tbtn cta" data-open-pass onClick={() => (sheet.value = 'pass')}>
          <IconTicket size={14} />
          <span class="tbtn-lbl">
            {txShort(L, COPY.passBtn)}
            {biSub(L, 'Pass') && <em>Pass</em>}
          </span>
        </button>
      </div>
    </header>
  );
}
