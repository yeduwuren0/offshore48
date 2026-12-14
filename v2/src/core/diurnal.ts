import { clamp, hm } from './time';

export type DiurnalPhase = 'dawn' | 'morning' | 'midday' | 'golden' | 'dusk' | 'night' | 'midnight';

export interface DiurnalState {
  /** Time of day in minutes [0, 1440) */
  tod: number;
  phase: DiurnalPhase;
  labelZh: string;
  labelEn: string;
  /** 0 at full daytime, 1 at deep night */
  nightIntensity: number;
  /** 0..1 warm sunrise mist intensity (05:30 - 07:30) */
  dawnIntensity: number;
  /** 0..1 sunset golden/coral glow (16:50 - 18:25) */
  goldenIntensity: number;
  /** 0..1 Xincun Tanka Raft lantern lighting progress (ramps sharply around 18:08) */
  raftLights: number;
  /** 0..1 coastal city/town warm lights */
  cityLights: number;
  /** 0..1 Freedom Lighthouse & Cape beacon sweep visibility */
  lighthouse: number;
  /** 0..1 night sky stars + moonlight ripples (20:30 - 04:45) */
  stars: number;
  /** CSS gradient background for atmospheric map veil (empty/transparent during midday) */
  veilBg: string;
  veilOpacity: number;
  /** Subtle tint colors for Editorial Vector Chart sea & land */
  chartSea: string;
  chartWater: string;
  chartLand: string;
  /** Accent badge color for timeline phase pill */
  badgeColor: string;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp(t, 0, 1);
}

function lerpHex(hexA: string, hexB: string, t: number): string {
  const k = clamp(t, 0, 1);
  const a = parseInt(hexA.slice(1), 16);
  const b = parseInt(hexB.slice(1), 16);
  const r = Math.round(lerp((a >> 16) & 255, (b >> 16) & 255, k));
  const g = Math.round(lerp((a >> 8) & 255, (b >> 8) & 255, k));
  const bl = Math.round(lerp(a & 255, b & 255, k));
  return `#${((1 << 24) | (r << 16) | (g << 8) | bl).toString(16).slice(1)}`;
}

function bell(x: number, center: number, halfWidth: number): number {
  const d = Math.abs(x - center) / halfWidth;
  return d >= 1 ? 0 : 0.5 * (1 + Math.cos(Math.PI * d));
}

/**
 * Continuous coastal diurnal lighting engine for Lingshui (18°N, 110°E).
 * Midday (09:30 - 15:45) stays neutral/transparent so satellite & chart detail is 100% crisp.
 */
