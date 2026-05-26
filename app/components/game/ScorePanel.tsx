"use client";

interface Props {
  score: number;
  chain: number;
  maxChain: number;
  highScore: number;
}

export default function ScorePanel({ score, chain, maxChain, highScore }: Props) {
  return (
    <div className="flex flex-col gap-3 p-4 rounded-xl bg-white/5 border border-white/10 min-w-[120px]">
      <div>
        <p className="text-xs text-white/50 uppercase tracking-widest font-semibold">Score</p>
        <p className="text-2xl font-bold text-white tabular-nums">{score.toLocaleString()}</p>
      </div>
      <div>
        <p className="text-xs text-white/50 uppercase tracking-widest font-semibold">Best</p>
        <p className="text-sm font-semibold text-white/50 tabular-nums">{highScore.toLocaleString()}</p>
      </div>
      <div>
        <p className="text-xs text-white/50 uppercase tracking-widest font-semibold">Chain</p>
        <p className="text-2xl font-bold text-yellow-400 tabular-nums">{chain > 0 ? `${chain}x` : "—"}</p>
      </div>
      <div>
        <p className="text-xs text-white/50 uppercase tracking-widest font-semibold">Best Chain</p>
        <p className="text-lg font-semibold text-purple-400 tabular-nums">{maxChain > 0 ? `${maxChain}x` : "—"}</p>
      </div>
    </div>
  );
}
