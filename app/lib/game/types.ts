export type PuyoColor = "red" | "green" | "blue" | "yellow" | "purple" | null;

export type Cell = PuyoColor;

export type Board = Cell[][];

export interface Piece {
  main: PuyoColor;
  sub: PuyoColor;
  x: number;
  y: number;
  rotation: 0 | 1 | 2 | 3; // 0=up, 1=right, 2=down, 3=left
}

export interface GameState {
  board: Board;
  currentPiece: Piece | null;
  nextPiece: { main: PuyoColor; sub: PuyoColor };
  holdPiece: { main: PuyoColor; sub: PuyoColor } | null;
  canHold: boolean;
  score: number;
  chain: number;
  maxChain: number;
  isGameOver: boolean;
  isClearing: boolean;
  clearingCells: Set<string>;
}

export type Direction = "left" | "right" | "down";