export function getDiurnalState(tMinutes: number, sunriseStr = '07:05', sunsetStr = '18:07'): DiurnalState {
  const tod = ((tMinutes % 1440) + 1440) % 1440;
  const sunrise = hm(sunriseStr); // ~425 (07:05)
  const sunset = hm(sunsetStr); // ~1087 (18:07)

  const dawnIntensity = bell(tod, sunrise - 25, 105); // peaks ~06:40, spans 04:55 - 08:25
  const goldenIntensity = bell(tod, sunset - 25, 85); // peaks ~17:42, spans 16:17 - 19:07

  // Night envelope: 1.0 between 20:00 and 05:00, smooth twilight ramps
  let nightIntensity = 0;
  if (tod < sunrise - 95) {
    nightIntensity = 1;
  } else if (tod < sunrise + 35) {
    nightIntensity = 1 - (tod - (sunrise - 95)) / 130;
  } else if (tod > sunset - 10 && tod < sunset + 95) {
    nightIntensity = (tod - (sunset - 10)) / 105;
  } else if (tod >= sunset + 95) {
    nightIntensity = 1;
  }
  nightIntensity = clamp(nightIntensity, 0, 1);

  // Tanka raft lanterns ignite sequentially right around 18:08 (1088 min)
  let raftLights = 0;
  if (tod >= 1072 && tod <= 1108) {
    raftLights = (tod - 1072) / 36; // 17:52 -> 18:28 progressive lighting
  } else if (tod > 1108 && tod <= 1410) {
    raftLights = 1;
  } else if (tod > 1410) {
    raftLights = Math.max(0.45, 1 - (tod - 1410) / 60);
  } else if (tod < 340) {
    raftLights = 0.45;
  } else if (tod < 405) {
    raftLights = 0.45 * (1 - (tod - 340) / 65);
  }
  raftLights = clamp(raftLights, 0, 1);

  // City lights & lighthouse sweep
  const cityLights = clamp(nightIntensity * 0.92 + (tod >= sunset - 8 && tod < sunset + 40 ? 0.35 : 0), 0, 1);
  const lighthouse = clamp(nightIntensity * 1.05, 0, 1);

  // Deep starry sky & moonlight ripples: 20:30 (1230) -> 04:45 (285)
  let stars = 0;
  if (tod >= 1230) stars = clamp((tod - 1230) / 90, 0, 1);
  else if (tod <= 260) stars = 1;
  else if (tod < 340) stars = 1 - (tod - 260) / 80;

  // Phase classification
  let phase: DiurnalPhase = 'midday';
  let labelZh = '晴朗碧海';
  let labelEn = 'Bright Azure';
  let badgeColor = '#006e6a';

  if (tod >= 315 && tod < 465) {
    phase = 'dawn';
    labelZh = '晨雾日出';
    labelEn = 'Coastal Dawn';
    badgeColor = '#d98a3c';
  } else if (tod >= 465 && tod < 600) {
    phase = 'morning';
    labelZh = '海风清晓';
    labelEn = 'Morning Light';
    badgeColor = '#0e8599';
  } else if (tod >= 600 && tod < 995) {
    phase = 'midday';
    labelZh = tod >= 840 ? '海风午后' : '碧蓝正午';
    labelEn = tod >= 840 ? 'Coastal Afternoon' : 'Azure Midday';
    badgeColor = '#006e6a';
  } else if (tod >= 995 && tod < 1082) {
    phase = 'golden';
    labelZh = '橙粉晚霞';
    labelEn = 'Golden Sunset';
    badgeColor = '#d94d2b';
  } else if (tod >= 1082 && tod < 1165) {
    phase = 'dusk';
    labelZh = '渔排亮灯';
    labelEn = 'Raft Lanterns';
    badgeColor = '#c2591d';
  } else if (tod >= 1165 || tod < 30) {
    phase = 'night';
    labelZh = '深蓝夜景';
    labelEn = 'Harbour Night';
    badgeColor = '#1b4978';
  } else {
    phase = 'midnight';
    labelZh = '星空月澜';
    labelEn = 'Starlit Sea';
    badgeColor = '#102c4d';
  }

  // Atmospheric veil (strictly 0 opacity during midday 10:00–16:10 so E2E satellite pixel check is untouched!)
  let veilBg = 'none';
  let veilOpacity = 0;

  if (dawnIntensity > 0.04) {
    veilBg =
      'radial-gradient(ellipse 95% 75% at 88% 28%, rgba(255, 212, 134, 0.44) 0%, rgba(247, 178, 128, 0.24) 42%, rgba(196, 222, 238, 0.22) 100%)';
    veilOpacity = +(dawnIntensity * 0.85).toFixed(3);
  } else if (goldenIntensity > 0.04 && nightIntensity < 0.65) {
    veilBg =
      'radial-gradient(ellipse 95% 80% at 14% 72%, rgba(255, 138, 84, 0.44) 0%, rgba(235, 108, 122, 0.28) 44%, rgba(22, 48, 86, 0.34) 100%)';
    veilOpacity = +Math.max(goldenIntensity * 0.82, nightIntensity * 0.55).toFixed(3);
  } else if (nightIntensity > 0.04) {
    const deepA = stars > 0.3 ? 0.54 : 0.44;
    const midA = stars > 0.3 ? 0.38 : 0.28;
    veilBg = `radial-gradient(ellipse 85% 75% at 50% 45%, rgba(12, 34, 64, ${midA}) 0%, rgba(6, 18, 38, ${deepA}) 100%)`;
    veilOpacity = +(nightIntensity * 0.94).toFixed(3);
  }

  // Chart basemap dynamic palette (subtle shift for chart mode only)
  let chartSea = '#cfe3ee';
  let chartWater = '#b6dce9';
  let chartLand = '#f3efe6';

  if (dawnIntensity > 0.05) {
    chartSea = lerpHex('#cfe3ee', '#d7dceb', dawnIntensity * 0.65);
    chartWater = lerpHex('#b6dce9', '#c8d7e6', dawnIntensity * 0.65);
    chartLand = lerpHex('#f3efe6', '#faedd7', dawnIntensity * 0.7);
  } else if (goldenIntensity > 0.05 && nightIntensity < 0.45) {
    chartSea = lerpHex('#cfe3ee', '#c7b8c9', goldenIntensity * 0.58);
    chartWater = lerpHex('#b6dce9', '#d2b4b8', goldenIntensity * 0.55);
    chartLand = lerpHex('#f3efe6', '#f7dfcb', goldenIntensity * 0.65);
  } else if (nightIntensity > 0.05) {
    chartSea = lerpHex('#cfe3ee', '#0e2842', nightIntensity * 0.88);
    chartWater = lerpHex('#b6dce9', '#143554', nightIntensity * 0.86);
    chartLand = lerpHex('#f3efe6', '#263848', nightIntensity * 0.82);
  }

  return {
    tod,
    phase,
    labelZh,
    labelEn,
    nightIntensity: +nightIntensity.toFixed(3),
    dawnIntensity: +dawnIntensity.toFixed(3),
    goldenIntensity: +goldenIntensity.toFixed(3),
    raftLights: +raftLights.toFixed(3),
    cityLights: +cityLights.toFixed(3),
    lighthouse: +lighthouse.toFixed(3),
    stars: +stars.toFixed(3),
    veilBg,
    veilOpacity,
    chartSea,
    chartWater,
    chartLand,
    badgeColor,
  };
}

