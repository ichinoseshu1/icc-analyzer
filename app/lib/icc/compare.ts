/**
 * ICC Profile Comparison — trilinear interpolation + chroma gamut diff
 *
 * Strategy:
 *   For every grid node in the MAIN LUT (ri, gi, bi) we have a Lab output.
 *   We look up the same device coordinates in the COMPARISON LUT via trilinear
 *   interpolation (when grid sizes differ) and compute the chroma difference:
 *
 *     ΔC* = C*_comp − C*_main   (C* = sqrt(a*² + b*²))
 *
 *   ΔC* > 0  → comparison gamut is WIDER at that device point   (green)
 *   ΔC* < 0  → comparison gamut is NARROWER                     (red)
 */

import type { ICCLutData, LabPoint } from './types';

export interface DiffPoint {
  /** Lab coords of the MAIN profile at this device node */
  L: number; a: number; b: number;
  /** Chroma diff: positive = wider (comp > main), negative = narrower */
  dC: number;
  /** Grid indices in the MAIN LUT */
  ri: number; gi: number; bi: number;
}

// ── Trilinear interpolation in the comparison LUT ────────────────────────────

function trilinearLookup(
  lut: ICCLutData,
  rNorm: number,   // 0–1 normalised device R
  gNorm: number,
  bNorm: number,
): { L: number; a: number; b: number } | null {
  const G = lut.gridSize;
  if (G < 2) return null;

  // Map normalised device values to fractional grid coordinates
  const rf = rNorm * (G - 1);
  const gf = gNorm * (G - 1);
  const bf = bNorm * (G - 1);

  const r0 = Math.min(Math.floor(rf), G - 2);
  const g0 = Math.min(Math.floor(gf), G - 2);
  const b0 = Math.min(Math.floor(bf), G - 2);

  const dr = rf - r0;
  const dg = gf - g0;
  const db = bf - b0;

  // Build index map once — use the same key scheme as WireGrid
  const key = (ri: number, gi: number, bi: number) => ri * G * G + gi * G + bi;
  const ptMap = new Map<number, LabPoint>();
  lut.points.forEach(pt => ptMap.set(key(pt.ri, pt.gi, pt.bi), pt));

  // Fetch the 8 corners
  const corners: Array<LabPoint | undefined> = [
    ptMap.get(key(r0,   g0,   b0  )),
    ptMap.get(key(r0+1, g0,   b0  )),
    ptMap.get(key(r0,   g0+1, b0  )),
    ptMap.get(key(r0+1, g0+1, b0  )),
    ptMap.get(key(r0,   g0,   b0+1)),
    ptMap.get(key(r0+1, g0,   b0+1)),
    ptMap.get(key(r0,   g0+1, b0+1)),
    ptMap.get(key(r0+1, g0+1, b0+1)),
  ];

  if (corners.some(c => !c)) return null;   // gap from NaN-filtering

  const [c000, c100, c010, c110, c001, c101, c011, c111] = corners as LabPoint[];

  // Trilinear weights
  const w000 = (1-dr)*(1-dg)*(1-db);
  const w100 =    dr *(1-dg)*(1-db);
  const w010 = (1-dr)*   dg *(1-db);
  const w110 =    dr *   dg *(1-db);
  const w001 = (1-dr)*(1-dg)*   db;
  const w101 =    dr *(1-dg)*   db;
  const w011 = (1-dr)*   dg *   db;
  const w111 =    dr *   dg *   db;

  const interp = (field: 'L' | 'a' | 'b') =>
    w000*c000[field] + w100*c100[field] + w010*c010[field] + w110*c110[field] +
    w001*c001[field] + w101*c101[field] + w011*c011[field] + w111*c111[field];

  return { L: interp('L'), a: interp('a'), b: interp('b') };
}

// ── Main comparison function ──────────────────────────────────────────────────

export function computeDiff(main: ICCLutData, comp: ICCLutData): DiffPoint[] {
  const G    = main.gridSize;
  const diff: DiffPoint[] = [];

  for (const pt of main.points) {
    // Normalised device coordinates of this main-LUT node
    const rNorm = pt.ri / (G - 1);
    const gNorm = pt.gi / (G - 1);
    const bNorm = pt.bi / (G - 1);

    // Look up the same device position in the comparison LUT
    const compLab = trilinearLookup(comp, rNorm, gNorm, bNorm);
    if (!compLab) continue;

    const Cm = Math.sqrt(pt.a * pt.a + pt.b * pt.b);   // main chroma
    const Cc = Math.sqrt(compLab.a * compLab.a + compLab.b * compLab.b);  // comp chroma

    diff.push({
      L: pt.L, a: pt.a, b: pt.b,
      dC: Cc - Cm,
      ri: pt.ri, gi: pt.gi, bi: pt.bi,
    });
  }

  return diff;
}

// ── Normalise ΔC* to [0, 1] for colour mapping ───────────────────────────────

export function normaliseDiff(diff: DiffPoint[]): { maxAbs: number } {
  let maxAbs = 0;
  for (const d of diff) {
    const abs = Math.abs(d.dC);
    if (abs > maxAbs) maxAbs = abs;
  }
  return { maxAbs: maxAbs || 1 };
}
