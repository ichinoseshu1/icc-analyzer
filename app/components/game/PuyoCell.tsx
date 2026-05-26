"use client";

import { COLOR_STYLES } from "@/app/lib/game/constants";
import type { PuyoColor } from "@/app/lib/game/types";

interface Props {
  color: PuyoColor;
  isClearing?: boolean;
  isGhost?: boolean;
}

export default function PuyoCell({ color, isClearing, isGhost }: Props) {
  if (!color) return <div className="w-full h-full rounded-sm bg-white/5" />;

  const styles = COLOR_STYLES[color];
  return (
    <div
      className={`
        w-full h-full rounded-full shadow-lg transition-all duration-150
        ${styles}
        ${isClearing ? "animate-ping scale-125 opacity-0" : "scale-100 opacity-100"}
        ${isGhost ? "opacity-30 scale-90" : ""}
        relative overflow-hidden
      `}
    >
      {!isGhost && <div className="absolute top-1 left-1.5 w-2 h-2 rounded-full bg-white/40" />}
    </div>
  );
}
