import maplibregl, { type GeoJSONSource, type Map as MlMap, type Marker } from 'maplibre-gl';
import type { FeatureCollection, LineString, Point } from 'geojson';
import basemapsRaw from '../generated/basemaps.json';
import type { BasemapMode, ChainItem, Lang, Leg, UnpackedGeo } from '../core/types';
import type { DiurnalState } from '../core/diurnal';
import {
  RAFT_LANTERN_MATRIX,
  WORD_STROKE_COUNT,
  getLanternSentences,
  getOrganicWordTargets,
} from '../core/lanternWords';
import {
  buildDiurnalGeoJson,
  buildFadingLegsGeoJson,
  buildPlaceLabelsGeoJson,
  buildRoadLabelsGeoJson,
  buildRoommateNotesGeoJson,
  buildRouteGeoJson,
  buildStaticGeoJson,
} from './sources';
import {
  CHART_ONLY_IDS,
  SAT_LAYER_IDS,
  TOPO_LAYER_IDS,
  VECTOR_OVERLAY_IDS,
  addBasemapImages,
  buildUnifiedStyle,
  type BasemapBundle,
} from './layers';
import type { UserLocation } from '../platform/geolocation';

const BASEMAPS = basemapsRaw as unknown as BasemapBundle;

function vehicleSvgMarkup(mode: Leg['mode'] | 'stop'): string {
  if (mode === 'ferry') {
    return `<div class="cv-wake" aria-hidden="true"></div>
      <svg class="cv-svg" viewBox="0 0 36 36" width="32" height="32">
        <path d="M18 4 C22 10 24 17 23 26 L18 30 L13 26 C12 17 14 10 18 4 Z" fill="#fffaf0" stroke="#073958" stroke-width="2"/>
        <rect x="15" y="13" width="6" height="9" rx="2" fill="#006e6a"/>
        <circle cx="18" cy="10" r="1.7" fill="#d94d2b"/>
      </svg>`;
  }
  if (mode === 'cable') {
    return `<div class="cv-cable-sway">
      <svg class="cv-svg" viewBox="0 0 36 36" width="30" height="30">
        <line x1="6" y1="6" x2="30" y2="6" stroke="#073958" stroke-width="2" stroke-dasharray="3 2"/>
        <line x1="18" y1="6" x2="18" y2="13" stroke="#073958" stroke-width="2"/>
        <rect x="9" y="13" width="18" height="14" rx="4" fill="#d94d2b" stroke="#fffaf0" stroke-width="2"/>
        <rect x="12" y="16" width="5" height="6" rx="1" fill="#ffcf62"/>
        <rect x="19" y="16" width="5" height="6" rx="1" fill="#ffcf62"/>
      </svg>
    </div>`;
  }
  if (mode === 'walk') {
    return `<div class="cv-steps" aria-hidden="true"><i></i><i></i><i></i></div>
      <svg class="cv-svg" viewBox="0 0 32 32" width="24" height="24">
        <circle cx="16" cy="16" r="10" fill="#006e6a" stroke="#fffaf0" stroke-width="2.4"/>
        <circle cx="16" cy="12" r="2.2" fill="#ffcf62"/>
        <path d="M13 21 l3-6 3 6" stroke="#fffaf0" stroke-width="2" fill="none" stroke-linecap="round"/>
      </svg>`;
  }
  if (mode === 'stop') {
    return `<div class="cv-pin-ring"></div><div class="cv-pin-core"></div>`;
  }
  // taxi / car / bus / ebike
  const body = mode === 'bus' ? '#006e6a' : mode === 'ebike' ? '#d98a2b' : '#d94d2b';
  return `<svg class="cv-svg" viewBox="0 0 36 36" width="30" height="30">
    <rect x="11" y="6" width="14" height="24" rx="5.5" fill="${body}" stroke="#fffaf0" stroke-width="2.2"/>
    <rect x="13.5" y="10" width="9" height="5.5" rx="1.8" fill="#073958"/>
    <rect x="14" y="21" width="8" height="4" rx="1.4" fill="#073958" opacity="0.72"/>
    <circle cx="14" cy="7.5" r="1.1" fill="#ffcf62"/>
    <circle cx="22" cy="7.5" r="1.1" fill="#ffcf62"/>
  </svg>`;
}

export interface MapHoverInfo {
  kind: 'stop' | 'poi' | 'leg';
  id: string;
  point: [number, number];
  coord: [number, number];
}

export interface LanternPhraseInfo {
  word: string;
  sentence: string;
  words: readonly string[];
  wordIdx: number;
  poetryOn: boolean;
}

export interface MapEngineCallbacks {
  onStopClick: (stopId: string) => void;
  onPoiClick?: (poiId: string) => void;
  onMapClick?: (coord: [number, number]) => void;
  onHover?: (info: MapHoverInfo | null) => void;
  onLanternPhrase?: (info: LanternPhraseInfo) => void;
  onUserInteract: () => void;
}

