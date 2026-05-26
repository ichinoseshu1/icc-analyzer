'use client';

import React, { useState, useCallback, useRef, lazy, Suspense, Component } from 'react';
import { parseICCProfile } from '@/app/lib/icc/parser';
import type { ParsedICCProfile } from '@/app/lib/icc/types';

// Lazy-load the Three.js scene to avoid SSR issues
const LabScene = lazy(() => import('./LabScene'));

// ── Error boundary — catches Three.js / WebGL render errors ──────────────────

class SceneErrorBoundary extends Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-3 p-6">
          <div className="w-12 h-12 rounded-full bg-red-900/30 border border-red-500/30 flex items-center justify-center">
            <svg className="w-6 h-6 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
            </svg>
          </div>
          <p className="text-red-300 text-sm font-medium">3D レンダリングエラー</p>
          <p className="text-white/40 text-xs text-center max-w-xs">{this.state.error.message}</p>
          <button
            onClick={() => this.setState({ error: null })}
            className="px-4 py-1.5 text-xs rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white/90 transition-all"
          >
            再試行
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── File drop zone ────────────────────────────────────────────────────────────

function DropZone({ onFile }: { onFile: (f: File) => void }) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files[0];
    if (file) onFile(file);
  };

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`
        flex flex-col items-center justify-center gap-4
        w-full h-full min-h-[300px] rounded-2xl border-2 border-dashed
        cursor-pointer select-none transition-all duration-200
        ${dragging
          ? 'border-indigo-400 bg-indigo-900/20 scale-[1.01]'
          : 'border-white/20 hover:border-indigo-500/60 hover:bg-white/5'}
      `}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".icc,.icm,.ICC,.ICM"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }}
      />

      {/* Icon */}
      <div className={`
        w-20 h-20 rounded-full flex items-center justify-center
        bg-indigo-900/40 border border-indigo-500/30
        transition-transform duration-200 ${dragging ? 'scale-110' : ''}
      `}>
        <svg className="w-10 h-10 text-indigo-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
      </div>

      <div className="text-center">
        <p className="text-lg font-semibold text-white/80">
          {dragging ? 'Drop ICC profile here' : 'Open ICC Profile'}
        </p>
        <p className="text-sm text-white/40 mt-1">
          Drag & drop or click to select (.icc / .icm)
        </p>
      </div>

      <div className="flex gap-2 mt-2">
        {['Scanner', 'Monitor', 'Printer'].map((t) => (
          <span key={t}
            className="px-3 py-1 text-xs rounded-full bg-white/5 border border-white/10 text-white/40">
            {t}
          </span>
        ))}
      </div>
    </div>
  );
}

// ── Profile info panel ────────────────────────────────────────────────────────

const CLASS_LABELS: Record<string, string> = {
  scnr: 'Scanner', mntr: 'Monitor', prtr: 'Printer',
  link: 'Device Link', spac: 'Color Space', abst: 'Abstract', nmcl: 'Named Color',
};

function InfoChip({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[10px] uppercase tracking-wider text-white/30">{label}</span>
      <span className="text-xs text-white/80 font-mono truncate">{value}</span>
    </div>
  );
}

function ProfileInfo({ profile }: { profile: ParsedICCProfile }) {
  const { header, lut, rawTags } = profile;
  const { version, deviceClass, colorSpace, pcs, description, manufacturer, model } = header;

  return (
    <div className="space-y-4">
      {/* Title */}
      <div>
        <h2 className="text-base font-bold text-white truncate" title={description}>
          {description ?? 'Untitled Profile'}
        </h2>
        {manufacturer && (
          <p className="text-xs text-indigo-300/70 mt-0.5 truncate">{manufacturer}{model ? ` — ${model}` : ''}</p>
        )}
      </div>

      {/* Grid of chips */}
      <div className="grid grid-cols-2 gap-x-4 gap-y-3">
        <InfoChip label="Class"   value={CLASS_LABELS[deviceClass] ?? deviceClass} />
        <InfoChip label="Version" value={`${version.major}.${version.minor}`} />
        <InfoChip label="Device"  value={colorSpace} />
        <InfoChip label="PCS"     value={pcs} />
        <InfoChip label="Size"    value={`${(header.profileSize / 1024).toFixed(1)} KB`} />
        <InfoChip label="Tags"    value={String(rawTags.length)} />
      </div>

      {/* LUT info */}
      {lut ? (
        <div className="rounded-xl bg-emerald-900/20 border border-emerald-500/20 p-3 space-y-1.5">
          <p className="text-[10px] uppercase tracking-wider text-emerald-400/60">3D-LUT (A2B)</p>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div>
              <div className="text-lg font-bold text-emerald-300">{lut.gridSize}</div>
              <div className="text-[10px] text-white/40">Grid pts</div>
            </div>
            <div>
              <div className="text-lg font-bold text-emerald-300">{lut.inputChannels}</div>
              <div className="text-[10px] text-white/40">In ch</div>
            </div>
            <div>
              <div className="text-lg font-bold text-emerald-300">{lut.points.length.toLocaleString()}</div>
              <div className="text-[10px] text-white/40">Points</div>
            </div>
          </div>
        </div>
      ) : (
        <div className="rounded-xl bg-amber-900/20 border border-amber-500/20 p-3">
          <p className="text-xs text-amber-300/70">No A2B LUT found in this profile.</p>
          <p className="text-[11px] text-white/30 mt-1">
            Available tags: {rawTags.filter(t => t.trim()).join(', ')}
          </p>
        </div>
      )}

      {/* Tag list */}
      <details className="group">
        <summary className="cursor-pointer text-[10px] uppercase tracking-wider text-white/30 hover:text-white/60 select-none">
          All tags ({rawTags.length})
        </summary>
        <div className="mt-2 flex flex-wrap gap-1">
          {rawTags.map((t) => (
            <span key={t}
              className={`px-2 py-0.5 text-[10px] font-mono rounded border
                ${t.startsWith('A2B') || t.startsWith('B2A')
                  ? 'bg-indigo-900/30 border-indigo-500/30 text-indigo-300'
                  : 'bg-white/5 border-white/10 text-white/40'}`}>
              {t.trim()}
            </span>
          ))}
        </div>
      </details>
    </div>
  );
}

