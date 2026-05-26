// ICC Profile Analysis — Type Definitions

export interface LabPoint {
  L: number;   // 0–100
  a: number;   // −128–127
  b: number;   // −128–127
  r: number;   // 0–1 device R
  g: number;   // 0–1 device G
  bl: number;  // 0–1 device B (bl to avoid name clash with b*)
  ri: number;  // grid index R
  gi: number;  // grid index G
  bi: number;  // grid index B
}

export interface ICCLutData {
  gridSize: number;
  inputChannels: number;
  outputChannels: number;
  points: LabPoint[];
}

export interface ICCProfileHeader {
  profileSize: number;
  version: { major: number; minor: number };
  /** 'scnr' | 'mntr' | 'prtr' | … */
  deviceClass: string;
  /** 'RGB ' | 'CMYK' | … */
  colorSpace: string;
  /** 'Lab ' | 'XYZ ' */
  pcs: string;
  description?: string;
  manufacturer?: string;
  model?: string;
}

export interface ParsedICCProfile {
  header: ICCProfileHeader;
  /** null if no A2B LUT tag found or unsupported tag type */
  lut: ICCLutData | null;
  rawTags: string[];
}