/** Curated keyframe presets for quick 1-click diurnal exploration */
export const DIURNAL_PRESETS = [
  { id: 'dawn', tod: 6 * 60, time: '06:00', zh: '晨雾日出', en: 'Dawn' },
  { id: 'noon', tod: 12 * 60, time: '12:00', zh: '碧蓝正午', en: 'Noon' },
  { id: 'sunset', tod: 17 * 60 + 30, time: '17:30', zh: '橙粉晚霞', en: 'Sunset' },
  { id: 'rafts', tod: 18 * 60 + 8, time: '18:08', zh: '渔排亮灯', en: '18:08 Rafts' },
  { id: 'night', tod: 22 * 60, time: '22:00', zh: '深蓝夜景', en: 'Night' },
  { id: 'stars', tod: 2 * 60, time: '02:00', zh: '星空月澜', en: 'Starlight' },
] as const;

/**
 * 108 realistic Xincun Harbour Tanka floating-raft lanterns arranged along 4 harbour rows
 * (west pier -> central fairway -> east lagoon), igniting wave-by-wave around 18:08
 * and capable of morphing into luminous floating words & poetic sentences across the lagoon.
 */
export const RAFT_LANTERN_POINTS: readonly { coord: [number, number]; order: number; size: number; phase: number }[] = (() => {
  const lanes: { start: [number, number]; end: [number, number]; count: number; baseOrder: number; jitter: number }[] = [
    // Inner west pier rafts (light up first around 17:55-18:02)
    { start: [109.9735, 18.4148], end: [109.9865, 18.4136], count: 26, baseOrder: 0.0, jitter: 0.0012 },
    // Main central Tanka village channel (18:02-18:10)
    { start: [109.9752, 18.4126], end: [109.9945, 18.4114], count: 30, baseOrder: 0.22, jitter: 0.0014 },
    // Southern Nanwan-facing raft lane (18:06-18:16)
    { start: [109.9788, 18.4102], end: [109.9985, 18.4096], count: 28, baseOrder: 0.44, jitter: 0.0015 },
    // Outer east lagoon floating roofs (18:10-18:22)
    { start: [109.9852, 18.4162], end: [110.0045, 18.4138], count: 24, baseOrder: 0.62, jitter: 0.0016 },
  ];
  const pts: { coord: [number, number]; order: number; size: number; phase: number }[] = [];
  let idx = 0;
  for (const lane of lanes) {
    for (let i = 0; i < lane.count; i++) {
      const u = lane.count > 1 ? i / (lane.count - 1) : 0;
      // Deterministic organic stagger (no Math.random so SSR/tests stay 100% deterministic)
      const h1 = Math.sin(idx * 12.9898 + 1.23) * 43758.5453;
      const r1 = h1 - Math.floor(h1) - 0.5;
      const h2 = Math.sin(idx * 78.233 + 4.56) * 43758.5453;
      const r2 = h2 - Math.floor(h2) - 0.5;
      const lng = lane.start[0] + (lane.end[0] - lane.start[0]) * u + r1 * lane.jitter * 0.7;
      const lat = lane.start[1] + (lane.end[1] - lane.start[1]) * u + r2 * lane.jitter;
      const order = clamp(lane.baseOrder + u * 0.36 + r1 * 0.06, 0.01, 0.99);
      const size = +(0.85 + Math.abs(r2) * 0.65).toFixed(2);
      const phase = +((idx * 0.87) % (Math.PI * 2)).toFixed(2);
      pts.push({ coord: [+lng.toFixed(5), +lat.toFixed(5)], order: +order.toFixed(3), size, phase });
      idx++;
    }
  }
  return pts;
})();

