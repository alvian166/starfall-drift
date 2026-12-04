# starfall-drift

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/alvian166/starfall-drift/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/alvian166/starfall-drift/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

# Starfall Drift

An original 2D space exploration game that plays offline in a desktop browser. You pilot the survey ship *Kestrel* through the Vesper Reach, a procedurally generated sector of fourteen uncharted worlds. Five Starfall Artifacts are hidden among them. Scan worlds to learn what they hold, land to harvest fuel crystals, recover archive data and secure artifacts — and bring all five home to Aegis Station before your fuel runs dry or the sector's storms and hard landings tear the hull apart.

The flight model is honest inertia: thrust burns fuel, drifting is free, and braking costs a little of both worlds. Every scan, landing and mishap is written into the on-screen Discovery Log, which becomes your mission record on the end screen.

## How to play

Open `game/index.html` in a desktop browser (or serve the folder with `node serve.ts` and visit http://localhost:8080). No network, no build step, no assets to load — everything is drawn on the canvas.

## Controls

- **W / ↑** — thrust (burns fuel; coast to save it)
- **A D / ← →** — turn
- **S / ↓** — brake
- **E (hold)** — scan the world in range (or hold the on-screen SCAN button)
- **L / Enter** — land when close and slow (under 55 m/s)
- **P** — pause · **R** — restart

Win by collecting all 5 artifacts and docking at Aegis Station. Run out of fuel mid-drift or lose the hull, and the Reach keeps another ship.

## Layout

- `game/` — the game itself: `index.html`, `style.css`, `game.js` (plain static files)
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the output directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `screenshots/` — four renders of the game (title, exploration, scanning, victory), reproducible via `shots.json` and the game's `?shot=` states
- `serve.ts` — a tiny local server for play-testing

Every sector is generated from a seed (`?seed=` in the URL), so the same seed always hides the artifacts in the same worlds — challenge a friend to beat your time on your Reach.

Entered by @alvian166 in make.fun's "Make the best space exploration game" bounty (December 2026).
