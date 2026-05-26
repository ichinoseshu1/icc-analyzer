/**
 * ICC Profile Binary Parser
 *
 * Supports:
 *   mft2  — lut16Type      (16-bit LUT, most common in scanner profiles)
 *   mft1  — lut8Type       (8-bit LUT, older profiles)
 *   mAB   — lutAToBType    (ICC v4 with B-curve support)
 */

import type { ICCProfileHeader, ICCLutData, LabPoint, ParsedICCProfile } from './types';

// ── Low-level readers ─────────────────────────────────────────────────────────

const r8  = (b: Uint8Array, o: number): number => b[o] ?? 0;
const r16 = (b: Uint8Array, o: number): number => ((b[o] ?? 0) << 8) | (b[o + 1] ?? 0);
/** Safe big-endian uint32 — no sign extension */
const r32 = (b: Uint8Array, o: number): number =>
  (b[o] ?? 0) * 0x1000000 + ((b[o + 1] ?? 0) << 16) + ((b[o + 2] ?? 0) << 8) + (b[o + 3] ?? 0);
const rStr = (b: Uint8Array, o: number, n: number) =>
  Array.from(b.subarray(o, o + n), (x) => String.fromCharCode(x)).join('');

// ── 1-D table interpolation ───────────────────────────────────────────────────

function applyTable(table: Float64Array, x: number): number {
  const n = table.length;
  if (n === 0) return x;            // identity
  if (n === 1) return table[0];     // constant
  const t = Math.max(0, Math.min(1, x));
  const idx = t * (n - 1);
  const lo = Math.floor(idx);
  const hi = Math.min(lo + 1, n - 1);
  return table[lo] + (table[hi] - table[lo]) * (idx - lo);
}

// ── Curve tag readers (for mAB B-curves) ─────────────────────────────────────

/**
 * Read a 'curv' or 'para' tag starting at `off` and return a normalized
 * lookup table (values 0–1 in, 0–1 out).  Returns empty array for identity.
 */
function readCurvTag(buf: Uint8Array, off: number): Float64Array {
  if (off + 12 > buf.length) return new Float64Array(0);
  const type = rStr(buf, off, 4);

  if (type === 'curv') {
    const count = r32(buf, off + 8);
    if (count === 0) return new Float64Array(0);   // identity
    if (count === 1) {
      // Power-function gamma: Y = X ^ (g/256)
      const gamma = r16(buf, off + 12) / 256;
      const N = 256;
      const t = new Float64Array(N);
      for (let i = 0; i < N; i++) t[i] = Math.pow(i / (N - 1), gamma);
      return t;
    }
    // Table
    const t = new Float64Array(count);
    for (let i = 0; i < count; i++) t[i] = r16(buf, off + 12 + i * 2) / 65535;
    return t;
  }

  if (type === 'para') {
    if (off + 12 > buf.length) return new Float64Array(0);
    const funcType = r16(buf, off + 8);
    // s15Fixed16Number parameters
    const p = (i: number): number => {
      const raw = r32(buf, off + 12 + i * 4);
      return raw > 0x7fffffff ? (raw - 0x100000000) / 65536 : raw / 65536;
    };
    const N = 256;
    const t = new Float64Array(N);
    for (let i = 0; i < N; i++) {
      const x = i / (N - 1);
      let y: number;
      try {
        switch (funcType) {
          case 0: y = Math.pow(Math.max(0, x), p(0)); break;
          case 1: y = x >= -p(1) / p(0) ? Math.pow(p(0) * x + p(1), p(2)) : 0; break;
          case 2: y = x >= -p(1) / p(0) ? Math.pow(p(0) * x + p(1), p(2)) + p(3) : p(3); break;
          case 3: y = x >= p(3) ? Math.pow(p(0) * x + p(1), p(2)) + p(4) : p(5) * x; break;
          case 4: y = x >= p(3) ? Math.pow(p(0) * x + p(1), p(2)) + p(4) : p(5) * x + p(6); break;
          default: y = x;
        }
      } catch { y = x; }
      t[i] = Math.max(0, Math.min(1, isFinite(y) ? y : x));
    }
    return t;
  }

  return new Float64Array(0); // unknown type → identity
}

