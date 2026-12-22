# Sunset Sprocket GP

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/1touhou/kart-racer-20261223/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/1touhou/kart-racer-20261223/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600)

An original top-down kart racer that runs offline in desktop Chrome from
static files — no build step, no libraries, no network requests. Eight karts
(you plus seven AI rivals), three laps, two hand-laid circuits
(**Sunset Orchard** and **Harbor Lights**), each with a signed gravel
shortcut that trades grip for distance.

## How to play

Serve the `game/` folder with any static HTTP server and open `index.html`,
or just open the file in Chrome. Pick a track with **1**/**2** (or click a
card), then press **Enter** to race.

- **WASD / arrow keys** — drive (holding the mouse steers and accelerates too)
- **Space** — use the item in your slot (or click the slot)
- **Shift** — drift through corners; release for a blue/orange drift boost
- **Backspace** — reset to the track if you're beached in the grass
- **P / Esc** pause · **R** restart · **T** title · **M** mute

Tap the gas right at GO for a rocket start; holding it through the countdown
spins your wheels. Item crates hand out four original pickups, weighted by
race position so trailers get comeback tools: **Turbo Pepper** (boost),
**Bubble Shield** (cancels one hit), **Soap Slick** (dropped behind you) and
**Seeker Comet** (homes in on the kart ahead). Boost pads, a live minimap,
standings, lap timer and speedometer keep you oriented; all sound — engine,
drift squeal, jingles and the race music loop — is synthesised with WebAudio.

## Layout

- `game/` — the static game (`index.html`, `style.css`, `src/` ES modules:
  `config`, `track`, `race`, `render`, `hud`, `input`, `audio`, `main`)
- `screenshots/` — real renders of the game (first by name is the cover)
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes
  `dossier.json` via the kit's `vendor/makefun-game.ts`
  (`MAKEFUN_OUTPUT_DIR=out node main.ts` outside the grader)
