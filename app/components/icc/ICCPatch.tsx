'use client';

/**
 * Mode3 — Patch Plot
 *
 * Load an ICC profile (for gamut context) and a CSV of 288 Lab measurements.
 * Shows where the colour patches fall inside the ICC profile gamut.
 */

import React, { useState, useCallback, useRef, lazy, Suspense, Component } from 'react';
import { parseICCProfile } from '@/app/lib/icc/parser';
import { parsePatchCSV } from '@/app/lib/icc/patchParser';
import type { ParsedICCProfile } from '@/app/lib/icc/types';
import type { PatchData } from '@/app/lib/icc/patchParser';

const PatchScene = lazy(() => import('./PatchScene'));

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

// ── Generic file-loader card ──────────────────────────────────────────────────

function FileCard({
  label, accept, accentColor, loaded, loadedName, loading, error, onFile, onReset, children,
}: {
  label: string;
  accept: string;
  accentColor: 'indigo' | 'teal';
  loaded: boolean;
  loadedName: string | null;
  loading: boolean;
  error: string | null;
  onFile: (f: File) => void;
  onReset: () => void;
  children?: React.ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const accent = {
    indigo: { border: 'border-indigo-500/30', bg: 'bg-indigo-900/20', hover: 'hover:border-indigo-500/50', text: 'text-indigo-400/60', tag: 'text-indigo-300' },
    teal:   { border: 'border-teal-500/30',   bg: 'bg-teal-900/20',   hover: 'hover:border-teal-500/50',   text: 'text-teal-400/60',   tag: 'text-teal-300'   },
  }[accentColor];

  if (loaded) {
    return (
      <div className={`rounded-xl border p-3 space-y-1.5 bg-white/[0.03] ${accent.border}`}>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className={`text-[10px] uppercase tracking-wider ${accent.text}`}>{label}</p>
            <p className="text-xs font-semibold text-white truncate" title={loadedName ?? ''}>{loadedName}</p>
          </div>
          <button onClick={onReset} className="shrink-0 text-[10px] text-white/30 hover:text-white/70 transition-colors mt-0.5" title="Remove">✕</button>
        </div>
        {children}
      </div>
    );
  }

  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => { e.preventDefault(); setDragging(false); const f=e.dataTransfer.files[0]; if(f) onFile(f); }}
      onClick={() => inputRef.current?.click()}
      className={`
        flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed
        cursor-pointer select-none transition-all duration-200 py-5 px-3
        ${dragging ? `${accent.border} ${accent.bg} scale-[1.01]` : `border-white/15 ${accent.hover} hover:bg-white/5`}
      `}
    >
      <input ref={inputRef} type="file" accept={accept} className="hidden"
        onChange={(e) => { const f=e.target.files?.[0]; if(f) onFile(f); }} />
      {loading
        ? <svg className="w-5 h-5 animate-spin text-white/40" viewBox="0 0 24 24" fill="none">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"/>
            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"/>
          </svg>
        : <svg className={`w-6 h-6 ${accent.text}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"/>
          </svg>
      }
      <div className="text-center">
        <p className={`text-xs font-semibold ${accent.tag}`}>{label}</p>
        <p className="text-[10px] text-white/30 mt-0.5">Drop or click to select</p>
        <p className="text-[10px] text-white/20">{accept}</p>
      </div>
      {error && <p className="text-[10px] text-red-400 text-center">{error}</p>}
    </div>
  );
}

// ── Opacity slider ────────────────────────────────────────────────────────────

function OpacitySlider({ label, value, onChange, colorClass }: {
  label: string; value: number; onChange: (v: number) => void; colorClass: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]">
        <span className="uppercase tracking-wider text-white/30">{label}</span>
        <span className={`font-mono text-${colorClass}-300/70`}>{Math.round(value*100)}%</span>
      </div>
      <input type="range" min={0} max={100} step={1}
        value={Math.round(value*100)}
        onChange={(e) => onChange(Number(e.target.value)/100)}
        className={`w-full h-1.5 rounded-full appearance-none cursor-pointer bg-white/10 accent-${colorClass}-400`}
      />
    </div>
  );
}

// ── Lab stats ─────────────────────────────────────────────────────────────────

function PatchStats({ patches }: { patches: PatchData[] }) {
  if (patches.length === 0) return null;
  const Ls = patches.map(p => p.L);
  const as = patches.map(p => p.a);
  const bs = patches.map(p => p.b);
  const Cs = patches.map(p => Math.sqrt(p.a**2 + p.b**2));
  const fmt = (n: number) => n.toFixed(1);
  const row = (label: string, min: number, max: number) => (
    <div key={label} className="flex justify-between text-[10px]">
      <span className="text-white/40">{label}</span>
      <span className="font-mono text-white/60">{fmt(min)} … {fmt(max)}</span>
    </div>
  );
  return (
    <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-1.5">
      <div className="flex justify-between items-center mb-1">
        <p className="text-[10px] uppercase tracking-wider text-white/30">Lab statistics</p>
        <span className="text-xs font-bold text-teal-300">{patches.length} patches</span>
      </div>
      {row('L*', Math.min(...Ls), Math.max(...Ls))}
      {row('a*', Math.min(...as), Math.max(...as))}
      {row('b*', Math.min(...bs), Math.max(...bs))}
      {row('C*', Math.min(...Cs), Math.max(...Cs))}
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function ICCPatch({ embedded = false }: { embedded?: boolean }) {
  const [profile,   setProfile]   = useState<ParsedICCProfile | null>(null);
  const [iccName,   setIccName]   = useState<string | null>(null);
  const [iccError,  setIccError]  = useState<string | null>(null);
  const [iccLoading, setIccLoading] = useState(false);

  const [patches,   setPatches]   = useState<PatchData[]>([]);
  const [csvName,   setCsvName]   = useState<string | null>(null);
  const [csvError,  setCsvError]  = useState<string | null>(null);
  const [csvLoading, setCsvLoading] = useState(false);

  const [gridOpacity,  setGridOpacity]  = useState(0.40);
  const [patchOpacity, setPatchOpacity] = useState(0.90);

  // ── ICC loader
  const handleICC = useCallback((file: File) => {
    setIccError(null); setIccLoading(true); setIccName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const buf = e.target?.result as ArrayBuffer | null;
      if (!buf) { setIccError('File read failed'); setIccLoading(false); return; }
      const magic = new Uint8Array(buf, 36, 4);
      if (!(magic[0]===0x61&&magic[1]===0x63&&magic[2]===0x73&&magic[3]===0x70)) {
        setIccError('Not a valid ICC profile'); setIccLoading(false); return;
      }
      const parsed = parseICCProfile(buf);
      if (!parsed) { setIccError('Parse failed'); } else { setProfile(parsed); }
      setIccLoading(false);
    };
    reader.onerror = () => { setIccError('File read error'); setIccLoading(false); };
    reader.readAsArrayBuffer(file);
  }, []);

  // ── CSV loader
  const handleCSV = useCallback((file: File) => {
    setCsvError(null); setCsvLoading(true); setCsvName(file.name);
    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target?.result as string | null;
      if (!text) { setCsvError('File read failed'); setCsvLoading(false); return; }
      const result = parsePatchCSV(text);
      if (result.length === 0) {
        setCsvError('L*, a*, b* 列が見つかりません。ヘッダー行を確認してください。');
      } else {
        setPatches(result);
      }
      setCsvLoading(false);
    };
    reader.onerror = () => { setCsvError('File read error'); setCsvLoading(false); };
    reader.readAsText(file, 'utf-8');
  }, []);

  return (
    <div className={`flex ${embedded ? 'h-full' : 'h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900'} overflow-hidden`}>

      {/* ── Left sidebar ── */}
      <aside className="w-72 shrink-0 flex flex-col gap-4 p-5 overflow-y-auto bg-white/[0.03] backdrop-blur-sm border-r border-white/[0.06]">
        <div>
          <h2 className="text-sm font-bold text-white">Patch Plot</h2>
          <p className="text-[11px] text-indigo-300/50 mt-0.5">288 色パッチの Lab 分布</p>
        </div>

        {/* ICC profile loader */}
        <FileCard
          label="ICC Profile (gamut context)"
          accept=".icc,.icm,.ICC,.ICM"
          accentColor="indigo"
          loaded={!!profile}
          loadedName={iccName}
          loading={iccLoading}
          error={iccError}
          onFile={handleICC}
          onReset={() => { setProfile(null); setIccName(null); setIccError(null); }}
        >
          {profile && (
            <div className="flex gap-3 text-[10px] text-white/40 mt-1">
              <span>Grid: <strong className="text-white/70">{profile.lut?.gridSize ?? '—'}</strong></span>
              <span className="truncate">{profile.header.description}</span>
            </div>
          )}
        </FileCard>

        {/* CSV measurement loader */}
        <FileCard
          label="測色値 CSV (288 patches)"
          accept=".csv,.txt,.CSV"
          accentColor="teal"
          loaded={patches.length > 0}
          loadedName={csvName}
          loading={csvLoading}
          error={csvError}
          onFile={handleCSV}
          onReset={() => { setPatches([]); setCsvName(null); setCsvError(null); }}
        >
          {patches.length > 0 && (
            <p className="text-[10px] text-teal-300/60 mt-1">{patches.length} patches loaded</p>
          )}
        </FileCard>

        {/* Lab stats */}
        <PatchStats patches={patches} />

        {/* Opacity sliders */}
        <div className="space-y-4">
          <p className="text-[10px] uppercase tracking-wider text-white/20">Opacity</p>
          <OpacitySlider label="ICC wire grid" value={gridOpacity}  onChange={setGridOpacity}  colorClass="slate" />
          <OpacitySlider label="Patch prisms"  value={patchOpacity} onChange={setPatchOpacity} colorClass="teal"  />
        </div>

        {/* Legend */}
        <div className="rounded-xl bg-white/[0.03] border border-white/10 p-3 space-y-2">
          <p className="text-[10px] uppercase tracking-wider text-white/30">Legend</p>
          <div className="flex items-start gap-2 text-xs">
            <span className="w-4 h-4 mt-0.5 shrink-0 rounded-sm border border-white/20 bg-gradient-to-br from-white/40 to-white/10" />
            <span className="text-white/55">六角柱 = 測色パッチ（Lab → sRGB で着色）</span>
          </div>
          <div className="flex items-start gap-2 text-xs">
            <span className="w-4 h-0.5 mt-2 shrink-0 bg-white/30" />
            <span className="text-white/55">グレー線 = ICC プロファイルのガマット</span>
          </div>
          <p className="text-[10px] text-white/25 pt-1">六角柱の軸方向 = L*（明度）</p>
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
            <PatchScene
              lut={profile?.lut ?? null}
              patches={patches}
              gridOpacity={gridOpacity}
              patchOpacity={patchOpacity}
            />
          </Suspense>
        </SceneErrorBoundary>

        {/* Placeholder */}
        {patches.length === 0 && !profile && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-2">
            <p className="text-white/20 text-sm">ICC プロファイルと測色 CSV を読み込んでください</p>
          </div>
        )}
        {patches.length === 0 && !!profile && (
          <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none gap-2">
            <p className="text-white/30 text-sm">ICC loaded — 測色 CSV を読み込むと六角柱が表示されます</p>
          </div>
        )}

        {/* Bottom bar */}
        {patches.length > 0 && (
          <div className="absolute bottom-4 left-1/2 -translate-x-1/2 px-5 py-2.5
            rounded-full bg-black/40 backdrop-blur-md border border-white/10 text-xs text-white/40">
            {patches.length} patches · L* / a* / b* Lab space · Scroll to zoom
          </div>
        )}

        {/* Axis legend overlay */}
        <div className="absolute top-4 right-4 space-y-1.5 px-4 py-3 rounded-xl bg-black/30 backdrop-blur-sm border border-white/10 text-xs">
          <div className="flex items-center gap-2">
            <div className="w-5 h-0.5 bg-gradient-to-r from-white/50 to-white/80"/>
            <span className="text-white/50">L* (Lightness)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-0.5 bg-gradient-to-r from-green-500 to-red-500"/>
            <span className="text-white/50">a* (Green → Red)</span>
          </div>
          <div className="flex items-center gap-2">
            <div className="w-5 h-0.5 bg-gradient-to-r from-blue-500 to-yellow-400"/>
            <span className="text-white/50">b* (Blue → Yellow)</span>
          </div>
        </div>
      </main>
    </div>
  );
}
