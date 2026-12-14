/**
 * Pure TypeScript, zero-dependency ISO/IEC 18004 QR Code Generator (Byte Mode, ECC Level L).
 * Supports Versions 1–16 (up to ~580 UTF-8 bytes) so every custom Offshore48 route URL
 * renders a genuine, scannable, 100%-offline QR matrix directly onto Canvas/SVG.
 */

export interface QrMatrix {
  size: number;
  version: number;
  modules: Uint8Array; // 1 = dark, 0 = light (row-major size*size)
}

export class QrCapacityError extends Error {
  readonly byteLength: number;
  readonly maxBytes: number;
  constructor(byteLength: number, maxBytes: number) {
    super(`QR payload (${byteLength} bytes) exceeds maximum capacity (${maxBytes} bytes)`);
    this.name = 'QrCapacityError';
    this.byteLength = byteLength;
    this.maxBytes = maxBytes;
  }
}

// Capacity & Reed-Solomon block layouts for ECC Level L, Versions 1..16
// [totalCodewords, ecPerBlock, g1Blocks, g1DataCw, g2Blocks, g2DataCw]
const VER_L: readonly [number, number, number, number, number, number][] = [
  [0, 0, 0, 0, 0, 0], // placeholder v0
  [26, 7, 1, 19, 0, 0], // v1 (21x21)
  [44, 10, 1, 34, 0, 0], // v2 (25x25)
  [70, 15, 1, 55, 0, 0], // v3 (29x29)
  [100, 20, 1, 80, 0, 0], // v4 (33x33)
  [134, 26, 1, 108, 0, 0], // v5 (37x37)
  [172, 18, 2, 68, 0, 0], // v6 (41x41)
  [196, 20, 2, 78, 0, 0], // v7 (45x45)
  [242, 24, 2, 97, 0, 0], // v8 (49x49)
  [292, 30, 2, 116, 0, 0], // v9 (53x53)
  [346, 18, 2, 68, 2, 69], // v10 (57x57)
  [404, 20, 4, 81, 0, 0], // v11 (61x61)
  [466, 24, 2, 92, 2, 93], // v12 (65x65)
  [532, 26, 4, 107, 0, 0], // v13 (69x69)
  [581, 30, 3, 115, 1, 116], // v14 (73x73)
  [655, 22, 5, 87, 1, 88], // v15 (77x77)
  [733, 24, 5, 98, 1, 99], // v16 (81x81)
];

const ALIGN_POS: readonly (readonly number[])[] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
  [6, 30, 54],
  [6, 32, 58],
  [6, 34, 62],
  [6, 26, 46, 66],
  [6, 26, 48, 70],
  [6, 26, 50, 74],
];

// GF(256) with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1]);
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1);
    const root = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], root);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen);
  const rem = new Uint8Array(ecLen);
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0];
    rem.copyWithin(0, 1);
    rem[ecLen - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return rem;
}

function encodeUtf8(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
  const out: number[] = [];
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    if (c < 0x80) out.push(c);
    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
  }
  return new Uint8Array(out);
}

function maxPayloadForVersion(version: number): number {
  const [, , g1b, g1d, g2b, g2d] = VER_L[version];
  const dataCapacity = g1b * g1d + g2b * g2d;
  const countBits = version <= 9 ? 8 : 16;
  return Math.floor((dataCapacity * 8 - 4 - countBits) / 8);
}

export const QR_MAX_BYTES = maxPayloadForVersion(VER_L.length - 1);

export function getQrCapacityInfo(text: string): {
  ok: boolean;
  bytes: number;
  maxBytes: number;
  version: number | null;
} {
  const bytes = encodeUtf8(text).length;
  for (let v = 1; v < VER_L.length; v++) {
    if (bytes <= maxPayloadForVersion(v)) {
      return { ok: true, bytes, maxBytes: QR_MAX_BYTES, version: v };
    }
  }
  return { ok: false, bytes, maxBytes: QR_MAX_BYTES, version: null };
}

