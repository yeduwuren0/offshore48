import { PhotoPreview } from './PhotoPreview';
import { useEffect, useRef, useState } from 'preact/hooks';
import { effect } from '@preact/signals';
import photosRaw from '../generated/photos.json';
import { COPY, money, range, tx, txBi, txShort } from '../i18n/dict';
import { isNonZhLang } from '../i18n/multilingual';
import { OffshoreMapEngine, type LanternPhraseInfo, type MapHoverInfo } from '../map/engine';
import { buildPoisGeoJson, buildRulerGeoJson } from '../map/sources';
import { CruiseController } from '../application/cruise';
import { LINGSHUI_ANCHORS, requestUserLocation } from '../platform/geolocation';
import { registerOfflineServiceWorker } from '../platform/offline';
import { disposeSound, playShipBell, toggleOceanSound } from '../platform/sound';
import { dayOf, fmtT, hhmm, hm } from '../core/time';
import { haversineKm } from '../core/geo';
import { getDiurnalState } from '../core/diurnal';
import { RAFT_LANTERN_MATRIX } from '../core/lanternWords';
import { formatBudgetDelta } from '../core/diff';
import { itemAt, legDistanceKm, legProgress } from '../core/planner';
import { STORY_CHAPTERS, getStampInfo, rulerEstimate } from '../core/studio';
import {
  PLANNER,
  POIS_DATA,
  UNPACKED_GEO,
  activeChain,
  activePlaceIds,
  arrivalPopup,
  basemap,
  calendar,
  clearStampsAction,
  cruiseFollow,
  cruiseHudTime,
  cruiseOn,
  currentTime,
  editorOpen,
  fadingLegs,
  ferryExpanded,
  filmMode,
  focusStop,
  forcedOffline,
  goToStop,
  hoveredStopId,
  type hydrateFromUrl,
  lang,
  lastRouteDiff,
  launched,
  lightboxState,
  mobileMoreOpen,
  mobileNav,
  mobileSheetState,
  nightfallVerse,
  offlineReady,
  onlineHdTiles,
  poiCategory,
  poiQuery,
  presentationMode,
  registerTimelineAnim,
  restoredSharedRoute,
  routeDiffBannerOpen,
  rulerOn,
  rulerPoints,
  selectedPoiId,
  setTimeClamped,
  sheet,
  showNotes,
  showPois,
  showToast,
  smartTab,
  soundOn,
  stampFlash,
  stampedStops,
  stepStop,
  storyForkDismissed,
  syncUrlHash,
  tab,
  tier,
  toastMsg,
  undoRouteAction,
  undoStack,
  userLoc,
} from '../application/state';
import type { BasemapMode, PhotoSet } from '../core/types';
import { TopBar } from './TopBar';
import 'maplibre-gl/dist/maplibre-gl.css';
import { Drawer } from './Drawer';
import { Timeline } from './Timeline';
import { RouteEditor } from './RouteEditor';
import { ScheduleConflictModal } from './ScheduleConflictModal';
import { PhotoLightbox, Sheets } from './Sheets';
import { MapHoverCard } from './map/MapHoverCard';
import { FerryDock } from './map/FerryDock';
import { StoryForkCard } from './map/StoryForkCard';
import { ActiveRouteHud, MapToolsBar, PresentationOverlay } from './map/MapToolsBar';
import {
  IconAnchor,
  IconFilm,
  IconFit,
  IconJournal,
  IconLantern,
  IconList,
  IconLocate,
  IconMap,
  IconPlus,
  IconRuler,
  IconSearch,
  IconSparkles,
  IconUndo,
  IconUsers,
  IconVolume,
} from './Icons';

const PHOTOS = photosRaw as unknown as PhotoSet;

