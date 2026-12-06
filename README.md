# makefun-space-exploration-01 — Starward Cartographer

My entry for the make.fun bounty **"Make the best space exploration game"** ($175, 50 paid
places, closes 19:00 Monday 7 December 2026 Vietnam time). I am @kakashihcm on make.fun.

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/kakashihcm/makefun-space-exploration-01/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/kakashihcm/makefun-space-exploration-01/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

## The game

**Starward Cartographer** — you are the surveyor of an uncharted galaxy. A seeded chart of
86 star systems, eight kinds of planet, stations, asteroid fields, nebulae, seven wonders
pushed out toward the rim, and the Beacon beyond them.

- **Fly** with thrust and drift: W thrust, A/D turn, S brake, Shift boost. Nothing stops
  you but braking, so every burn is a decision the fuel gauge remembers.
- **Scan** with E: a pulse charts everything in range and writes it into the discovery log.
- **Dock** with F at stations to sell survey data, refuel, repair, and fit long-haul
  tanks, a deep scanner, or an ion engine. Land on planets for surface surveys.
- **Plan the route**: the star chart (M) shows explored systems lit, the rim dark, a gold
  fuel-range ring around your ship, the journey you have flown drawn through every charted
  wonder, a dashed spur to the next wonder with its distance, and the dashed way home.
  A pocket local chart in the corner keeps nearby planets, stations, wonders, scanner
  reach, velocity and the nearest port in sight while you fly. Asteroid fields chew the
  hull at speed; nebulae drag and halve scanner reach.
- **Win** by charting all seven wonders and reaching the Beacon. Lose by stranding with dry
  tanks far from port, or by breaking the hull on the rocks.

Everything is procedural and offline: canvas rendering, WebAudio synth sounds, no assets,
no network. The same seed always charts the same galaxy (`?seed=` in the URL).

## Layout

- `game/index.html` + `game/css/hud.css` — page and HUD
- `game/js/main.js` — game loop, scanning, docking, survey economy
- `game/js/world.js` — seeded galaxy generation
- `game/js/ship.js` — flight physics, fuel, upgrades
- `game/js/render.js` — starfield, planets, ship, local chart, star chart
- `game/js/ui.js` — gauges, discovery log, banner, dock panel
- `game/js/audio.js` — WebAudio synth
- `game/js/names.js` — procedural names
- `main.ts` — hands the entry in (copies `game/` + `screenshots/` to `/output`, writes the dossier)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `screenshots/` — four real renders of the game (`?shot=cover|chart|wonder|dock&seed=7`)

## Run it

Serve `game/` with any static server and open `index.html`, or hand the entry in with
`mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.