function chooseVersion(byteLen: number): number {
  for (let v = 1; v < VER_L.length; v++) {
    if (byteLen <= maxPayloadForVersion(v)) return v;
  }
  throw new QrCapacityError(byteLen, QR_MAX_BYTES);
}

function buildCodewords(bytes: Uint8Array, version: number): Uint8Array {
  const [, ecLen, g1b, g1d, g2b, g2d] = VER_L[version];
  const dataCapacity = g1b * g1d + g2b * g2d;
  const countBits = version <= 9 ? 8 : 16;
  const maxPayload = maxPayloadForVersion(version);
  if (bytes.length > maxPayload) {
    throw new QrCapacityError(bytes.length, maxPayload);
  }
  const payload = bytes;

  const bits: number[] = [];
  const pushBits = (val: number, n: number) => {
    for (let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4); // Byte mode
  pushBits(payload.length, countBits);
  for (let i = 0; i < payload.length; i++) pushBits(payload[i], 8);

  const capBits = dataCapacity * 8;
  const term = Math.min(4, capBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCw = new Uint8Array(dataCapacity);
  let byteIdx = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let j = 0; j < 8; j++) b = (b << 1) | bits[i + j];
    dataCw[byteIdx++] = b;
  }
  const padBytes = [0xec, 0x11];
  let p = 0;
  while (byteIdx < dataCapacity) dataCw[byteIdx++] = padBytes[p++ & 1];

  // Split into RS blocks & interleave
  const dataBlocks: Uint8Array[] = [];
  const ecBlocks: Uint8Array[] = [];
  let offset = 0;
  for (let i = 0; i < g1b; i++) {
    const blk = dataCw.subarray(offset, offset + g1d);
    offset += g1d;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecLen));
  }
  for (let i = 0; i < g2b; i++) {
    const blk = dataCw.subarray(offset, offset + g2d);
    offset += g2d;
    dataBlocks.push(blk);
    ecBlocks.push(rsRemainder(blk, ecLen));
  }

  const out: number[] = [];
  const maxDataLen = Math.max(g1d, g2d);
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]);
  }
  for (let i = 0; i < ecLen; i++) {
    for (const blk of ecBlocks) out.push(blk[i]);
  }
  return new Uint8Array(out);
}

function formatBits(mask: number): number {
  // ECC Level L = 01
  const data = (0b01 << 3) | mask;
  let rem = data << 10;
  const poly = 0x537;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 10);
  }
  return ((data << 10) | rem) ^ 0x5412;
}

function versionBits(version: number): number {
  let rem = version << 12;
  const poly = 0x1f25;
  for (let i = 17; i >= 12; i--) {
    if ((rem >>> i) & 1) rem ^= poly << (i - 12);
  }
  return (version << 12) | rem;
}

function maskCond(mask: number, r: number, c: number): boolean {
  switch (mask) {
    case 0: return (r + c) % 2 === 0;
    case 1: return r % 2 === 0;
    case 2: return c % 3 === 0;
    case 3: return (r + c) % 3 === 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
  }
}

function penaltyScore(m: Uint8Array, size: number): number {
  let score = 0;
  // Rule 1: adjacent runs >= 5
  for (let r = 0; r < size; r++) {
    let run = 1;
    for (let c = 1; c < size; c++) {
      if (m[r * size + c] === m[r * size + c - 1]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else run = 1;
    }
  }
  for (let c = 0; c < size; c++) {
    let run = 1;
    for (let r = 1; r < size; r++) {
      if (m[r * size + c] === m[(r - 1) * size + c]) {
        run++;
        if (run === 5) score += 3;
        else if (run > 5) score += 1;
      } else run = 1;
    }
  }
  // Rule 2: 2x2 blocks
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = m[r * size + c];
      if (v === m[r * size + c + 1] && v === m[(r + 1) * size + c] && v === m[(r + 1) * size + c + 1]) {
        score += 3;
      }
    }
  }
  // Rule 4: dark ratio balance
  let dark = 0;
  for (let i = 0; i < m.length; i++) dark += m[i];
  const pct = (dark * 100) / m.length;
  score += Math.floor(Math.abs(pct - 50) / 5) * 10;
  return score;
}

