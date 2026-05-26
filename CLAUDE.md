# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Important: Read Next.js Docs First

This project uses **Next.js 16**, which has breaking changes from earlier versions. Before writing any Next.js-specific code, consult:
```
node_modules/next/dist/docs/01-app/
```

## Commands

```bash
npm run dev      # Start development server (http://localhost:3000)
npm run build    # Production build
npm run start    # Start production server
npm run lint     # Run ESLint
```

## Architecture

**App Router** (`app/`) — Next.js App Router with React 19. All routes are Server Components by default; use `"use client"` only when browser APIs or interactivity is needed.

**Styling** — Tailwind CSS v4 (PostCSS plugin, no `tailwind.config.js`). Global styles in `app/globals.css`. Configuration via `postcss.config.mjs`.

**Path alias** — `@/*` maps to the project root (e.g. `@/app/components/...`).

**TypeScript** — Strict mode enabled, `moduleResolution: "bundler"`.

**Fonts** — Geist Sans and Geist Mono loaded via `next/font/google` in `app/layout.tsx`.

## This Project: Puyo Puyo Game

A modern Puyo Puyo web game built with React 19 + TypeScript.

- Game logic lives in `app/lib/game/` (pure functions, no React)
- UI components live in `app/components/game/`
- Entry point: `app/page.tsx`

## Puyo Puyo Requirements (要件定義)

### ゲームルール

| 項目 | 仕様 |
|------|------|
| ボードサイズ | 6列 × 13行（上端1行は非表示スポーン行） |
| ぷよの色 | 5色（赤・緑・青・黄・紫） |
| ピース構成 | 2個1組（メイン + サブ）がペアで落下 |
| 消去条件 | 同色4個以上が上下左右で連結 |
| 連鎖 | 消去後に重力適用→再マッチを繰り返す |
| ゲームオーバー | スポーン位置（列3行目）がブロックされたとき |

### スコアリング

```
得点 = 10 × 消去数 + チェーンボーナス
チェーンボーナス = [0, 40, 120, 280, 520, 840, 1240, 1720, 2280, 2920][チェーン数]
```

### 操作

| キー | 動作 |
|------|------|
| ← → | 左右移動 |
| ↓ | ソフトドロップ |
| Space | ハードドロップ |
| Z / ↑ | 時計回り回転 |
| X | 反時計回り回転 |

### 回転システム

- ピースは0°/90°/180°/270°の4方向
- 壁際では±1マスのウォールキックを試みる
- サブぷよの位置：0°=上, 90°=右, 180°=下, 270°=左

### UI / UX

- テーマ：ダーク・グラスモーフィズム（`bg-white/5 backdrop-blur-sm`）
- グラデーション背景：`from-slate-950 via-indigo-950 to-slate-900`
- 各ぷよには光沢ハイライト（白い円形ハイライト）を表示
- 消去アニメーション：`animate-ping` + 400ms
- 連鎖2以上で画面上部に「N CHAIN!」テキストをフラッシュ表示
- 落下速度：600ms/マス（TICK_MS）

### アーキテクチャ制約

- `app/lib/game/` 配下は純粋関数のみ（React依存禁止）
- ゲーム状態は `PuyoGame.tsx` の単一 `useState` で管理
- 連鎖処理は `scheduleChainStep` による再帰的 `setTimeout` で実装

### 既知のバグ修正（実装済み）

| バグ | 原因 | 修正 |
|------|------|------|
| 着地即ゲームオーバー | `isSpawnBlocked` の `board[-1]` が `undefined !== null = true` で常に true | `SPAWN_Y - 1` を参照するよう修正 |
| 次表示の色と実際の色が異なる | `SPAWN_Y=0` のためサブが非表示行に生成。また `randomColor()` が `setState` updater 内で呼ばれ React Strict Mode の二重実行で不整合 | `SPAWN_Y=2` に変更し両セル可視化。`randomColor()` を updater 外に移動、`setState` を1回に統合 |

### スポーン仕様（現在）

- `SPAWN_Y = 2`：メイン=行2、サブ=行1（可視最上行）
- ゲームオーバー判定：`board[SPAWN_Y-1][SPAWN_X]`（行1）または `board[SPAWN_Y][SPAWN_X]`（行2）が埋まっているとき