/** Byte size of a 'curv'/'para' tag, 4-byte aligned */
function curvTagByteSize(buf: Uint8Array, off: number): number {
  if (off + 12 > buf.length) return 4;
  const type = rStr(buf, off, 4);
  if (type === 'curv') {
    const count = r32(buf, off + 8);
    const raw = 12 + (count <= 1 ? count * 2 : count * 2);
    return Math.ceil(raw / 4) * 4;
  }
  if (type === 'para') {
    const funcType = r16(buf, off + 8);
    const nParams = [1, 3, 4, 5, 7][funcType] ?? 0;
    return Math.ceil((12 + nParams * 4) / 4) * 4;
  }
  return 4;
}

// ── XYZ → Lab (D50) ───────────────────────────────────────────────────────────

const D50 = { X: 0.9642, Y: 1.0, Z: 0.8249 };

function xyzToLab(X: number, Y: number, Z: number): { L: number; a: number; b: number } {
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787037 * t + 16 / 116);
  return {
    L: 116 * f(Y / D50.Y) - 16,
    a: 500 * (f(X / D50.X) - f(Y / D50.Y)),
    b: 200 * (f(Y / D50.Y) - f(Z / D50.Z)),
  };
}

// ── PCS decoding ──────────────────────────────────────────────────────────────

function pcsToLab(o0: number, o1: number, o2: number, pcs: string): { L: number; a: number; b: number } {
  if (pcs.startsWith('Lab')) {
    return { L: o0 * 100, a: o1 * 255 - 128, b: o2 * 255 - 128 };
  }
  // XYZ PCS: 0→0, 1→1.99997  (ICC fixed-point encoding)
  const scale = 1 + 32767 / 32768;
  return xyzToLab(o0 * scale, o1 * scale, o2 * scale);
}

// ── Point builder ─────────────────────────────────────────────────────────────

function buildPoints(
  gridSize: number,
  clut: Float64Array,
  inputTables: Float64Array[],
  outputTables: Float64Array[],
  nOut: number,
  pcs: string,
): LabPoint[] {
  const G = gridSize;
  if (!G || G < 2 || !isFinite(G)) return [];

  const points: LabPoint[] = [];

  for (let ri = 0; ri < G; ri++) {
    for (let gi = 0; gi < G; gi++) {
      for (let bi = 0; bi < G; bi++) {
        const rNorm = (G > 1) ? ri / (G - 1) : 0;
        const gNorm = (G > 1) ? gi / (G - 1) : 0;
        const bNorm = (G > 1) ? bi / (G - 1) : 0;

        // CLUT lookup (R slow, B fast ordering)
        const base = (ri * G * G + gi * G + bi) * nOut;
        if (base + nOut - 1 >= clut.length) continue;

        const c0 = clut[base];
        const c1 = clut[base + 1];
        const c2 = clut[base + 2];

        // Apply output / B curves
        const o0 = outputTables.length > 0 ? applyTable(outputTables[0], c0) : c0;
        const o1 = outputTables.length > 1 ? applyTable(outputTables[1], c1) : c1;
        const o2 = outputTables.length > 2 ? applyTable(outputTables[2], c2) : c2;

        const { L, a, b } = pcsToLab(o0, o1, o2, pcs);

        // Filter out NaN / Infinity / wildly out-of-range values
        if (!isFinite(L) || !isFinite(a) || !isFinite(b)) continue;
        if (L < -5 || L > 110 || a < -160 || a > 160 || b < -160 || b > 160) continue;

        points.push({ L, a, b, r: rNorm, g: gNorm, bl: bNorm, ri, gi, bi });
      }
    }
  }
  return points;
}

// ── lut16Type parser ──────────────────────────────────────────────────────────

function parseLut16(buf: Uint8Array, off: number, pcs: string): ICCLutData | null {
  if (off + 52 > buf.length) return null;

  const nIn  = r8(buf, off + 8);
  const nOut = r8(buf, off + 9);
  const G    = r8(buf, off + 10);
  const nInEntries  = r16(buf, off + 48);
  const nOutEntries = r16(buf, off + 50);

  if (nIn < 1 || nOut < 1 || G < 2 || nInEntries < 1 || nOutEntries < 1) return null;

  let pos = off + 52;

  const inputTables: Float64Array[] = [];
  for (let ch = 0; ch < nIn; ch++) {
    const t = new Float64Array(nInEntries);
    for (let i = 0; i < nInEntries; i++) { t[i] = r16(buf, pos) / 65535; pos += 2; }
    inputTables.push(t);
  }

  const total = Math.pow(G, nIn);
  const clut  = new Float64Array(total * nOut);
  for (let i = 0; i < clut.length; i++) { clut[i] = r16(buf, pos) / 65535; pos += 2; }

  const outputTables: Float64Array[] = [];
  for (let ch = 0; ch < nOut; ch++) {
    const t = new Float64Array(nOutEntries);
    for (let i = 0; i < nOutEntries; i++) { t[i] = r16(buf, pos) / 65535; pos += 2; }
    outputTables.push(t);
  }

  const points = buildPoints(G, clut, inputTables, outputTables, nOut, pcs);
  return { gridSize: G, inputChannels: nIn, outputChannels: nOut, points };
}

