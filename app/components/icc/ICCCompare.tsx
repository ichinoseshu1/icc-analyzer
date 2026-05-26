'use client';

/**
 * Mode2 — ICC Profile Comparison
 *
 * Two file loaders (Main / Comparison) + two opacity sliders.
 * Computes chroma diff and passes to ComparisonScene.
 */

import React, { useState, useCallback, useRef, lazy, Suspense, Component, useEffect } from 'react';
import { parseICCProfile } from '@/app/lib/icc/parser';
import type { ParsedICCProfile } from '@/app/lib/icc/types';
import { computeDiff } from '@/app/lib/icc/compare';
import type { DiffPoint } from '@/app/lib/icc/compare';

const ComparisonScene = lazy(() => import('./ComparisonScene'));

// ── Error boundary ────────────────────────────────────────────────────────────

class SceneErrorBoundary extends Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };
  static getDerivedStateFromError(e: Error) { return { error: e }; }
  render() {
    if (this.state.error) {
      return (
        <div className="flex flex-col items-center justify-center h-full gap-3 p-6">
          <p className="text-red-300 text-sm font-medium">3D レンダリングエラー</p>
          <p className="text-white/40 text-xs text-center max-w-xs">{this.state.error.message}</p>
          <button onClick={() => this.setState({ error: null })}
            className="px-4 py-1.5 text-xs rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-white/60 hover:text-white/90 transition-all">
            再試行
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ── File loader card ──────────────────────────────────────────────────────────

function FileCard({
  label, accentClass, profile, loading, error, onFile, onReset,
}: {
  label: string;
  accentClass: string;  // e.g. 'indigo'
  profile: ParsedICCProfile | null;
  loading: boolean;
  error: string | null;
  onFile: (f: File) => void;
  onReset: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const f = e.dataTransfer.files[0];
    if (f) onFile(f);
  };

  if (profile) {
    return (
      <div className={`rounded-xl border p-3 space-y-1.5 bg-white/[0.03] border-${accentClass}-500/30`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className={`text-[10px] uppercase tracking-wider text-${accentClass}-400/60`}>{label}</p>
            <p className="text-xs font-semibold text-white truncate" title={profile.header.description ?? ''}>
              {profile.header.description ?? 'Untitled'}
            </p>
            {profile.header.manufacturer && (
              <p className="text-[11px] text-white/40 truncate">{profile.header.manufacturer}</p>
            )}
          </div>
          <button
            onClick={onReset}
            className="shrink-0 text-[10px] text-white/30 hover:text-white/70 transition-colors mt-0.5"
            title="Remove">
            ✕
          </button>
        </div>
        <div className="flex gap-3 text-[10px] text-white/40">
          <span>Grid: <strong className="text-white/70">{profile.lut?.gridSize ?? '—'}</strong></span>
          <span>Pts: <strong className="text-white/70">{profile.lut?.points.length.toLocaleString() ?? '—'}</strong></span>
        </div>
        {!profile.lut && (
          <p className="text-[11px] text-amber-300/60">No A2B LUT found</p>
        )}
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      onClick={() => inputRef.current?.click()}
      className={`
        flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed
        cursor-pointer select-none transition-all duration-200 py-5 px-3
        ${dragging
          ? `border-${accentClass}-400 bg-${accentClass}-900/20 scale-[1.01]`
          : `border-white/15 hover:border-${accentClass}-500/50 hover:bg-white/5`}
      `}
    >
      <input
        ref={inputRef}
        type="file"
        accept=".icc,.icm,.ICC,.ICM"
        className="hidden"
        onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); }}
      />
      {loading ? (
        <svg className="w-5 h-5 animate-spin text-white/40" viewBox="0 0 24 24" fill="none">
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
        </svg>
      ) : (
        <svg className={`w-6 h-6 text-${accentClass}-400/60`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
            d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
        </svg>
      )}
      <div className="text-center">
        <p className={`text-xs font-semibold text-${accentClass}-300/70`}>{label}</p>
        <p className="text-[10px] text-white/30 mt-0.5">Drop or click (.icc/.icm)</p>
      </div>
      {error && <p className="text-[10px] text-red-400 text-center">{error}</p>}
    </div>
  );
}

// ── Opacity slider ────────────────────────────────────────────────────────────

function OpacitySlider({
  label, value, onChange, colorClass,
}: {
  label: string; value: number; onChange: (v: number) => void; colorClass: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]">
        <span className="uppercase tracking-wider text-white/30">{label}</span>
        <span className={`font-mono text-${colorClass}-300/70`}>{Math.round(value * 100)}%</span>
      </div>
      <input
        type="range" min={0} max={100} step={1}
        value={Math.round(value * 100)}
        onChange={(e) => onChange(Number(e.target.value) / 100)}
        className={`w-full h-1.5 rounded-full appearance-none cursor-pointer
          bg-white/10 accent-${colorClass}-400`}
      />
    </div>
  );
}

// ── Parsing helper ────────────────────────────────────────────────────────────

function useProfileLoader() {
  const [profile, setProfile] = useState<ParsedICCProfile | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState<string | null>(null);

  const load = useCallback((file: File) => {
    setError(null); setLoading(true);
    const reader = new FileReader();
    reader.onload = (e) => {
      const buf = e.target?.result as ArrayBuffer | null;
      if (!buf) { setError('File read failed'); setLoading(false); return; }
      const magic = new Uint8Array(buf, 36, 4);
      const ok = magic[0]===0x61&&magic[1]===0x63&&magic[2]===0x73&&magic[3]===0x70;
      if (!ok) { setError('Not a valid ICC profile'); setLoading(false); return; }
      const parsed = parseICCProfile(buf);
      if (!parsed) { setError('Parse failed'); } else { setProfile(parsed); }
      setLoading(false);
    };
    reader.onerror = () => { setError('File read error'); setLoading(false); };
    reader.readAsArrayBuffer(file);
  }, []);

  const reset = useCallback(() => { setProfile(null); setError(null); }, []);

  return { profile, loading, error, load, reset };
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ICCCompare({ embedded = false }: { embedded?: boolean }) {
  const main = useProfileLoader();
  const comp = useProfileLoader();

  const [wireOpacity,  setWireOpacity]  = useState(0.45);
  const [gamutOpacity, setGamutOpacity] = useState(0.80);

  // Compute diff whenever both LUTs are available
  const [diff, setDiff] = useState<DiffPoint[] | null>(null);

  useEffect(() => {
    if (main.profile?.lut && comp.profile?.lut) {
      // Defer to avoid blocking the main thread on large LUTs
      const id = setTimeout(() => {
        const d = computeDiff(main.profile!.lut!, comp.profile!.lut!);
        setDiff(d);
      }, 0);
      return () => clearTimeout(id);
    } else {
      setDiff(null);
    }
  }, [main.profile, comp.profile]);

  const bothLoaded  = !!main.profile?.lut && !!comp.profile?.lut;
  const widerCount  = diff ? diff.filter(d => d.dC > 0).length : 0;
  const narrowCount = diff ? diff.filter(d => d.dC < 0).length : 0;

  return (
    <div className={`flex h-full ${embedded ? '' : 'h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900'} overflow-hidden`}>

      {/* ── Left sidebar ── */}
      <aside className="
        w-72 shrink-0 flex flex-col gap-4 p-5 overflow-y-auto
        bg-white/[0.03] backdrop-blur-sm border-r border-white/[0.06]
      ">
        <div>
          <h2 className="text-sm font-bold text-white">Profile Comparison</h2>
          <p className="text-[11px] text-indigo-300/50 mt-0.5">Gamut diff in Lab space</p>
        </div>

        {/* File cards */}
        <FileCard
          label="Main profile"
          accentClass="indigo"
          profile={main.profile}
          loading={main.loading}
          error={main.error}
          onFile={main.load}
          onReset={main.reset}
        />
        <FileCard
          label="Comparison profile"
          accentClass="violet"
          profile={comp.profile}
          loading={comp.loading}
          error={comp.error}
          onFile={comp.load}
          onReset={comp.reset}
        />

        {/* Diff stats */}
        {bothLoaded && diff && (
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 space-y-2">
            <p className="text-[10px] uppercase tracking-wider text-white/30">Comparison result</p>
            <div className="flex gap-3">
              <div className="flex-1 text-center rounded-lg bg-green-900/25 border border-green-500/25 py-2">
                <div className="text-base font-bold text-green-300">{widerCount.toLocaleString()}</div>
                <div className="text-[10px] text-white/40">Wider pts</div>
              </div>
              <div className="flex-1 text-center rounded-lg bg-red-900/25 border border-red-500/25 py-2">
                <div className="text-base font-bold text-red-300">{narrowCount.toLocaleString()}</div>
                <div className="text-[10px] text-white/40">Narrower pts</div>
              </div>
            </div>
          </div>
        )}

        {/* Opacity sliders */}
        <div className="space-y-4">
          <p className="text-[10px] uppercase tracking-wider text-white/20">Opacity</p>
          <OpacitySlider
            label="Wire grid"
            value={wireOpacity}
            onChange={setWireOpacity}
            colorClass="slate"
          />
          <OpacitySlider
            label="Gamut diff"
            value={gamutOpacity}
            onChange={setGamutOpacity}
            colorClass="emerald"
          />
        </div>

        {/* Colour legend */}
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
          <p className="text-[10px] uppercase tracking-wider text-white/30">Legend</p>
          <div className="flex items-center gap-2 text-xs">
            <span className="w-3 h-3 rounded bg-gradient-to-br from-indigo-300 to-purple-400 shrink-0" />
            <span className="text-white/60">■ Main profile (device RGB)</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="w-3 h-3 rounded-full bg-green-500 shrink-0" />
            <span className="text-white/60">● Comparison wider (C*↑)</span>
          </div>
          <div className="flex items-center gap-2 text-xs">
            <span className="w-3 h-3 rounded-full bg-red-500 shrink-0" />
            <span className="text-white/60">● Comparison narrower (C*↓)</span>
          </div>
          <p className="text-[10px] text-white/25 pt-1">Sphere size ∝ |ΔC*| magnitude</p>
        </div>

        {/* Controls hint */}
        <div className="mt-auto pt-4 border-t border-white/5">
          <p className="text-[10px] uppercase tracking-wider text-white/20 mb-2">Controls</p>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[11px] text-white/35">
            {[['Drag','Rotate'],['Scroll','Zoom'],['Right-drag','Pan']].map(([k,v])=>(
              <span key={k}><span className="font-semibold text-white/50">{k}</span>&nbsp;{v}</span>
            ))}
          </div>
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
            <ComparisonScene
              lut={main.profile?.lut ?? null}
              diff={diff}
              wireOpacity={wireOpacity}
              gamutOpacity={gamutOpacity}
            />
          </Suspense>
        </SceneErrorBoundary>

        {/* Placeholder when no files loaded */}
        {!main.profile && !comp.profile && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-2">
            <p className="text-white/20 text-sm">Load two ICC profiles to compare gamuts</p>
          </div>
        )}

        {/* Waiting for second profile */}
        {main.profile && !comp.profile && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-2">
            <p className="text-white/30 text-sm">Main profile loaded — load a comparison profile</p>
          </div>
        )}

        {/* Bottom bar */}
        {bothLoaded && diff && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2.5
            rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-xs text-white/40">
            {diff.length.toLocaleString()} comparison points ·
            <span className="text-green-400 ml-1">{widerCount.toLocaleString()} wider</span> ·
            <span className="text-red-400 ml-1">{narrowCount.toLocaleString()} narrower</span>
          </div>
        )}

        {/* Axis legend overlay (top-right) */}
        <div className="absolute top-4 right-4 space-y-1.5 px-4 py-3 rounded-xl bg-black/30 backdrop-blur-sm border border-white/10 text-xs">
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
