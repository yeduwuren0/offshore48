import { useEffect, useRef } from 'preact/hooks';
import { effect } from '@preact/signals';
import { COPY, money, tx } from '../i18n/dict';
import { OffshoreMapEngine } from '../map/engine';
import { buildPoisGeoJson, buildRulerGeoJson } from '../map/sources';
import { CruiseController } from '../application/cruise';
import { requestUserLocation } from '../platform/geolocation';
import { registerOfflineServiceWorker } from '../platform/offline';
import { disposeSound, playShipBell, toggleOceanSound } from '../platform/sound';
import { dayOf, fmtT, hm } from '../core/time';
import { haversineKm } from '../core/geo';
import { itemAt, legDistanceKm, legProgress } from '../core/planner';
import {
  STORY_CHAPTERS,
  fmtCountdown,
  getFerryStatuses,
  getStampInfo,
  rulerEstimate,
} from '../core/studio';
import {
  PLANNER,
  POIS_DATA,
  UNPACKED_GEO,
  activeChain,
  basemap,
  branch,
  calendar,
  clearStampsAction,
  cruiseFollow,
  cruiseHudTime,
  cruiseOn,
  currentTime,
  editableDays,
  editorOpen,
  ferryExpanded,
  filmMode,
  focusStop,
  goToStop,
  hydrateFromUrl,
  lang,
  launched,
  lightboxState,
  nightfallVerse,
  offlineReady,
  onlineHdTiles,
  otaReceiptOpen,
  poiCategory,
  poiQuery,
  preset,
  rulerOn,
  rulerPoints,
  selectPresetAction,
  selectedPoiId,
  setTimeClamped,
  settings,
  sheet,
  showNotes,
  showPois,
  showToast,
  soundOn,
  stampFlash,
  stampedStops,
  stepStop,
  storyForkDismissed,
  switchSeaBranch,
  syncUrlHash,
  tab,
  tier,
  toastMsg,
  updateSettings,
  userLoc,
} from '../application/state';
import type { BasemapMode } from '../core/types';
import { TopBar } from './TopBar';
import { LaunchCard } from './LaunchCard';
import { Drawer } from './Drawer';
import { Timeline } from './Timeline';
import { RouteEditor } from './RouteEditor';
import { PhotoLightbox, Sheets } from './Sheets';

