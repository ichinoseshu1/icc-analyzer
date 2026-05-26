/**
 * Colour-patch CSV parser
 *
 * Finds the first row whose cells look like Lab column headers
 * (L, L*, CIE L*, L*(D50), … and the equivalent for a* and b*),
 * then reads up to maxRows data rows.
 *
 * Also exports a Lab → sRGB converter for colouring the prisms.
 */

export interface PatchData {
  L:  number;   // 0–100
  a:  number;   // typically −128 … +127
  b:  number;   // typically −128 … +127
  r:  number;   // sRGB 0–1  (display colour derived from Lab)
  g:  number;
  bl: number;   // named bl to avoid clash with b*
}

// ── Lab → sRGB ────────────────────────────────────────────────────────────────
//   D50 illuminant (ICC-standard PCS white)
//   Lab → XYZ D50 → linear sRGB (Bradford adaptation) → gamma-corrected sRGB

const D50 = { X: 0.96422, Y: 1.00000, Z: 0.82521 };

function labToLinearRGB(L: number, a: number, b: number): [number, number, number] {
  // Lab → XYZ (D50)
  const fy = (L + 16) / 116;
  const fx = a / 500 + fy;
  const fz = fy - b / 200;
  const d = 6 / 29;
  const f = (t: number) => t > d ? t ** 3 : 3 * d * d * (t - 4 / 29);
  const X = D50.X * f(fx);
  const Y = D50.Y * f(fy);
  const Z = D50.Z * f(fz);

  // XYZ D50 → linear sRGB
  // (ICC-standard Bradford-adapted matrix, D50→D65→sRGB primaries)
  const r =  3.1338561 * X - 1.6168667 * Y - 0.4906146 * Z;
  const g = -0.9787684 * X + 1.9161415 * Y + 0.0334540 * Z;
  const bl = 0.0719453 * X - 0.2289914 * Y + 1.4052427 * Z;
  return [r, g, bl];
}

function srgbGamma(c: number): number {
  c = Math.max(0, Math.min(1, c));
  return c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;
}

export function labToSRGB(L: number, a: number, b: number): { r: number; g: number; bl: number } {
  const [r, g, bl] = labToLinearRGB(L, a, b);
  return { r: srgbGamma(r), g: srgbGamma(g), bl: srgbGamma(bl) };
}

// ── CSV helpers ───────────────────────────────────────────────────────────────

/** Split a CSV / TSV line respecting basic quoting */
function splitLine(line: string): string[] {
  const sep = line.includes('\t') ? '\t' : ',';
  return line.split(sep).map(c => c.trim().replace(/^"|"$/g, ''));
}

/** Does this cell look like an L* column header? */
const isLcol = (s: string) =>
  /^l[\*]?(\s*\(.*\))?$/i.test(s) || /^cie.?l[\*]?$/i.test(s);

/** Does this cell look like an a* column header? */
const isAcol = (s: string) =>
  /^a[\*]?(\s*\(.*\))?$/i.test(s) || /^cie.?a[\*]?$/i.test(s);

/** Does this cell look like a b* column header? */
const isBcol = (s: string) =>
  /^b[\*]?(\s*\(.*\))?$/i.test(s) || /^cie.?b[\*]?$/i.test(s);

// ── Main parser ───────────────────────────────────────────────────────────────

export function parsePatchCSV(text: string, maxRows = 288): PatchData[] {
  const lines = text.split(/\r?\n/).filter(l => l.trim() !== '');

  let dataStart = -1;
  let lIdx = -1, aIdx = -1, bIdx = -1;

  // Find the header row containing L, a, b column names
  for (let i = 0; i < lines.length; i++) {
    const cells = splitLine(lines[i]);
    const lI = cells.findIndex(c => isLcol(c));
    const aI = cells.findIndex(c => isAcol(c));
    const bI = cells.findIndex(c => isBcol(c));

    if (lI >= 0 && aI >= 0 && bI >= 0) {
      lIdx = lI;  aIdx = aI;  bIdx = bI;
      dataStart = i + 1;
      break;
    }
  }

  if (dataStart < 0) return [];   // header not found

  const patches: PatchData[] = [];
  const maxCol = Math.max(lIdx, aIdx, bIdx);

  for (let i = dataStart; i < lines.length && patches.length < maxRows; i++) {
    const cells = splitLine(lines[i]);
    if (cells.length <= maxCol) continue;

    const L = parseFloat(cells[lIdx]);
    const a = parseFloat(cells[aIdx]);
    const b = parseFloat(cells[bIdx]);
    if (!isFinite(L) || !isFinite(a) || !isFinite(b)) continue;

    const { r, g, bl } = labToSRGB(L, a, b);
    patches.push({ L, a, b, r, g, bl });
  }

  return patches;
}