export class OffshoreMapEngine {
  private map: MlMap | null = null;
  private ready = false;
  private vesselMarker: Marker | null = null;
  private vesselMode: Leg['mode'] | 'stop' | null = null;
  private lastVesselCoord: [number, number] | null = null;
  private lastVesselDeg: number | null = null;
  private cruiseCamSettled = false;
  private readonly reduceCameraMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  private lastCruiseTarget: [number, number, number] | null = null;
  private userLocMarker: Marker | null = null;
  private readonly geo: UnpackedGeo;
  private pendingChain: { chain: readonly ChainItem[]; t: number; lang: Lang } | null = null;
  private pendingDiurnal: { state: DiurnalState; angleDeg: number } | null = null;
  private fadeRaf = 0;
  private beamRaf = 0;
  private beamLastTs = 0;
  private beamAngle = 215;
  private shimmerPhase = 0;
  private rippleRaf = 0;
  private resizeObs: ResizeObserver | null = null;
  private mobileBottomPad = 0;
  private overview = false;
  private pendingFocus?: { center: [number, number]; zoom: number };
  private currentLang: Lang = 'bi';
  private onLanternPhrase?: (info: LanternPhraseInfo) => void;
  private lanternPoetryOn = true;
  private lanternSentenceIdx = 0;
  private lanternWordIdx = 0;
  private lanternPhraseStart = 0;
  private lanternFromCoords: [number, number][] = RAFT_LANTERN_MATRIX.map((p) => p.home);
  private lanternToCoords: [number, number][] = RAFT_LANTERN_MATRIX.map((p) => p.home);
  private lanternCurrCoords: [number, number][] = RAFT_LANTERN_MATRIX.map((p) => p.home);
  private lanternLevels: Float32Array = new Float32Array(RAFT_LANTERN_MATRIX.length);
  private targetZoom: number | null = null;
  private targetZoomTimer: number | null = null;
  private ambientPaused = false;
  private pendingPois: FeatureCollection<Point> | null = null;
  private pendingRuler: { lines: FeatureCollection<LineString>; points: FeatureCollection<Point> } | null = null;
  private currentMode: BasemapMode = 'chart';
  private displayedMode: BasemapMode = 'chart';
  private readonly loadedOverviews = new Set<BasemapMode>();
  private onlineHd: boolean;
  private readonly allowOnlineHd: boolean;
  private poisVisible = true;
  private notesVisible = true;
  readonly webglFailed: boolean = false;
  readonly errors: string[] = [];

