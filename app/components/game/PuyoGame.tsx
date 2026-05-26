"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  applyGravity, calcScore, emptyBoard, findMatches, hardDrop,
  isSpawnBlocked, movePiece, newPiece, placePiece, removeMatches, rotatePiece,
  randomColor,
} from "@/app/lib/game/logic";
import type { GameState, Piece } from "@/app/lib/game/types";
import { SPAWN_X, SPAWN_Y } from "@/app/lib/game/constants";
import GameBoard from "./GameBoard";
import NextPiecePanel from "./NextPiecePanel";
import HoldPanel from "./HoldPanel";
import ScorePanel from "./ScorePanel";
import TouchControls from "./TouchControls";

const TICK_MS = 600;
const CLEAR_ANIM_MS = 400;
const HS_KEY = "puyo-highscore";

function initState(): GameState {
  const piece = newPiece();
  return {
    board: emptyBoard(),
    currentPiece: piece,
    nextPiece: { main: randomColor(), sub: randomColor() },
    holdPiece: null,
    canHold: true,
    score: 0,
    chain: 0,
    maxChain: 0,
    isGameOver: false,
    isClearing: false,
    clearingCells: new Set(),
  };
}

export default function PuyoGame() {
  const [state, setState] = useState<GameState>(initState);
  const [highScore, setHighScore] = useState(0);
  const tickRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  // Load highscore from localStorage (client-only)
  useEffect(() => {
    const saved = typeof window !== "undefined" ? Number(localStorage.getItem(HS_KEY) ?? 0) : 0;
    setHighScore(saved);
  }, []);

  // Save highscore when game ends
  useEffect(() => {
    if (!state.isGameOver) return;
    if (state.score > highScore) {
      setHighScore(state.score);
      if (typeof window !== "undefined") localStorage.setItem(HS_KEY, String(state.score));
    }
  }, [state.isGameOver, state.score, highScore]);

  const scheduleChainStep = useCallback((board: ReturnType<typeof emptyBoard>, chain: number, score: number, maxChain: number) => {
    const after = applyGravity(board);
    const matches = findMatches(after);
    if (matches.length === 0) {
      const nextMain = randomColor();
      const nextSub = randomColor();
      setState((prev) => {
        if (isSpawnBlocked(after)) {
          return { ...prev, board: after, isClearing: false, clearingCells: new Set(), score, chain: 0, maxChain, isGameOver: true };
        }
        const piece: Piece = { main: prev.nextPiece.main, sub: prev.nextPiece.sub, x: SPAWN_X, y: SPAWN_Y, rotation: 0 };
        return {
          ...prev,
          board: after,
          currentPiece: piece,
          nextPiece: { main: nextMain, sub: nextSub },
          canHold: true,
          score,
          chain: 0,
          maxChain,
          isClearing: false,
          clearingCells: new Set(),
        };
      });
      return;
    }

    const newChain = chain + 1;
    const gained = calcScore(newChain, matches.length);
    const newScore = score + gained;
    const newMax = Math.max(maxChain, newChain);
    const clearSet = new Set(matches.map(([r, c]) => `${r},${c}`));

    setState((prev) => ({ ...prev, board: after, isClearing: true, clearingCells: clearSet, chain: newChain, maxChain: newMax, score: newScore }));

    setTimeout(() => {
      const cleared = removeMatches(after, matches);
      scheduleChainStep(cleared, newChain, newScore, newMax);
    }, CLEAR_ANIM_MS);
  }, []);

  const lockPiece = useCallback(() => {
    const { board, currentPiece, score, chain, maxChain, nextPiece } = stateRef.current;
    if (!currentPiece) return;

    const placed = placePiece(board, currentPiece);
    const afterGravity = applyGravity(placed);
    const matches = findMatches(afterGravity);

    if (matches.length === 0) {
      if (isSpawnBlocked(afterGravity)) {
        setState((prev) => ({ ...prev, board: afterGravity, currentPiece: null, isGameOver: true, score, chain: 0, maxChain }));
        return;
      }
      const piece: Piece = { main: nextPiece.main, sub: nextPiece.sub, x: SPAWN_X, y: SPAWN_Y, rotation: 0 };
      const nextMain = randomColor();
      const nextSub = randomColor();
      setState((prev) => ({ ...prev, board: afterGravity, currentPiece: piece, nextPiece: { main: nextMain, sub: nextSub }, canHold: true, chain: 0 }));
    } else {
      const newChain = chain + 1;
      const gained = calcScore(newChain, matches.length);
      const newScore = score + gained;
      const newMax = Math.max(maxChain, newChain);
      const clearSet = new Set(matches.map(([r, c]: [number, number]) => `${r},${c}`));

      setState((prev) => ({ ...prev, board: afterGravity, currentPiece: null, isClearing: true, clearingCells: clearSet, chain: newChain, maxChain: newMax, score: newScore }));

      setTimeout(() => {
        const cleared = removeMatches(afterGravity, matches);
        scheduleChainStep(cleared, newChain, newScore, newMax);
      }, CLEAR_ANIM_MS);
    }
  }, [scheduleChainStep]);

  // Hold action
  const doHold = useCallback(() => {
    const { currentPiece, holdPiece, nextPiece, canHold } = stateRef.current;
    if (!currentPiece || !canHold) return;

    const currentColors = { main: currentPiece.main, sub: currentPiece.sub };

    if (holdPiece) {
      // Swap current with hold
      const piece: Piece = { main: holdPiece.main, sub: holdPiece.sub, x: SPAWN_X, y: SPAWN_Y, rotation: 0 };
      setState((prev) => ({ ...prev, currentPiece: piece, holdPiece: currentColors, canHold: false }));
    } else {
      // Store current, spawn from next
      const nextMain = randomColor();
      const nextSub = randomColor();
      const piece: Piece = { main: nextPiece.main, sub: nextPiece.sub, x: SPAWN_X, y: SPAWN_Y, rotation: 0 };
      setState((prev) => ({ ...prev, currentPiece: piece, holdPiece: currentColors, nextPiece: { main: nextMain, sub: nextSub }, canHold: false }));
    }
  }, []);

  // Move/rotate/drop actions (shared between keyboard and touch)
  const doLeft = useCallback(() => {
    const { board, currentPiece } = stateRef.current;
    if (!currentPiece) return;
    const moved = movePiece(board, currentPiece, -1, 0);
    if (moved) setState((prev) => ({ ...prev, currentPiece: moved }));
  }, []);

  const doRight = useCallback(() => {
    const { board, currentPiece } = stateRef.current;
    if (!currentPiece) return;
    const moved = movePiece(board, currentPiece, 1, 0);
    if (moved) setState((prev) => ({ ...prev, currentPiece: moved }));
  }, []);

  const doDown = useCallback(() => {
    const { board, currentPiece } = stateRef.current;
    if (!currentPiece) return;
    const moved = movePiece(board, currentPiece, 0, 1);
    if (moved) setState((prev) => ({ ...prev, currentPiece: moved }));
    else lockPiece();
  }, [lockPiece]);

  const doRotateCW = useCallback(() => {
    const { board, currentPiece } = stateRef.current;
    if (!currentPiece) return;
    const rotated = rotatePiece(board, currentPiece, "cw");
    setState((prev) => ({ ...prev, currentPiece: rotated }));
  }, []);

  const doRotateCCW = useCallback(() => {
    const { board, currentPiece } = stateRef.current;
    if (!currentPiece) return;
    const rotated = rotatePiece(board, currentPiece, "ccw");
    setState((prev) => ({ ...prev, currentPiece: rotated }));
  }, []);

  const doHardDrop = useCallback(() => {
    const { board, currentPiece } = stateRef.current;
    if (!currentPiece) return;
    const dropped = hardDrop(board, currentPiece);
    setState((prev) => ({ ...prev, currentPiece: dropped }));
    setTimeout(() => lockPiece(), 50);
  }, [lockPiece]);

  // Gravity tick
  useEffect(() => {
    if (state.isGameOver || state.isClearing || !state.currentPiece) return;
    tickRef.current = setTimeout(() => {
      const moved = movePiece(stateRef.current.board, stateRef.current.currentPiece!, 0, 1);
      if (moved) setState((prev) => ({ ...prev, currentPiece: moved }));
      else lockPiece();
    }, TICK_MS);
    return () => { if (tickRef.current) clearTimeout(tickRef.current); };
  }, [state.isGameOver, state.isClearing, state.currentPiece, lockPiece]);

  // Keyboard controls
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (state.isGameOver || state.isClearing || !state.currentPiece) return;
      switch (e.key) {
        case "ArrowLeft":  doLeft(); break;
        case "ArrowRight": doRight(); break;
        case "ArrowDown":  e.preventDefault(); doDown(); break;
        case "ArrowUp": case "z": case "Z": doRotateCW(); break;
        case "x": case "X": doRotateCCW(); break;
        case " ": e.preventDefault(); doHardDrop(); break;
        case "Shift": case "c": case "C": doHold(); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state.isGameOver, state.isClearing, state.currentPiece, doLeft, doRight, doDown, doRotateCW, doRotateCCW, doHardDrop, doHold]);

  const restart = () => setState(initState());

  return (
    <div className="flex flex-col items-center gap-4">
      {/* Chain flash */}
      {state.chain > 1 && state.isClearing && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 pointer-events-none">
          <span className="text-5xl font-black text-yellow-400 drop-shadow-[0_0_20px_#facc15] animate-bounce">
            {state.chain} CHAIN!
          </span>
        </div>
      )}

      <div className="flex items-start gap-3">
        {/* Left: score + hold */}
        <div className="flex flex-col gap-3">
          <ScorePanel score={state.score} chain={state.chain} maxChain={state.maxChain} highScore={highScore} />
          <HoldPanel main={state.holdPiece?.main ?? null} sub={state.holdPiece?.sub ?? null} canHold={state.canHold} />
        </div>

        {/* Center: board */}
        <div className="relative">
          <GameBoard board={state.board} currentPiece={state.currentPiece} clearingCells={state.clearingCells} />
          {state.isGameOver && (
            <div className="absolute inset-0 flex flex-col items-center justify-center rounded-xl bg-black/70 backdrop-blur-sm gap-4">
              <p className="text-3xl font-black text-white">GAME OVER</p>
              <p className="text-lg text-white/60">Score: {state.score.toLocaleString()}</p>
              {state.score >= highScore && state.score > 0 && (
                <p className="text-sm text-yellow-400 font-semibold">🏆 New High Score!</p>
              )}
              <button
                onClick={restart}
                className="px-6 py-2 rounded-full bg-purple-600 hover:bg-purple-500 text-white font-semibold transition-colors"
              >
                Play Again
              </button>
            </div>
          )}
        </div>

        {/* Right: next piece */}
        <NextPiecePanel main={state.nextPiece.main} sub={state.nextPiece.sub} />
      </div>

      {/* Touch controls (mobile only) */}
      <TouchControls
        onLeft={doLeft}
        onRight={doRight}
        onDown={doDown}
        onRotateCW={doRotateCW}
        onRotateCCW={doRotateCCW}
        onHardDrop={doHardDrop}
        onHold={doHold}
      />

      {/* Controls hint (desktop) */}
      <div className="hidden md:block text-xs text-white/30 text-center space-y-0.5">
        <p>← → Move &nbsp; ↓ Soft Drop &nbsp; Space Hard Drop</p>
        <p>Z / ↑ Rotate CW &nbsp; X Rotate CCW &nbsp; C / Shift Hold</p>
      </div>
    </div>
  );
}
