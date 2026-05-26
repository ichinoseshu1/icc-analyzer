"use client";

import { COLOR_STYLES } from "@/app/lib/game/constants";
import type { PuyoColor } from "@/app/lib/game/types";

interface Props {
  main: PuyoColor;
  sub: PuyoColor;
}

function MiniPuyo({ color }: { color: PuyoColor }) {
  if (!color) return <div className="w-8 h-8 rounded-full bg-white/5" />;
  return (
    <div className={`w-8 h-8 rounded-full shadow-md relative overflow-hidden ${COLOR_STYLES[color]}`}>
      <div className="absolute top-1 left-1.5 w-2 h-1.5 rounded-full bg-white/40" />
    </div>
  );
}

export default function NextPiecePanel({ main, sub }: Props) {
  return (
    <div className="flex flex-col items-center gap-2 p-4 rounded-xl bg-white/5 border border-white/10">
      <span className="text-xs text-white/50 uppercase tracking-widest font-semibold">Next</span>
      <div className="flex flex-col items-center gap-1.5">
        <MiniPuyo color={sub} />
        <MiniPuyo color={main} />
      </div>
    </div>
  );
}
