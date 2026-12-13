import type { Feature, FeatureCollection, LineString, Point, Polygon } from 'geojson';
import type { ChainItem, Lang, Poi, UnpackedGeo } from '../core/types';
import { dayOf } from '../core/time';
import { haversineKm } from '../core/geo';
import { POI_CATEGORIES, ROOMMATE_NOTES, rulerEstimate } from '../core/studio';

export const PLACE_LABELS: { zh: string; en: string; at: [number, number]; kind: 'water' | 'sea' | 'town' | 'pen' | 'peak'; minZ: number }[] = [
  { zh: '新村潟湖', en: 'Xincun Lagoon', at: [109.997, 18.414], kind: 'water', minZ: 10 },
  { zh: '黎安潟湖', en: "Li'an Lagoon", at: [110.068, 18.431], kind: 'water', minZ: 10 },
  { zh: '南湾半岛', en: 'Nanwan Peninsula', at: [109.952, 18.381], kind: 'pen', minZ: 10.5 },
  { zh: '黎安半岛', en: "Li'an Peninsula", at: [110.048, 18.378], kind: 'pen', minZ: 10.5 },
  { zh: '陵水县城', en: 'Lingshui', at: [110.028, 18.512], kind: 'town', minZ: 9.5 },
  { zh: '南 海', en: 'South China Sea', at: [110.13, 18.33], kind: 'sea', minZ: 9 },
  { zh: '清水湾', en: 'Qingshui Bay', at: [109.895, 18.395], kind: 'water', minZ: 10.5 },
  { zh: '香水湾', en: 'Xiangshui Bay', at: [110.155, 18.565], kind: 'water', minZ: 10.5 },
  { zh: '土福湾', en: 'Tufu Bay', at: [109.785, 18.375], kind: 'water', minZ: 10.5 },
  { zh: '英州镇', en: 'Yingzhou', at: [109.864, 18.425], kind: 'town', minZ: 11 },
  { zh: '新村镇', en: 'Xincun', at: [109.974, 18.422], kind: 'town', minZ: 11.5 },
  { zh: '赤岭村', en: 'Chiling', at: [109.819, 18.392], kind: 'town', minZ: 11.5 },
  { zh: '双帆石', en: 'Shuangfan Rocks', at: [110.141, 18.436], kind: 'pen', minZ: 11.2 },
  { zh: '日月湾', en: 'Riyue Bay', at: [110.275, 18.625], kind: 'water', minZ: 10.2 },
  { zh: '▲ 吊罗山', en: 'Diaoluoshan', at: [109.895, 18.705], kind: 'peak', minZ: 9.8 },
  { zh: '▲ 牛岭', en: 'Niuling Ridge', at: [110.175, 18.604], kind: 'peak', minZ: 11.2 },
  { zh: '陵水河', en: 'Lingshui River', at: [110.036, 18.506], kind: 'water', minZ: 12 },
];

export interface StaticGeoJsonBundle {
  land: FeatureCollection<Polygon>;
  water: FeatureCollection<Polygon>;
  landcover: FeatureCollection<Polygon>;
  buildings: FeatureCollection<Polygon>;
  rivers: FeatureCollection<LineString>;
  piers: FeatureCollection<LineString>;
  roads: FeatureCollection<LineString>;
  streets: FeatureCollection<LineString>;
  rail: FeatureCollection<LineString>;
  roadLabels: FeatureCollection<LineString>;
  placeLabels: FeatureCollection<Point>;
}

const fc = <G extends Polygon | LineString | Point>(features: Feature<G>[]): FeatureCollection<G> => ({
  type: 'FeatureCollection',
  features,
});

function closeRing(pts: [number, number][]): [number, number][] {
  if (pts.length < 3) return pts;
  const a = pts[0], b = pts[pts.length - 1];
  return a[0] === b[0] && a[1] === b[1] ? pts : [...pts, a];
}

