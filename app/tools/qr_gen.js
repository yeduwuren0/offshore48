// Pure-JS ISO/IEC 18004 QR Code Generator (Byte mode, Error Correction Level M, Versions 1-5)
'use strict';

// GF(256) with primitive polynomial x^8 + x^4 + x^3 + x^2 + 1 (0x11d)
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
})();

const gfMul = (a, b) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

function rsGeneratorPoly(ecLen) {
  let g = [1];
  for (let i = 0; i < ecLen; i++) {
    const next = new Array(g.length + 1).fill(0);
    const root = GF_EXP[i];
    for (let j = 0; j < g.length; j++) {
      next[j] ^= g[j];
      next[j + 1] ^= gfMul(g[j], root);
    }
    g = next;
  }
  return g;
}

function rsRemainder(data, ecLen) {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array(data.length + ecLen).fill(0);
  for (let i = 0; i < data.length; i++) res[i] = data[i];
  for (let i = 0; i < data.length; i++) {
    const coef = res[i];
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j++) {
        res[i + j] ^= gfMul(gen[j], coef);
      }
    }
  }
  return res.slice(data.length);
}

// EC Level M table for Versions 1..5: [version, totalCodewords, dataCodewords, ecPerBlock, blocks, alignCoords]
const VERSIONS_M = [
  { v: 1, total: 26,  data: 16, ec: 10, blocks: 1, align: [] },
  { v: 2, total: 44,  data: 28, ec: 16, blocks: 1, align: [6, 18] },
  { v: 3, total: 70,  data: 44, ec: 26, blocks: 1, align: [6, 22] },
  { v: 4, total: 100, data: 64, ec: 18, blocks: 2, align: [6, 26] },
  { v: 5, total: 134, data: 86, ec: 24, blocks: 2, align: [6, 30] },
];

function bchFormatM(maskId) {
  // EC Level M indicator bits = 00; 5-bit data = (00 << 3) | maskId
  const data = (0 << 3) | (maskId & 7);
  let d = data << 10;
  const g = 0x537; // x^10 + x^8 + x^5 + x^4 + x^2 + x + 1
  for (let i = 4; i >= 0; i--) {
    if (d & (1 << (i + 10))) d ^= g << i;
  }
  return ((data << 10) | d) ^ 0x5412;
}

const MASK_FN = [
  (r, c) => (r + c) % 2 === 0,
  (r, c) => r % 2 === 0,
  (r, c) => c % 3 === 0,
  (r, c) => (r + c) % 3 === 0,
  (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
  (r, c) => ((r * c) % 2 + (r * c) % 3) === 0,
  (r, c) => (((r * c) % 2 + (r * c) % 3) % 2) === 0,
  (r, c) => (((r + c) % 2 + (r * c) % 3) % 2) === 0,
];

function penaltyScore(mat, size) {
  let score = 0;
  // Rule 1: 5+ consecutive same-color modules in row/col
  for (let r = 0; r < size; r++) {
    let runR = 1, runC = 1;
    for (let c = 1; c < size; c++) {
      if (mat[r][c] === mat[r][c - 1]) runR++; else { if (runR >= 5) score += 3 + (runR - 5); runR = 1; }
      if (mat[c][r] === mat[c - 1][r]) runC++; else { if (runC >= 5) score += 3 + (runC - 5); runC = 1; }
    }
    if (runR >= 5) score += 3 + (runR - 5);
    if (runC >= 5) score += 3 + (runC - 5);
  }
  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = mat[r][c];
      if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
    }
  }
  // Rule 3: 1:1:3:1:1 finder-like patterns with 4-module light margin
  const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
  const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
  for (let r = 0; r < size; r++) {
    for (let c = 0; c <= size - 11; c++) {
      let mr1 = true, mr2 = true, mc1 = true, mc2 = true;
      for (let k = 0; k < 11; k++) {
        if (mat[r][c + k] !== p1[k]) mr1 = false;
        if (mat[r][c + k] !== p2[k]) mr2 = false;
        if (mat[c + k][r] !== p1[k]) mc1 = false;
        if (mat[c + k][r] !== p2[k]) mc2 = false;
      }
      if (mr1 || mr2) score += 40;
      if (mc1 || mc2) score += 40;
    }
  }
  // Rule 4: dark ratio deviation from 50%
  let dark = 0;
  for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) if (mat[r][c]) dark++;
  const pct = (dark * 100) / (size * size);
  const lo = Math.floor(Math.abs(pct - 50) / 5);
  score += lo * 10;
  return score;
}

