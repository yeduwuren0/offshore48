import maplibregl, { type GeoJSONSource, type LngLatBoundsLike, type Map as MlMap, type Marker } from 'maplibre-gl';
import basemapsRaw from '../generated/basemaps.json';
import type { BasemapMode, ChainItem, Lang, UnpackedGeo } from '../core/types';
import { buildPlaceLabelsGeoJson, buildRouteGeoJson, buildStaticGeoJson } from './sources';
import {
  CHART_VECTOR_IDS,
  SAT_LAYER_IDS,
  TOPO_LAYER_IDS,
  buildUnifiedStyle,
  type BasemapBundle,
} from './layers';
import type { UserLocation } from '../platform/geolocation';

const BASEMAPS = basemapsRaw as unknown as BasemapBundle;

export interface MapEngineCallbacks {
  onStopClick: (stopId: string) => void;
  onUserInteract: () => void;
}

export class OffshoreMapEngine {
  private map: MlMap | null = null;
  private ready = false;
  private vesselMarker: Marker | null = null;
  private userLocMarker: Marker | null = null;
  private readonly geo: UnpackedGeo;
  private pendingChain: { chain: readonly ChainItem[]; t: number; lang: Lang } | null = null;
  private currentMode: BasemapMode = 'chart';
  readonly webglFailed: boolean = false;

  constructor(
    container: HTMLElement,
    geo: UnpackedGeo,
    initialMode: BasemapMode,
    initialLang: Lang,
    callbacks: MapEngineCallbacks
  ) {
    this.geo = geo;
    this.currentMode = initialMode;

    // Ensure embedded CJK font is loaded before MapLibre rasterizes local symbol glyphs
    const staticGeo = buildStaticGeoJson(geo, initialLang);
    const style = buildUnifiedStyle(staticGeo, BASEMAPS, initialMode);

    try {
      const map = new maplibregl.Map({
        container,
        style,
        center: [110.02, 18.47],
        zoom: 10.7,
        minZoom: 9.6,
        maxZoom: 16.5,
        maxBounds: [
          [109.64, 18.24],
          [110.42, 18.78],
        ],
        pitchWithRotate: false,
        dragRotate: false,
        attributionControl: false,
      });

      map.addControl(new maplibregl.ScaleControl({ maxWidth: 110, unit: 'metric' }), 'bottom-left');
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');

      map.on('load', () => {
        this.ready = true;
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
      map.on('mouseenter', 'stops-circle', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'stops-circle', () => {
        map.getCanvas().style.cursor = '';
      });
      map.on('dragstart', callbacks.onUserInteract);
      map.on('wheel', callbacks.onUserInteract);

      this.map = map;
    } catch {
      this.webglFailed = true;
      container.innerHTML = `<div class="webgl-fallback"><h3>WebGL 地图不可用 / WebGL Unavailable</h3><p>当前环境不支持 WebGL 硬件渲染，您仍可在右侧查看完整行程、编辑景点、预算清单与司机递卡。</p></div>`;
    }
  }

  setBasemap(mode: BasemapMode): void {
    this.currentMode = mode;
    if (!this.map || !this.ready) return;
    const isSat = mode === 'sat';
    const isTopo = mode === 'topo';
    const isChart = mode === 'chart';
    const setVis = (id: string, on: boolean) => {
      if (this.map?.getLayer(id)) this.map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    };
    for (const id of SAT_LAYER_IDS) setVis(id, isSat);
    for (const id of TOPO_LAYER_IDS) setVis(id, isTopo);
    for (const id of CHART_VECTOR_IDS) setVis(id, isChart);
    setVis('sat-roads', isSat);

    this.map.setPaintProperty('bg-sea', 'background-color', isSat ? '#0a2534' : '#cfe3ee');
    this.map.setPaintProperty('shared-rail', 'line-color', isSat ? 'rgba(235,244,248,0.72)' : '#7b7466');
    this.map.setPaintProperty('shared-piers', 'line-color', isSat ? 'rgba(248,238,214,0.82)' : '#8a7e6e');
    this.map.setPaintProperty('road-labels', 'text-color', isSat ? '#f7e7b8' : '#2f404c');
    this.map.setPaintProperty('road-labels', 'text-halo-color', isSat ? 'rgba(9,20,28,0.88)' : 'rgba(255,255,255,0.92)');
    this.map.setPaintProperty('place-labels', 'text-color', isSat
      ? ['match', ['get', 'kind'], 'sea', '#9bd2e3', 'water', '#b6e6f5', '#f7f2e8']
      : ['match', ['get', 'kind'], 'sea', '#2e6980', 'water', '#25667d', 'peak', '#5a6354', '#33424c']);
    this.map.setPaintProperty('place-labels', 'text-halo-color', isSat ? 'rgba(8,22,32,0.86)' : 'rgba(248,245,238,0.92)');
    this.map.setPaintProperty('legs-casing', 'line-color', isSat ? 'rgba(8,22,32,0.72)' : 'rgba(255,255,255,0.78)');
    this.map.setPaintProperty('legs-road', 'line-color', ['case', ['==', ['get', 'active'], 1], '#e65532', ['==', ['get', 'passed'], 1], '#d95d39', isSat ? '#ffe999' : '#2e5769']);
    this.map.setPaintProperty('legs-wet', 'line-color', isSat ? '#5ff0f0' : '#0e7c7b');
    this.map.setPaintProperty('stops-label', 'text-color', isSat ? '#fff9ee' : '#182b36');
    this.map.setPaintProperty('stops-label', 'text-halo-color', isSat ? 'rgba(9,22,32,0.92)' : 'rgba(255,253,248,0.94)');
  }

  setLanguage(lang: Lang): void {
    if (!this.map || !this.ready) return;
    const src = this.map.getSource('geo-place-labels') as GeoJSONSource | undefined;
    if (src) src.setData(buildPlaceLabelsGeoJson(this.geo, lang));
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
      padding: { top: 64, bottom: 72, left: 48, right: 48 },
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
