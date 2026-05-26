"use client";

import { BOARD_COLS, VISIBLE_ROWS } from "@/app/lib/game/constants";
import { getPieceCells, hardDrop } from "@/app/lib/game/logic";
import type { Board, Piece } from "@/app/lib/game/types";
import PuyoCell from "./PuyoCell";

interface Props {
  board: Board;
  currentPiece: Piece | null;
  clearingCells: Set<string>;
}

export default function GameBoard({ board, currentPiece, clearingCells }: Props) {
  type CellEntry = { color: NonNullable<Piece["main"]>; isGhost?: boolean };
  const overlay = new Map<string, CellEntry>();

  if (currentPiece) {
    // Ghost piece
    const ghost = hardDrop(board, currentPiece);
    const [gmr, gmc, gsr, gsc] = getPieceCells(ghost);
    overlay.set(`${gmr},${gmc}`, { color: currentPiece.main!, isGhost: true });
    overlay.set(`${gsr},${gsc}`, { color: currentPiece.sub!, isGhost: true });

    // Actual piece (overwrites ghost if same cell)
    const [mr, mc, sr, sc] = getPieceCells(currentPiece);
    overlay.set(`${mr},${mc}`, { color: currentPiece.main! });
    overlay.set(`${sr},${sc}`, { color: currentPiece.sub! });
  }

  const startRow = board.length - VISIBLE_ROWS;

  return (
    <div
      className="relative grid gap-0.5 p-2 rounded-xl bg-white/5 backdrop-blur-sm border border-white/10"
      style={{ gridTemplateColumns: `repeat(${BOARD_COLS}, 1fr)` }}
    >
      {Array.from({ length: VISIBLE_ROWS }, (_, visualRow) => {
        const boardRow = startRow + visualRow;
        return Array.from({ length: BOARD_COLS }, (_, col) => {
          const key = `${boardRow},${col}`;
          const overlayCell = overlay.get(key);
          const color = overlayCell ? overlayCell.color : board[boardRow][col];
          const isClearing = clearingCells.has(key);
          const isGhost = overlayCell?.isGhost ?? false;
          return (
            <div key={key} className="aspect-square w-10 sm:w-12">
              <PuyoCell color={color} isClearing={isClearing} isGhost={isGhost} />
            </div>
          );
        });
      })}
    </div>
  );
}
