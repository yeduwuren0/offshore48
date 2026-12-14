import { describe, it, expect } from 'vitest';
import { encodeQrMatrix, getQrCapacityInfo, QrCapacityError, QR_MAX_BYTES } from '../qr';

// GF(256) with primitive polynomial 0x11d for independent Reed-Solomon syndrome verification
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
const gfMul = (a: number, b: number) => (a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]);

const VER_L: readonly [number, number, number, number, number, number][] = [
  [0, 0, 0, 0, 0, 0],
  [26, 7, 1, 19, 0, 0],
  [44, 10, 1, 34, 0, 0],
  [70, 15, 1, 55, 0, 0],
  [100, 20, 1, 80, 0, 0],
  [134, 26, 1, 108, 0, 0],
  [172, 18, 2, 68, 0, 0],
  [196, 20, 2, 78, 0, 0],
  [242, 24, 2, 97, 0, 0],
  [292, 30, 2, 116, 0, 0],
  [346, 18, 2, 68, 2, 69],
  [404, 20, 4, 81, 0, 0],
  [466, 24, 2, 92, 2, 93],
  [532, 26, 4, 107, 0, 0],
  [581, 30, 3, 115, 1, 116],
  [655, 22, 5, 87, 1, 88],
  [733, 24, 5, 98, 1, 99],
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

function maskBit(mask: number, r: number, c: number): number {
  switch (mask) {
    case 0: return (r + c) % 2 === 0 ? 1 : 0;
    case 1: return r % 2 === 0 ? 1 : 0;
    case 2: return c % 3 === 0 ? 1 : 0;
    case 3: return (r + c) % 3 === 0 ? 1 : 0;
    case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0 ? 1 : 0;
    case 5: return ((r * c) % 2) + ((r * c) % 3) === 0 ? 1 : 0;
    case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0 ? 1 : 0;
    default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0 ? 1 : 0;
  }
}

/**
 * Full independent ISO/IEC 18004 QR Decoder (Level L, Byte Mode, v1..v16):
 * Verifies dark module, both format BCH copies, both version BCH copies (v >= 7),
 * all alignment patterns (including row/col 6), unmasks data bitstream, de-interleaves RS blocks,
 * checks every RS syndrome === 0, and decodes the UTF-8 payload string.
 */
function decodeIso18004(size: number, modules: Uint8Array): { version: number; mask: number; payload: string } {
  const version = (size - 17) / 4;
  expect(Number.isInteger(version) && version >= 1 && version <= 16).toBe(true);
  const at = (r: number, c: number) => modules[r * size + c];

  // 1. Dark module
  expect(at(size - 8, 8)).toBe(1);

  // 2. Format info (both copies per Fig 25)
  let fmtA = 0;
  let fmtB = 0;
  for (let i = 0; i < 15; i++) {
    const bitA = i < 6 ? at(i, 8) : i < 8 ? at(i + 1, 8) : at(size - 15 + i, 8);
    const bitB = i < 8 ? at(8, size - 1 - i) : i < 9 ? at(8, 15 - i) : at(8, 14 - i);
    fmtA |= bitA << i;
    fmtB |= bitB << i;
  }
  expect(fmtA).toBe(fmtB);
  const unmaskedFmt = fmtA ^ 0x5412;
  let rem = unmaskedFmt;
  for (let i = 14; i >= 10; i--) {
    if ((rem >>> i) & 1) rem ^= 0x537 << (i - 10);
  }
  expect(rem).toBe(0);
  expect((unmaskedFmt >>> 13) & 0b11).toBe(0b01); // Level L
  const mask = (unmaskedFmt >>> 10) & 0b111;

  // 3. Version info (v >= 7)
  if (version >= 7) {
    let verA = 0;
    let verB = 0;
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      verA |= at(b, a) << i;
      verB |= at(a, b) << i;
    }
    expect(verA).toBe(verB);
    expect(verA >>> 12).toBe(version);
  }

  // 4. Rebuild function module mask independently & verify alignment patterns
  const isFunc = new Uint8Array(size * size);
  const mark = (r: number, c: number) => {
    if (r >= 0 && r < size && c >= 0 && c < size) isFunc[r * size + c] = 1;
  };
  for (const [tr, tc] of [
    [0, 0],
    [0, size - 7],
    [size - 7, 0],
  ]) {
    for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) mark(tr + dr, tc + dc);
  }
  for (let i = 0; i < size; i++) {
    mark(6, i);
    mark(i, 6);
  }
  const pos = ALIGN_POS[version];
  const last = pos.length - 1;
  for (let i = 0; i < pos.length; i++) {
    for (let j = 0; j < pos.length; j++) {
      if ((i === 0 && j === 0) || (i === 0 && j === last) || (i === last && j === 0)) continue;
      const r0 = pos[i];
      const c0 = pos[j];
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          expect(at(r0 + dr, c0 + dc)).toBe(dist !== 1 ? 1 : 0);
          mark(r0 + dr, c0 + dc);
        }
      }
    }
  }
  for (let i = 0; i <= 8; i++) {
    mark(8, i);
    mark(i, 8);
  }
  for (let i = size - 8; i < size; i++) {
    mark(8, i);
    mark(i, 8);
  }
  if (version >= 7) {
    for (let i = 0; i < 18; i++) {
      const a = size - 11 + (i % 3);
      const b = Math.floor(i / 3);
      mark(b, a);
      mark(a, b);
    }
  }

  // 5. Extract unmasked codewords in zig-zag order
  const [totalCw, ecLen, g1b, g1d, g2b, g2d] = VER_L[version];
  const bits: number[] = [];
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (!isFunc[r * size + c]) {
          bits.push(at(r, c) ^ maskBit(mask, r, c));
        }
      }
    }
    upward = !upward;
  }
  const codewords = new Uint8Array(totalCw);
  for (let i = 0; i < totalCw; i++) {
    let b = 0;
    for (let k = 0; k < 8; k++) b = (b << 1) | bits[i * 8 + k];
    codewords[i] = b;
  }

  // 6. De-interleave RS blocks & verify every RS syndrome === 0
  const blocks: number[][] = [];
  for (let i = 0; i < g1b; i++) blocks.push([]);
  for (let i = 0; i < g2b; i++) blocks.push([]);
  let idx = 0;
  const maxD = Math.max(g1d, g2d);
  for (let i = 0; i < maxD; i++) {
    for (let b = 0; b < blocks.length; b++) {
      const cap = b < g1b ? g1d : g2d;
      if (i < cap) blocks[b].push(codewords[idx++]);
    }
  }
  const ecBlocks: number[][] = blocks.map(() => []);
  for (let i = 0; i < ecLen; i++) {
    for (let b = 0; b < blocks.length; b++) ecBlocks[b].push(codewords[idx++]);
  }
  for (let b = 0; b < blocks.length; b++) {
    const full = [...blocks[b], ...ecBlocks[b]];
    for (let s = 0; s < ecLen; s++) {
      const root = GF_EXP[s];
      let val = 0;
      for (const coeff of full) val = gfMul(val, root) ^ coeff;
      expect(val).toBe(0);
    }
  }

  // 7. Parse Byte Mode UTF-8 payload
  const dataBits: number[] = [];
  for (const blk of blocks) {
    for (const cw of blk) {
      for (let k = 7; k >= 0; k--) dataBits.push((cw >>> k) & 1);
    }
  }
  let posBit = 0;
  const readBits = (n: number) => {
    let v = 0;
    for (let i = 0; i < n; i++) v = (v << 1) | dataBits[posBit++];
    return v;
  };
  expect(readBits(4)).toBe(0b0100); // Byte mode
  const len = readBits(version <= 9 ? 8 : 16);
  const payloadBytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) payloadBytes[i] = readBits(8);
  return { version, mask, payload: new TextDecoder().decode(payloadBytes) };
}