// ── lut8Type parser ───────────────────────────────────────────────────────────

function parseLut8(buf: Uint8Array, off: number, pcs: string): ICCLutData | null {
  if (off + 48 > buf.length) return null;

  const nIn  = r8(buf, off + 8);
  const nOut = r8(buf, off + 9);
  const G    = r8(buf, off + 10);

  if (nIn < 1 || nOut < 1 || G < 2) return null;

  let pos = off + 48;
  const N = 256;

  const inputTables: Float64Array[] = [];
  for (let ch = 0; ch < nIn; ch++) {
    const t = new Float64Array(N);
    for (let i = 0; i < N; i++) { t[i] = r8(buf, pos) / 255; pos++; }
    inputTables.push(t);
  }

  const total = Math.pow(G, nIn);
  const clut  = new Float64Array(total * nOut);
  for (let i = 0; i < clut.length; i++) { clut[i] = r8(buf, pos) / 255; pos++; }

  const outputTables: Float64Array[] = [];
  for (let ch = 0; ch < nOut; ch++) {
    const t = new Float64Array(N);
    for (let i = 0; i < N; i++) { t[i] = r8(buf, pos) / 255; pos++; }
    outputTables.push(t);
  }

  const points = buildPoints(G, clut, inputTables, outputTables, nOut, pcs);
  return { gridSize: G, inputChannels: nIn, outputChannels: nOut, points };
}

// ── lutAToBType parser (with B-curve support) ─────────────────────────────────

function parseLutAToB(buf: Uint8Array, off: number, pcs: string): ICCLutData | null {
  if (off + 32 > buf.length) return null;

  const nIn  = r8(buf, off + 8);
  const nOut = r8(buf, off + 9);

  // Offsets are relative to the start of the tag
  const bCurvesOff = r32(buf, off + 12);
  // const matrixOff  = r32(buf, off + 16);  // not used yet
  // const mCurvesOff = r32(buf, off + 20);  // not used yet
  const clutOff    = r32(buf, off + 24);
  // const aCurvesOff = r32(buf, off + 28);  // not used yet

  if (clutOff === 0) return null;   // no CLUT → can't visualise

  // ── Read B curves (output curves → PCS encoding) ──
  const bCurves: Float64Array[] = [];
  if (bCurvesOff > 0) {
    let curveOff = off + bCurvesOff;
    for (let ch = 0; ch < nOut && ch < 3; ch++) {
      if (curveOff + 8 > buf.length) break;
      bCurves.push(readCurvTag(buf, curveOff));
      curveOff += curvTagByteSize(buf, curveOff);
    }
  }

  // ── Read CLUT ────────────────────────────────────────────────────────────
  const clutBase = off + clutOff;
  if (clutBase + 20 > buf.length) return null;

  // Grid sizes: one byte per input channel (up to 16), rest zero-padded
  const gridSizes: number[] = [];
  for (let i = 0; i < nIn && i < 16; i++) {
    const g = r8(buf, clutBase + i);
    gridSizes.push(g);
  }

  const G = gridSizes[0];   // assume uniform grid
  if (!G || G < 2) return null;

  const precision = r8(buf, clutBase + 16);   // 1 = uint8, 2 = uint16
  if (precision !== 1 && precision !== 2) return null;

  let pos = clutBase + 20;
  const total = gridSizes.slice(0, nIn).reduce((a, v) => a * v, 1);
  if (!isFinite(total) || total <= 0) return null;

  const clut = new Float64Array(total * nOut);
  if (precision === 2) {
    for (let i = 0; i < clut.length; i++) { clut[i] = r16(buf, pos) / 65535; pos += 2; }
  } else {
    for (let i = 0; i < clut.length; i++) { clut[i] = r8(buf, pos) / 255; pos++; }
  }

  const points = buildPoints(G, clut, [], bCurves, nOut, pcs);

  console.log(`[ICC mAB] grid=${G} nIn=${nIn} nOut=${nOut} pcs="${pcs}" bCurves=${bCurves.length} points=${points.length}`);
  if (points.length > 0) {
    const Ls = points.map(p => p.L);
    const as = points.map(p => p.a);
    const bs = points.map(p => p.b);
    console.log(`[ICC mAB] L: ${Math.min(...Ls).toFixed(1)}–${Math.max(...Ls).toFixed(1)}  a: ${Math.min(...as).toFixed(1)}–${Math.max(...as).toFixed(1)}  b: ${Math.min(...bs).toFixed(1)}–${Math.max(...bs).toFixed(1)}`);
  }

  return { gridSize: G, inputChannels: nIn, outputChannels: nOut, points };
}

