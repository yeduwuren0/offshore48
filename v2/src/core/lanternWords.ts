import type { Lang } from './types';
import { isNonZhLang } from '../i18n/multilingual';

export interface LanternSentence {
  id: string;
  words: readonly string[];
  full: string;
}

/** Iconic, crisp, high-legibility 2-character Chinese words (low stroke overlap, instant recognition). */
const ZH_SENTENCES: readonly LanternSentence[] = [
  { id: 'offshore', words: ['离岸', '48H', '看海', '陵水'], full: '离岸 48H · 去陵水看海' },
  { id: 'night', words: ['渔火', '晚风', '星海', '晚安'], full: '渔火起，晚风轻，星海道晚安' },
  { id: 'coast', words: ['山海', '日落', '灯塔', '启航'], full: '赴山海日落，循灯塔启航' },
  { id: 'north18', words: ['北纬', '18°', '碧海', '晴空'], full: '北纬 18° · 碧海晴空' },
];

const INTL_SENTENCES: readonly LanternSentence[] = [
  { id: 'en1', words: ['48H', 'SEA', 'TIDE', 'STAR'], full: '48H · SEA, TIDE & STARS' },
  { id: 'en2', words: ['SAIL', 'WAVE', 'GLOW', 'HOME'], full: 'SAIL THE WAVE, GLOW HOME' },
  { id: 'en3', words: ['18°N', 'BAY', 'DUSK', 'BLUE'], full: '18°N BAY · DUSK & BLUE' },
];

export const WORD_STROKE_COUNT = 340;
export const AMBIENT_RAFT_COUNT = 50;
export const LANTERN_COUNT = WORD_STROKE_COUNT + AMBIENT_RAFT_COUNT;

export interface RaftLanternNode {
  home: [number, number];
  order: number;
  size: number;
  hue: 0 | 1 | 2;
  phase: number;
  flickerSpeed: number;
  driftPhase: number;
  arcSign: number;
}

const LAGOON_BOX = {
  minLng: 109.9746,
  maxLng: 110.0042,
  minLat: 18.4064,
  maxLat: 18.4182,
};

function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * 390 organic Xincun Harbour floating lanterns:
 * - First 340 drift gracefully into razor-sharp luminous calligraphy strokes in the dark lagoon center.
 * - Last 50 stay strictly around the outer harbour rim/piers so negative space inside characters stays crystal-clean!
 */
export const RAFT_LANTERN_MATRIX: readonly RaftLanternNode[] = (() => {
  const nodes: RaftLanternNode[] = [];
  const cx = (LAGOON_BOX.minLng + LAGOON_BOX.maxLng) / 2;
  const cy = (LAGOON_BOX.minLat + LAGOON_BOX.maxLat) / 2;
  const rx = (LAGOON_BOX.maxLng - LAGOON_BOX.minLng) * 0.48;
  const ry = (LAGOON_BOX.maxLat - LAGOON_BOX.minLat) * 0.46;

  for (let i = 0; i < LANTERN_COUNT; i++) {
    let lng: number;
    let lat: number;
    if (i < WORD_STROKE_COUNT) {
      const t = (i + 0.5) / WORD_STROKE_COUNT;
      const r = Math.pow(t, 0.55);
      const theta = i * 2.399963229728653;
      lng = cx + (Math.cos(theta) * r + (hash01(i * 3.1 + 1) - 0.5) * 0.18) * rx;
      lat = cy + (Math.sin(theta) * r + (hash01(i * 5.7 + 2) - 0.5) * 0.18) * ry;
    } else {
      // Perimeter fishing boats framing the lagoon outside the calligraphy zone
      const k = (i - WORD_STROKE_COUNT) / AMBIENT_RAFT_COUNT;
      const ang = k * Math.PI * 2 + hash01(i * 4.1) * 0.25;
      const rr = 1.06 + hash01(i * 6.7) * 0.24;
      lng = cx + Math.cos(ang) * rx * rr;
      lat = cy + Math.sin(ang) * ry * rr;
    }

    const u = Math.max(0, Math.min(1, (lng - LAGOON_BOX.minLng) / (LAGOON_BOX.maxLng - LAGOON_BOX.minLng)));
    const order = Math.max(0.01, Math.min(0.99, u * 0.7 + hash01(i * 9.3) * 0.28));
    const size = +(0.78 + hash01(i * 4.7) * 0.48).toFixed(2);
    const hueRoll = hash01(i * 11.1);
    const hue: 0 | 1 | 2 = hueRoll < 0.65 ? 0 : hueRoll < 0.9 ? 1 : 2;

    nodes.push({
      home: [+lng.toFixed(5), +lat.toFixed(5)],
      order: +order.toFixed(3),
      size,
      hue,
      phase: +(hash01(i * 7.3) * Math.PI * 2).toFixed(2),
      flickerSpeed: +(1.6 + hash01(i * 13.7) * 2.2).toFixed(2),
      driftPhase: +(hash01(i * 17.9) * Math.PI * 2).toFixed(2),
      arcSign: i % 2 === 0 ? 1 : -1,
    });
  }
  return nodes;
})();