// ── Controls legend ───────────────────────────────────────────────────────────

function ControlsLegend() {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-white/35">
      {[
        ['Drag', 'Rotate'],
        ['Right-drag / Shift', 'Pan'],
        ['Scroll', 'Zoom'],
        ['Double-click', 'Reset view'],
      ].map(([key, action]) => (
        <span key={key}>
          <span className="font-semibold text-white/50">{key}</span>
          &nbsp;{action}
        </span>
      ))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ICCAnalyzer({ embedded = false }: { embedded?: boolean }) {
  const [profile, setProfile] = useState<ParsedICCProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFile = useCallback((file: File) => {
    setError(null);
    setLoading(true);
    setFileName(file.name);

    const reader = new FileReader();
    reader.onload = (e) => {
      const buf = e.target?.result as ArrayBuffer | null;
      if (!buf) { setError('Failed to read file.'); setLoading(false); return; }

      // Sanity-check magic bytes 'acsp'
      const magic = new Uint8Array(buf, 36, 4);
      const isICC = magic[0] === 0x61 && magic[1] === 0x63 && magic[2] === 0x73 && magic[3] === 0x70;
      if (!isICC) {
        setError('Not a valid ICC profile (missing "acsp" signature).');
        setLoading(false);
        return;
      }

      const parsed = parseICCProfile(buf);
      if (!parsed) {
        setError('Failed to parse ICC profile.');
      } else {
        setProfile(parsed);
      }
      setLoading(false);
    };
    reader.onerror = () => { setError('File read error.'); setLoading(false); };
    reader.readAsArrayBuffer(file);
  }, []);

  return (
    <div className={`flex ${embedded ? 'h-full' : 'h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900'} overflow-hidden`}>

      {/* ── Left sidebar ── */}
      <aside className="
        w-72 shrink-0 flex flex-col gap-4 p-5 overflow-y-auto
        bg-white/[0.03] backdrop-blur-sm border-r border-white/[0.06]
      ">
        {/* Header */}
        <div>
          <h1 className="text-xl font-bold text-white tracking-tight">ICC Analyzer</h1>
          <p className="text-xs text-indigo-300/50 mt-0.5">3D-LUT Lab Color Space Viewer</p>
        </div>

        {/* File button / drop zone */}
        {!profile ? (
          <DropZone onFile={handleFile} />
        ) : (
          <button
            onClick={() => { setProfile(null); setFileName(null); setError(null); }}
            className="
              w-full py-2.5 rounded-xl text-sm font-medium
              bg-white/5 hover:bg-white/10 border border-white/10 hover:border-white/20
              text-white/60 hover:text-white/90 transition-all
            "
          >
            ← Load another profile
          </button>
        )}

        {/* Loading */}
        {loading && (
          <div className="flex items-center gap-2 text-sm text-indigo-300/70 animate-pulse">
            <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
              <path className="opacity-75" fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
            </svg>
            Parsing {fileName}…
          </div>
        )}

        {/* Error */}
        {error && (
          <div className="rounded-xl bg-red-900/20 border border-red-500/20 p-3">
            <p className="text-xs text-red-300">{error}</p>
          </div>
        )}

        {/* Profile info */}
        {profile && <ProfileInfo profile={profile} />}

        {/* Controls hint */}
        <div className="mt-auto pt-4 border-t border-white/5">
          <p className="text-[10px] uppercase tracking-wider text-white/20 mb-2">Controls</p>
          <ControlsLegend />
        </div>
      </aside>

      {/* ── 3D viewport ── */}
      <main className="relative flex-1 overflow-hidden">
        <SceneErrorBoundary>
          <Suspense fallback={
            <div className="flex items-center justify-center h-full">
              <div className="text-white/30 text-sm animate-pulse">Initialising 3D renderer…</div>
            </div>
          }>
            <LabScene lut={profile?.lut ?? null} />
          </Suspense>
        </SceneErrorBoundary>

        {/* Overlay: no file loaded */}
        {!profile && !loading && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <p className="text-white/20 text-sm">Load an ICC profile to visualise the 3D-LUT</p>
          </div>
        )}

        {/* Overlay: file loaded, no LUT */}
        {profile && !profile.lut && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
            <p className="text-amber-300/50 text-sm">Profile loaded — no A2B LUT to display</p>
          </div>
        )}

        {/* Bottom bar */}
        {profile?.lut && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2.5
            rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-xs text-white/40">
            {profile.lut.points.length.toLocaleString()} LUT points · L* 0–100 · a* / b* ±128 · Scroll to zoom
          </div>
        )}

        {/* Axis legend overlay (top-right) */}
        <div className="absolute top-4 right-4 space-y-1.5
          px-4 py-3 rounded-xl bg-black/30 backdrop-blur-sm border border-white/10 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-5 h-0.5 bg-gradient-to-r from-white/50 to-white/80" />
            <span className="text-white/50">L* (Lightness)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-0.5 bg-gradient-to-r from-green-500 to-red-500" />
            <span className="text-white/50">a* (Green → Red)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-0.5 bg-gradient-to-r from-blue-500 to-yellow-400" />
            <span className="text-white/50">b* (Blue → Yellow)</span>
          </div>
        </div>
      </main>
    </div>
  );
}