// ── Description tag reader ────────────────────────────────────────────────────

function readDesc(buf: Uint8Array, off: number): string {
  const type = rStr(buf, off, 4);
  try {
    if (type === 'desc') {
      const len = r32(buf, off + 8);
      return rStr(buf, off + 12, Math.min(len > 0 ? len - 1 : 0, 128)).replace(/\0/g, '');
    }
    if (type === 'mluc') {
      const recCount = r32(buf, off + 8);
      if (recCount > 0) {
        const recSize = r32(buf, off + 12);
        if (recSize >= 12) {
          const strLen = r32(buf, off + 20);
          const strOff = r32(buf, off + 24);
          let s = '';
          for (let i = 0; i < strLen; i += 2) {
            const code = r16(buf, off + strOff + i);
            if (code > 0) s += String.fromCharCode(code);
          }
          return s;
        }
      }
    }
  } catch { /* ignore */ }
  return '';
}

// ── Main entry point ──────────────────────────────────────────────────────────

export function parseICCProfile(data: ArrayBuffer): ParsedICCProfile | null {
  try {
    const buf = new Uint8Array(data);
    if (buf.length < 132) return null;

    // Header
    const profileSize = r32(buf, 0);
    const verByte     = buf[8] ?? 0;
    const version     = { major: (verByte >> 4) & 0xf, minor: verByte & 0xf };
    const deviceClass = rStr(buf, 12, 4).trim();
    const colorSpace  = rStr(buf, 16, 4).trim();
    const pcs         = rStr(buf, 20, 4); // preserve trailing space ('Lab '/'XYZ ')

    // Tag table
    const tagCount = r32(buf, 128);
    const tags = new Map<string, { offset: number; size: number }>();
    for (let i = 0; i < tagCount && i < 300; i++) {
      const base = 132 + i * 12;
      if (base + 12 > buf.length) break;
      const sig = rStr(buf, base, 4);
      tags.set(sig, { offset: r32(buf, base + 4), size: r32(buf, base + 8) });
    }

    const rawTags = Array.from(tags.keys());

    // Metadata
    const description  = tags.get('desc')  ? readDesc(buf, tags.get('desc')!.offset)  : undefined;
    const manufacturer = tags.get('dmnd')  ? readDesc(buf, tags.get('dmnd')!.offset)  : undefined;
    const model        = tags.get('dmdd')  ? readDesc(buf, tags.get('dmdd')!.offset)  : undefined;

    const header: ICCProfileHeader = {
      profileSize, version, deviceClass, colorSpace,
      pcs: pcs.trim(),
      description: description || undefined,
      manufacturer: manufacturer || undefined,
      model: model || undefined,
    };

    // Find LUT tag
    const lutTagInfo = tags.get('A2B0') ?? tags.get('A2B1') ?? tags.get('A2B2');
    let lut: ICCLutData | null = null;

    if (lutTagInfo) {
      const tagType = rStr(buf, lutTagInfo.offset, 4);
      console.log(`[ICC] A2B tag: "${tagType}"  pcs: "${pcs}"  class: "${deviceClass}"`);

      if      (tagType === 'mft2') lut = parseLut16   (buf, lutTagInfo.offset, pcs);
      else if (tagType === 'mft1') lut = parseLut8    (buf, lutTagInfo.offset, pcs);
      else if (tagType === 'mAB ') lut = parseLutAToB (buf, lutTagInfo.offset, pcs);
      else console.warn(`[ICC] Unsupported LUT tag type: "${tagType}"`);

      if (lut) {
        console.log(`[ICC] Parsed: grid=${lut.gridSize} points=${lut.points.length}`);
      } else {
        console.warn('[ICC] LUT parsing returned null');
      }
    } else {
      console.warn('[ICC] No A2B0/A2B1/A2B2 tag found. Available tags:', rawTags.join(', '));
    }

    return { header, lut, rawTags };
  } catch (err) {
    console.error('[ICC] Parse error:', err);
    return null;
  }
}
