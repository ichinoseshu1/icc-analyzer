import PuyoGame from "@/app/components/game/PuyoGame";

export default function Home() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-start pt-10 pb-16 bg-gradient-to-br from-slate-950 via-indigo-950 to-slate-900">
      <div className="mb-8 text-center">
        <h1 className="text-4xl font-black tracking-tight bg-gradient-to-r from-red-400 via-yellow-400 to-purple-400 bg-clip-text text-transparent drop-shadow-lg">
          ぷよぷよ
        </h1>
        <p className="mt-1 text-white/30 text-sm tracking-widest uppercase">Puyo Puyo</p>
      </div>
      <PuyoGame />
    </main>
  );
}
