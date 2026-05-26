import { BOARD_COLS, BOARD_ROWS, COLORS, SPAWN_X, SPAWN_Y, CHAIN_SCORE_BASE } from "./constants";
import type { Board, Cell, Piece, PuyoColor } from "./types";

export function emptyBoard(): Board {
  return Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(null));
}

export function randomColor(): PuyoColor {
  return COLORS[Math.floor(Math.random() * COLORS.length)];
}

export function newPiece(): Piece {
  return { main: randomColor(), sub: randomColor(), x: SPAWN_X, y: SPAWN_Y, rotation: 0 };
}

/** Returns [mainRow, mainCol, subRow, subCol] */
export function getPieceCells(piece: Piece): [number, number, number, number] {
  const { x, y, rotation } = piece;
  switch (rotation) {
    case 0: return [y, x, y - 1, x];
    case 1: return [y, x, y, x + 1];
    case 2: return [y, x, y + 1, x];
    case 3: return [y, x, y, x - 1];
  }
}

function inBounds(row: number, col: number): boolean {
  return row >= 0 && row < BOARD_ROWS && col >= 0 && col < BOARD_COLS;
}

export function isValidPosition(board: Board, piece: Piece): boolean {
  const [mr, mc, sr, sc] = getPieceCells(piece);
  if (!inBounds(mr, mc) || !inBounds(sr, sc)) return false;
  if (board[mr][mc] !== null) return false;
  if (board[sr][sc] !== null) return false;
  return true;
}

export function placePiece(board: Board, piece: Piece): Board {
  const next = board.map((r) => [...r]);
  const [mr, mc, sr, sc] = getPieceCells(piece);
  if (inBounds(mr, mc)) next[mr][mc] = piece.main;
  if (inBounds(sr, sc)) next[sr][sc] = piece.sub;
  return next;
}

export function applyGravity(board: Board): Board {
  const next = board.map((r) => [...r]);
  for (let col = 0; col < BOARD_COLS; col++) {
    let writeRow = BOARD_ROWS - 1;
    for (let row = BOARD_ROWS - 1; row >= 0; row--) {
      if (next[row][col] !== null) {
        const val = next[row][col];
        next[row][col] = null;
        next[writeRow][col] = val;
        writeRow--;
      }
    }
  }
  return next;
}

function floodFill(board: Board, row: number, col: number, color: PuyoColor, visited: boolean[][]): [number, number][] {
  if (!inBounds(row, col) || visited[row][col] || board[row][col] !== color) return [];
  visited[row][col] = true;
  const cells: [number, number][] = [[row, col]];
  for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
    cells.push(...floodFill(board, row + dr, col + dc, color, visited));
  }
  return cells;
}

export function findMatches(board: Board): [number, number][] {
  const visited = Array.from({ length: BOARD_ROWS }, () => Array(BOARD_COLS).fill(false));
  const toRemove: [number, number][] = [];
  for (let row = 0; row < BOARD_ROWS; row++) {
    for (let col = 0; col < BOARD_COLS; col++) {
      if (board[row][col] !== null && !visited[row][col]) {
        const group = floodFill(board, row, col, board[row][col], visited);
        if (group.length >= 4) toRemove.push(...group);
      }
    }
  }
  return toRemove;
}

export function removeMatches(board: Board, matches: [number, number][]): Board {
  const next = board.map((r) => [...r]);
  for (const [row, col] of matches) next[row][col] = null;
  return next;
}

export function calcScore(chainCount: number, matchCount: number): number {
  const chainBonus = CHAIN_SCORE_BASE[Math.min(chainCount, CHAIN_SCORE_BASE.length - 1)] || 0;
  return 10 * matchCount + chainBonus;
}

export function isSpawnBlocked(board: Board): boolean {
  return board[SPAWN_Y - 1][SPAWN_X] !== null || board[SPAWN_Y][SPAWN_X] !== null;
}

export function rotatePiece(board: Board, piece: Piece, dir: "cw" | "ccw"): Piece {
  const rotation = ((piece.rotation + (dir === "cw" ? 1 : -1) + 4) % 4) as 0 | 1 | 2 | 3;
  const candidate = { ...piece, rotation };
  if (isValidPosition(board, candidate)) return candidate;
  // Wall kick: try shifting left or right
  for (const dx of [-1, 1]) {
    const kicked = { ...candidate, x: candidate.x + dx };
    if (isValidPosition(board, kicked)) return kicked;
  }
  return piece;
}

export function movePiece(board: Board, piece: Piece, dx: number, dy: number): Piece | null {
  const candidate = { ...piece, x: piece.x + dx, y: piece.y + dy };
  return isValidPosition(board, candidate) ? candidate : null;
}

export function hardDrop(board: Board, piece: Piece): Piece {
  let current = piece;
  while (true) {
    const moved = movePiece(board, current, 0, 1);
    if (!moved) break;
    current = moved;
  }
  return current;
}