export function buildStaticGeoJson(geo: UnpackedGeo, lang: Lang): StaticGeoJsonBundle {
  const land: Feature<Polygon>[] = geo.land
    .filter((f) => f.r.length && f.r[0].length >= 3)
    .map((f) => ({
      type: 'Feature',
      properties: { kind: f.k },
      geometry: { type: 'Polygon', coordinates: f.r.map(closeRing) },
    }));

  const water: Feature<Polygon>[] = geo.water
    .filter((f) => f.r.length && f.r[0].length >= 3)
    .map((f) => ({
      type: 'Feature',
      properties: { kind: f.k, name: f.n || '' },
      geometry: { type: 'Polygon', coordinates: f.r.map(closeRing) },
    }));

  const landcover: Feature<Polygon>[] = [];
  const pushCover = (rings: [number, number][][], kind: string) => {
    for (const r of rings) {
      if (r.length < 3) continue;
      landcover.push({
        type: 'Feature',
        properties: { kind },
        geometry: { type: 'Polygon', coordinates: [closeRing(r)] },
      });
    }
  };
  pushCover(geo.detail.urban, 'urban');
  pushCover(geo.detail.greens, 'green');
  pushCover(geo.detail.aqua, 'aqua');
  pushCover(geo.detail.beaches, 'beach');

  const buildings: Feature<Polygon>[] = geo.detail.buildings
    .filter((r) => r.length >= 3)
    .map((r) => ({
      type: 'Feature',
      properties: {},
      geometry: { type: 'Polygon', coordinates: [closeRing(r)] },
    }));

  const rivers: Feature<LineString>[] = geo.detail.rivers
    .filter((r) => r.c.length >= 2)
    .map((r) => ({ type: 'Feature', properties: { kind: r.k }, geometry: { type: 'LineString', coordinates: r.c } }));

  const piers: Feature<LineString>[] = geo.detail.piers
    .filter((r) => r.c.length >= 2)
    .map((r) => ({ type: 'Feature', properties: { closed: r.cl }, geometry: { type: 'LineString', coordinates: r.c } }));

  const roads: Feature<LineString>[] = geo.roads
    .filter((r) => r.c.length >= 2)
    .map((r) => ({ type: 'Feature', properties: { kind: r.k }, geometry: { type: 'LineString', coordinates: r.c } }));

  const streets: Feature<LineString>[] = geo.detail.streets
    .filter((r) => r.c.length >= 2)
    .map((r) => ({
      type: 'Feature',
      properties: { kind: r.k, name: r.n || '' },
      geometry: { type: 'LineString', coordinates: r.c },
    }));

  const rail: Feature<LineString>[] = geo.rail
    .filter((r) => r.c.length >= 2)
    .map((r) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: r.c } }));

  const roadLabels: Feature<LineString>[] = [];
  for (const r of geo.detail.roadNames) {
    if (!r.n || r.n === '规划路' || r.c.length < 2) continue;
    let label = r.n;
    let tier = 1;
    if (/G98|环线高速|环岛高速/.test(r.n)) { label = 'G98 环岛高速'; tier = 0; }
    else if (/G223|海榆东线/.test(r.n)) { label = 'G223'; tier = 0; }
    else if (/环岛旅游公路/.test(r.n)) { label = '环岛旅游公路'; tier = 0; }
    roadLabels.push({
      type: 'Feature',
      properties: { name: label, tier },
      geometry: { type: 'LineString', coordinates: r.c },
    });
  }

  const placeLabels: Feature<Point>[] = [
    ...PLACE_LABELS.map((p): Feature<Point> => ({
      type: 'Feature',
      properties: {
        name: lang === 'en' ? p.en : lang === 'bi' ? `${p.zh}\n${p.en}` : p.zh,
        kind: p.kind,
        minZ: p.minZ,
      },
      geometry: { type: 'Point', coordinates: p.at },
    })),
    ...geo.detail.peaks.map((pk): Feature<Point> => ({
      type: 'Feature',
      properties: { name: `▲ ${pk.n}${pk.ele ? ` ${pk.ele}m` : ''}`, kind: 'peak', minZ: 12.2 },
      geometry: { type: 'Point', coordinates: pk.c },
    })),
  ];

  return {
    land: fc(land),
    water: fc(water),
    landcover: fc(landcover),
    buildings: fc(buildings),
    rivers: fc(rivers),
    piers: fc(piers),
    roads: fc(roads),
    streets: fc(streets),
    rail: fc(rail),
    roadLabels: fc(roadLabels),
    placeLabels: fc(placeLabels),
  };
}

export function buildPlaceLabelsGeoJson(geo: UnpackedGeo, lang: Lang): FeatureCollection<Point> {
  return buildStaticGeoJson(geo, lang).placeLabels;
}

