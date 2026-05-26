"use client";

interface Props {
  onLeft: () => void;
  onRight: () => void;
  onDown: () => void;
  onRotateCW: () => void;
  onRotateCCW: () => void;
  onHardDrop: () => void;
  onHold: () => void;
}

function Btn({ label, onAction, wide }: { label: string; onAction: () => void; wide?: boolean }) {
  return (
    <button
      className={`${wide ? "flex-1" : "w-12"} h-12 rounded-xl bg-white/10 active:bg-white/25 border border-white/15 text-white font-bold text-lg select-none touch-none transition-colors`}
      onPointerDown={(e) => { e.preventDefault(); onAction(); }}
    >
      {label}
    </button>
  );
}

export default function TouchControls({ onLeft, onRight, onDown, onRotateCW, onRotateCCW, onHardDrop, onHold }: Props) {
  return (
    <div className="flex flex-col gap-2 w-full max-w-sm md:hidden px-2 pb-4">
      <div className="flex justify-center gap-2">
        <Btn label="↺" onAction={onRotateCCW} />
        <Btn label="←" onAction={onLeft} />
        <Btn label="↓" onAction={onDown} />
        <Btn label="→" onAction={onRight} />
        <Btn label="↻" onAction={onRotateCW} />
      </div>
      <div className="flex gap-2">
        <Btn label="HOLD" onAction={onHold} wide />
        <Btn label="DROP" onAction={onHardDrop} wide />
      </div>
    </div>
  );
}
