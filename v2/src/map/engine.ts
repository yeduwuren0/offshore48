import maplibregl, { type GeoJSONSource, type LngLatBoundsLike, type Map as MlMap, type Marker } from 'maplibre-gl';
import type { FeatureCollection, LineString, Point } from 'geojson';
import basemapsRaw from '../generated/basemaps.json';
import type { BasemapMode, ChainItem, Lang, UnpackedGeo } from '../core/types';
import { buildPlaceLabelsGeoJson, buildRoommateNotesGeoJson, buildRouteGeoJson, buildStaticGeoJson } from './sources';
import {
  CHART_ONLY_IDS,
  SAT_LAYER_IDS,
  TOPO_LAYER_IDS,
  VECTOR_OVERLAY_IDS,
  buildUnifiedStyle,
  type BasemapBundle,
} from './layers';
import type { UserLocation } from '../platform/geolocation';

const BASEMAPS = basemapsRaw as unknown as BasemapBundle;

export interface MapEngineCallbacks {
  onStopClick: (stopId: string) => void;
  onPoiClick?: (poiId: string) => void;
  onMapClick?: (coord: [number, number]) => void;
  onUserInteract: () => void;
}

export class OffshoreMapEngine {
  private map: MlMap | null = null;
  private ready = false;
  private vesselMarker: Marker | null = null;
  private userLocMarker: Marker | null = null;
  private readonly geo: UnpackedGeo;
  private pendingChain: { chain: readonly ChainItem[]; t: number; lang: Lang } | null = null;
  private pendingPois: FeatureCollection<Point> | null = null;
  private pendingRuler: { lines: FeatureCollection<LineString>; points: FeatureCollection<Point> } | null = null;
  private currentMode: BasemapMode = 'chart';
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
    callbacks: MapEngineCallbacks
  ) {
    this.geo = geo;
    this.currentMode = initialMode;
    this.allowOnlineHd = true;
    this.onlineHd = typeof navigator === 'undefined' || navigator.onLine !== false;

    // Ensure embedded CJK font is loaded before MapLibre rasterizes local symbol glyphs
    const staticGeo = buildStaticGeoJson(geo, initialLang);
    const style = buildUnifiedStyle(staticGeo, BASEMAPS, initialMode, {
      allowOnlineHd: this.allowOnlineHd,
      onlineHdEnabled: this.onlineHd,
    });

    try {
      const map = new maplibregl.Map({
        container,
        style,
        center: [110.02, 18.47],
        zoom: 10.7,
        minZoom: 9.6,
        maxZoom: 17.5,
        maxBounds: [
          [109.64, 18.24],
          [110.42, 18.78],
        ],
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
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

      map.on('load', () => {
        this.ready = true;
        this.setBasemap(this.currentMode);
        (this.map?.getSource('roommate-notes') as GeoJSONSource | undefined)?.setData(buildRoommateNotesGeoJson(initialLang));
        this.setPoisVisible(this.poisVisible);
        this.setNotesVisible(this.notesVisible);
        if (this.pendingPois) this.updatePois(this.pendingPois);
        if (this.pendingRuler) this.updateRuler(this.pendingRuler);
        if (this.pendingChain) {
          this.updateRoute(this.pendingChain.chain, this.pendingChain.t, this.pendingChain.lang);
        }
        this.fitItinerary(this.pendingChain?.chain ?? [], false);
      });

      map.on('click', 'stops-circle', (e) => {
        const feat = e.features?.[0];
        const id = feat?.properties?.id;
        if (typeof id === 'string') callbacks.onStopClick(id);
      });
      map.on('click', 'pois-circle', (e) => {
        const feat = e.features?.[0];
        const id = feat?.properties?.id;
        if (typeof id === 'string') callbacks.onPoiClick?.(id);
      });
      map.on('click', (e) => {
        callbacks.onMapClick?.([e.lngLat.lng, e.lngLat.lat]);
      });
      for (const layerId of ['stops-circle', 'pois-circle']) {
        map.on('mouseenter', layerId, () => {
          map.getCanvas().style.cursor = 'pointer';
        });
        map.on('mouseleave', layerId, () => {
          map.getCanvas().style.cursor = '';
        });
      }
      map.on('dragstart', callbacks.onUserInteract);
      map.on('wheel', callbacks.onUserInteract);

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
    this.map.setPaintProperty('shared-rail', 'line-color', isSat ? 'rgba(235,244,248,0.72)' : '#7b7466');
    this.map.setPaintProperty('shared-piers', 'line-color', isSat ? 'rgba(248,238,214,0.82)' : '#8a7e6e');
    this.map.setPaintProperty('road-labels', 'text-color', isSat ? '#f7e7b8' : '#2f404c');
    this.map.setPaintProperty('road-labels', 'text-halo-color', isSat ? 'rgba(9,20,28,0.88)' : 'rgba(255,255,255,0.92)');
    this.map.setPaintProperty('place-labels', 'text-color', isSat
      ? ['match', ['get', 'kind'], 'sea', '#9bd2e3', 'water', '#b6e6f5', '#f7f2e8']
      : ['match', ['get', 'kind'], 'sea', '#2e6980', 'water', '#25667d', 'peak', '#5a6354', '#33424c']);
    this.map.setPaintProperty('place-labels', 'text-halo-color', isSat ? 'rgba(8,22,32,0.86)' : 'rgba(248,245,238,0.92)');
    this.map.setPaintProperty('legs-other-casing', 'line-color', isSat ? 'rgba(8,22,32,0.55)' : 'rgba(255,255,255,0.65)');
    this.map.setPaintProperty('legs-other', 'line-color', ['case', ['==', ['get', 'wet'], 1], isSat ? '#5ff0f0' : '#0e7c7b', isSat ? '#ffe999' : '#2e5769']);
    this.map.setPaintProperty('legs-casing', 'line-color', isSat ? 'rgba(8,22,32,0.78)' : 'rgba(255,255,255,0.86)');
    this.map.setPaintProperty('legs-road', 'line-color', ['case', ['==', ['get', 'passed'], 1], '#d96b43', isSat ? '#ffe999' : '#2e5769']);
    this.map.setPaintProperty('legs-wet', 'line-color', isSat ? '#5ff0f0' : '#0e7c7b');
    this.map.setPaintProperty('legs-active-glow', 'line-opacity', isSat ? 0.34 : 0.24);
    this.map.setPaintProperty('legs-active-wet', 'line-color', isSat ? '#38f8f8' : '#0891b2');
    this.map.setPaintProperty('stops-label', 'text-color', isSat ? '#fff9ee' : '#182b36');
    this.map.setPaintProperty('stops-label', 'text-halo-color', isSat ? 'rgba(9,22,32,0.92)' : 'rgba(255,253,248,0.94)');
    this.map.setPaintProperty('pois-label', 'text-color', isSat ? '#f2ede0' : '#2a3d49');
    this.map.setPaintProperty('pois-label', 'text-halo-color', isSat ? 'rgba(9,22,32,0.88)' : 'rgba(255,253,248,0.92)');
    this.map.setPaintProperty('roommate-notes-label', 'text-color', isSat ? '#ffe9a8' : '#7c3214');
    this.map.setPaintProperty('roommate-notes-label', 'text-halo-color', isSat ? 'rgba(12,24,34,0.92)' : 'rgba(255,248,225,0.96)');
  }

  setLanguage(lang: Lang): void {
    if (!this.map || !this.ready) return;
    const src = this.map.getSource('geo-place-labels') as GeoJSONSource | undefined;
    if (src) src.setData(buildPlaceLabelsGeoJson(this.geo, lang));
    const nsrc = this.map.getSource('roommate-notes') as GeoJSONSource | undefined;
    if (nsrc) nsrc.setData(buildRoommateNotesGeoJson(lang));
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

  fitItinerary(chain: readonly ChainItem[], animate = true): void {
    if (!this.map || !this.ready) return;
    let minLng = Infinity, minLat = Infinity, maxLng = -Infinity, maxLat = -Infinity;
    for (const it of chain) {
      if (it.type === 'stop' || it.type === 'gate') {
        const { lng, lat } = it.x.coord.wgs84;
        if (lng < minLng) minLng = lng;
        if (lng > maxLng) maxLng = lng;
        if (lat < minLat) minLat = lat;
        if (lat > maxLat) maxLat = lat;
      }
    }
    const bounds: LngLatBoundsLike = Number.isFinite(minLng)
      ? [[minLng, minLat], [maxLng, maxLat]]
      : [[109.84, 18.36], [110.22, 18.61]];
    this.map.fitBounds(bounds, {
      padding: { top: 72, bottom: 86, left: 48, right: 48 },
      duration: animate ? 650 : 0,
      maxZoom: 12.2,
    });
  }

  flyToCoord(coord: [number, number], zoom = 13.4): void {
    if (!this.map || !this.ready) return;
    this.map.easeTo({ center: coord, zoom, duration: 550 });
  }

  /** Imperative 60fps cruise update: single DOM Marker + smooth jumpTo interpolation (zero GeoJSON churn). */
  setCruisePose(coord: [number, number], zoom: number, follow: boolean, active: boolean): void {
    if (!this.map || !this.ready) return;
    if (!active) {
      this.vesselMarker?.remove();
      this.vesselMarker = null;
      return;
    }
    if (!this.vesselMarker) {
      const el = document.createElement('div');
      el.className = 'cruise-dot';
      this.vesselMarker = new maplibregl.Marker({ element: el }).setLngLat(coord).addTo(this.map);
    } else {
      this.vesselMarker.setLngLat(coord);
    }
    if (follow) {
      const cur = this.map.getCenter();
      const curZ = this.map.getZoom();
      const k = 0.14;
      this.map.jumpTo({
        center: [cur.lng + (coord[0] - cur.lng) * k, cur.lat + (coord[1] - cur.lat) * k],
        zoom: curZ + (zoom - curZ) * k,
      });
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
    this.vesselMarker?.remove();
    this.userLocMarker?.remove();
    this.map?.remove();
    this.map = null;
  }
}