  constructor(
    container: HTMLElement,
    geo: UnpackedGeo,
    initialMode: BasemapMode,
    initialLang: Lang,
    callbacks: MapEngineCallbacks,
    opts?: { allowOnlineHd?: boolean }
  ) {
    this.geo = geo;
    this.currentMode = initialMode;
    this.currentLang = initialLang;
    this.onLanternPhrase = callbacks.onLanternPhrase;
    this.lanternSentenceIdx = Math.floor(Math.random() * getLanternSentences(initialLang).length);
    this.allowOnlineHd = opts?.allowOnlineHd !== false;
    this.onlineHd = this.allowOnlineHd && (typeof navigator === 'undefined' || navigator.onLine !== false);

    const isPortrait = container.clientHeight > container.clientWidth && container.clientWidth <= 820;

    // The vector chart remains usable while the requested imagery downloads.
    const staticGeo = buildStaticGeoJson(geo, initialLang);
    const style = buildUnifiedStyle(staticGeo, 'chart', {
      allowOnlineHd: this.allowOnlineHd,
      onlineHdEnabled: this.onlineHd,
    });

    try {
      const map = new maplibregl.Map({
        container,
        style,
        center: [110.02, 18.47],
        zoom: isPortrait ? 10.9 : 10.7,
        minZoom: 7,
        maxZoom: 17.5,
        // Constrain the focus, not the entire canvas hidden behind the drawer.
        // maxBounds would silently zoom back in on wide or shallow screens.
        transformConstrain: (center, zoom) => ({
          center: new maplibregl.LngLat(
            Math.max(109.66, Math.min(110.38, center.lng)),
            Math.max(18.26, Math.min(18.75, center.lat))
          ),
          zoom: Math.max(7, Math.min(17.5, zoom)),
        }),
        pitchWithRotate: false,
        dragRotate: false,
        attributionControl: false,
      });

      map.on('error', (ev) => {
        const srcId = (ev as { sourceId?: string })?.sourceId || '';
        // Ignore expected network errors from optional online HD tiles when PWA is offline
        if (srcId.startsWith('src-online-')) return;
        const msg = String((ev as { error?: { message?: string } })?.error?.message || (ev as { error?: unknown })?.error || 'MapLibre error');
        this.errors.push(msg);
      });

      map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');
      map.scrollZoom.setWheelZoomRate(1 / 280);

      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObs = new ResizeObserver(() => {
          if (!this.map) return;
          this.map.resize();
          if (this.overview) this.fitItinerary(this.pendingChain?.chain ?? [], false);
        });
        this.resizeObs.observe(container);
      }

      map.on('sourcedata', event => {
        if (event.sourceDataType !== 'metadata') return;
        const mode = event.sourceId === 'src-sat' ? 'sat' : event.sourceId === 'src-topo' ? 'topo' : null;
        if (!mode || this.loadedOverviews.has(mode)) return;
        this.loadedOverviews.add(mode);
        // A slow completion must never undo a newer basemap selection.
        if (this.currentMode === mode) this.setBasemap(mode);
      });

      map.on('load', () => {
        this.ready = true;
        (this.map?.getSource('roommate-notes') as GeoJSONSource | undefined)?.setData(buildRoommateNotesGeoJson(initialLang));
        this.setPoisVisible(this.poisVisible);
        this.setNotesVisible(this.notesVisible);
        if (this.pendingPois) this.updatePois(this.pendingPois);
        if (this.pendingRuler) this.updateRuler(this.pendingRuler);
        if (this.pendingChain) {
          this.updateRoute(this.pendingChain.chain, this.pendingChain.t, this.pendingChain.lang);
        }
        if (this.pendingDiurnal) {
          this.setDiurnal(this.pendingDiurnal.state, this.pendingDiurnal.angleDeg);
        }
        if (this.pendingFocus) this.easeCamera(this.pendingFocus);
        else this.fitItinerary(this.pendingChain?.chain ?? [], false);
        this.setBasemap(this.currentMode);
      });

      map.on('click', 'stops-circle', (e) => {
        const feat = e.features?.[0];
        const id = feat?.properties?.id;
        if (feat && typeof id === 'string') {
          if (feat.geometry.type === 'Point') {
            this.triggerClickRipple(feat.geometry.coordinates as [number, number]);
          }
          callbacks.onStopClick(id);
        }
      });
      map.on('click', 'pois-circle', (e) => {
        // A nearby optional POI must not undo a click on the foreground stop.
        if (map.queryRenderedFeatures(e.point, { layers: ['stops-circle'] }).length) return;
        const feat = e.features?.[0];
        const id = feat?.properties?.id;
        if (feat && typeof id === 'string') {
          if (feat.geometry.type === 'Point') {
            this.triggerClickRipple(feat.geometry.coordinates as [number, number]);
          }
          callbacks.onPoiClick?.(id);
        }
      });
      map.on('click', (e) => {
        callbacks.onMapClick?.([e.lngLat.lng, e.lngLat.lat]);
      });

      // Rich interactive hover feedback for stops, POIs, and route legs
      const LEG_HOVER_LAYERS = [
        'legs-active-road',
        'legs-active-road-future',
        'legs-active-wet',
        'legs-active-wet-passed',
        'legs-road',
        'legs-road-future',
        'legs-wet',
        'legs-wet-passed',
      ];
      let lastHoverKey = '';
      map.on('mousemove', (e) => {
        const existingLayers = ['stops-circle', 'pois-circle', ...LEG_HOVER_LAYERS].filter((lid) => Boolean(map.getLayer(lid)));
        if (!existingLayers.length) return;
        const hits = map.queryRenderedFeatures(e.point, { layers: existingLayers });
        const top = hits[0];
        if (!top) {
          if (lastHoverKey) {
            lastHoverKey = '';
            map.getCanvas().style.cursor = '';
            this.setHoverCoord(null);
            callbacks.onHover?.(null);
          }
          return;
        }
        const lid = top.layer.id;
        map.getCanvas().style.cursor = 'pointer';
        if (lid === 'stops-circle' || lid === 'pois-circle') {
          const id = String(top.properties?.id || '');
          const kind = lid === 'stops-circle' ? 'stop' : 'poi';
          const coord =
            top.geometry.type === 'Point'
              ? (top.geometry.coordinates as [number, number])
              : ([e.lngLat.lng, e.lngLat.lat] as [number, number]);
          const key = `${kind}:${id}`;
          if (key !== lastHoverKey) {
            lastHoverKey = key;
            this.setHoverCoord(coord);
          }
          callbacks.onHover?.({ kind, id, point: [e.point.x, e.point.y], coord });
        } else {
          const rawId = String(top.properties?.id || '').split(':')[0];
          const key = `leg:${rawId}`;
          if (key !== lastHoverKey) {
            lastHoverKey = key;
            this.setHoverCoord(null);
          }
          callbacks.onHover?.({ kind: 'leg', id: rawId, point: [e.point.x, e.point.y], coord: [e.lngLat.lng, e.lngLat.lat] });
        }
      });
      map.getCanvas().addEventListener('mouseleave', () => {
        if (lastHoverKey) {
          lastHoverKey = '';
          map.getCanvas().style.cursor = '';
          this.setHoverCoord(null);
          callbacks.onHover?.(null);
        }
      });

      map.on('movestart', event => {
        if (event.originalEvent) this.overview = false;
      });
      map.on('dragstart', () => {
        callbacks.onHover?.(null);
        callbacks.onUserInteract();
      });
      map.on('wheel', () => {
        callbacks.onHover?.(null);
        callbacks.onUserInteract();
      });

      this.map = map;
    } catch {
      this.webglFailed = true;
      container.innerHTML = `<div class="webgl-fallback"><h3>WebGL 地图不可用 / WebGL Unavailable</h3><p>当前环境不支持 WebGL 硬件渲染，您仍可在右侧查看完整行程、编辑景点、预算清单与司机递卡。</p></div>`;
    }
  }

  setOnlineHd(enabled: boolean): void {
    this.onlineHd = this.allowOnlineHd && enabled;
    this.setBasemap(this.currentMode);
  }

  setBasemap(mode: BasemapMode): void {
    this.currentMode = mode;
    if (!this.map || !this.ready) return;
    const overviewReady = this.loadedOverviews.has(mode);
    addBasemapImages(this.map, BASEMAPS, mode, overviewReady);
    if (mode !== 'chart' && !overviewReady) return;
    this.displayedMode = mode;
    const isSat = mode === 'sat';
    const isTopo = mode === 'topo';
    const isChart = mode === 'chart';
    const showVec = isChart || isTopo;
    const useOnline = this.onlineHd && (typeof navigator === 'undefined' || navigator.onLine !== false);
    const setVis = (id: string, on: boolean) => {
      if (this.map?.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    };
    for (const id of SAT_LAYER_IDS) setVis(id, isSat);
    for (const id of TOPO_LAYER_IDS) setVis(id, isTopo);
    setVis('bm-online-sat', isSat && useOnline);
    setVis('bm-online-topo', isTopo && useOnline);
    for (const id of CHART_ONLY_IDS) setVis(id, isChart);
    for (const id of VECTOR_OVERLAY_IDS) setVis(id, showVec);
    setVis('sat-roads', isSat);

    if (this.map.getLayer('chart-landcover')) {
      this.map.setPaintProperty('chart-landcover', 'fill-opacity', isTopo ? 0.36 : 0.56);
    }
    if (this.map.getLayer('chart-water')) {
      this.map.setPaintProperty('chart-water', 'fill-color', isTopo ? '#a5d4e6' : '#b6dce9');
      this.map.setPaintProperty('chart-water', 'fill-opacity', isTopo ? 0.84 : 1);
    }
    if (this.map.getLayer('chart-coast')) {
      this.map.setPaintProperty('chart-coast', 'line-color', isTopo ? '#4c7f96' : '#6f9cb0');
      this.map.setPaintProperty('chart-coast', 'line-width', isTopo ? 1.3 : 1.0);
    }

    this.map.setPaintProperty('bg-sea', 'background-color', isSat ? '#082631' : '#cfe3ee');
    if (this.map.getLayer('shared-rail-bed')) {
      this.map.setPaintProperty('shared-rail-bed', 'line-color', isSat ? 'rgba(18, 32, 42, 0.82)' : '#52606b');
    }
    this.map.setPaintProperty('shared-rail', 'line-color', isSat ? 'rgba(240,246,250,0.86)' : '#ffffff');
    this.map.setPaintProperty('shared-piers', 'line-color', isSat ? 'rgba(248,238,214,0.86)' : '#7f6e5b');
    this.map.setPaintProperty('road-labels', 'text-color', isSat ? '#f7e7b8' : '#2f404c');
    this.map.setPaintProperty('road-labels', 'text-halo-color', isSat ? 'rgba(9,20,28,0.88)' : 'rgba(255,255,255,0.92)');
    this.map.setPaintProperty('place-labels', 'text-color', isSat
      ? ['match', ['get', 'kind'], 'sea', '#9bd2e3', 'water', '#b6e6f5', '#f7f2e8']
      : ['match', ['get', 'kind'], 'sea', '#2e6980', 'water', '#25667d', 'peak', '#5a6354', '#33424c']);
    this.map.setPaintProperty('place-labels', 'text-halo-color', isSat ? 'rgba(8,22,32,0.86)' : 'rgba(248,245,238,0.92)');
    this.map.setPaintProperty('legs-other-casing', 'line-color', isSat ? 'rgba(8,22,32,0.55)' : 'rgba(255,255,255,0.65)');
    this.map.setPaintProperty('legs-other', 'line-color', ['case', ['==', ['get', 'wet'], 1], isSat ? '#5ff0f0' : '#006e6a', '#d94d2b']);
    if (this.map.getLayer('legs-other-future')) {
      this.map.setPaintProperty('legs-other-future', 'line-color', ['case', ['==', ['get', 'wet'], 1], isSat ? '#5ff0f0' : '#006e6a', isSat ? '#ffe999' : '#1b4965']);
    }
    this.map.setPaintProperty('legs-casing', 'line-color', isSat ? 'rgba(8,22,32,0.78)' : 'rgba(255,250,240,0.88)');
    this.map.setPaintProperty('legs-road', 'line-color', '#d94d2b');
    if (this.map.getLayer('legs-road-future')) {
      this.map.setPaintProperty('legs-road-future', 'line-color', isSat ? '#ffcf62' : '#073958');
    }
    if (this.map.getLayer('legs-wet-passed')) {
      this.map.setPaintProperty('legs-wet-passed', 'line-color', isSat ? '#5ff0f0' : '#006e6a');
    }
    this.map.setPaintProperty('legs-wet', 'line-color', isSat ? '#5ff0f0' : '#006e6a');
    this.map.setPaintProperty('legs-active-glow', 'line-opacity', isSat ? 0.34 : 0.24);
    if (this.map.getLayer('legs-active-wet-passed')) {
      this.map.setPaintProperty('legs-active-wet-passed', 'line-color', isSat ? '#38f8f8' : '#006e6a');
    }
    this.map.setPaintProperty('legs-active-wet', 'line-color', isSat ? '#38f8f8' : '#008c87');
    if (this.pendingDiurnal) {
      this.setDiurnal(this.pendingDiurnal.state, this.pendingDiurnal.angleDeg);
    }
    this.map.setPaintProperty('stops-label', 'text-color', isSat ? '#fff9ee' : '#182b36');
    this.map.setPaintProperty('stops-label', 'text-halo-color', isSat ? 'rgba(9,22,32,0.92)' : 'rgba(255,253,248,0.94)');
    this.map.setPaintProperty('pois-label', 'text-color', isSat ? '#f2ede0' : '#2a3d49');
    this.map.setPaintProperty('pois-label', 'text-halo-color', isSat ? 'rgba(9,22,32,0.88)' : 'rgba(255,253,248,0.92)');
    this.map.setPaintProperty('roommate-notes-label', 'text-color', isSat ? '#ffe9a8' : '#7c3214');
    this.map.setPaintProperty('roommate-notes-label', 'text-halo-color', isSat ? 'rgba(12,24,34,0.92)' : 'rgba(255,248,225,0.96)');
  }

  setLanguage(lang: Lang): void {
    this.currentLang = lang;
    if (!this.map || !this.ready) return;
    const src = this.map.getSource('geo-place-labels') as GeoJSONSource | undefined;
    if (src) src.setData(buildPlaceLabelsGeoJson(this.geo, lang));
    const rsrc = this.map.getSource('geo-road-labels') as GeoJSONSource | undefined;
    if (rsrc) rsrc.setData(buildRoadLabelsGeoJson(this.geo, lang));
    const nsrc = this.map.getSource('roommate-notes') as GeoJSONSource | undefined;
    if (nsrc) nsrc.setData(buildRoommateNotesGeoJson(lang));
    if (this.lanternPoetryOn && this.pendingDiurnal && this.pendingDiurnal.state.raftLights > 0.35) {
      this.lanternSentenceIdx = 0;
      this.lanternWordIdx = 0;
      this.triggerLanternTarget(performance.now());
    }
  }

  private triggerLanternTarget(now: number): void {
    this.lanternFromCoords = this.lanternCurrCoords.map((c) => [c[0], c[1]]);
    this.lanternPhraseStart = now;
    const sentences = getLanternSentences(this.currentLang);
    const sent = sentences[this.lanternSentenceIdx % sentences.length];
    const word = sent.words[this.lanternWordIdx % sent.words.length];
    if (this.lanternPoetryOn) {
      this.lanternToCoords = getOrganicWordTargets(word);
    } else {
      this.lanternToCoords = RAFT_LANTERN_MATRIX.map((p) => p.home);
    }
    this.onLanternPhrase?.({
      word,
      sentence: sent.full,
      words: sent.words,
      wordIdx: this.lanternWordIdx % sent.words.length,
      poetryOn: this.lanternPoetryOn,
    });
  }

  /** Pause heavy background WebGL animations while opaque launch cover is still active. */
  setAmbientPaused(paused: boolean): void {
    this.ambientPaused = paused;
  }

  /** Silky cubic-eased zoom (+/-) with rapid-click accumulation (essential: true bypasses OS reduced-motion snap). */
  smoothZoom(delta: number): void {
    if (!this.map || !this.ready) return;
    const base = this.targetZoom ?? this.map.getZoom();
    const minZ = this.map.getMinZoom();
    const maxZ = this.map.getMaxZoom();
    const next = Math.max(minZ, Math.min(maxZ, base + delta));
    this.targetZoom = next;
    if (this.targetZoomTimer != null) window.clearTimeout(this.targetZoomTimer);
    this.targetZoomTimer = window.setTimeout(() => {
      this.targetZoom = null;
      this.targetZoomTimer = null;
    }, 480);
    this.map.easeTo({
      zoom: next,
      duration: 420,
      essential: true,
      easing: (t) => 1 - Math.pow(1 - t, 3),
    });
  }

  setLanternPoetry(on: boolean): void {
    this.lanternPoetryOn = on;
    this.triggerLanternTarget(performance.now());
  }

  nextLanternPhrase(): void {
    this.lanternPoetryOn = true;
    const sentences = getLanternSentences(this.currentLang);
    const sent = sentences[this.lanternSentenceIdx % sentences.length];
    if (this.lanternWordIdx + 1 < sent.words.length) {
      this.lanternWordIdx += 1;
    } else {
      const nextSent = (this.lanternSentenceIdx + 1 + Math.floor(Math.random() * Math.max(1, sentences.length - 1))) % sentences.length;
      this.lanternSentenceIdx = nextSent;
      this.lanternWordIdx = 0;
    }
    this.triggerLanternTarget(performance.now());
  }

  /**
   * Organic floating firefly-lantern swarm:
   * Drifts along gentle curved water arcs while dimming mid-flight & reigniting into glowing brushstrokes,
   * with continuous slow wave-bobbing so it feels alive, natural, and poetic (never a rigid grid!).
   */
  private computeLanternState(now: number, raftLights: number): { coords: [number, number][]; levels: Float32Array; isWordMode: boolean } {
    const n = RAFT_LANTERN_MATRIX.length;
    if (raftLights >= 0.35 && this.lanternPoetryOn) {
      if (this.lanternPhraseStart === 0) {
        this.triggerLanternTarget(now);
      } else if (now - this.lanternPhraseStart >= 5200) {
        this.nextLanternPhrase();
      }
    } else if (this.lanternPhraseStart === 0) {
      this.triggerLanternTarget(now);
    }

    const elapsed = Math.max(0, now - this.lanternPhraseStart);
    const outCoords: [number, number][] = [];

    for (let i = 0; i < n; i++) {
      const node = RAFT_LANTERN_MATRIX[i];
      const a = this.lanternFromCoords[i] || node.home;
      const b = this.lanternToCoords[i] || node.home;
      const stagger = node.order * 420;
      const u = Math.max(0, Math.min(1, (elapsed - stagger) / 1450));
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;

      // Gentle curved water-current arc during transition + continuous organic wave bobbing
      const arc = Math.sin(u * Math.PI) * 0.0007 * node.arcSign;
      const bobLng = Math.sin(this.shimmerPhase * 0.9 + node.driftPhase) * 0.00024;
      const bobLat = Math.cos(this.shimmerPhase * 0.72 + node.driftPhase * 1.3) * 0.00016;

      const lng = a[0] + (b[0] - a[0]) * ease + arc + bobLng;
      const lat = a[1] + (b[1] - a[1]) * ease + arc * 0.55 + bobLat;
      outCoords.push([lng, lat]);

      // Dip brightness organically mid-flight (熄灭→飘移→点亮) while keeping stroke lanterns luminous
      const isStroke = !this.lanternPoetryOn || i < WORD_STROKE_COUNT;
      const midDip = 1 - Math.sin(u * Math.PI) * 0.55;
      this.lanternLevels[i] = isStroke ? 1.0 * midDip : 0.38;
    }

    this.lanternCurrCoords = outCoords;
    return { coords: outCoords, levels: this.lanternLevels, isWordMode: this.lanternPoetryOn };
  }

  updatePois(poisFc: FeatureCollection<Point>): void {
    this.pendingPois = poisFc;
    if (!this.map || !this.ready) return;
    (this.map.getSource('extra-pois') as GeoJSONSource | undefined)?.setData(poisFc);
  }

  setPoisVisible(on: boolean): void {
    this.poisVisible = on;
    if (!this.map || !this.ready) return;
    const v = on ? 'visible' : 'none';
    if (this.map.getLayer('pois-circle')) this.map.setLayoutProperty('pois-circle', 'visibility', v);
    if (this.map.getLayer('pois-label')) this.map.setLayoutProperty('pois-label', 'visibility', v);
  }

  setNotesVisible(on: boolean): void {
    this.notesVisible = on;
    if (!this.map || !this.ready) return;
    if (this.map.getLayer('roommate-notes-label')) {
      this.map.setLayoutProperty('roommate-notes-label', 'visibility', on ? 'visible' : 'none');
    }
  }

  updateRuler(data: { lines: FeatureCollection<LineString>; points: FeatureCollection<Point> }): void {
    this.pendingRuler = data;
    if (!this.map || !this.ready) return;
    (this.map.getSource('ruler-lines') as GeoJSONSource | undefined)?.setData(data.lines);
    (this.map.getSource('ruler-points') as GeoJSONSource | undefined)?.setData(data.points);
  }

  updateRoute(chain: readonly ChainItem[], t: number, lang: Lang): void {
    this.pendingChain = { chain, t, lang };
    if (!this.map || !this.ready) return;
    const { legs, stops } = buildRouteGeoJson(chain, t, lang);
    (this.map.getSource('route-legs') as GeoJSONSource | undefined)?.setData(legs);
    (this.map.getSource('route-stops') as GeoJSONSource | undefined)?.setData(stops);
  }

  /** Continuous diurnal lighting update: 68 shimmering raft lanterns, city lights, smooth 60fps lighthouse beams, and sea/land tone. */
  setDiurnal(state: DiurnalState, angleDeg?: number): void {
    if (angleDeg != null) this.beamAngle = angleDeg;
    this.pendingDiurnal = { state, angleDeg: this.beamAngle };
    if (!this.map || !this.ready) return;
    const nowInit = performance.now();
    const initState = state.raftLights > 0.01 ? this.computeLanternState(nowInit, state.raftLights) : null;
    const { lanterns, raftWater, cityLights, beams } = buildDiurnalGeoJson(state, this.beamAngle, this.shimmerPhase, initState);
    (this.map.getSource('diurnal-lanterns') as GeoJSONSource | undefined)?.setData(lanterns);
    (this.map.getSource('diurnal-raft-water') as GeoJSONSource | undefined)?.setData(raftWater);
    (this.map.getSource('diurnal-city') as GeoJSONSource | undefined)?.setData(cityLights);
    (this.map.getSource('diurnal-beams') as GeoJSONSource | undefined)?.setData(beams);

    // Smooth continuous rAF animation for lighthouse rotation + drifting organic firefly-lanterns
    const needAnim = state.lighthouse > 0.05 || state.raftLights > 0.05;
    if (needAnim) {
      if (!this.beamRaf) {
        this.beamLastTs = performance.now();
        let lastShimmerAt = 0;
        const spin = (now: number) => {
          if (
            !this.map ||
            !this.pendingDiurnal ||
            (this.pendingDiurnal.state.lighthouse <= 0.05 && this.pendingDiurnal.state.raftLights <= 0.05)
          ) {
            this.beamRaf = 0;
            return;
          }
          const dt = Math.min(60, now - this.beamLastTs);
          this.beamLastTs = now;
          if (!this.ambientPaused && (typeof document === 'undefined' || !document.hidden)) {
            const st = this.pendingDiurnal.state;
            this.beamAngle = (this.beamAngle + dt * 0.028) % 360;
            this.shimmerPhase += dt * 0.0026;
            const transitioning = this.lanternPhraseStart > 0 && now - this.lanternPhraseStart < 2000;
            const interval = transitioning ? 32 : 55;
            const updateLanterns = st.raftLights > 0.05 && now - lastShimmerAt >= interval;
            if (updateLanterns) lastShimmerAt = now;
            const lState = updateLanterns ? this.computeLanternState(now, st.raftLights) : null;
            const res = buildDiurnalGeoJson(st, this.beamAngle, this.shimmerPhase, lState);
            if (st.lighthouse > 0.05) {
              (this.map.getSource('diurnal-beams') as GeoJSONSource | undefined)?.setData(res.beams);
            }
            if (updateLanterns) {
              (this.map.getSource('diurnal-lanterns') as GeoJSONSource | undefined)?.setData(res.lanterns);
              (this.map.getSource('diurnal-raft-water') as GeoJSONSource | undefined)?.setData(res.raftWater);
            }
          }
          this.beamRaf = requestAnimationFrame(spin);
        };
        this.beamRaf = requestAnimationFrame(spin);
      }
    } else if (this.beamRaf) {
      cancelAnimationFrame(this.beamRaf);
      this.beamRaf = 0;
    }

    if (this.displayedMode === 'chart') {
      this.map.setPaintProperty('bg-sea', 'background-color', state.chartSea);
      if (this.map.getLayer('chart-water')) {
        this.map.setPaintProperty('chart-water', 'fill-color', state.chartWater);
      }
      if (this.map.getLayer('chart-land')) {
        this.map.setPaintProperty('chart-land', 'fill-color', state.chartLand);
      }
    } else if (this.displayedMode === 'topo') {
      if (this.map.getLayer('topo-ocean-fill')) {
        this.map.setPaintProperty('topo-ocean-fill', 'fill-color', state.nightIntensity > 0.45 ? '#153652' : '#9dcbe0');
      }
    }
    if (this.displayedMode !== 'sat') {
      const nightLabel = state.nightIntensity > 0.45;
      this.map.setPaintProperty('stops-label', 'text-color', nightLabel ? '#fff9ee' : '#182b36');
      this.map.setPaintProperty(
        'stops-label',
        'text-halo-color',
        nightLabel ? 'rgba(7, 24, 42, 0.92)' : 'rgba(255, 250, 240, 0.94)'
      );
      this.map.setPaintProperty(
        'place-labels',
        'text-halo-color',
        nightLabel ? 'rgba(7, 24, 42, 0.88)' : 'rgba(248, 245, 238, 0.92)'
      );
    }
  }

  /** Highlight a hovered stop or POI on the map (supports both canvas hover & drawer list hover). */
  setHoverCoord(coord: [number, number] | null): void {
    if (!this.map || !this.ready) return;
    const src = this.map.getSource('hover-target') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData({
      type: 'FeatureCollection',
      features: coord
        ? [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coord } }]
        : [],
    });
  }

  /** Animated expanding coastal ripple on stop/POI click. */
  triggerClickRipple(coord: [number, number]): void {
    if (!this.map || !this.ready) return;
    if (this.rippleRaf) cancelAnimationFrame(this.rippleRaf);
    const src = this.map.getSource('click-ripple') as GeoJSONSource | undefined;
    if (!src || !this.map.getLayer('click-ripple-ring')) return;
    src.setData({
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: {}, geometry: { type: 'Point', coordinates: coord } }],
    });
    const t0 = performance.now();
    const dur = 620;
    const step = (now: number) => {
      if (!this.map || !this.map.getLayer('click-ripple-ring')) return;
      const p = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - p, 2);
      this.map.setPaintProperty('click-ripple-ring', 'circle-radius', 12 + eased * 32);
      this.map.setPaintProperty('click-ripple-ring', 'circle-stroke-opacity', +(0.9 * (1 - p)).toFixed(3));
      if (p < 1) {
        this.rippleRaf = requestAnimationFrame(step);
      } else {
        this.rippleRaf = 0;
        src.setData({ type: 'FeatureCollection', features: [] });
      }
    };
    this.rippleRaf = requestAnimationFrame(step);
  }

  /** Smoothly fade out removed route legs (e.g., when user removes Fenjiezhou Island). */
  animateRemovedLegs(legs: readonly Leg[]): void {
    if (!this.map || !this.ready || !legs.length) return;
    if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
    const src = this.map.getSource('fading-legs') as GeoJSONSource | undefined;
    if (!src) return;
    src.setData(buildFadingLegsGeoJson(legs));
    const t0 = performance.now();
    const dur = 1250;
    const step = (now: number) => {
      if (!this.map || !this.map.getLayer('fading-legs-line')) return;
      const p = Math.min(1, (now - t0) / dur);
      const op = +(0.88 * (1 - p) * (1 - p)).toFixed(3);
      this.map.setPaintProperty('fading-legs-line', 'line-opacity', op);
      if (p < 1) {
        this.fadeRaf = requestAnimationFrame(step);
      } else {
        this.fadeRaf = 0;
        src.setData({ type: 'FeatureCollection', features: [] });
      }
    };
    this.fadeRaf = requestAnimationFrame(step);
  }

  fitItinerary(chain: readonly ChainItem[], animate = true): void {
    if (!this.map || !this.ready) return;
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
    for (const it of chain) {
      if (it.type !== 'leg') {
        const { lng, lat } = it.x.coord.wgs84;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
    if (!Number.isFinite(minLng)) [minLng, minLat, maxLng, maxLat] = [109.84, 18.36, 110.22, 18.61];
    const el = this.map.getContainer();
    const mobile = window.innerWidth <= 820;
    const fab = mobile ? el.parentElement?.querySelector<HTMLElement>('.mob-map-fabs') : null;
    const width = el.clientWidth, height = el.clientHeight;
    const sideClock = mobile && width >= 560 && window.innerHeight <= 520;
    const top = Math.min(sideClock ? 20 : mobile ? 58 : 72, Math.floor(height / 4));
    const bottom = Math.min(mobile ? this.mobileBottomPad + (height > 400 ? 50 : 24) : 86, height - top - 48);
    const clock = sideClock ? el.parentElement?.querySelector<HTMLElement>('.mob-time-pill') : null;
    const left = mobile ? (clock?.offsetWidth ?? 0) + 22 : 48;
    const right = mobile ? (fab?.offsetWidth ?? 0) + 30 : 48;
    // Compute the scale once in world coordinates. Existing camera padding
    // from a previously selected place must not count a second time.
    const nw = maplibregl.MercatorCoordinate.fromLngLat([minLng, maxLat]);
    const se = maplibregl.MercatorCoordinate.fromLngLat([maxLng, minLat]);
    const scale = Math.min(Math.max(1, width - left - right) / (se.x - nw.x),
      Math.max(1, height - top - bottom) / (se.y - nw.y));
    this.overview = true;
    this.pendingFocus = undefined;
    this.map.easeTo({
      center: new maplibregl.MercatorCoordinate((nw.x + se.x) / 2, (nw.y + se.y) / 2).toLngLat(),
      zoom: Math.min(12.2, Math.log2(scale / 512)),
      padding: { top, bottom: Math.max(0, bottom), left, right },
      pitch: 0, bearing: 0,
      duration: animate && !this.reduceCameraMotion.matches ? 650 : 0,
    });
  }

  setMobileBottomPadding(bottomPx: number): void {
    const pad = Math.max(0, Math.round(bottomPx));
    if (this.mobileBottomPad === pad) return;
    this.mobileBottomPad = pad;
    if (this.overview) return this.fitItinerary(this.pendingChain?.chain ?? [], false);
    this.easeCamera(this.pendingFocus);
  }

  flyToCoord(coord: [number, number], zoom = 13.4): void {
    this.overview = false;
    this.pendingFocus = { center: coord, zoom };
    this.easeCamera(this.pendingFocus);
  }

  // MapLibre cancels the previous easing when another one starts. Preserve
  // an in-flight stop selection when its mobile detail sheet changes padding.
  private easeCamera(target?: { center: [number, number]; zoom: number }): void {
    if (!this.map || !this.ready) return;
    const mobile = window.innerWidth <= 820;
    this.map.easeTo({
      ...target,
      padding: { top: mobile ? 48 : 0, bottom: mobile ? this.mobileBottomPad : 0, left: 0, right: 0 },
      duration: this.reduceCameraMotion.matches ? 0 : target ? 550 : 260,
    });
    this.pendingFocus = undefined;
    if (target && this.map.isMoving()) {
      this.pendingFocus = target;
      this.map.once('moveend', () => { this.pendingFocus = undefined; });
    }
  }

  /** Imperative 60fps cruise update: mode-aware SVG vehicle Marker + smooth camera follow (zero dwell jitter). */
  setCruisePose(
    coord: [number, number],
    zoom: number,
    follow: boolean,
    active: boolean,
    mode: Leg['mode'] | 'stop' = 'taxi',
    bearing = 0,
    dt = 16
  ): void {
    if (!this.map || !this.ready) return;
    if (!active) {
      if (this.lastCruiseTarget && this.map.getPitch() > 0) this.map.easeTo({ pitch: 0, duration: 350 });
      this.vesselMarker?.remove();
      this.vesselMarker = null;
      this.vesselMode = null;
      this.lastVesselCoord = null;
      this.lastVesselDeg = null;
      this.cruiseCamSettled = false;
      this.lastCruiseTarget = null;
      return;
    }
    if (!this.vesselMarker) {
      const el = document.createElement('div');
      el.className = `cruise-vehicle mode-${mode}`;
      el.innerHTML = `<div class="cv-rot">${vehicleSvgMarkup(mode)}</div>`;
      this.vesselMode = mode;
      this.vesselMarker = new maplibregl.Marker({ element: el, anchor: 'center' }).setLngLat(coord).addTo(this.map);
      this.lastVesselCoord = [coord[0], coord[1]];
      this.lastVesselDeg = null;
    } else {
      if (
        !this.lastVesselCoord ||
        Math.abs(coord[0] - this.lastVesselCoord[0]) > 1e-7 ||
        Math.abs(coord[1] - this.lastVesselCoord[1]) > 1e-7
      ) {
        this.vesselMarker.setLngLat(coord);
        this.lastVesselCoord = [coord[0], coord[1]];
      }
      const el = this.vesselMarker.getElement();
      if (this.vesselMode !== mode) {
        this.vesselMode = mode;
        this.lastVesselDeg = null;
        el.className = `cruise-vehicle mode-${mode}`;
        el.innerHTML = `<div class="cv-rot">${vehicleSvgMarkup(mode)}</div>`;
      }
    }
    const deg = mode === 'cable' || mode === 'stop' ? 0 : Math.round(bearing);
    if (deg !== this.lastVesselDeg) {
      const rotEl = this.vesselMarker.getElement().querySelector('.cv-rot') as HTMLElement | null;
      if (rotEl) {
        // Keep cableway gondola & stop pin upright; rotate car/ferry/walk along path bearing
        rotEl.style.transform = `rotate(${deg}deg)`;
        this.lastVesselDeg = deg;
      }
    }
    if (!follow) {
      if (this.lastCruiseTarget && this.map.getPitch() > 0) this.map.easeTo({ pitch: 0, duration: 350 });
      this.cruiseCamSettled = false;
      this.lastCruiseTarget = null;
      return;
    }
    this.overview = false;
    const prevTgt = this.lastCruiseTarget;
    const targetMoved =
      !prevTgt ||
      Math.abs(coord[0] - prevTgt[0]) > 1e-6 ||
      Math.abs(coord[1] - prevTgt[1]) > 1e-6 ||
      Math.abs(zoom - prevTgt[2]) > 0.002;
    if (targetMoved) {
      this.cruiseCamSettled = false;
      this.lastCruiseTarget = [coord[0], coord[1], zoom];
    }
    // Once camera has settled on a stationary stop, issue zero jumpTo() calls to prevent sub-pixel jitter
    if (this.cruiseCamSettled) return;

    const cur = this.map.getCenter();
    const curZ = this.map.getZoom();
    const dlng = coord[0] - cur.lng;
    const dlat = coord[1] - cur.lat;
    // A distant overview is flatter. Approach at a shallow angle and level out at stops.
    const curPitch = this.map.getPitch();
    const pitch = this.reduceCameraMotion.matches || mode === 'stop' ? 0 : Math.max(5, Math.min(28, (zoom - 10.8) * 8));
    const dp = pitch - curPitch;
    const dz = zoom - curZ;
    if (Math.abs(dlng) < 4e-5 && Math.abs(dlat) < 4e-5 && Math.abs(dz) < 0.008 && Math.abs(dp) < 0.12) {
      this.map.jumpTo({ center: coord, zoom, pitch });
      this.cruiseCamSettled = true;
      return;
    }
    // Frame-rate-independent exponential glide (slightly brisker when settling onto a stationary stop)
    const clampedDt = Math.min(50, Math.max(4, dt));
    const rate = mode === 'stop' ? 0.0115 : 0.0085;
    const k = 1 - Math.exp(-clampedDt * rate);
    this.map.jumpTo({
      center: [cur.lng + dlng * k, cur.lat + dlat * k],
      zoom: curZ + dz * k,
      pitch: curPitch + dp * k,
    });
    // Guard against maxBounds / minZoom clamping preventing convergence
    const after = this.map.getCenter();
    const afterZ = this.map.getZoom();
    if (
      Math.abs(after.lng - cur.lng) < 1e-6 &&
      Math.abs(after.lat - cur.lat) < 1e-6 &&
      Math.abs(afterZ - curZ) < 1e-4 && Math.abs(dp) < 0.12
    ) {
      this.cruiseCamSettled = true;
    }
  }

  setUserLocation(loc: UserLocation | null): void {
    if (!this.map || !this.ready) return;
    if (!loc) {
      this.userLocMarker?.remove();
      this.userLocMarker = null;
      return;
    }
    if (!this.userLocMarker) {
      const el = document.createElement('div');
      el.className = 'user-loc-dot';
      this.userLocMarker = new maplibregl.Marker({ element: el }).setLngLat([loc.lng, loc.lat]).addTo(this.map);
    } else {
      this.userLocMarker.setLngLat([loc.lng, loc.lat]);
    }
    this.map.easeTo({ center: [loc.lng, loc.lat], zoom: Math.max(this.map.getZoom(), 13.0), duration: 600 });
  }

  getBasemapMode(): BasemapMode {
    return this.currentMode;
  }

  resize(): void {
    this.map?.resize();
  }

  destroy(): void {
    this.resizeObs?.disconnect();
    this.resizeObs = null;
    if (this.targetZoomTimer != null) {
      window.clearTimeout(this.targetZoomTimer);
      this.targetZoomTimer = null;
    }
    if (this.fadeRaf) cancelAnimationFrame(this.fadeRaf);
    if (this.beamRaf) cancelAnimationFrame(this.beamRaf);
    if (this.rippleRaf) cancelAnimationFrame(this.rippleRaf);
    this.vesselMarker?.remove();
    this.userLocMarker?.remove();
    this.map?.remove();
    this.map = null;
  }
}
