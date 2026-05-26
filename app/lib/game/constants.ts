import type { PuyoColor } from "./types";

export const BOARD_COLS = 6;
export const BOARD_ROWS = 13; // row 0 is hidden spawn row
export const VISIBLE_ROWS = 12;

export const COLORS: PuyoColor[] = ["red", "green", "blue", "yellow", "purple"];

export const SPAWN_X = 2;
export const SPAWN_Y = 2;

export const CHAIN_SCORE_BASE = [0, 40, 120, 280, 520, 840, 1240, 1720, 2280, 2920];

export const COLOR_STYLES: Record<NonNullable<PuyoColor>, string> = {
  red:    "bg-red-500 shadow-red-400",
  green:  "bg-emerald-500 shadow-emerald-400",
  blue:   "bg-blue-500 shadow-blue-400",
  yellow: "bg-yellow-400 shadow-yellow-300",
  purple: "bg-purple-500 shadow-purple-400",
};

export const COLOR_GLOW: Record<NonNullable<PuyoColor>, string> = {
  red:    "#f87171",
  green:  "#34d399",
  blue:   "#60a5fa",
  yellow: "#facc15",
  purple: "#c084fc",
};