export function App() {
  const mapElRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<OffshoreMapEngine | null>(null);
  const cruiseRef = useRef<CruiseController | null>(null);

  useEffect(() => {
    const boot = hydrateFromUrl();
    registerOfflineServiceWorker(() => {
      offlineReady.value = true;
    });

    const mapEl = mapElRef.current;
    if (!mapEl) return;

    const addRulerPoint = (coord: [number, number], label?: string) => {
      const cur = rulerPoints.value;
      const next = cur.length >= 2 ? [{ coord, label }] : [...cur, { coord, label }];
      rulerPoints.value = next;
      if (next.length === 2) {
        const km = haversineKm(next[0].coord[0], next[0].coord[1], next[1].coord[0], next[1].coord[1]);
        showToast(`📏 ${rulerEstimate(km, lang.value)}`, 5200);
      }
    };

    const engine = new OffshoreMapEngine(mapEl, UNPACKED_GEO, basemap.value, lang.value, {
      onStopClick: (id) => {
        if (rulerOn.value) {
          const s = PLANNER.getStop(id);
          if (s) addRulerPoint([s.coord.wgs84.lng, s.coord.wgs84.lat], lang.value === 'en' ? s.card_title_en : s.card_title_zh);
          return;
        }
        cruiseRef.current?.stop();
        filmMode.value = false;
        goToStop(id);
      },
      onPoiClick: (poiId) => {
        const poi = POIS_DATA.find((p) => p.id === poiId);
        if (!poi) return;
        if (rulerOn.value) {
          addRulerPoint([poi.wgs84.lng, poi.wgs84.lat], lang.value === 'en' ? poi.name_en : poi.name_zh);
          return;
        }
        if (poiCategory.value !== 'all' && poiCategory.value !== poi.category) poiCategory.value = 'all';
        if (poiQuery.value) poiQuery.value = '';
        selectedPoiId.value = poiId;
        tab.value = 'explore';
        engine.flyToCoord([poi.wgs84.lng, poi.wgs84.lat], 14.2);
      },
      onMapClick: (coord) => {
        if (!rulerOn.value) return;
        addRulerPoint(coord);
      },
      onUserInteract: () => {
        if (cruiseOn.value && cruiseFollow.value) {
          cruiseFollow.value = false;
        }
      },
    });
    engineRef.current = engine;

    const cruise = new CruiseController(
      (frame) => {
        engine.setCruisePose(frame.coord, frame.zoom, frame.follow, true);
      },
      () => {
        filmMode.value = false;
        engine.setCruisePose([0, 0], 11, false, false);
        engine.fitItinerary(activeChain.value, true);
      }
    );
    cruiseRef.current = cruise;

    // Expose tiny test hook for Playwright E2E benchmarks & checks
    (window as unknown as Record<string, unknown>).__OFFSHORE_V2 = {
      engine,
      cruise,
      get ready() {
        return true;
      },
    };

    const disposeRoute = effect(() => {
      engine.updateRoute(activeChain.value, currentTime.value, lang.value);
    });
    const disposeLang = effect(() => {
      engine.setLanguage(lang.value);
    });
    const disposePois = effect(() => {
      const activeIds = new Set(editableDays.value.flat());
      engine.updatePois(buildPoisGeoJson(POIS_DATA, activeIds, poiCategory.value, poiQuery.value, lang.value));
      engine.setPoisVisible(showPois.value);
    });
    const disposeNotes = effect(() => {
      engine.setNotesVisible(showNotes.value);
    });
    const disposeRuler = effect(() => {
      engine.updateRuler(buildRulerGeoJson(rulerPoints.value, lang.value));
    });
    const disposeLoc = effect(() => {
      engine.setUserLocation(userLoc.value);
    });
    const disposeCruise = effect(() => {
      if (!cruiseOn.value) engine.setCruisePose([0, 0], 11, false, false);
    });
    const onNetChange = () => engine.setOnlineHd(onlineHdTiles.value);
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);

    if (boot.targetStopId) {
      const s = PLANNER.getStop(boot.targetStopId);
      if (s) engine.flyToCoord([s.coord.wgs84.lng, s.coord.wgs84.lat], 13.4);
    }

    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(mapEl);

    const onKey = (e: KeyboardEvent) => {
      if (editorOpen.value || lightboxState.value) return;
      if (e.key === 'Escape') {
        if (sheet.value) {
          sheet.value = null;
          return;
        }
        if (rulerOn.value) {
          rulerOn.value = false;
          rulerPoints.value = [];
          return;
        }
        if (filmMode.value) {
          filmMode.value = false;
          cruise.stop();
          return;
        }
      }
      const target = e.target as HTMLElement | null;
      if (sheet.value || target?.closest('input,textarea,select,button,[role=dialog]')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepStop(1);
        const stp = focusStop.value;
        engine.flyToCoord([stp.coord.wgs84.lng, stp.coord.wgs84.lat], 13.6);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepStop(-1);
        const stp = focusStop.value;
        engine.flyToCoord([stp.coord.wgs84.lng, stp.coord.wgs84.lat], 13.6);
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        cruise.toggle();
      }
    };
    window.addEventListener('keydown', onKey);

    // Dismiss boot splash
    document.getElementById('bootSplash')?.remove();
    (window as unknown as Record<string, unknown>).__OFFSHORE_READY = true;

    return () => {
      disposeRoute();
      disposeLang();
      disposePois();
      disposeNotes();
      disposeRuler();
      disposeLoc();
      disposeCruise();
      window.removeEventListener('online', onNetChange);
      window.removeEventListener('offline', onNetChange);
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      cruise.stop();
      disposeSound();
      engine.destroy();
    };
  }, []);

  const theaterRafRef = useRef<number>(0);
  const verseTimerRef = useRef<number>(0);

  const animateTimelineRange = (fromT: number, toT: number, durationMs: number) => {
    if (theaterRafRef.current) cancelAnimationFrame(theaterRafRef.current);
    setTimeClamped(fromT, false);
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / Math.max(1, durationMs));
      const eased = 1 - Math.pow(1 - p, 3);
      setTimeClamped(Math.round(fromT + (toT - fromT) * eased), false);
      if (p < 1) theaterRafRef.current = requestAnimationFrame(tick);
      else theaterRafRef.current = 0;
    };
    theaterRafRef.current = requestAnimationFrame(tick);
  };

  const handleOtaReplay = () => {
    cruiseRef.current?.stop();
    filmMode.value = false;
    nightfallVerse.value = false;
    otaReceiptOpen.value = true;
    ferryExpanded.value = true;
    playShipBell();
    const fjz = PLANNER.getStop('S06') || PLANNER.getStop('G1');
    if (fjz) engineRef.current?.flyToCoord([fjz.coord.wgs84.lng, fjz.coord.wgs84.lat], 13.6);
    animateTimelineRange(1440 + hm('17:45'), 1440 + hm('21:55'), 2200);
  };

  const handleOtaReset = () => {
    otaReceiptOpen.value = false;
    ferryExpanded.value = false;
    const raft = PLANNER.getStop('S08');
    setTimeClamped(1440 + hm('17:50'), true);
    if (raft) engineRef.current?.flyToCoord([raft.coord.wgs84.lng, raft.coord.wgs84.lat], 14.0);
    showToast(tx(lang.value, ['已切回「照我们走」：17:50 准时登渔排看日落 ✓', 'Back to Our Plan: 17:50 sunset on Tanka rafts ✓']));
  };

  const handleNightfallTheater = () => {
    cruiseRef.current?.stop();
    filmMode.value = false;
    otaReceiptOpen.value = false;
    ferryExpanded.value = false;
    nightfallVerse.value = true;
    playShipBell();
    const raft = PLANNER.getStop('S08');
    if (raft) engineRef.current?.flyToCoord([raft.coord.wgs84.lng, raft.coord.wgs84.lat], 14.6);
    animateTimelineRange(1440 + hm('17:44'), 1440 + hm('18:36'), 2600);
    if (verseTimerRef.current) window.clearTimeout(verseTimerRef.current);
    verseTimerRef.current = window.setTimeout(() => {
      nightfallVerse.value = false;
    }, 6800);
  };

  const handleToggleSound = () => {
    const on = toggleOceanSound();
    soundOn.value = on;
    showToast(
      on
        ? tx(lang.value, ['🌊 已开启南海轻浪与港口船铃音效', '🌊 Coastal surf & ship-bell sound on'])
        : tx(lang.value, ['🔇 已关闭环境音效', '🔇 Sound muted'])
    );
  };

  const handleBasemap = (mode: BasemapMode) => {
    basemap.value = mode;
    engineRef.current?.setBasemap(mode);
    syncUrlHash();
  };

  const handleToggleOnlineHd = () => {
    const next = !onlineHdTiles.value;
    onlineHdTiles.value = next;
    engineRef.current?.setOnlineHd(next);
    showToast(
      next
        ? tx(lang.value, ['已开启联网高清瓦片叠加（断网自动回退本地底图）', 'Online HD tiles enabled (auto-fallback offline)'])
        : tx(lang.value, ['已切换为纯本地烘焙底图', 'Switched to local baked basemaps only'])
    );
  };

  const handleLocate = async () => {
    if (userLoc.value) {
      userLoc.value = null;
      showToast(tx(lang.value, ['已关闭定位标记', 'Location pin hidden']));
      return;
    }
    const res = await requestUserLocation(lang.value);
    userLoc.value = res.loc;
    showToast(res.message, 4800);
  };

  const handleToggleRuler = () => {
    const next = !rulerOn.value;
    rulerOn.value = next;
    if (!next) {
      rulerPoints.value = [];
    } else {
      rulerPoints.value = [];
      showToast(tx(lang.value, ['测距尺已开启：点击地图或景点选两点测量距离', 'Ruler active: click 2 points or stops to measure']), 4000);
    }
  };

  const handleToggleFilm = () => {
    if (filmMode.value && cruiseOn.value) {
      filmMode.value = false;
      cruiseRef.current?.stop();
      return;
    }
    filmMode.value = true;
    cruiseFollow.value = true;
    launched.value = true;
    if (!cruiseOn.value) cruiseRef.current?.start();
  };

  const L = lang.value;
  const playing = cruiseOn.value;
  const activeT = playing ? cruiseHudTime.value : currentTime.value;
  const ch = activeChain.value;
  const cal = calendar.value;
  const curDay = dayOf(activeT);
  const ferries = getFerryStatuses(activeT);
  const daidaiFerry = ferries.find((f) => f.id === 'daidai')!;
  const fjzFerry = ferries.find((f) => f.id === 'fjz')!;
  const showOverlays = launched.value && !sheet.value && !playing;
  const stamps = [...stampedStops.value];
  const activeChapters = STORY_CHAPTERS.filter((c) => ch.some((it) => (it.type === 'stop' || it.type === 'gate') && it.x.id === c.stopId));
  const curStop = focusStop.value;

  // Film mode subtitle & live progress
  const filmCur = itemAt(ch, activeT);
  const filmChapter = STORY_CHAPTERS.find((c) => c.stopId === curStop.id);
  let filmKm = 0;
  let filmSpend = 0;
  const comf = tier.value === 'comfort';
  if (filmMode.value && playing) {
    for (const it of ch) {
      if (it.type === 'leg') {
        filmKm += legDistanceKm(it.x) * legProgress(it.x, activeT);
        if (activeT >= it.x.depart) filmSpend += comf ? it.x.cost.max : it.x.cost.min;
      } else if (it.type === 'night' && activeT >= it.x.start) {
        filmSpend += comf ? it.x.cost.max : it.x.cost.min;
      } else if (it.type === 'stop' && it.x.kind === 'stop' && activeT >= it.x.arrive) {
        for (const c of it.x.costs || []) filmSpend += comf ? c.max : c.optional || c.water ? 0 : c.min;
      }
    }
  }

  return (
    <div id="app" data-lang={L} class={nightfallVerse.value ? 'harbour-evening' : ''}>
      <TopBar onBasemap={handleBasemap} onToggleOnlineHd={handleToggleOnlineHd} />

      <main class="stage">
        <section class="mapwrap">
          <div ref={mapElRef} id="map" />
          <div class="map-floating">
            <button type="button" onClick={() => engineRef.current?.fitItinerary(activeChain.value, true)}>
              ⌖ {tx(L, COPY.fitBtn)}
            </button>
            <button type="button" class={userLoc.value ? 'on' : ''} onClick={handleLocate}>
              📍 {tx(L, COPY.locateBtn)}
            </button>
            <button type="button" data-ruler-btn class={rulerOn.value ? 'on' : ''} onClick={handleToggleRuler}>
              📏 {tx(L, ['测距', 'Ruler'])}
            </button>
            <button
              type="button"
              data-notes-btn
              class={showNotes.value ? 'on' : ''}
              onClick={() => (showNotes.value = !showNotes.value)}
            >
              📌 {tx(L, ['贴士', 'Tips'])}
            </button>
            <button type="button" data-film-btn class={filmMode.value && playing ? 'on' : ''} onClick={handleToggleFilm}>
              🎬 {filmMode.value && playing ? tx(L, ['退微电影', 'Exit Film']) : tx(L, ['微电影', 'Film'])}
            </button>
            <button type="button" data-sound-btn class={soundOn.value ? 'on' : ''} onClick={handleToggleSound}>
              {soundOn.value ? `🔊 ${tx(L, ['潮声开', 'Surf On'])}` : `🌊 ${tx(L, ['潮声', 'Surf'])}`}
            </button>
          </div>

          {/* Top-right live Ferry Cutoff, OTA 22:00 Counterfactual & 18:08 Nightfall Theater */}
          {launched.value && !sheet.value && (
            <div class={`ferry-dock ${ferryExpanded.value ? 'open' : ''}`} data-ferry-dock>
              {!ferryExpanded.value ? (
                <div class="fd-mini mono">
                  <span class="fd-tag">{tx(L, ['船班', 'FERRY'])}</span>
                  <span class={`fd-st ${daidaiFerry.passed ? 'bad' : ''}`}>
                    {tx(L, ['呆呆', 'Daidai'])} 17:00 {daidaiFerry.passed ? '✕' : '✓'}
                  </span>
                  <span class={`fd-st ${fjzFerry.passed ? 'bad' : ''}`}>
                    {tx(L, ['分界洲', 'FJZ'])} 18:00 {fjzFerry.passed ? '✕' : '✓'}
                  </span>
                  <button type="button" class="fd-ota-btn" data-ota-replay onClick={handleOtaReplay}>
                    ▶ {tx(L, ['OTA 22:00对照', 'OTA Replay'])}
                  </button>
                  <button type="button" class="fd-night-btn" data-nightfall onClick={handleNightfallTheater}>
                    🌆 {tx(L, ['渔排点灯', 'Nightfall'])}
                  </button>
                  <button type="button" onClick={() => (ferryExpanded.value = true)}>
                    {tx(L, ['详情 ▾', 'More ▾'])}
                  </button>
                </div>
              ) : (
                <div class="fd-panel">
                  <div class="fd-head">
                    <span class="mono">{tx(L, ['离岛末班船实时参照', 'Live Island Ferry Cutoffs'])} · {fmtT(activeT, cal.dayLabels)}</span>
                    <button
                      type="button"
                      onClick={() => {
                        ferryExpanded.value = false;
                        otaReceiptOpen.value = false;
                      }}
                      aria-label="close"
                    >
                      ×
                    </button>
                  </div>
                  <div class="fd-rows">
                    {ferries.map((f) => (
                      <div key={f.id} class={`fd-row ${f.passed ? 'gone' : ''}`}>
                        <span>{L === 'en' ? f.nameEn : f.nameZh}</span>
                        <b class="mono">{f.cutStr}</b>
                        <small class="mono">{fmtCountdown(f.leftMin, L)}</small>
                      </div>
                    ))}
                  </div>
                  <div class="fd-acts">
                    <button type="button" class="fd-ota-act" data-ota-replay onClick={handleOtaReplay}>
                      ▶ {tx(L, ['按旧攻略 22:00 走一遍', 'Replay OTA 22:00'])}
                    </button>
                    <button type="button" class="fd-night-act" data-nightfall onClick={handleNightfallTheater}>
                      🌆 {tx(L, ['18:08 渔排点灯剧场', '18:08 Raft Lights'])}
                    </button>
                  </div>
                  {otaReceiptOpen.value && (
                    <div class="fd-receipt" data-ota-receipt>
                      <div class="fdr-h">
                        <span class="fdr-bad mono">{tx(L, ['旧攻略损失回执', 'OTA 22:00 LOSS RECEIPT'])}</span>
                        <span class="fdr-ok mono">{tx(L, ['VS 照我们走 · 18:08 ✓', 'VS OUR ROUTE ✓'])}</span>
                      </div>
                      <div class="fdr-grid mono">
                        <div>
                          <small>{tx(L, ['滞留耗时', 'STRANDED'])}</small>
                          <b>+4h 00m</b>
                        </div>
                        <div>
                          <small>{tx(L, ['额外车费', 'EXTRA CAB'])}</small>
                          <b>+¥60–90</b>
                        </div>
                        <div>
                          <small>{tx(L, ['错过点位', 'MISSED'])}</small>
                          <b>2 {tx(L, ['站', 'STOPS'])}</b>
                        </div>
                      </div>
                      <p class="fdr-note">
                        {tx(L, [
                          '按旧攻略 22:00 末班出发，20:50 抵达牛岭码头时闸门已锁且已错过 19:10 的 88 路末班（情景估算）。',
                          'Following old 22:00 guides leaves you locked out at Niuling Pier by 20:50 after missing the 19:10 last Bus 88.',
                        ])}
                      </p>
                      <button type="button" class="fd-fix" onClick={handleOtaReset}>
                        ✓ {tx(L, ['切回「照我们走」17:50 登渔排看日落', 'Switch back to 17:50 Sunset Rafts'])}
                      </button>
                    </div>
                  )}
                  <div class="fd-foot">
                    <button type="button" onClick={() => (sheet.value = 'tide')}>
                      🌊 {tx(L, ['打开12月潮汐与赶海水尺', 'Open Dec Tide Calendar'])}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 18:08 Harbour Evening Verse Overlay */}
          {nightfallVerse.value && (
            <div class="harbour-verse" data-harbour-verse onClick={() => (nightfallVerse.value = false)}>
              <small class="mono">{tx(L, ['新村港 · 18:08 渔排点灯模拟', 'XINCUN HARBOUR · 18:08 RAFT LIGHTS'])}</small>
              <p>
                {tx(L, [
                  '“明早从缆车上，还能认出这片屋顶吗？”',
                  '“Will we still recognize these floating roofs from the cable car tomorrow?”',
                ])}
              </p>
              <i>— Amara</i>
            </div>
          )}

          {/* Centered Vintage Crimson Stamp Slam Overlay */}
          {stampFlash.value && (
            <div key={stampFlash.value.seq} class="stamp-fx" aria-hidden="true">
              <div class="st-ring">
                <small class="mono">{stampFlash.value.code}</small>
                <b>{stampFlash.value.zh}</b>
                <span class="mono">★ OFFSHORE 48 ★</span>
              </div>
            </div>
          )}

          {/* Contextual 3-Day Route Fork Decision Card */}
          {showOverlays && !storyForkDismissed.value && (
            <div class="story-fork" data-story-fork>
              <div class="sf-head">
                <span>
                  {curDay === 0
                    ? `🌅 ${tx(L, ['周五 · 出发节奏抉择', 'Friday · Departure Timing'])}`
                    : curDay === 1
                      ? `⛵ ${tx(L, ['周六 · 海况备选支线', 'Saturday · Sea-State Fork'])}`
                      : `🚠 ${tx(L, ['周日 · 收官路线抉择', 'Sunday · Finale Route'])}`}
                </span>
                <button type="button" onClick={() => (storyForkDismissed.value = true)} aria-label="dismiss">
                  ×
                </button>
              </div>
              {curDay === 0 ? (
                <div class="sf-btns">
                  <button
                    type="button"
                    class={settings.value.depTime === '14:00' ? 'on' : ''}
                    onClick={() => updateSettings({ depTime: '14:00' })}
                  >
                    {tx(L, ['准点 14:00', 'On time 14:00'])}
                  </button>
                  <button
                    type="button"
                    class={settings.value.depTime === '15:00' ? 'on' : ''}
                    onClick={() => updateSettings({ depTime: '15:00' })}
                  >
                    {tx(L, ['晚出门 +60分', '+60m (15:00)'])}
                  </button>
                </div>
              ) : curDay === 1 ? (
                <div class="sf-btns">
                  <button
                    type="button"
                    class={branch.value === 'main' && preset.value !== 'windy' ? 'on' : ''}
                    onClick={() => switchSeaBranch('main')}
                  >
                    {tx(L, ['风平浪静 · 登渔排', 'Calm · Tanka Rafts'])}
                  </button>
                  <button
                    type="button"
                    class={branch.value === 'alt' || preset.value === 'windy' ? 'on' : ''}
                    onClick={() => switchSeaBranch('alt')}
                  >
                    {tx(L, ['大风停航 · 岸上吃', 'Windy · Shore Food'])}
                  </button>
                </div>
              ) : (
                <div class="sf-btns">
                  <button
                    type="button"
                    class={preset.value === 'classic' ? 'on' : ''}
                    onClick={() => selectPresetAction('classic')}
                  >
                    {tx(L, ['经典 · 跨海缆车', 'Classic Cableway'])}
                  </button>
                  <button
                    type="button"
                    class={preset.value === 'lighthouse' ? 'on' : ''}
                    onClick={() => selectPresetAction('lighthouse')}
                  >
                    {tx(L, ['慢游 · 自由灯塔', 'Slow Lighthouse'])}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Bottom-center 5-Chapter Storyboard Strip & Stamp Mini-Bar */}
          {showOverlays && (
            <div class="map-bottom-dock">
              {stamps.length > 0 && (
                <div class="stamp-bar" data-stamp-bar>
                  <span class="mono">
                    ⚓ {tx(L, ['集章', 'Stamps'])} <b>{stamps.length}/12</b>
                  </span>
                  {stamps.slice(-5).map((sid) => {
                    const stp = PLANNER.getStop(sid);
                    const info = stp ? getStampInfo(stp) : [sid, sid];
                    return (
                      <button
                        key={sid}
                        type="button"
                        class="sb-seal"
                        title={info[1]}
                        onClick={() => {
                          goToStop(sid);
                          if (stp) engineRef.current?.flyToCoord([stp.coord.wgs84.lng, stp.coord.wgs84.lat], 13.8);
                        }}
                      >
                        ★
                      </button>
                    );
                  })}
                  <button type="button" class="sb-go" onClick={() => (sheet.value = 'pass')}>
                    {tx(L, ['印明信片', 'Postcard'])}
                  </button>
                  <button type="button" class="sb-clr" onClick={clearStampsAction} aria-label="clear stamps">
                    ×
                  </button>
                </div>
              )}
              {activeChapters.length > 0 && (
                <div class="story-bar" data-story-bar>
                  {activeChapters.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      class={curStop.id === c.stopId ? 'on' : ''}
                      onClick={() => {
                        playShipBell();
                        goToStop(c.stopId);
                        const stp = PLANNER.getStop(c.stopId);
                        if (stp) engineRef.current?.flyToCoord([stp.coord.wgs84.lng, stp.coord.wgs84.lat], c.zoom);
                      }}
                    >
                      <b>{c.no}</b>
                      <span>{L === 'en' ? c.en : c.zh}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 48H Film Cruise Mode Subtitle Bar */}
          {filmMode.value && playing && (
            <div class="film-caption" data-film-caption>
              <div class="fc-meta mono">
                <span>🎬 {tx(L, ['48H 微电影巡航', '48H FILM CRUISE'])}</span>
                <span>{fmtT(activeT, cal.dayLabels)}</span>
                <span>{filmKm.toFixed(1)} km · ≈¥{money(filmSpend)}</span>
                <button
                  type="button"
                  onClick={() => {
                    filmMode.value = false;
                    cruiseRef.current?.stop();
                  }}
                >
                  {tx(L, ['退出', 'Exit'])}
                </button>
              </div>
              <div class="fc-title">
                {filmChapter ? `${filmChapter.no} · ` : ''}
                {filmCur.type === 'leg'
                  ? `${L === 'en' ? filmCur.x.mode_en : filmCur.x.mode_zh} → ${L === 'en' ? curStop.card_title_en : curStop.card_title_zh}`
                  : L === 'en'
                    ? curStop.name_en
                    : curStop.name_zh}
              </div>
              <div class="fc-sub">
                {filmChapter
                  ? L === 'en'
                    ? filmChapter.subtitleEn
                    : filmChapter.subtitleZh
                  : L === 'en'
                    ? curStop.one_liner_en
                    : curStop.one_liner_zh}
              </div>
            </div>
          )}

          <div class="attrib mono">
            {basemap.value === 'sat'
              ? onlineHdTiles.value
                ? 'HD World Imagery © Esri (Online + Offline Mercator) · Vector © OpenStreetMap'
                : 'Native Web Mercator Imagery © Esri World Imagery · Vector © OpenStreetMap (ODbL)'
              : basemap.value === 'topo'
                ? 'Terrain Relief © Esri Hillshade + Crisp Vector © OpenStreetMap (ODbL)'
                : 'Editorial Vector Chart © OpenStreetMap contributors (ODbL)'}
          </div>

          {toastMsg.value && (
            <div class="toast" role="status" aria-live="polite">
              {toastMsg.value}
            </div>
          )}

          <LaunchCard onSail={() => cruiseRef.current?.start()} />
        </section>

        <Drawer onFocusStop={(coord) => engineRef.current?.flyToCoord(coord, 14.0)} />
      </main>

      <Timeline
        onToggleCruise={() => cruiseRef.current?.toggle()}
        onNextCruise={() => cruiseRef.current?.jumpNext()}
      />

      <RouteEditor />
      <Sheets
        onJumpStop={(id) => {
          const s = PLANNER.getStop(id);
          if (s) engineRef.current?.flyToCoord([s.coord.wgs84.lng, s.coord.wgs84.lat], 13.8);
        }}
      />
      <PhotoLightbox />
    </div>
  );
}
