import type { StyleSpecification } from 'maplibre-gl';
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
export const TOPO_LAYER_IDS = ['bm-topo', 'bm-topoCore'] as const;
export const CHART_ONLY_IDS = [
  'chart-bathy-outer',
  'chart-bathy-inner',
  'chart-land',
  'chart-relief',
] as const;
// Crisp vector skeleton rendered in BOTH Chart and Topo modes so Topo never relies on blurry raster labels!
export const VECTOR_OVERLAY_IDS = [
  'chart-landcover',
  'chart-water',
  'chart-water-rim',
  'chart-rivers',
  'chart-buildings',
  'chart-streets',
  'chart-roads-casing',
  'chart-roads',
  'chart-coast',
] as const;
export const CHART_VECTOR_IDS = [...CHART_ONLY_IDS, ...VECTOR_OVERLAY_IDS] as const;

export interface UnifiedStyleOptions {
  allowOnlineHd?: boolean;
  onlineHdEnabled?: boolean;
}

/**
 * Single unified MapLibre GL Style (no `glyphs` -> native local WOFF2 CJK rendering via MapLibre 5.11+!).
 * Switching basemaps only flips layer visibility (<1 ms), never rebuilding the WebGL style.
 */
export function buildUnifiedStyle(
  staticGeo: StaticGeoJsonBundle,
  basemaps: BasemapBundle,
  initialMode: BasemapMode,
  opts: UnifiedStyleOptions = {}
): StyleSpecification {
  const allowOnlineHd = Boolean(opts.allowOnlineHd);
  const onlineHdEnabled = allowOnlineHd && Boolean(opts.onlineHdEnabled);

  const sources: StyleSpecification['sources'] = {
    'geo-land': { type: 'geojson', data: staticGeo.land },
    'geo-water': { type: 'geojson', data: staticGeo.water },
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
  };

  for (const [k, v] of Object.entries(basemaps)) {
    sources[`src-${k}`] = {
      type: 'image',
      url: v.url,
      coordinates: boundsToQuad(v.bounds),
    };
  }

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
    ...(['sat', 'satCore', 'satHub', 'satTown', 'satQingshui', 'satFjz'] as const)
      .filter((k) => basemaps[k])
      .map((k) => ({
        id: `bm-${k}`,
        type: 'raster' as const,
        source: `src-${k}`,
        minzoom: k === 'sat' ? 0 : k === 'satCore' ? 10.3 : k === 'satFjz' ? 12.0 : 11.6,
        layout: { visibility: vis(isSat) },
        paint: { 'raster-fade-duration': 0 },
      })),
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
    ...(['topo', 'topoCore'] as const)
      .filter((k) => basemaps[k])
      .map((k) => ({
        id: `bm-${k}`,
        type: 'raster' as const,
        source: `src-${k}`,
        minzoom: k === 'topo' ? 0 : 10.3,
        layout: { visibility: vis(isTopo) },
        paint: { 'raster-fade-duration': 0, 'raster-contrast': 0.12 },
      })),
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

    // ---- Editorial Vector Nautical Chart + Topo Relief Vector Overlay ----
    {
      id: 'chart-bathy-outer',
      type: 'line',
      source: 'geo-land',
      layout: { visibility: vis(isChart), 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#abd7e5', 'line-width': 22, 'line-opacity': 0.24 },
    },
    {
      id: 'chart-bathy-inner',
      type: 'line',
      source: 'geo-land',
      layout: { visibility: vis(isChart), 'line-join': 'round', 'line-cap': 'round' },
      paint: { 'line-color': '#88c5d8', 'line-width': 8, 'line-opacity': 0.36 },
    },
    {
      id: 'chart-land',
      type: 'fill',
      source: 'geo-land',
      layout: { visibility: vis(isChart) },
      paint: { 'fill-color': '#f3efe6' },
    },
    ...(basemaps.topo
      ? [
          {
            id: 'chart-relief',
            type: 'raster' as const,
            source: 'src-topo',
            layout: { visibility: vis(isChart) },
            paint: { 'raster-opacity': 0.26, 'raster-fade-duration': 0 },
          },
        ]
      : []),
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
      minzoom: 12.2,
      layout: { visibility: vis(showVec) },
      paint: { 'fill-color': '#dcd2be', 'fill-outline-color': '#b7ac97', 'fill-opacity': isTopo ? 0.72 : 0.85 },
    },
    {
      id: 'chart-streets',
      type: 'line',
      source: 'geo-streets',
      minzoom: 11.4,
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ffffff',
        'line-width': ['interpolate', ['linear'], ['zoom'], 11.4, 0.9, 14, 2.6],
        'line-opacity': 0.85,
      },
    },
    {
      id: 'chart-roads-casing',
      type: 'line',
      source: 'geo-roads',
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'kind'], 'motorway', '#b56c20', 'primary', '#bd9650', '#a9a090'],
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          9.5, ['match', ['get', 'kind'], 'motorway', 2.8, 'primary', 2.0, 1.0],
          14, ['match', ['get', 'kind'], 'motorway', 7.2, 'primary', 5.2, 3.6],
        ],
      },
    },
    {
      id: 'chart-roads',
      type: 'line',
      source: 'geo-roads',
      layout: { visibility: vis(showVec), 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['match', ['get', 'kind'], 'motorway', '#f3a747', 'primary', '#f8d882', '#ffffff'],
        'line-width': [
          'interpolate',
          ['linear'],
          ['zoom'],
          9.5, ['match', ['get', 'kind'], 'motorway', 1.6, 'primary', 1.1, 0.5],
          14, ['match', ['get', 'kind'], 'motorway', 4.8, 'primary', 3.4, 2.2],
        ],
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
    {
      id: 'shared-rail',
      type: 'line',
      source: 'geo-rail',
      minzoom: 10.5,
      paint: {
        'line-color': isSat ? 'rgba(235,244,248,0.72)' : '#7b7466',
        'line-width': 1.4,
        'line-dasharray': [4, 4],
      },
    },
    {
      id: 'shared-piers',
      type: 'line',
      source: 'geo-piers',
      minzoom: 12.2,
      paint: {
        'line-color': isSat ? 'rgba(248,238,214,0.82)' : '#8a7e6e',
        'line-width': 2.0,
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
        'text-font': ['OffshoreSC', 'sans-serif'],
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
        'text-font': ['OffshoreSC', 'sans-serif'],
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

    // ---- Itinerary Route Legs (Strict Z-Order: other-day -> same-day -> TOP-MOST active leg!) ----
    {
      id: 'legs-other-casing',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 0], ['==', ['get', 'active'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? 'rgba(8,22,32,0.55)' : 'rgba(255,255,255,0.65)',
        'line-width': 4.4,
        'line-opacity': 0.34,
      },
    },
    {
      id: 'legs-other',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 0], ['==', ['get', 'active'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'wet'], 1], isSat ? '#5ff0f0' : '#0e7c7b', isSat ? '#ffe999' : '#2e5769'],
        'line-width': 2.4,
        'line-opacity': 0.36,
      },
    },
    {
      id: 'legs-casing',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? 'rgba(8,22,32,0.78)' : 'rgba(255,255,255,0.86)',
        'line-width': 5.6,
        'line-opacity': 0.88,
      },
    },
    {
      id: 'legs-road',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0], ['==', ['get', 'wet'], 0], ['==', ['get', 'straightEst'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': ['case', ['==', ['get', 'passed'], 1], '#d96b43', isSat ? '#ffe999' : '#2e5769'],
        'line-width': 3.1,
        'line-opacity': 0.94,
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
      id: 'legs-wet',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'sameDay'], 1], ['==', ['get', 'active'], 0], ['==', ['get', 'wet'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#5ff0f0' : '#0e7c7b',
        'line-width': 3.0,
        'line-dasharray': [4, 2.5],
        'line-opacity': 0.94,
      },
    },

    // ---- TOP-MOST Active Leg (ALWAYS rendered above all roads, inactive legs, and labels!) ----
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
        'line-color': isSat ? '#ffffff' : '#ffffff',
        'line-width': 8.2,
        'line-opacity': 0.96,
      },
    },
    {
      id: 'legs-active-road',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'active'], 1], ['==', ['get', 'wet'], 0]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': '#ff4d26',
        'line-width': 5.0,
        'line-opacity': 1,
      },
    },
    {
      id: 'legs-active-wet',
      type: 'line',
      source: 'route-legs',
      filter: ['all', ['==', ['get', 'active'], 1], ['==', ['get', 'wet'], 1]],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': isSat ? '#38f8f8' : '#0891b2',
        'line-width': 4.8,
        'line-dasharray': [4, 2.2],
        'line-opacity': 1,
      },
    },

    // ---- Itinerary Stops & Gates ----
    {
      id: 'stops-halo',
      type: 'circle',
      source: 'route-stops',
      filter: ['==', ['get', 'active'], 1],
      paint: {
        'circle-radius': 17,
        'circle-color': '#e65532',
        'circle-opacity': 0.25,
      },
    },
    {
      id: 'stops-circle',
      type: 'circle',
      source: 'route-stops',
      paint: {
        'circle-radius': [
          'case',
          ['==', ['get', 'kind'], 'gate'], 7,
          ['==', ['get', 'active'], 1], 12.5,
          10,
        ],
        'circle-color': [
          'case',
          ['==', ['get', 'active'], 1], '#d94d2b',
          ['==', ['get', 'kind'], 'gate'], '#0e7c7b',
          ['==', ['get', 'passed'], 1], '#c96f4b',
          '#173c4d',
        ],
        'circle-stroke-color': '#fffbf4',
        'circle-stroke-width': ['case', ['==', ['get', 'active'], 1], 2.5, 1.8],
        'circle-opacity': ['case', ['==', ['get', 'sameDay'], 1], 1, 0.55],
      },
    },
    {
      id: 'stops-no',
      type: 'symbol',
      source: 'route-stops',
      layout: {
        'text-field': ['get', 'no'],
        'text-font': ['OffshoreMono', 'OffshoreSC', 'sans-serif'],
        'text-size': ['case', ['==', ['get', 'kind'], 'gate'], 9, 10],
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
        'text-field': ['get', 'title'],
        'text-font': ['OffshoreSC', 'sans-serif'],
        'text-size': ['case', ['==', ['get', 'active'], 1], 12.5, 11],
        'text-offset': [0, 1.45],
        'text-anchor': 'top',
        'text-line-height': 1.15,
        'text-allow-overlap': false,
        'text-optional': true,
      },
      paint: {
        'text-color': isSat ? '#fff9ee' : '#182b36',
        'text-halo-color': isSat ? 'rgba(9,22,32,0.92)' : 'rgba(255,253,248,0.94)',
        'text-halo-width': 1.8,
        'text-opacity': ['case', ['==', ['get', 'sameDay'], 1], 1, 0.55],
      },
    },

    // ---- Curated Extra POIs (Dining / Pier / Beach / Utility / Hospital) ----
    {
      id: 'pois-circle',
      type: 'circle',
      source: 'extra-pois',
      minzoom: 10.2,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 10.2, 4.5, 13.5, 7],
        'circle-color': ['get', 'color'],
        'circle-stroke-color': '#fffdf8',
        'circle-stroke-width': 1.6,
        'circle-opacity': ['case', ['==', ['get', 'inPlan'], 1], 0.35, 0.92],
      },
    },
    {
      id: 'pois-label',
      type: 'symbol',
      source: 'extra-pois',
      minzoom: 11.4,
      layout: {
        'text-field': ['get', 'name'],
        'text-font': ['OffshoreSC', 'sans-serif'],
        'text-size': 10.5,
        'text-offset': [0, 1.1],
        'text-anchor': 'top',
        'text-allow-overlap': false,
        'text-optional': true,
      },
      paint: {
        'text-color': isSat ? '#f2ede0' : '#2a3d49',
        'text-halo-color': isSat ? 'rgba(9,22,32,0.88)' : 'rgba(255,253,248,0.92)',
        'text-halo-width': 1.5,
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
        'text-font': ['OffshoreSC', 'sans-serif'],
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
        'text-font': ['OffshoreSC', 'sans-serif'],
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
