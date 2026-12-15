import type { ImageSource, Map as MlMap, StyleSpecification } from 'maplibre-gl';
import type { BasemapMode } from '../core/types';
import type { StaticGeoJsonBundle } from './sources';

export interface BasemapEntry {
  bounds: [number, number, number, number];
  url: string;
}

export type BasemapBundle = Record<string, BasemapEntry>;

function boundsToQuad(b: [number, number, number, number]): [[number, number], [number, number], [number, number], [number, number]] {
  const [lon0, lat0, lon1, lat1] = b;
  return [
    [lon0, lat1], // top-left
    [lon1, lat1], // top-right
    [lon1, lat0], // bottom-right
    [lon0, lat0], // bottom-left
  ];
}

export const SAT_LAYER_IDS = ['bm-sat', 'bm-satCore', 'bm-satHub', 'bm-satTown', 'bm-satFjz', 'bm-satQingshui'] as const;
export const TOPO_LAYER_IDS = ['bm-topo', 'bm-topoCore', 'topo-ocean-fill'] as const;
export const CHART_ONLY_IDS = [
  'chart-land',
  'chart-relief',
] as const;
// Crisp vector skeleton rendered in BOTH Chart and Topo modes (bathymetry, graticule, 6-tier roads!)
export const VECTOR_OVERLAY_IDS = [
  'chart-graticule',
  'chart-graticule-labels',
  'chart-bathy-deep',
  'chart-bathy-outer',
  'chart-bathy-inner',
  'chart-landcover',
  'chart-water',
  'chart-water-rim',
  'chart-rivers',
  'chart-buildings',
  'chart-footways',
  'chart-streets-casing',
  'chart-streets',
  'chart-tertiary-casing',
  'chart-tertiary',
  'chart-roads-casing',
  'chart-roads',
  'chart-motorway-center',
  'chart-coast',
] as const;
export const CHART_VECTOR_IDS = [...CHART_ONLY_IDS, ...VECTOR_OVERLAY_IDS] as const;

// Mount the overview first. Detailed imagery is only needed for the selected
// basemap, and the chart shares its shaded relief with the topo overview.
export function addBasemapImages(map: MlMap, basemaps: BasemapBundle, mode: BasemapMode, overviewReady: boolean): void {
  const keys = mode === 'sat' ? ['sat', 'satCore', 'satHub', 'satTown', 'satQingshui', 'satFjz']
    : mode === 'topo' ? ['topo', 'topoCore'] : ['topo'];
  const online = mode === 'sat' ? 'bm-online-sat' : 'bm-online-topo';
  const before = map.getLayer(online) ? online : 'topo-ocean-fill';
  for (const key of overviewReady ? keys : keys.slice(0, 1)) {
    const entry = basemaps[key];
    const source = 'src-' + key;
    if (!entry) continue;
    const existing = map.getSource<ImageSource>(source);
    if (existing) {
      // A failed request leaves an empty, loaded source. Retry on reselect or reconnect.
      if (existing.loaded() && !existing.image) existing.updateImage({ url: entry.url });
      continue;
    }
    map.addSource(source, { type: 'image', url: entry.url, coordinates: boundsToQuad(entry.bounds) });
    const topo = key.startsWith('topo');
    map.addLayer({
      id: 'bm-' + key, source, type: 'raster',
      minzoom: key === 'sat' || key === 'topo' ? 0 : key.endsWith('Core') ? 10.3 : key === 'satFjz' ? 12 : 11.6,
      layout: { visibility: 'none' },
      paint: { 'raster-fade-duration': 0, 'raster-contrast': topo ? 0.12 : 0 },
    }, before);
    if (key === 'topo') {
      map.addLayer({
        id: 'chart-relief', source, type: 'raster',
        layout: { visibility: 'none' },
        paint: { 'raster-opacity': 0.26, 'raster-fade-duration': 0 },
      }, 'chart-landcover');
    }
  }
}

export interface UnifiedStyleOptions {
  allowOnlineHd?: boolean;
  onlineHdEnabled?: boolean;
}

/**
 * Single unified MapLibre GL Style (no `glyphs` -> native local WOFF2 CJK rendering via MapLibre 5.11+!).
 * Start with vectors. Even hidden MapLibre image sources delay the first load event.
 */
