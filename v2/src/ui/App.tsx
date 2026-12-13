import { useEffect, useRef } from 'preact/hooks';
import { effect } from '@preact/signals';
import { COPY, tx } from '../i18n/dict';
import { OffshoreMapEngine } from '../map/engine';
import { CruiseController } from '../application/cruise';
import { requestUserLocation } from '../platform/geolocation';
import { registerOfflineServiceWorker } from '../platform/offline';
import {
  PLANNER,
  UNPACKED_GEO,
  activeChain,
  basemap,
  cruiseFollow,
  cruiseOn,
  currentTime,
  editorOpen,
  goToStop,
  hydrateFromUrl,
  lang,
  lightboxState,
  offlineReady,
  sheet,
  showToast,
  stepStop,
  syncUrlHash,
  toastMsg,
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

    const engine = new OffshoreMapEngine(mapEl, UNPACKED_GEO, basemap.value, lang.value, {
      onStopClick: (id) => {
        cruiseRef.current?.stop();
        goToStop(id);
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
    const disposeLoc = effect(() => {
      engine.setUserLocation(userLoc.value);
    });
    const disposeCruise = effect(() => {
      if (!cruiseOn.value) engine.setCruisePose([0, 0], 11, false, false);
    });

    if (boot.targetStopId) {
      const s = PLANNER.getStop(boot.targetStopId);
      if (s) engine.flyToCoord([s.coord.wgs84.lng, s.coord.wgs84.lat], 13.4);
    }

    const ro = new ResizeObserver(() => engine.resize());
    ro.observe(mapEl);

    const onKey = (e: KeyboardEvent) => {
      if (editorOpen.value || lightboxState.value) return;
      if (e.key === 'Escape' && sheet.value) {
        sheet.value = null;
        return;
      }
      const target = e.target as HTMLElement | null;
      if (sheet.value || target?.closest('input,textarea,select,button,[role=dialog]')) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepStop(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepStop(-1);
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
      disposeLoc();
      disposeCruise();
      ro.disconnect();
      window.removeEventListener('keydown', onKey);
      cruise.stop();
      engine.destroy();
    };
  }, []);

  const handleBasemap = (mode: BasemapMode) => {
    basemap.value = mode;
    engineRef.current?.setBasemap(mode);
    syncUrlHash();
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

  const L = lang.value;

  return (
    <div id="app" data-lang={L}>
      <TopBar onBasemap={handleBasemap} />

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
            <button type="button" class={cruiseOn.value ? 'on' : ''} onClick={() => cruiseRef.current?.toggle()}>
              {cruiseOn.value ? `❚❚ ${tx(L, COPY.cruisePause)}` : `▶ ${tx(L, COPY.cruiseStart)}`}
            </button>
          </div>

          <div class="attrib mono">
            {basemap.value === 'sat'
              ? 'Local Web Mercator Imagery © Bing Aerial · Vector © OpenStreetMap (ODbL)'
              : basemap.value === 'topo'
                ? 'Local Web Mercator Topo © Esri · Vector © OpenStreetMap (ODbL)'
                : 'Editorial Vector Chart © OpenStreetMap contributors (ODbL)'}
          </div>

          {toastMsg.value && (
            <div class="toast" role="status" aria-live="polite">
              {toastMsg.value}
            </div>
          )}

          <LaunchCard onSail={() => cruiseRef.current?.start()} />
        </section>

        <Drawer onFocusStop={(coord) => engineRef.current?.flyToCoord(coord, 13.6)} />
      </main>

      <Timeline
        onToggleCruise={() => cruiseRef.current?.toggle()}
        onNextCruise={() => cruiseRef.current?.jumpNext()}
      />

      <RouteEditor />
      <Sheets
        onJumpStop={(id) => {
          const s = PLANNER.getStop(id);
          if (s) engineRef.current?.flyToCoord([s.coord.wgs84.lng, s.coord.wgs84.lat], 13.6);
        }}
      />
      <PhotoLightbox />
    </div>
  );
}