export function App({ boot, onReady }: {
  boot: ReturnType<typeof hydrateFromUrl>;
  onReady: (start: () => void) => void;
}) {
  const mapElRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<OffshoreMapEngine | null>(null);
  const cruiseRef = useRef<CruiseController | null>(null);
  const lastCruiseRouteUpdateRef = useRef<number>(0);
  const [hoverInfo, setHoverInfo] = useState<MapHoverInfo | null>(null);
  const [legendOpen, setLegendOpen] = useState<boolean>(false);
  const [lanternInfo, setLanternInfo] = useState<LanternPhraseInfo | null>(null);

  useEffect(() => {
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
        showToast(rulerEstimate(km, lang.value), 5200);
      }
    };

    const engine = new OffshoreMapEngine(
      mapEl,
      UNPACKED_GEO,
      basemap.value,
      lang.value,
      {
        onStopClick: (id) => {
          if (rulerOn.value) {
            const pt = PLANNER.points.get(id);
            if (pt) {
              const title = 'card_title_zh' in pt ? (isNonZhLang(lang.value) ? pt.card_title_en : pt.card_title_zh) : isNonZhLang(lang.value) ? pt.name_en : pt.name_zh;
              addRulerPoint([pt.coord.wgs84.lng, pt.coord.wgs84.lat], title);
            }
            return;
          }
          cruiseRef.current?.stop();
          filmMode.value = false;
          goToStop(id);
          if (mobileSheetState.value !== 'peek') mobileNav.value = 'trip';
          const pt = PLANNER.points.get(id);
          if (pt) engine.flyToCoord([pt.coord.wgs84.lng, pt.coord.wgs84.lat], 13.6);
        },
        onPoiClick: (poiId) => {
          const poi = POIS_DATA.find((p) => p.id === poiId);
          if (!poi) return;
          if (rulerOn.value) {
            addRulerPoint([poi.wgs84.lng, poi.wgs84.lat], isNonZhLang(lang.value) ? poi.name_en : poi.name_zh);
            return;
          }
          cruiseRef.current?.stop();
          filmMode.value = false;
          if (poiCategory.value !== 'all' && poiCategory.value !== poi.category) poiCategory.value = 'all';
          if (poiQuery.value) poiQuery.value = '';
          selectedPoiId.value = poiId;
          tab.value = 'explore';
          mobileNav.value = 'explore';
          mobileSheetState.value = 'half';
          engine.flyToCoord([poi.wgs84.lng, poi.wgs84.lat], 14.2);
        },
        onMapClick: (coord) => {
          if (!rulerOn.value) return;
          addRulerPoint(coord);
        },
        onHover: (info) => setHoverInfo(info),
        onLanternPhrase: (info) => setLanternInfo(info),
        onUserInteract: () => {
          if (cruiseOn.value && cruiseFollow.value) cruiseFollow.value = false;
        },
      },
      { allowOnlineHd: !forcedOffline.value }
    );
    engineRef.current = engine;

    const cruise = new CruiseController(
      (frame) => {
        engine.setCruisePose(frame.coord, frame.zoom, frame.follow, true, frame.mode, frame.bearing, frame.dt);
        const now = performance.now();
        // Only push route GeoJSON when crossing an item or actively moving along a leg (prevents stop-label twitching during dwell)
        if (frame.itemChanged || (frame.isLeg && now - lastCruiseRouteUpdateRef.current >= 240)) {
          lastCruiseRouteUpdateRef.current = now;
          engine.updateRoute(activeChain.value, frame.t, lang.value);
        }
      },
      () => {
        filmMode.value = false;
        arrivalPopup.value = null;
        engine.setCruisePose([0, 0], 11, false, false);
        engine.fitItinerary(activeChain.value, true);
        sheet.value = 'journal';
      }
    );
    cruiseRef.current = cruise;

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
    const disposeDiurnal = effect(() => {
      const activeT = cruiseOn.value ? cruiseHudTime.value : currentTime.value;
      const cal = calendar.value;
      const d = dayOf(activeT);
      const sun = cal.sunDays[d] || cal.sunDays[0];
      engine.setDiurnal(getDiurnalState(activeT, sun.sunrise, sun.sunset));
    });
    const disposeHoverSync = effect(() => {
      const sid = hoveredStopId.value;
      if (!sid) {
        engine.setHoverCoord(null);
        return;
      }
      const pt = PLANNER.points.get(sid);
      if (pt) engine.setHoverCoord([pt.coord.wgs84.lng, pt.coord.wgs84.lat]);
    });
    const disposeFade = effect(() => {
      const f = fadingLegs.value;
      if (f && f.legs.length > 0) engine.animateRemovedLegs(f.legs);
    });
    const disposeLang = effect(() => {
      engine.setLanguage(lang.value);
    });
    const disposePois = effect(() => {
      engine.updatePois(buildPoisGeoJson(POIS_DATA, activePlaceIds.value, poiCategory.value, poiQuery.value, lang.value));
      engine.setPoisVisible(showPois.value && !presentationMode.value);
    });
    const disposeNotes = effect(() => {
      engine.setNotesVisible(showNotes.value && !presentationMode.value);
    });
    const disposeRuler = effect(() => {
      engine.updateRuler(buildRulerGeoJson(rulerPoints.value, lang.value));
    });
    const disposeLoc = effect(() => {
      engine.setUserLocation(userLoc.value);
    });
    const disposeCruise = effect(() => {
      if (!cruiseOn.value) {
        engine.setCruisePose([0, 0], 11, false, false);
        arrivalPopup.value = null;
      }
    });

    const onNetChange = () => {
      if (!forcedOffline.value) engine.setOnlineHd(onlineHdTiles.value);
    };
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
        if (mobileMoreOpen.value) {
          mobileMoreOpen.value = false;
          return;
        }
        if (presentationMode.value) {
          presentationMode.value = false;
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
        if (!(cruiseOn.value && cruiseFollow.value)) {
          const stp = focusStop.value;
          engine.flyToCoord([stp.coord.wgs84.lng, stp.coord.wgs84.lat], 13.6);
        }
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepStop(-1);
        if (!(cruiseOn.value && cruiseFollow.value)) {
          const stp = focusStop.value;
          engine.flyToCoord([stp.coord.wgs84.lng, stp.coord.wgs84.lat], 13.6);
        }
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        cruise.toggle();
      }
    };
    window.addEventListener('keydown', onKey);

    onReady(() => cruise.start());
    document.getElementById('bootSplash')?.remove();
    (window as unknown as Record<string, unknown>).__OFFSHORE_READY = true;

    return () => {
      disposeRoute();
      disposeDiurnal();
      disposeHoverSync();
      disposeFade();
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
      if (theaterRafRef.current) cancelAnimationFrame(theaterRafRef.current);
      if (verseTimerRef.current) window.clearTimeout(verseTimerRef.current);
      cruise.stop();
      disposeSound();
      engine.destroy();
    };
  }, []);

  const isLaunched = launched.value;
  useEffect(() => {
    engineRef.current?.setAmbientPaused(!isLaunched);
  }, [isLaunched]);

  // Smoothly center the map whenever user enters a different stop (outside active Cruise)
  const focusedStop = focusStop.value;
  const lastCenteredStopRef = useRef<string | null>(null);
  useEffect(() => {
    if (!isLaunched || cruiseOn.value) return;
    if (lastCenteredStopRef.current === null) {
      lastCenteredStopRef.current = focusedStop.id;
      return;
    }
    if (lastCenteredStopRef.current === focusedStop.id) return;
    lastCenteredStopRef.current = focusedStop.id;
    const targetZoom = focusedStop.kind === 'origin' || focusedStop.kind === 'end' ? 12.2 : 13.6;
    engineRef.current?.flyToCoord([focusedStop.coord.wgs84.lng, focusedStop.coord.wgs84.lat], targetZoom);
  }, [isLaunched, focusedStop.id]);

  const mSheet = mobileSheetState.value;
  useEffect(() => {
    const desktop = window.matchMedia('(min-width: 821px)');
    const resetMobilePanel = () => {
      if (!desktop.matches) return;
      mobileMoreOpen.value = false;
      mobileNav.value = 'map';
      mobileSheetState.value = 'peek';
    };
    desktop.addEventListener('change', resetMobilePanel);
    return () => desktop.removeEventListener('change', resetMobilePanel);
  }, []);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const stage = mapElRef.current?.closest<HTMLElement>('.stage');
    const drawer = stage?.querySelector<HTMLElement>('[data-drawer]');
    const syncPadding = () => {
      if (window.innerWidth > 820 || !drawer || mSheet === 'full') {
        engineRef.current?.setMobileBottomPadding(0);
        return;
      }
      // The compact card can grow with a budget change or wrapped text.
      const peek = mSheet === 'peek';
      const height = drawer.offsetHeight;
      if (peek) stage?.style.setProperty('--peek-height', height + 'px');
      const mapBottom = mapElRef.current?.getBoundingClientRect().bottom ?? 0;
      engineRef.current?.setMobileBottomPadding(mapBottom - drawer.getBoundingClientRect().top);
    };
    syncPadding();
    const observer = new ResizeObserver(syncPadding);
    if (drawer) observer.observe(drawer);
    window.addEventListener('resize', syncPadding);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', syncPadding);
    };
  }, [mSheet, presentationMode.value]);

  const arr = arrivalPopup.value;
  useEffect(() => {
    if (!arr) return;
    const id = window.setTimeout(() => {
      if (arrivalPopup.value?.seq === arr.seq) arrivalPopup.value = null;
    }, 2600);
    return () => window.clearTimeout(id);
  }, [arr?.seq]);

  const theaterRafRef = useRef<number>(0);
  const verseTimerRef = useRef<number>(0);

  const animateTimelineRange = (fromT: number, toT: number, durationMs: number) => {
    if (theaterRafRef.current) cancelAnimationFrame(theaterRafRef.current);
    let cancelled = false;
    registerTimelineAnim(() => {
      cancelled = true;
      if (theaterRafRef.current) cancelAnimationFrame(theaterRafRef.current);
      theaterRafRef.current = 0;
    });
    setTimeClamped(fromT, false, true);
    const t0 = performance.now();
    const tick = (now: number) => {
      if (cancelled) return;
      const p = Math.min(1, (now - t0) / Math.max(1, durationMs));
      const eased = 1 - Math.pow(1 - p, 3);
      setTimeClamped(Math.round(fromT + (toT - fromT) * eased), false, true);
      if (p < 1) theaterRafRef.current = requestAnimationFrame(tick);
      else {
        theaterRafRef.current = 0;
        registerTimelineAnim(null);
      }
    };
    theaterRafRef.current = requestAnimationFrame(tick);
  };

  const showMapForPlayback = () => {
    if (window.innerWidth > 820) return;
    mobileNav.value = 'map';
    mobileSheetState.value = 'peek';
    restoredSharedRoute.value = false;
    routeDiffBannerOpen.value = false;
  };

  const viewRoute = () => {
    showMapForPlayback();
    routeDiffBannerOpen.value = false;
    restoredSharedRoute.value = false;
    cruiseRef.current?.stop();
    engineRef.current?.fitItinerary(activeChain.value, true);
  };

  const handleNightfallTheater = () => {
    showMapForPlayback();
    cruiseRef.current?.stop();
    filmMode.value = false;
    ferryExpanded.value = false;
    nightfallVerse.value = true;
    playShipBell();
    engineRef.current?.flyToCoord([109.9894, 18.4122], 14.35);
    engineRef.current?.setLanternPoetry(true);
    animateTimelineRange(1440 + hm('17:52'), 1440 + hm('18:48'), 2600);
    if (verseTimerRef.current) window.clearTimeout(verseTimerRef.current);
    verseTimerRef.current = window.setTimeout(() => {
      nightfallVerse.value = false;
    }, 22000);
  };

  const handleToggleSound = () => {
    const on = toggleOceanSound();
    soundOn.value = on;
    showToast(
      on
        ? tx(lang.value, ['已开启南海轻浪与港口船铃音效', 'Coastal surf & ship-bell sound on'])
        : tx(lang.value, ['已关闭环境音效', 'Sound muted'])
    );
  };

  const handleBasemap = (mode: BasemapMode) => {
    basemap.value = mode;
    engineRef.current?.setBasemap(mode);
    syncUrlHash();
  };

  const handleToggleOnlineHd = () => {
    if (forcedOffline.value) {
      showToast(tx(lang.value, ['当前处于强制离线模式，仅使用内置底图', 'Forced offline mode: local basemaps only']));
      return;
    }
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
    rulerPoints.value = [];
    if (next) {
      showToast(tx(lang.value, ['测距尺已开启：点击地图或景点选两点测量距离', 'Ruler active: click 2 points or stops to measure']), 4000);
    }
  };

  const handleToggleFilm = () => {
    if (filmMode.value && cruiseOn.value) {
      filmMode.value = false;
      cruiseRef.current?.stop();
      return;
    }
    showMapForPlayback();
    nightfallVerse.value = false;
    filmMode.value = true;
    cruiseFollow.value = true;
    launched.value = true;
    if (!cruiseOn.value) cruiseRef.current?.start();
  };

  const L = lang.value;
  const playing = cruiseOn.value;
  const isPresent = presentationMode.value;
  const activeT = playing ? cruiseHudTime.value : currentTime.value;
  const ch = activeChain.value;
  const cal = calendar.value;
  const curDay = dayOf(activeT);
  const showOverlays = launched.value && !sheet.value && !playing && !isPresent;
  const stamps = [...stampedStops.value];
  const activeChapters = STORY_CHAPTERS.filter((c) => ch.some((it) => (it.type === 'stop' || it.type === 'gate') && it.x.id === c.stopId));
  const curStop = focusStop.value;

  const sunToday = cal.sunDays[curDay] || cal.sunDays[0];
  const diurnal = getDiurnalState(activeT, sunToday.sunrise, sunToday.sunset);

  const arrStop = arr ? PLANNER.getStop(arr.stopId) : null;
  const arrPhotoIds = arrStop ? PHOTOS.stops[arrStop.id] || [] : [];
  const arrPhoto = arrPhotoIds.length ? PHOTOS.items[arrPhotoIds[0]] : null;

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

  const diffBanner = routeDiffBannerOpen.value && !editorOpen.value && !isPresent ? lastRouteDiff.value : null;

  return (
    <div
      id="app"
      data-lang={L}
      data-diurnal={diurnal.phase}
      data-present={isPresent ? '1' : undefined}
      class={`${nightfallVerse.value ? 'harbour-evening' : ''} ${isPresent ? 'present-mode' : ''} mob-sheet-${mSheet}`}
    >
      <TopBar onBasemap={handleBasemap} onToggleOnlineHd={handleToggleOnlineHd} />

      <main class="stage">
        <section class="mapwrap">
          <div ref={mapElRef} id="map" />

          {diurnal.veilOpacity > 0.01 && (
            <div
              class={`diurnal-veil phase-${diurnal.phase}`}
              aria-hidden="true"
              style={{ background: diurnal.veilBg, opacity: diurnal.veilOpacity }}
            />
          )}
          {diurnal.stars > 0.08 && (
            <div class="diurnal-stars" aria-hidden="true" style={{ opacity: +(diurnal.stars * 0.65).toFixed(2) }} />
          )}

          {hoverInfo && launched.value && !sheet.value && !playing && !isPresent && (
            <MapHoverCard hoverInfo={hoverInfo} mapWidth={mapElRef.current?.clientWidth || 800} activeT={activeT} />
          )}

          {launched.value && (
            <div class="mob-time-pill mono" data-mob-time-pill>
              <span>{hhmm(activeT)} · DAY {curDay + 1}</span>
              <i class="mtp-dot" style={{ background: diurnal.badgeColor }} />
              <span>{isNonZhLang(L) ? diurnal.labelEn : diurnal.labelZh}</span>
            </div>
          )}

          {launched.value && !sheet.value && !isPresent && (
            <div class="mob-map-fabs">
              <button
                type="button"
                aria-label={tx(L, COPY.fitBtn)}
                onClick={viewRoute}
              >
                <IconFit size={17} />
              </button>
              <button
                type="button"
                aria-label={tx(L, COPY.locateBtn)}
                class={userLoc.value ? 'on' : ''}
                onClick={handleLocate}
              >
                <IconLocate size={17} />
              </button>
              <button
                type="button"
                class="mob-fab-accent"
                aria-label={tx(L, ['编辑或智能规划', 'Edit or Smart Plan'])}
                onClick={() => (editorOpen.value = true)}
              >
                <IconPlus size={18} />
              </button>
            </div>
          )}

          {mobileMoreOpen.value && (
            <div class="mob-more-popover" data-mob-more-menu>
              <div class="mmp-row">
                {([
                  ['chart', COPY.bmChart],
                  ['sat', COPY.bmSat],
                  ['topo', COPY.bmTopo],
                ] as const).map(([m, label]) => (
                  <button
                    key={m}
                    type="button"
                    class={basemap.value === m ? 'on' : ''}
                    onClick={() => {
                      handleBasemap(m);
                      mobileMoreOpen.value = false;
                    }}
                  >
                    {tx(L, label)}
                  </button>
                ))}
              </div>
              <div class="mmp-grid">
                <button type="button" onClick={() => { mobileMoreOpen.value = false; handleToggleFilm(); }}>
                  <IconFilm size={15} /> {tx(L, ['微电影', 'Film'])}
                </button>
                <button type="button" onClick={() => { mobileMoreOpen.value = false; handleNightfallTheater(); }}>
                  <IconLantern size={15} /> {tx(L, ['渔排点灯', '18:08 Rafts'])}
                </button>
                <button type="button" onClick={() => { mobileMoreOpen.value = false; handleToggleRuler(); }}>
                  <IconRuler size={15} /> {tx(L, ['测距', 'Ruler'])}
                </button>
                <button type="button" onClick={() => { mobileMoreOpen.value = false; handleToggleSound(); }}>
                  <IconVolume size={15} /> {tx(L, ['海浪声', 'Surf'])}
                </button>
                <button type="button" onClick={() => { mobileMoreOpen.value = false; smartTab.value = 'whatif'; sheet.value = 'smart'; }}>
                  <IconSparkles size={15} /> {tx(L, ['智能规划', 'Smart'])}
                </button>
                <button type="button" onClick={() => { mobileMoreOpen.value = false; sheet.value = 'journal'; }}>
                  <IconJournal size={15} /> {tx(L, ['旅行手账', 'Journal'])}
                </button>
              </div>
            </div>
          )}

          {!isPresent && (
            <MapToolsBar
              onFit={viewRoute}
              onLocate={handleLocate}
              onToggleRuler={handleToggleRuler}
              onToggleFilm={handleToggleFilm}
              onToggleSound={handleToggleSound}
            />
          )}

          {showOverlays && <ActiveRouteHud activeT={activeT} />}
          {isPresent && launched.value && <PresentationOverlay activeT={activeT} />}

          {userLoc.value && (userLoc.value.simulated || (userLoc.value.accuracy ?? 0) > 120) && !userLoc.value.calibrated && launched.value && !sheet.value && !isPresent && (
            <div class="loc-calib-pill" data-loc-calib>
              <span class="lcp-lbl">
                <IconLocate size={12} /> {tx(L, ['定位有偏差？一键校准我在陵水的位置：', 'Inaccurate IP fix? Pin your exact Lingshui spot:'])}
              </span>
              <div class="lcp-btns">
                {LINGSHUI_ANCHORS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => {
                      userLoc.value = {
                        lng: a.coord[0],
                        lat: a.coord[1],
                        accuracy: 15,
                        simulated: false,
                        calibrated: true,
                        labelZh: a.zh,
                        labelEn: a.en,
                      };
                      engineRef.current?.flyToCoord(a.coord, 14.0);
                      showToast(tx(L, [`已精准校准定位至「${a.zh}」`, `Location pinned to ${a.en}`]));
                    }}
                  >
                    {tx(L, [a.zh, a.en])}
                  </button>
                ))}
                <button type="button" class="lcp-x" onClick={() => (userLoc.value = { ...userLoc.value!, calibrated: true })} aria-label="dismiss">×</button>
              </div>
            </div>
          )}

          {restoredSharedRoute.value && launched.value && !sheet.value && !isPresent && (
            <div class="shared-restore-banner" data-shared-banner>
              <span>
                {tx(L, [
                  '已还原分享的专属行程（保留人数、日期与路线顺序）',
                  'Restored shared custom itinerary (party, dates & stop order preserved)',
                ])}
              </span>
              <button
                type="button"
                onClick={() => {
                  restoredSharedRoute.value = false;
                  editorOpen.value = true;
                }}
              >
                {tx(L, ['复制一份继续修改', 'Duplicate & Edit'])}
              </button>
              <button type="button" class="srb-x" onClick={() => (restoredSharedRoute.value = false)} aria-label="close">
                ×
              </button>
            </div>
          )}

          {diffBanner && (
            <div class="route-diff-floating" data-route-diff-banner>
              <div class="rd-head">
                <strong>{isNonZhLang(L) ? diffBanner.titleEn : diffBanner.titleZh}</strong>
                <span class="rd-delta mono">{formatBudgetDelta(diffBanner, L)}</span>
                <button type="button" class="rd-x" onClick={() => (routeDiffBannerOpen.value = false)} aria-label="close">
                  ×
                </button>
              </div>
              <div class="rd-mini-row mono">
                <span>
                  {tx(L, ['站数', 'Stops'])}: {diffBanner.beforeStopCount} → <b>{diffBanner.afterStopCount}</b>
                </span>
                <span>
                  {tx(L, ['人均', 'Budget'])}: {range(diffBanner.beforeBudget[0], diffBanner.beforeBudget[1])} →{' '}
                  <b>{range(diffBanner.afterBudget[0], diffBanner.afterBudget[1])}</b>
                </span>
              </div>
              <div class="rd-actions">
                <button
                  type="button"
                  class="btn-primary"
                  onClick={viewRoute}
                >
                  {tx(L, ['查看新路线', 'View Route'])}
                </button>
                {undoStack.value.length > 0 && (
                  <button type="button" class="btn-secondary" onClick={undoRouteAction}>
                    <IconUndo size={12} /> {tx(L, ['撤销修改', 'Undo'])}
                  </button>
                )}
              </div>
            </div>
          )}

          {launched.value && !sheet.value && !isPresent && (
            <FerryDock activeT={activeT} onNightfall={handleNightfallTheater} />
          )}

          {playing && arrStop && arrPhoto && (
            <div key={arr?.seq} class="cruise-polaroid" data-cruise-polaroid>
              <PhotoPreview priority photo={arrPhoto} alt={isNonZhLang(L) ? arrPhoto.ce : arrPhoto.cz} />
              <div class="cp-cap">
                <small class="mono">{arrStop.no || '★'} · {hhmm(arrStop.visitStart ?? arrStop.arrive)}</small>
                <strong>{isNonZhLang(L) ? arrStop.card_title_en : arrStop.card_title_zh}</strong>
              </div>
            </div>
          )}

          {nightfallVerse.value && (() => {
            const litCount = RAFT_LANTERN_MATRIX.filter((pt) => diurnal.raftLights > pt.order * 0.78 + 0.02).length;
            return (
              <div class="harbour-verse" data-harbour-verse>
                <button type="button" class="hv-close" aria-label={tx(L, COPY.close)} onClick={() => (nightfallVerse.value = false)}>
                  ×
                </button>
                <small class="mono">
                  {tx(L, [
                    `新村港 · ${hhmm(activeT)} 渔排点灯 · ${litCount}/${RAFT_LANTERN_MATRIX.length} 盏星火`,
                    `XINCUN HARBOUR · ${hhmm(activeT)} · ${litCount}/${RAFT_LANTERN_MATRIX.length} LANTERNS`,
                  ])}
                </small>
                {lanternInfo && lanternInfo.poetryOn ? (
                  <div class="hv-poetry">
                    <div class="hv-words">
                      {lanternInfo.words.map((w, idx) => (
                        <span key={`${w}-${idx}`} class={idx === lanternInfo.wordIdx ? 'on' : idx < lanternInfo.wordIdx ? 'done' : ''}>
                          {w}
                        </span>
                      ))}
                    </div>
                    <p class="hv-sent">{lanternInfo.sentence}</p>
                  </div>
                ) : (
                  <>
                    <p>
                      {tx(L, [
                        '“明早从缆车上，还能认出这片屋顶吗？”',
                        '“Will we still recognize these floating roofs from the cable car tomorrow?”',
                      ])}
                    </p>
                    <i>— Amara</i>
                  </>
                )}
                <div class="hv-actions">
                  <button type="button" onClick={() => engineRef.current?.nextLanternPhrase()}>
                    {tx(L, ['换一句渔火诗', 'Next phrase'])}
                  </button>
                  <button
                    type="button"
                    class={lanternInfo?.poetryOn ? 'on' : ''}
                    onClick={() => engineRef.current?.setLanternPoetry(!(lanternInfo?.poetryOn ?? true))}
                  >
                    {lanternInfo?.poetryOn ? tx(L, ['还原自然渔排', 'Reset rafts']) : tx(L, ['开启渔火成诗', 'Lantern words'])}
                  </button>
                </div>
              </div>
            );
          })()}

          {stampFlash.value && (
            <div key={stampFlash.value.seq} class="stamp-fx" aria-hidden="true">
              <div class="st-ring">
                <small class="mono">{stampFlash.value.code}</small>
                <b>{stampFlash.value.zh}</b>
                <span class="mono">★ OFFSHORE 48 ★</span>
              </div>
            </div>
          )}

          {showOverlays && !storyForkDismissed.value && <StoryForkCard curDay={curDay} />}

          {showOverlays && (
            <div class="map-bottom-dock">
              {stamps.length > 0 && (
                <div class="stamp-bar" data-stamp-bar>
                  <span class="mono">
                    <IconAnchor size={12} /> {tx(L, ['集章', 'Stamps'])} <b>{stamps.length}/12</b>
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
                  <button type="button" class="sb-go" onClick={() => (sheet.value = 'journal')}>
                    {tx(L, ['旅行手账', 'Journal'])}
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
                      <span>{isNonZhLang(L) ? c.en : c.zh}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {filmMode.value && playing && (
            <div class="film-caption" data-film-caption>
              <div class="fc-meta mono">
                <span><IconFilm size={12} /> {tx(L, ['48H 微电影巡航', '48H FILM CRUISE'])}</span>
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
                  ? `${isNonZhLang(L) ? filmCur.x.mode_en : filmCur.x.mode_zh} → ${isNonZhLang(L) ? curStop.card_title_en : curStop.card_title_zh}`
                  : isNonZhLang(L)
                    ? curStop.name_en
                    : curStop.name_zh}
              </div>
              <div class="fc-sub">
                {filmChapter
                  ? isNonZhLang(L)
                    ? filmChapter.subtitleEn
                    : filmChapter.subtitleZh
                  : isNonZhLang(L)
                    ? curStop.one_liner_en
                    : curStop.one_liner_zh}
              </div>
            </div>
          )}

          {launched.value && !sheet.value && (
            <div class="map-zoom-pill" role="group" aria-label={tx(L, ['缩放地图', 'Zoom map'])} data-zoom-pill>
              <button type="button" aria-label={tx(L, ['平滑放大', 'Zoom in smoothly'])} onClick={() => engineRef.current?.smoothZoom(0.95)}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                </svg>
              </button>
              <i class="mzp-sep" aria-hidden="true" />
              <button type="button" aria-label={tx(L, ['平滑缩小', 'Zoom out smoothly'])} onClick={() => engineRef.current?.smoothZoom(-0.95)}>
                <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
                  <path d="M3 8h10" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
                </svg>
              </button>
            </div>
          )}

          {launched.value && !sheet.value && !isPresent && (
            <div class={`map-legend ${legendOpen ? 'open' : ''}`} data-map-legend>
              <button type="button" class="ml-toggle" onClick={() => setLegendOpen(!legendOpen)}>
                <span class="ml-swatches" aria-hidden="true">
                  <i class="sw-done" />
                  <i class="sw-todo" />
                  <i class="sw-wet" />
                </span>
                {txBi(L, ['图例', 'Legend'])} {legendOpen ? '▾' : '▴'}
              </button>
              {legendOpen && (
                <div class="ml-panel">
                  <div class="ml-row"><span class="ml-line done" /> {txBi(L, ['已走行程（公路实线）', 'Passed road (solid)'])}</div>
                  <div class="ml-row"><span class="ml-line todo" /> {txBi(L, ['待走行程（陆路虚线）', 'Upcoming (dashed)'])}</div>
                  <div class="ml-row"><span class="ml-line wet" /> {txBi(L, ['渡轮 / 跨海索道', 'Ferry / Cableway'])}</div>
                  <div class="ml-row"><span class="ml-line rail" /> {txBi(L, ['海南东环高铁', 'Hainan East HSR'])}</div>
                  <div class="ml-row"><span class="ml-dot stop" /> {txBi(L, ['行程站点搪瓷徽章', 'Stop badge'])}</div>
                </div>
              )}
            </div>
          )}

          <div class="attrib mono">
            {basemap.value === 'sat'
              ? onlineHdTiles.value && !forcedOffline.value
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

        </section>

        {!isPresent && (
          <Drawer
            onFocusStop={(coord) => {
              cruiseRef.current?.stop();
              if (mobileSheetState.value === 'full') mobileSheetState.value = 'half';
              engineRef.current?.triggerClickRipple(coord);
              engineRef.current?.flyToCoord(coord, 14.0);
            }}
            onToggleCruise={() => cruiseRef.current?.toggle()}
            onNextCruise={() => cruiseRef.current?.jumpNext()}
          />
        )}
      </main>

      <Timeline
        onToggleCruise={() => cruiseRef.current?.toggle()}
        onNextCruise={() => cruiseRef.current?.jumpNext()}
      />

      {!isPresent && (
        <nav class="mob-tabbar" aria-label="Mobile navigation" data-mob-tabbar>
          <button
            type="button"
            class={mobileNav.value === 'map' ? 'on' : ''}
            onClick={() => {
              mobileNav.value = 'map';
              mobileSheetState.value = 'peek';
            }}
          >
            <IconMap size={17} />
            <span>{txShort(L, ['地图', 'Map'])}</span>
          </button>
          <button
            type="button"
            class={mobileNav.value === 'trip' ? 'on' : ''}
            onClick={() => {
              mobileNav.value = 'trip';
              if (tab.value === 'explore') tab.value = 'log';
              mobileSheetState.value = 'half';
            }}
          >
            <IconList size={17} />
            <span>{txShort(L, ['行程', 'Trip'])}</span>
          </button>
          <button
            type="button"
            class={mobileNav.value === 'explore' ? 'on' : ''}
            onClick={() => {
              mobileNav.value = 'explore';
              tab.value = 'explore';
              mobileSheetState.value = 'half';
            }}
          >
            <IconSearch size={17} />
            <span>{txShort(L, ['探索', 'Explore'])}</span>
          </button>
          <button
            type="button"
            class={mobileNav.value === 'me' ? 'on' : ''}
            onClick={() => {
              mobileNav.value = 'me';
              mobileSheetState.value = 'half';
            }}
          >
            <IconUsers size={17} />
            <span>{txShort(L, ['我的', 'Me'])}</span>
          </button>
        </nav>
      )}

      {!isPresent && <RouteEditor onViewNewRoute={viewRoute} />}
      {!editorOpen.value && <ScheduleConflictModal />}
      <Sheets
        onJumpStop={(id) => {
          const s = PLANNER.getStop(id);
          if (s) engineRef.current?.flyToCoord([s.coord.wgs84.lng, s.coord.wgs84.lat], 13.8);
        }}
        onFitRoute={viewRoute}
        onReplayTrip={() => {
          setTimeClamped(cal.start, false);
          cruiseRef.current?.start();
        }}
      />
      <PhotoLightbox />
    </div>
  );
}