export function buildUnifiedStyle(
  staticGeo: StaticGeoJsonBundle,
  initialMode: BasemapMode,
  opts: UnifiedStyleOptions = {}
): StyleSpecification {
  const allowOnlineHd = Boolean(opts.allowOnlineHd);
  const onlineHdEnabled = allowOnlineHd && Boolean(opts.onlineHdEnabled);

  const sources: StyleSpecification['sources'] = {
    'geo-land': { type: 'geojson', data: staticGeo.land },
    'geo-ocean-mask': { type: 'geojson', data: staticGeo.oceanMask },
    'geo-water': { type: 'geojson', data: staticGeo.water },
    'geo-graticule': { type: 'geojson', data: staticGeo.graticule },
    'geo-graticule-labels': { type: 'geojson', data: staticGeo.graticuleLabels },
    'geo-landcover': { type: 'geojson', data: staticGeo.landcover },
    'geo-buildings': { type: 'geojson', data: staticGeo.buildings },
    'geo-rivers': { type: 'geojson', data: staticGeo.rivers },
    'geo-piers': { type: 'geojson', data: staticGeo.piers },
    'geo-roads': { type: 'geojson', data: staticGeo.roads },
    'geo-streets': { type: 'geojson', data: staticGeo.streets },
    'geo-rail': { type: 'geojson', data: staticGeo.rail },
    'geo-road-labels': { type: 'geojson', data: staticGeo.roadLabels },
    'geo-place-labels': { type: 'geojson', data: staticGeo.placeLabels },
    'route-legs': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'route-stops': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'extra-pois': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'roommate-notes': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'ruler-lines': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'ruler-points': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'diurnal-lanterns': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'diurnal-raft-water': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'diurnal-city': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'diurnal-beams': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'fading-legs': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'hover-target': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
    'click-ripple': { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
  };

  if (allowOnlineHd) {
    sources['src-online-sat'] = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 18,
    };
    sources['src-online-topo'] = {
      type: 'raster',
      tiles: ['https://server.arcgisonline.com/ArcGIS/rest/services/Elevation/World_Hillshade/MapServer/tile/{z}/{y}/{x}'],
      tileSize: 256,
      maxzoom: 16,
    };
  }

  const vis = (on: boolean) => (on ? 'visible' : 'none') as 'visible' | 'none';
  const isChart = initialMode === 'chart';
  const isSat = initialMode === 'sat';
  const isTopo = initialMode === 'topo';
  const showVec = isChart || isTopo;

  const layers: StyleSpecification['layers'] = [
    {
      id: 'bg-sea',
      type: 'background',
      paint: { 'background-color': isSat ? '#082631' : '#cfe3ee' },
    },
    // ---- Raster Basemaps (Native Web Mercator) ----
    ...(allowOnlineHd
      ? [
          {
            id: 'bm-online-sat',
            type: 'raster' as const,
            source: 'src-online-sat',
            minzoom: 12.0,
            layout: { visibility: vis(isSat && onlineHdEnabled) },
            paint: { 'raster-fade-duration': 120 },
          },
        ]
      : []),
    ...(allowOnlineHd
      ? [
          {
            id: 'bm-online-topo',
            type: 'raster' as const,
            source: 'src-online-topo',
            minzoom: 12.0,
            layout: { visibility: vis(isTopo && onlineHdEnabled) },
            paint: { 'raster-fade-duration': 120, 'raster-contrast': 0.12 },
          },
        ]
      : []),

    // ---- Topo Coastal Ocean Tint (replaces flat white Esri Hillshade sea with rich ocean blue) ----
    {
      id: 'topo-ocean-fill',
      type: 'fill',
      source: 'geo-ocean-mask',
      layout: { visibility: vis(isTopo) },
      paint: { 'fill-color': '#9dcbe0', 'fill-opacity': 0.96 },
    },

    // ---- Nautical Chart Graticule + 3-Tier Coastal Bathymetry Shelf ----
    {
      id: 'chart-graticule',
      type: 'line',
      source: 'geo-graticule',
      layout: { visibility: vis(showVec) },
      paint: { 'line-color': 'rgba(7, 57, 88, 0.09)', 'line-width': 0.85, 'line-dasharray': [4, 4] },
    },
    {
      id: 'chart-graticule-labels',
      type: 'symbol',
      source: 'geo-graticule-labels',
      layout: {
        visibility: vis(showVec),
        'text-field': ['get', 'label'],
        'text-font': ['OffshoreMono', 'sans-serif'],
        'text-size': 9.5,
        'text-allow-overlap': false,
      },
      paint: {
        'text-color': 'rgba(28, 76, 102, 0.65)',
        'text-halo-color': 'rgba(220, 238, 248, 0.72)',
        'text-halo-width': 1.2,
      },
    },
    {
      id: 'chart-bathy-deep',
      type: 'line',
      source: 'geo-land',
      layout: { visibility: vis(showVec), 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#bddfeb', 'line-width': 40, 'line-opacity': 0.22 },
    },
    {
      id: 'chart-bathy-outer',
      type: 'line',
      source: 'geo-land',
      layout: { visibility: vis(showVec), 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#9bd0e2', 'line-width': 18, 'line-opacity': 0.34 },
    },
    {
      id: 'chart-bathy-inner',
      type: 'line',
      source: 'geo-land',
      layout: { visibility: vis(showVec), 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#6fb5cf', 'line-width': 5.5, 'line-opacity': 0.48 },
    },
    {
      id: 'chart-land',
      type: 'fill',
      source: 'geo-land',
      layout: { visibility: vis(isChart) },
      paint: { 'fill-color': '#f3efe6' },
    },
    {
      id: 'chart-landcover',
      type: 'fill',
      source: 'geo-landcover',
      layout: { visibility: vis(showVec) },
      paint: {
        'fill-color': [
          'match',
          ['get', 'kind'],
          'green', '#8ec47f',
          'urban', '#dfd5c3',
          'aqua', '#89ccd9',
          'beach', '#f4d99f',
          '#e3dacb',
        ],
        'fill-opacity': isTopo ? 0.36 : 0.56,
      },
    },
    {
      id: 'chart-water',
      type: 'fill',
      source: 'geo-water',
      layout: { visibility: vis(showVec) },
      paint: { 'fill-color': isTopo ? '#a5d4e6' : '#b6dce9', 'fill-opacity': isTopo ? 0.84 : 1 },
    },
    {
      id: 'chart-water-rim',
      type: 'line',
      source: 'geo-water',
      layout: { visibility: vis(showVec) },
      paint: { 'line-color': '#5c99b4', 'line-width': 1 },
    },
    {
      id: 'chart-rivers',
      type: 'line',
      source: 'geo-rivers',
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#5fa7c4',
        'line-width': ['match', ['get', 'kind'], 'river', 2.2, 'canal', 1.8, 1.1],
      },
    },
    {
      id: 'chart-buildings',
      type: 'fill',
      source: 'geo-buildings',
      minzoom: 11.8,
      layout: { visibility: vis(showVec) },
      paint: { 'fill-color': '#dcd2be', 'fill-outline-color': '#b0a48d', 'fill-opacity': isTopo ? 0.72 : 0.88 },
    },
    // ---- 6-Tier Precision Road Hierarchy (Footpaths -> Streets -> Tertiary/Links -> Secondary -> Primary -> Motorway) ----
    {
      id: 'chart-footways',
      type: 'line',
      source: 'geo-streets',
      filter: ['in', ['get', 'kind'], ['literal', ['footway', 'pedestrian', 'track']]],
      minzoom: 11.6,
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#9b7b5c',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11.6, 0.8, 14.5, 1.8],
        'line-dasharray': [1.8, 2.2],
        'line-opacity': 0.78,
      },
    },
    {
      id: 'chart-streets-casing',
      type: 'line',
      source: 'geo-streets',
      filter: ['in', ['get', 'kind'], ['literal', ['residential', 'unclassified', 'service']]],
      minzoom: 11.0,
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#c7beac',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11.0, 1.3, 14.5, 4.4],
        'line-opacity': 0.82,
      },
    },
    {
      id: 'chart-streets',
      type: 'line',
      source: 'geo-streets',
      filter: ['in', ['get', 'kind'], ['literal', ['residential', 'unclassified', 'service']]],
      minzoom: 11.0,
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11.0, 0.65, 14.5, 3.1],
        'line-opacity': 0.94,
      },
    },
    {
      id: 'chart-tertiary-casing',
      type: 'line',
      source: 'geo-streets',
      filter: ['in', ['get', 'kind'], ['literal', ['tertiary', 'tertiary_link', 'secondary_link', 'motorway_link']]],
      minzoom: 10.2,
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#aa9e88',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10.2, 1.6, 14, 5.2],
        'line-opacity': 0.88,
      },
    },
    {
      id: 'chart-tertiary',
      type: 'line',
      source: 'geo-streets',
      filter: ['in', ['get', 'kind'], ['literal', ['tertiary', 'tertiary_link', 'secondary_link', 'motorway_link']]],
      minzoom: 10.2,
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#fdfaf2',
        'line-width': ['interpolate', ['linear'], ['zoom'], 10.2, 0.9, 14, 3.6],
        'line-opacity': 0.96,
      },
    },
    {
      id: 'chart-roads-casing',
      type: 'line',
      source: 'geo-roads',
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'kind'], 'motorway', '#a65c19', 'primary', '#b88c42', 'secondary', '#8996a0', '#9f9686'],
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          9.5, ['match', ['get', 'kind'], 'motorway', 3.4, 'primary', 2.4, 'secondary', 1.7, 1.2],
          14, ['match', ['get', 'kind'], 'motorway', 8.8, 'primary', 6.4, 'secondary', 5.0, 3.8],
        ],
      },
    },
    {
      id: 'chart-roads',
      type: 'line',
      source: 'geo-roads',
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'kind'], 'motorway', '#f3a644', 'primary', '#fae08c', 'secondary', '#fffdf6', '#ffffff'],
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          9.5, ['match', ['get', 'kind'], 'motorway', 2.0, 'primary', 1.4, 'secondary', 0.95, 0.6],
          14, ['match', ['get', 'kind'], 'motorway', 6.2, 'primary', 4.4, 'secondary', 3.4, 2.4],
        ],
      },
    },
    {
      id: 'chart-motorway-center',
      type: 'line',
      source: 'geo-roads',
      filter: ['==', ['get', 'kind'], 'motorway'],
      minzoom: 12.2,
      layout: { visibility: vis(showVec) },
      paint: {
        'line-color': 'rgba(255, 250, 235, 0.72)',
        'line-width': 1.0,
        'line-dasharray': [5, 5],
      },
    },
    {
      id: 'chart-coast',
      type: 'line',
      source: 'geo-land',
      layout: { visibility: vis(showVec), 'line-join': 'round' },
      paint: { 'line-color': isTopo ? '#4c7f96' : '#6f9cb0', 'line-width': isTopo ? 1.3 : 1.0, 'line-opacity': 0.86 },
    },

    // ---- Shared Overlay Skeleton (Rail + Piers + Sat Arterial Overlay) ----
    {
      id: 'sat-roads',
      type: 'line',
      source: 'geo-roads',
      filter: ['in', ['get', 'kind'], ['literal', ['motorway', 'primary', 'secondary']]],
      layout: { visibility: vis(isSat), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': [
          'match',
          ['get', 'kind'],
          'motorway', 'rgba(243,167,71,0.78)',
          'primary', 'rgba(249,216,130,0.62)',
          'rgba(235,240,244,0.38)',
        ],
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          9.5, ['match', ['get', 'kind'], 'motorway', 1.3, 'primary', 0.9, 0.4],
          14, ['match', ['get', 'kind'], 'motorway', 3.4, 'primary', 2.4, 1.5],
        ],
      },
    },
    // Unmistakable Cartographic Railway (Hainan East Ring HSR: solid dark track + white sleepers)
    {
      id: 'shared-rail-bed',
      type: 'line',
      source: 'geo-rail',
      minzoom: 10.6,
      paint: {
        'line-color': isSat ? 'rgba(18, 32, 42, 0.82)' : '#52606b',
        'line-width': 2.6,
        'line-opacity': 0.72,
      },
    },
    {
      id: 'shared-rail',
      type: 'line',
      source: 'geo-rail',
      minzoom: 10.6,
      paint: {
        'line-color': isSat ? 'rgba(240,246,250,0.86)' : '#ffffff',
        'line-width': 1.4,
        'line-dasharray': [5, 5],
        'line-opacity': 0.88,
      },
    },
    {
      id: 'shared-piers',
      type: 'line',
      source: 'geo-piers',
      minzoom: 11.6,
      paint: {
        'line-color': isSat ? 'rgba(248,238,214,0.86)' : '#7f6e5b',
        'line-width': 2.2,
      },
    },

    // ---- Native Local-Font Symbols (Roads & Place Names, 0 HTTP Glyph requests!) ----
    {
      id: 'road-labels',
      type: 'symbol',
      source: 'geo-road-labels',
      minzoom: 10.6,
      layout: {
        'symbol-placement': 'line',
        'text-field': ['get', 'name'],
        'text-font': ['PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', 'sans-serif'],
        'text-size': ['match', ['get', 'tier'], 0, 11.5, 10.5],
        'text-max-angle': 30,
        'symbol-spacing': 320,
      },
      paint: {
        'text-color': isSat ? '#f7e7b8' : '#2f404c',
        'text-halo-color': isSat ? 'rgba(9,20,28,0.88)' : 'rgba(255,255,255,0.92)',
        'text-halo-width': 1.6,
      },
    },
    {
      id: 'place-labels',
      type: 'symbol',
      source: 'geo-place-labels',
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', 'sans-serif'],
        'text-size': ['match', ['get', 'kind'], 'sea', 13, 'water', 11.5, 'town', 11.5, 10.5],
        'text-line-height': 1.18,
        'text-allow-overlap': false,
        'text-padding': 4,
      },
      filter: ['<=', ['get', 'minZ'], ['zoom']],
      paint: {
        'text-color': isSat
          ? ['match', ['get', 'kind'], 'sea', '#9bd2e3', 'water', '#b6e6f5', '#f7f2e8']
          : ['match', ['get', 'kind'], 'sea', '#2e6980', 'water', '#25667d', 'peak', '#5a6354', '#33424c'],
        'text-halo-color': isSat ? 'rgba(8,22,32,0.86)' : 'rgba(248,245,238,0.92)',
        'text-halo-width': 1.5,
      },
    },

    // ---- Diurnal Coastal Illumination (Lighthouse Beams, City Lights, 18:08 Raft Lanterns) ----
    {
      id: 'diurnal-beams-fill',
      type: 'fill',
      source: 'diurnal-beams',
      paint: {
        'fill-color': '#ffe79e',
        'fill-opacity': ['get', 'opacity'],
      },
    },
    {
      id: 'diurnal-city-glow',
      type: 'circle',
      source: 'diurnal-city',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.5, 16, 13.5, 34],
        'circle-color': '#ffbb55',
        'circle-blur': 1.0,
        'circle-opacity': ['*', ['get', 'glow'], 0.28],
      },
    },
    {
      id: 'diurnal-city-core',
      type: 'circle',
      source: 'diurnal-city',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.5, 3.2, 13.5, 6.5],
        'circle-color': '#ffe8a8',
        'circle-blur': 0.35,
        'circle-opacity': ['*', ['get', 'glow'], 0.72],
      },
    },
    // Velvet deep-indigo lagoon backdrop spotlight when Xincun lanterns ignite (makes golden strokes pop crisply!)
    {
      id: 'diurnal-lagoon-velvet',
      type: 'circle',
      source: 'diurnal-raft-water',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.8, 3, 12, 8, 14, 18, 15.8, 28],
        'circle-color': '#041c30',
        'circle-blur': 0.95,
        'circle-opacity': ['*', ['get', 'glow'], 0.48],
      },
    },
    // Organic Drifting Xincun Harbour Firefly-Lanterns (warm champagne/amber/coral hues, crisp zoom scaling)
    {
      id: 'diurnal-raft-water',
      type: 'circle',
      source: 'diurnal-raft-water',
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.8, 1.2, 12, 2.5, 14, 5.6, 15.8, 8.6],
        'circle-color': '#ff7b00',
        'circle-blur': 0.85,
        'circle-opacity': ['*', ['get', 'glow'], 0.44],
      },
    },
    {
      id: 'diurnal-raft-halo',
      type: 'circle',
      source: 'diurnal-lanterns',
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          9.8, ['case', ['==', ['get', 'lit'], 1], 1.1, 0.55],
          12.0, ['case', ['==', ['get', 'lit'], 1], 2.3, 1.1],
          14.0, ['case', ['==', ['get', 'lit'], 1], 4.8, 2.2],
          15.8, ['case', ['==', ['get', 'lit'], 1], 6.8, 3.2],
        ],
        'circle-color': ['match', ['get', 'hue'], 2, '#ff7340', 1, '#ffa828', '#ffd166'],
        'circle-blur': 0.55,
        'circle-opacity': ['case', ['==', ['get', 'lit'], 1], ['*', ['get', 'glow'], 0.9], ['*', ['get', 'glow'], 0.32]],
      },
    },
    {
      id: 'diurnal-raft-core',
      type: 'circle',
      source: 'diurnal-lanterns',
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          9.8, ['case', ['==', ['get', 'lit'], 1], 0.72, 0.35],
          12.0, ['case', ['==', ['get', 'lit'], 1], 1.5, 0.7],
          14.0, ['case', ['==', ['get', 'lit'], 1], 2.65, 1.15],
          15.8, ['case', ['==', ['get', 'lit'], 1], 3.6, 1.6],
        ],
        'circle-color': ['match', ['get', 'hue'], 2, '#ffe4cf', 1, '#fff4cc', '#fffff2'],
        'circle-stroke-color': ['match', ['get', 'hue'], 2, '#e85d2a', '#ff7b00'],
        'circle-stroke-width': [
          'interpolate', ['linear'], ['zoom'],
          10.0, ['case', ['==', ['get', 'lit'], 1], 0.12, 0],
          14.0, ['case', ['==', ['get', 'lit'], 1], 0.7, 0],
          15.8, ['case', ['==', ['get', 'lit'], 1], 0.95, 0],
        ],
        'circle-opacity': ['case', ['==', ['get', 'lit'], 1], ['min', 1, ['*', ['get', 'glow'], 1.4]], ['*', ['get', 'glow'], 0.45]],
      },
    },

    // ---- Fading Removed Route Ghost (when user edits itinerary) ----
    {
      id: 'fading-legs-line',
      type: 'line',
      source: 'fading-legs',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'wet'], 1], '#38bdf8', '#f97316'],
        'line-width': 4.2,
        'line-dasharray': [2.5, 2.5],
        'line-opacity': 0,
      },
    },

    // ---- Itinerary Route Legs (Passed = SOLID, Upcoming = DASHED, Active = TOP-MOST!) ----
    {
      id: 'legs-other-casing',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 0], ['==', ['get', 'active'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? 'rgba(8,22,32,0.4)' : 'rgba(255,255,255,0.45)',
        'line-width': 3.6,
        'line-opacity': 0.22,
      },
    },
    {
      id: 'legs-other',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 0], ['==', ['get', 'active'], 0], ['==', ['get', 'passed'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'wet'], 1], isSat ? '#5ff0f0' : '#006e6a', '#d94d2b'],
        'line-width': 2.0,
        'line-opacity': 0.24,
      },
    },
    {
      id: 'legs-other-future',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 0], ['==', ['get', 'active'], 0], ['==', ['get', 'passed'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'wet'], 1], isSat ? '#5ff0f0' : '#006e6a', isSat ? '#ffe999' : '#1b4965'],
        'line-width': 1.8,
        'line-dasharray': [3, 3],
        'line-opacity': 0.22,
      },
    },
    {
      id: 'legs-casing',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? 'rgba(8,22,32,0.78)' : 'rgba(255,250,240,0.88)',
        'line-width': 5.6,
        'line-opacity': 0.88,
      },
    },
    {
      id: 'legs-road',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0], ['==', ['get', 'wet'], 0], ['==', ['get', 'straightEst'], 0], ['==', ['get', 'passed'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#d94d2b',
        'line-width': 3.4,
        'line-opacity': 0.96,
      },
    },
    {
      id: 'legs-road-future',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0], ['==', ['get', 'wet'], 0], ['==', ['get', 'straightEst'], 0], ['==', ['get', 'passed'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#ffcf62' : '#073958',
        'line-width': 3.0,
        'line-dasharray': [3.4, 2.6],
        'line-opacity': 0.9,
      },
    },
    {
      id: 'legs-straight-est',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0], ['==', ['get', 'straightEst'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#ffd480' : '#7b6b54',
        'line-width': 2.6,
        'line-dasharray': [2, 3],
        'line-opacity': 0.9,
      },
    },
    {
      id: 'legs-wet-passed',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0], ['==', ['get', 'wet'], 1], ['==', ['get', 'passed'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#5ff0f0' : '#006e6a',
        'line-width': 3.4,
        'line-opacity': 0.96,
      },
    },
    {
      id: 'legs-wet',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0], ['==', ['get', 'wet'], 1], ['==', ['get', 'passed'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#5ff0f0' : '#006e6a',
        'line-width': 3.0,
        'line-dasharray': [4, 2.5],
        'line-opacity': 0.94,
      },
    },

    // ---- TOP-MOST Active Leg (Splits cleanly: Passed = SOLID, Upcoming = DASHED) ----
    {
      id: 'legs-active-glow',
      type: 'line',
      source: 'route-legs',
      filter: ['==', ['get', 'active'], 1],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'wet'], 1], '#22d3ee', '#ff5733'],
        'line-width': 13,
        'line-opacity': isSat ? 0.34 : 0.24,
        'line-blur': 4,
      },
    },
    {
      id: 'legs-active-casing',
      type: 'line',
      source: 'route-legs',
      filter: ['==', ['get', 'active'], 1],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#fffaf0',
        'line-width': 8.2,
        'line-opacity': 0.96,
      },
    },
    {
      id: 'legs-active-road',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'active'], 1], ['==', ['get', 'wet'], 0], ['==', ['get', 'passed'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#d94d2b',
        'line-width': 5.2,
        'line-opacity': 1,
      },
    },
    {
      id: 'legs-active-road-future',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'active'], 1], ['==', ['get', 'wet'], 0], ['==', ['get', 'passed'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#d94d2b',
        'line-width': 4.4,
        'line-dasharray': [3.2, 2.2],
        'line-opacity': 0.92,
      },
    },
    {
      id: 'legs-active-wet-passed',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'active'], 1], ['==', ['get', 'wet'], 1], ['==', ['get', 'passed'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#38f8f8' : '#006e6a',
        'line-width': 5.0,
        'line-opacity': 1,
      },
    },
    {
      id: 'legs-active-wet',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'active'], 1], ['==', ['get', 'wet'], 1], ['==', ['get', 'passed'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#38f8f8' : '#008c87',
        'line-width': 4.6,
        'line-dasharray': [4, 2.2],
        'line-opacity': 0.95,
      },
    },

    // ---- Interactive Hover Highlight & Click Water Ripple ----
    {
      id: 'click-ripple-ring',
      type: 'circle',
      source: 'click-ripple',
      paint: {
        'circle-radius': 14,
        'circle-color': 'rgba(217, 77, 43, 0)',
        'circle-stroke-color': '#d94d2b',
        'circle-stroke-width': 2.5,
        'circle-stroke-opacity': 0,
      },
    },
    {
      id: 'hover-target-glow',
      type: 'circle',
      source: 'hover-target',
      paint: {
        'circle-radius': 24,
        'circle-color': '#ffcf62',
        'circle-opacity': 0.28,
        'circle-stroke-color': '#d94d2b',
        'circle-stroke-width': 2.2,
        'circle-stroke-opacity': 0.9,
      },
    },

    // ---- Curated Extra POIs (Subtle secondary layer so active itinerary remains focal) ----
    {
      id: 'pois-circle',
      type: 'circle',
      source: 'extra-pois',
      minzoom: 11.4,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 11.4, 2.2, 12.8, 3.6, 14.5, 5.8],
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#fffdf8',
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 11.4, 0.7, 13.5, 1.3],
        'circle-opacity': ['case', ['==', ['get', 'inPlan'], 1], 0.2, 0.58],
      },
    },
    {
      id: 'pois-label',
      type: 'symbol',
      source: 'extra-pois',
      minzoom: 12.8,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', 'sans-serif'],
        'text-size': ['interpolate', ['linear'], ['zoom'], 12.8, 9.2, 14.5, 10.6],
        'text-offset': [0, 1.1],
        'text-anchor': 'top',
        'text-padding': 6,
        'text-allow-overlap': false,
        'text-optional': true,
      },
      paint: {
        'text-color': isSat ? '#e4dfd0' : '#3a4f5c',
        'text-halo-color': isSat ? 'rgba(9,22,32,0.84)' : 'rgba(255,253,248,0.88)',
        'text-halo-width': 1.4,
        'text-opacity': 0.72,
      },
    },

    // ---- Itinerary Stops & Gates (Zoom-Adaptive Vintage Enamel Badge Pin Style) ----
    {
      id: 'stops-halo',
      type: 'circle',
      source: 'route-stops',
      filter: ['==', ['get', 'active'], 1],
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 9.5, 11.5, 11.8, 16, 14, 22],
        'circle-color': '#d94d2b',
        'circle-opacity': 0.24,
      },
    },
    {
      id: 'stops-enamel-rim',
      type: 'circle',
      source: 'route-stops',
      filter: ['!=', ['get', 'kind'], 'gate'],
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          9.5, ['case', ['==', ['get', 'active'], 1], 9.2, 7.2],
          11.6, ['case', ['==', ['get', 'active'], 1], 12.6, 10.4],
          14.0, ['case', ['==', ['get', 'active'], 1], 16.0, 13.4],
        ],
        'circle-color': '#fffaf0',
        'circle-stroke-color': ['case', ['==', ['get', 'active'], 1], '#d94d2b', '#073958'],
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9.5, 0.9, 13.5, 1.5],
        'circle-opacity': ['case', ['==', ['get', 'sameDay'], 1], 0.98, 0.55],
      },
    },
    {
      id: 'stops-circle',
      type: 'circle',
      source: 'route-stops',
      paint: {
        'circle-radius': [
          'interpolate', ['linear'], ['zoom'],
          9.5, ['case', ['==', ['get', 'kind'], 'gate'], 3.8, ['==', ['get', 'active'], 1], 7.0, 5.4],
          11.6, ['case', ['==', ['get', 'kind'], 'gate'], 5.8, ['==', ['get', 'active'], 1], 10.0, 8.0],
          14.0, ['case', ['==', ['get', 'kind'], 'gate'], 8.0, ['==', ['get', 'active'], 1], 12.8, 10.6],
        ],
        'circle-color': [
          'case',
          ['==', ['get', 'active'], 1], '#d94d2b',
          ['==', ['get', 'kind'], 'night'], '#5b4b8a',
          ['==', ['get', 'kind'], 'gate'], '#006e6a',
          ['==', ['get', 'passed'], 1], '#b85a3a',
          '#073958',
        ],
        'circle-stroke-color': '#ffcf62',
        'circle-stroke-width': ['interpolate', ['linear'], ['zoom'], 9.5, 0.9, 13.5, 1.8],
        'circle-opacity': ['case', ['==', ['get', 'active'], 1], 1, ['==', ['get', 'sameDay'], 1], 0.96, 0.42],
      },
    },
    {
      id: 'stops-no',
      type: 'symbol',
      source: 'route-stops',
      layout: {
        'text-field': ['get', 'no'],
        'text-font': ['OffshoreMono', 'PingFang SC', 'Microsoft YaHei UI', 'sans-serif'],
        'text-size': [
          'interpolate', ['linear'], ['zoom'],
          9.5, ['case', ['==', ['get', 'kind'], 'gate'], 5.5, 6.8],
          11.6, ['case', ['==', ['get', 'kind'], 'gate'], 7.5, 8.8],
          14.0, ['case', ['==', ['get', 'kind'], 'gate'], 9.0, 10.6],
        ],
        'text-allow-overlap': true,
      },
      paint: { 'text-color': '#ffffff' },
    },
    {
      id: 'stops-label',
      type: 'symbol',
      source: 'route-stops',
      filter: ['!=', ['get', 'kind'], 'gate'],
      layout: {
        'symbol-sort-key': ['case', ['==', ['get', 'active'], 1], 0, ['==', ['get', 'sameDay'], 1], 1, 2],
        'text-field': ['get', 'title'],
        'text-font': ['PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', 'sans-serif'],
        'text-size': [
          'interpolate', ['linear'], ['zoom'],
          9.5, ['case', ['==', ['get', 'active'], 1], 10.8, 9.2],
          12.0, ['case', ['==', ['get', 'active'], 1], 12.6, 10.8],
          14.5, ['case', ['==', ['get', 'active'], 1], 13.8, 11.8],
        ],
        'text-offset': [0, 1.35],
        'text-anchor': 'top',
        'text-line-height': 1.15,
        'text-padding': 6,
        'text-allow-overlap': false,
        'text-optional': true,
      },
      paint: {
        'text-color': isSat ? '#fff9ee' : '#182b36',
        'text-halo-color': isSat ? 'rgba(9,22,32,0.92)' : 'rgba(255,253,248,0.94)',
        'text-halo-width': 1.8,
        'text-opacity': ['case', ['==', ['get', 'active'], 1], 1, ['==', ['get', 'sameDay'], 1], 0.94, 0.4],
      },
    },

    // ---- Roommate Map Tips ----
    {
      id: 'roommate-notes-label',
      type: 'symbol',
      source: 'roommate-notes',
      filter: ['<=', ['get', 'minZ'], ['zoom']],
      layout: {
        'text-field': ['get', 'text'],
        'text-font': ['PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', 'sans-serif'],
        'text-size': 10.5,
        'text-max-width': 14,
        'text-allow-overlap': false,
        'text-padding': 6,
      },
      paint: {
        'text-color': isSat ? '#ffe9a8' : '#7c3214',
        'text-halo-color': isSat ? 'rgba(12,24,34,0.92)' : 'rgba(255,248,225,0.96)',
        'text-halo-width': 2.2,
      },
    },

    // ---- Interactive Distance Ruler ----
    {
      id: 'ruler-line',
      type: 'line',
      source: 'ruler-lines',
      paint: {
        'line-color': '#d94d2b',
        'line-width': 2.6,
        'line-dasharray': [3, 2],
      },
    },
    {
      id: 'ruler-points',
      type: 'circle',
      source: 'ruler-points',
      filter: ['==', ['get', 'kind'], 'end'],
      paint: {
        'circle-radius': 6,
        'circle-color': '#d94d2b',
        'circle-stroke-color': '#ffffff',
        'circle-stroke-width': 2,
      },
    },
    {
      id: 'ruler-label',
      type: 'symbol',
      source: 'ruler-points',
      filter: ['==', ['get', 'kind'], 'mid'],
      layout: {
        'text-field': ['get', 'label'],
        'text-font': ['PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei UI', 'Microsoft YaHei', 'Noto Sans SC', 'sans-serif'],
        'text-size': 12,
        'text-offset': [0, -1.1],
        'text-allow-overlap': true,
      },
      paint: {
        'text-color': '#ffffff',
        'text-halo-color': '#0b2634',
        'text-halo-width': 2.4,
      },
    },
  ];

  return { version: 8, sources, layers };
}