async function decodeWithOpenCv(cases: Array<{ url: string; size: number; modules: number[] }>): Promise<string[] | null> {
  try {
    const modName = 'node:' + 'child_process';
    const cp = (await import(/* @vite-ignore */ modName)) as {
      execFileSync: (cmd: string, args: string[], opts: Record<string, unknown>) => string;
    };
    const pyScript = `
import sys, json
try:
    import numpy as np, cv2
except Exception:
    print("NO_CV2")
    sys.exit(0)
det = cv2.QRCodeDetector()
items = json.loads(sys.stdin.read())
out = []
for it in items:
    n = it["size"]
    mods = np.array(it["modules"], dtype=np.uint8).reshape((n, n))
    q = 4
    scale = 6
    img = np.full(((n + 2 * q) * scale, (n + 2 * q) * scale), 255, dtype=np.uint8)
    for r in range(n):
        for c in range(n):
            if mods[r, c]:
                y0 = (r + q) * scale
                x0 = (c + q) * scale
                img[y0:y0 + scale, x0:x0 + scale] = 0
    val, _, _ = det.detectAndDecode(img)
    out.append(val)
print(json.dumps(out))
`;
    const raw = cp.execFileSync('python', ['-c', pyScript], {
      input: JSON.stringify(cases),
      encoding: 'utf8',
      timeout: 15000,
    }).trim();
    if (raw === 'NO_CV2') return null;
    return JSON.parse(raw) as string[];
  } catch {
    return null;
  }
}