const wordCoordsCache = new Map<string, [number, number][]>();

/**
 * Sample 340 tightly-packed, razor-sharp golden calligraphy coordinates along bold strokes
 * (with tiny organic micro-drift, zero messy off-stroke noise!).
 */
export function getOrganicWordTargets(word: string): [number, number][] {
  const hit = wordCoordsCache.get(word);
  if (hit) return hit;

  if (typeof document === 'undefined') {
    const fallback = RAFT_LANTERN_MATRIX.map((n) => n.home);
    wordCoordsCache.set(word, fallback);
    return fallback;
  }

  const W = 340;
  const H = 128;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d');
  if (!ctx) return RAFT_LANTERN_MATRIX.map((n) => n.home);

  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const len = word.length;
  const fontSize = len <= 2 ? 104 : len === 3 ? 84 : 68;
  ctx.font = `900 ${fontSize}px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif`;
  if (len === 2) {
    ctx.fillText(word[0], W * 0.28, H * 0.52);
    ctx.fillText(word[1], W * 0.72, H * 0.52);
  } else {
    ctx.fillText(word, W * 0.5, H * 0.52, W - 20);
  }

  const img = ctx.getImageData(0, 0, W, H).data;
  const rawPts: [number, number][] = [];
  const step = 2;
  for (let y = 2; y < H - 2; y += step) {
    for (let x = 2; x < W - 2; x += step) {
      if (img[(y * W + x) * 4 + 3] > 140) {
        rawPts.push([x, y]);
      }
    }
  }

  if (!rawPts.length) return RAFT_LANTERN_MATRIX.map((n) => n.home);

  const targets: [number, number][] = [];
  const total = rawPts.length;
  for (let i = 0; i < LANTERN_COUNT; i++) {
    if (i < WORD_STROKE_COUNT) {
      // Uniformly trace every stroke pixel so no stroke has gaps
      const idx = Math.min(total - 1, Math.floor((i * total) / WORD_STROKE_COUNT));
      const [px, py] = rawPts[idx];
      // Tiny organic micro-breath (<=0.5px) — keeps strokes crystal-clear yet organic
      const jx = (hash01(i * 23.1 + 7) - 0.5) * 0.85;
      const jy = (hash01(i * 29.7 + 3) - 0.5) * 0.85;
      const u = Math.max(0.02, Math.min(0.98, (px + jx) / W));
      const v = Math.max(0.02, Math.min(0.98, 1 - (py + jy) / H));
      const lng = LAGOON_BOX.minLng + (LAGOON_BOX.maxLng - LAGOON_BOX.minLng) * u;
      const lat = LAGOON_BOX.minLat + (LAGOON_BOX.maxLat - LAGOON_BOX.minLat) * v;
      targets.push([+lng.toFixed(5), +lat.toFixed(5)]);
    } else {
      targets.push(RAFT_LANTERN_MATRIX[i].home);
    }
  }

  wordCoordsCache.set(word, targets);
  return targets;
}

export function getLanternSentences(lang: Lang): readonly LanternSentence[] {
  return isNonZhLang(lang) ? INTL_SENTENCES : ZH_SENTENCES;
}