/** Lingshui town, night market & bay shoreline night light clusters */
export const CITY_LIGHT_POINTS: readonly { coord: [number, number]; weight: number }[] = [
  { coord: [110.036, 18.506], weight: 1.25 }, // Lingshui County Binhe
  { coord: [110.029, 18.511], weight: 1.1 },
  { coord: [110.041, 18.502], weight: 0.95 },
  { coord: [110.023, 18.504], weight: 0.85 },
  { coord: [109.974, 18.422], weight: 1.05 }, // Xincun Town
  { coord: [109.969, 18.425], weight: 0.8 },
  { coord: [109.864, 18.425], weight: 0.95 }, // Yingzhou
  { coord: [109.888, 18.399], weight: 0.85 }, // Qingshui Bay Promenade
  { coord: [110.056, 18.412], weight: 0.9 }, // Li'an Campus
  { coord: [110.193, 18.582], weight: 0.75 }, // Niuling Pier
];

/** Lighthouse anchor coordinates for rotating sweep cones */
export const LIGHTHOUSE_ANCHORS: readonly [number, number][] = [
  [109.8746, 18.4018], // Qingshui Bay Freedom Lighthouse
  [110.1972, 18.5795], // Fenjiezhou Cape Beacon
];

/** Build a subtle GeoJSON triangular sweep cone for each lighthouse at angle `deg`. */
export function buildLighthouseBeamCoords(origin: [number, number], angleDeg: number, spreadDeg = 22, lenDeg = 0.042): [number, number][] {
  const [lng, lat] = origin;
  const r1 = ((angleDeg - spreadDeg / 2) * Math.PI) / 180;
  const r2 = ((angleDeg + spreadDeg / 2) * Math.PI) / 180;
  const mid = (angleDeg * Math.PI) / 180;
  return [
    [lng, lat],
    [lng + Math.cos(r1) * lenDeg, lat + Math.sin(r1) * lenDeg * 0.94],
    [lng + Math.cos(mid) * lenDeg * 1.08, lat + Math.sin(mid) * lenDeg * 1.02],
    [lng + Math.cos(r2) * lenDeg, lat + Math.sin(r2) * lenDeg * 0.94],
    [lng, lat],
  ];
}