export function buildRouteGeoJson(
  chain: readonly ChainItem[],
  t: number,
  lang: Lang
): { legs: FeatureCollection<LineString>; stops: FeatureCollection<Point> } {
  const curDay = dayOf(t);
  const legFeatures: Feature<LineString>[] = [];
  const stopFeatures: Feature<Point>[] = [];

  // Determine the single active leg so it is ALWAYS highlighted on the top-most layer:
  // 1) If currently in transit on a leg, highlight that leg.
  // 2) If currently dwelling at a stop/gate/night, highlight its incoming leg (or outgoing leg at origin).
  let activeLegId = '';
  for (const it of chain) {
    if (it.type === 'leg' && t >= it.x.depart && t < it.x.arrive) {
      activeLegId = it.x.id;
      break;
    }
  }
  if (!activeLegId) {
    const curItem = chain.find((c) => t >= c.a && t < c.b) ?? chain[chain.length - 1];
    if (curItem && curItem.type !== 'leg') {
      const id = curItem.x.id;
      const incoming = chain.find((c) => c.type === 'leg' && c.x.to === id);
      const outgoing = chain.find((c) => c.type === 'leg' && c.x.from === id);
      const picked = incoming ?? outgoing;
      if (picked && picked.type === 'leg') activeLegId = picked.x.id;
    }
  }

  for (const it of chain) {
    if (it.type === 'leg' && it.x.coords.length >= 2) {
      const l = it.x;
      const wet = l.mode === 'ferry' || l.mode === 'cable';
      const straightEst = l.routed === false && !wet;
      const isActive = l.id === activeLegId;
      legFeatures.push({
        type: 'Feature',
        properties: {
          id: l.id,
          mode: l.mode,
          wet: wet ? 1 : 0,
          straightEst: straightEst ? 1 : 0,
          passed: t >= l.arrive ? 1 : 0,
          active: isActive ? 1 : 0,
          sameDay: isActive || dayOf(l.depart) === curDay ? 1 : 0,
        },
        geometry: { type: 'LineString', coordinates: l.coords },
      });
    } else if (it.type === 'stop' || it.type === 'gate') {
      const s = it.x;
      if (s.kind === 'end') continue;
      const active = t >= it.a && t < it.b;
      const passed = t >= it.b;
      const title =
        lang === 'en'
          ? s.card_title_en
          : lang === 'bi' && s.kind !== 'gate'
            ? `${s.card_title_zh}\n${s.card_title_en}`
            : s.card_title_zh;
      stopFeatures.push({
        type: 'Feature',
        properties: {
          id: s.id,
          no: s.no || (s.kind === 'origin' ? '起' : '▸'),
          kind: s.kind,
          title,
          active: active ? 1 : 0,
          passed: passed ? 1 : 0,
          sameDay: dayOf(it.a) === curDay ? 1 : 0,
        },
        geometry: { type: 'Point', coordinates: [s.coord.wgs84.lng, s.coord.wgs84.lat] },
      });
    }
  }
  return { legs: fc(legFeatures), stops: fc(stopFeatures) };
}

export function buildPoisGeoJson(
  pois: readonly Poi[],
  activeStopIds: ReadonlySet<string>,
  categoryFilter: string,
  query: string,
  lang: Lang
): FeatureCollection<Point> {
  const q = query.trim().toLowerCase();
  const feats: Feature<Point>[] = [];
  for (const p of pois) {
    if (categoryFilter !== 'all' && p.category !== categoryFilter) continue;
    if (q) {
      const hay = `${p.name_zh} ${p.name_en} ${p.one_liner_zh} ${p.one_liner_en} ${p.category}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    const cat = POI_CATEGORIES[p.category] || { color: '#475569', icon: '•' };
    const inPlan = activeStopIds.has(p.id);
    feats.push({
      type: 'Feature',
      properties: {
        id: p.id,
        category: p.category,
        color: cat.color,
        inPlan: inPlan ? 1 : 0,
        name: lang === 'en' ? p.name_en : p.name_zh,
      },
      geometry: { type: 'Point', coordinates: [p.wgs84.lng, p.wgs84.lat] },
    });
  }
  return fc(feats);
}

export function buildRoommateNotesGeoJson(lang: Lang): FeatureCollection<Point> {
  return fc(
    ROOMMATE_NOTES.map((n): Feature<Point> => ({
      type: 'Feature',
      properties: {
        id: n.id,
        text: lang === 'en' ? n.en : n.zh,
        minZ: n.minZ,
      },
      geometry: { type: 'Point', coordinates: n.coord },
    }))
  );
}

export function buildRulerGeoJson(
  pts: readonly { coord: [number, number]; label?: string }[],
  lang: Lang
): { lines: FeatureCollection<LineString>; points: FeatureCollection<Point> } {
  const lineFeats: Feature<LineString>[] = [];
  const ptFeats: Feature<Point>[] = [];
  for (let i = 0; i < pts.length; i++) {
    ptFeats.push({
      type: 'Feature',
      properties: { kind: 'end', label: pts[i].label || (i === 0 ? 'A' : 'B') },
      geometry: { type: 'Point', coordinates: pts[i].coord },
    });
  }
  if (pts.length >= 2) {
    const a = pts[0].coord;
    const b = pts[1].coord;
    const km = haversineKm(a[0], a[1], b[0], b[1]);
    lineFeats.push({
      type: 'Feature',
      properties: { km },
      geometry: { type: 'LineString', coordinates: [a, b] },
    });
    ptFeats.push({
      type: 'Feature',
      properties: { kind: 'mid', label: rulerEstimate(km, lang) },
      geometry: { type: 'Point', coordinates: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] },
    });
  }
  return { lines: fc(lineFeats), points: fc(ptFeats) };
}