function buildMatrixSkeleton(spec) {
  const size = spec.v * 4 + 17;
  const mod = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const func = Array.from({ length: size }, () => new Uint8Array(size));

  const placeFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inInner = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        const inSep = dr === -1 || dr === 7 || dc === -1 || dc === 7;
        const val = !inSep && (inOuter || inInner) ? 1 : 0;
        mod[r][c] = val;
        func[r][c] = 1;
      }
    }
  };
  placeFinder(0, 0);
  placeFinder(0, size - 7);
  placeFinder(size - 7, 0);

  // Alignment patterns
  const ac = spec.align;
  for (const r0 of ac) {
    for (const c0 of ac) {
      if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const r = r0 + dr, c = c0 + dc;
          const v = (Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0)) ? 1 : 0;
          mod[r][c] = v;
          func[r][c] = 1;
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const v = i % 2 === 0 ? 1 : 0;
    if (!func[6][i]) { mod[6][i] = v; func[6][i] = 1; }
    if (!func[i][6]) { mod[i][6] = v; func[i][6] = 1; }
  }

  // Dark module & format info placeholders
  mod[spec.v * 4 + 9][8] = 1;
  func[spec.v * 4 + 9][8] = 1;
  for (let i = 0; i < 9; i++) {
    if (i !== 6) { func[8][i] = 1; func[i][8] = 1; }
  }
  for (let i = 0; i < 8; i++) {
    func[8][size - 1 - i] = 1;
    if (i < 7) func[size - 1 - i][8] = 1;
  }

  return { size, mod, func };
}

function writeFormatInfo(mat, size, fmtBits) {
  for (let i = 0; i < 15; i++) {
    const bit = (fmtBits >> i) & 1;
    // Vertical + top-left / bottom-left
    if (i < 6) mat[i][8] = bit;
    else if (i < 8) mat[i + 1][8] = bit;
    else mat[size - 15 + i][8] = bit;
    // Horizontal
    if (i < 8) mat[8][size - 1 - i] = bit;
    else if (i < 9) mat[8][15 - i] = bit;
    else mat[8][14 - i] = bit;
  }
}

function encodeQr(text) {
  const bytes = Buffer.from(String(text), 'utf8');
  const bitLen = 4 + 8 + bytes.length * 8 + 4;
  const neededDataBytes = Math.ceil(bitLen / 8);
  const spec = VERSIONS_M.find((s) => s.data >= neededDataBytes);
  if (!spec) throw new Error('Text too long for QR Versions 1-5M: ' + bytes.length + ' bytes');

  const bits = [];
  const pushBits = (val, n) => { for (let i = n - 1; i >= 0; i--) bits.push((val >> i) & 1); };
  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const b of bytes) pushBits(b, 8);
  const maxDataBits = spec.data * 8;
  const term = Math.min(4, maxDataBits - bits.length);
  pushBits(0, term);
  while (bits.length % 8 !== 0) bits.push(0);
  const padBytes = [0xec, 0x11];
  let pi = 0;
  while (bits.length < maxDataBits) {
    pushBits(padBytes[pi++ & 1], 8);
  }

  const dataCw = [];
  for (let i = 0; i < bits.length; i += 8) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i + k];
    dataCw.push(b);
  }

  const blkSize = spec.data / spec.blocks;
  const dataBlocks = [];
  const ecBlocks = [];
  for (let i = 0; i < spec.blocks; i++) {
    const db = dataCw.slice(i * blkSize, (i + 1) * blkSize);
    dataBlocks.push(db);
    ecBlocks.push(rsRemainder(db, spec.ec));
  }

  const interleaved = [];
  for (let i = 0; i < blkSize; i++) for (let b = 0; b < spec.blocks; b++) interleaved.push(dataBlocks[b][i]);
  for (let i = 0; i < spec.ec; i++) for (let b = 0; b < spec.blocks; b++) interleaved.push(ecBlocks[b][i]);

  const codeBits = [];
  for (const cw of interleaved) for (let i = 7; i >= 0; i--) codeBits.push((cw >> i) & 1);

  const { size, mod, func } = buildMatrixSkeleton(spec);

  // Place data bits in standard upward/downward zigzag
  let idx = 0;
  let dirUp = true;
  for (let c = size - 1; c > 0; c -= 2) {
    if (c === 6) c--;
    for (let step = 0; step < size; step++) {
      const r = dirUp ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const col = c + dc;
        if (!func[r][col]) {
          mod[r][col] = idx < codeBits.length ? codeBits[idx++] : 0;
        }
      }
    }
    dirUp = !dirUp;
  }

  let bestMask = 0, bestScore = Infinity, bestMat = null;
  for (let m = 0; m < 8; m++) {
    const cand = mod.map((row) => Int8Array.from(row));
    const fn = MASK_FN[m];
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (!func[r][c] && fn(r, c)) cand[r][c] ^= 1;
      }
    }
    writeFormatInfo(cand, size, bchFormatM(m));
    const sc = penaltyScore(cand, size);
    if (sc < bestScore) {
      bestScore = sc;
      bestMask = m;
      bestMat = cand;
    }
  }

  let outBits = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) outBits += bestMat[r][c] ? '1' : '0';
  }
  return { version: spec.v, mask: bestMask, size, bits: outBits };
}

module.exports = { encodeQr, rsRemainder };
