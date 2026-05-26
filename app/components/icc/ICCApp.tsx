'use client';

/**
 * ICCApp — Top-level container with Mode1 / Mode2 / Mode3 tab bar
 */

import React, { useState } from 'react';
import ICCAnalyzer from './ICCAnalyzer';
import ICCCompare  from './ICCCompare';
import ICCPatch    from './ICCPatch';

type Mode = 'mode1' | 'mode2' | 'mode3';

const TABS: { id: Mode; label: string; sub: string }[] = [
  { id: 'mode1', label: 'Mode 1', sub: 'Single Profile' },
  { id: 'mode2', label: 'Mode 2', sub: 'Comparison' },
  { id: 'mode3', label: 'Mode 3', sub: 'Patch Plot' },
];

export default function ICCApp() {
  const [mode, setMode] = useState<Mode>('mode1');

  return (
    <div className="flex flex-col h-screen bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900 overflow-hidden">

      {/* ── Tab bar ── */}
      <nav className="
        flex items-center gap-1 px-4 pt-3 pb-0
        bg-black/25 backdrop-blur-sm border-b border-white/[0.07]
        shrink-0
      ">
        {/* Logo */}
        <span className="text-sm font-bold text-white/80 tracking-tight mr-4">
          ICC Analyzer
        </span>

        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setMode(tab.id)}
            className={`
              relative flex flex-col items-center px-5 pt-2.5 pb-2.5 text-xs rounded-t-lg
              transition-all duration-150 select-none
              ${mode === tab.id
                ? 'bg-white/[0.08] text-white border border-b-0 border-white/[0.10]'
                : 'text-white/40 hover:text-white/70 hover:bg-white/[0.04]'}
            `}
          >
            <span className="font-semibold tracking-wide">{tab.label}</span>
            <span className="text-[10px] opacity-70 mt-0.5">{tab.sub}</span>

            {mode === tab.id && (
              <span className="absolute bottom-0 left-4 right-4 h-0.5 rounded-full bg-indigo-400" />
            )}
          </button>
        ))}
      </nav>

      {/* ── Content ── */}
      <div className="flex-1 overflow-hidden">
        {mode === 'mode1' && <ICCAnalyzer embedded />}
        {mode === 'mode2' && <ICCCompare  embedded />}
        {mode === 'mode3' && <ICCPatch    embedded />}
      </div>
    </div>
  );
}