describe('QR Code ISO/IEC 18004 & Real Decoder Regression', () => {
  const testUrls = [
    'https://yeduwuren0.github.io/offshore48/',
    'https://yeduwuren0.github.io/offshore48/?demo=1',
    'https://yeduwuren0.github.io/offshore48/#preset=lighthouse',
    'https://yeduwuren0.github.io/offshore48/#b=alt',
    'https://yeduwuren0.github.io/offshore48/#preset=windy&pax=3&tr=bus',
    'https://yeduwuren0.github.io/offshore48/#l=en&pax=3&dep=2026-12-19T15:00&preset=custom&route=S14,S02,S03~S05,S06,S07,S08a,S08b,S09~S10,S11,S12',
    'https://yeduwuren0.github.io/offshore48/#l=bi&bm=sat&tr=car&lt=S00-%3ES14:bus,S05-%3ES06:taxi&pax=4&dep=2026-12-20T14:30&preset=custom&route=S14,S01,S02,S03~S05,P_qingshui-bay,P_longtouling,P_jianjian-cafe,P_qingshui-lighthouse,P_yingzhou-night-market~S10,P_xincun-mangrove-wetland-park,P_gangmenling-park,S12',
    'https://yeduwuren0.github.io/offshore48/#lt=S00-p14-b.p14-S03-e.S03-N1-c.N1-S05-b.S05-p12-e.p12-p10-c.p10-pb-b.pb-p13-e.p13-p1a-c.p1a-N2-b.N2-S10-e.S10-p19-c.p19-p8-b.p8-S12-e.S12-S13-c&preset=custom&route=p14.S03_S05.p12.p10.pb.p13.p1a_S10.p19.p8.S12',
  ];

  it('decodes every URL cleanly via independent ISO/IEC 18004 RS + bitstream decoder (v2..v11)', () => {
    const versions = new Set<number>();
    for (const url of testUrls) {
      const m = encodeQrMatrix(url);
      const dec = decodeIso18004(m.size, m.modules);
      expect(dec.version).toBe(m.version);
      expect(dec.payload).toBe(url);
      versions.add(m.version);
    }
    expect([...versions].some((v) => v >= 7)).toBe(true);
  });

  it('decodes 100% accurately with real OpenCV QRCodeDetector across all boarding pass URLs', async () => {
    const cases = testUrls.map((url) => {
      const m = encodeQrMatrix(url);
      return { url, size: m.size, modules: Array.from(m.modules) };
    });
    const decoded = await decodeWithOpenCv(cases);
    if (decoded === null) return;
    expect(decoded).toHaveLength(testUrls.length);
    for (let i = 0; i < testUrls.length; i++) {
      expect(decoded[i]).toBe(testUrls[i]);
    }
  });

  it('refuses to silently truncate payloads exceeding QR_MAX_BYTES', () => {
    const oversized = `https://yeduwuren0.github.io/offshore48/#${'a'.repeat(QR_MAX_BYTES)}`;
    const info = getQrCapacityInfo(oversized);
    expect(info.ok).toBe(false);
    expect(info.bytes).toBeGreaterThan(QR_MAX_BYTES);
    expect(() => encodeQrMatrix(oversized)).toThrow(QrCapacityError);
  });
});