export function encodeQrMatrix(text: string): QrMatrix {
  const bytes = encodeUtf8(text);
  const version = chooseVersion(bytes.length);
  const size = version * 4 + 17;
  const codewords = buildCodewords(bytes, version);

  const isFunc = new Uint8Array(size * size);
  const base = new Uint8Array(size * size);
  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r < 0 || r >= size || c < 0 || c >= size) return;
    isFunc[r * size + c] = 1;
    base[r * size + c] = dark ? 1 : 0;
  };

  // Finder patterns + separators
  const drawFinder = (tr: number, tc: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = tr + dr;
        const c = tc + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark =
          inside &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  // Alignment patterns (skip only the 3 corners that overlap finder patterns;
  // do NOT skip alignment centers on row 6 / col 6 timing patterns in v >= 7!)
  const pos = ALIGN_POS[version];
  const lastPosIdx = pos.length - 1;
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === lastPosIdx) || (i === lastPosIdx && j === 0)) continue;
      const r0 = pos[i];
      const c0 = pos[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFunc(r0 + dr, c0 + dc, dist !== 1);
        }
      }
    }
  }

  // Reserve format info areas + dark module
  for (let i = 0; i <= 8; i++) {
    if (!isFunc[8 * size + i]) setFunc(8, i, false);
    if (!isFunc[i * size + 8]) setFunc(i, 8, false);
  }
  for (let i = size - 8; i < size; i++) {
    setFunc(8, i, false);
    setFunc(i, 8, false);
  }
  setFunc(size - 8, 8, true);

  // Version info (v >= 7)
  if (version >= 7) {
    const vbits = versionBits(version);
    for (let i = 0; i < 18; i++) {
      const dark = ((vbits >>> i) & 1) === 1;
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      setFunc(b, a, dark);
      setFunc(a, b, dark);
    }
  }

  // Place data bits in upward/downward 2-column zig-zag
  const raw = base.slice();
  let bitIdx = 0;
  let upward = true;
  const totalBits = codewords.length * 8;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r * size + c]) continue;
        let dark = 0;
        if (bitIdx < totalBits) {
          dark = (codewords[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1;
          bitIdx++;
        }
        raw[r * size + c] = dark;
      }
    }
    upward = !upward;
  }

  // Pick optimal mask (0..7)
  let bestMask = 0;
  let bestScore = Infinity;
  let bestModules = raw;

  for (let mask = 0; mask < 8; mask++) {
    const cand = raw.slice();
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!isFunc[r * size + c] && maskCond(mask, r, c)) {
          cand[r * size + c] ^= 1;
        }
      }
    }
    // Write 15-bit format info per ISO/IEC 18004 Fig 25:
    // bit 0 (LSB) at (0, 8) & (8, size-1), ..., bit 14 (MSB) at (size-1, 8) & (8, 0)
    const fbits = formatBits(mask);
    for (let i = 0; i < 15; i++) {
      const bit = (fbits >>> i) & 1;
      // Vertical strip (col 8): rows 0..5, 7, 8, then bottom-left rows (size-7)..(size-1)
      if (i < 6) cand[i * size + 8] = bit;
      else if (i < 8) cand[(i + 1) * size + 8] = bit;
      else cand[(size - 15 + i) * size + 8] = bit;
      // Horizontal strip (row 8): right cols (size-1)..(size-8), then left cols 7, 5..0
      if (i < 8) cand[8 * size + (size - 1 - i)] = bit;
      else if (i < 9) cand[8 * size + (15 - i)] = bit;
      else cand[8 * size + (14 - i)] = bit;
    }
    cand[(size - 8) * size + 8] = 1;

    const sc = penaltyScore(cand, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = mask;
      bestModules = cand;
    }
  }

  void bestMask;
  return { size, version, modules: bestModules };
}
