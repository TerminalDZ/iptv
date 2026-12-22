<p align="center"><img src="docs/logo.svg" width="96" alt="" /></p>

# Firzan · فِرزان

A complete chess academy that measures how you play, explains your mistakes in
plain words and trains exactly what is missing, from the first move to master
level. English, français, العربية.

**Free, without accounts, advertising or a server.** The engine, the human-like
opponents, the puzzles and your progress all live on your own device, and the
whole app works offline.

![The diagnosis page](docs/diagnosis.webp)

## What is in it

- **Academy.** 119 lessons in seven stages, played on the board: how to read the
  board, notation, FEN, PGN and engine output, then tactics, strategy, endgames,
  calculation and tournament preparation. Stockfish has checked the solutions.
- **Level test and daily session.** Ten puzzles that adapt and eight positions
  from real games give a rating with an honest margin. The plan for each day
  follows from your weakest skill.
- **Your games.** Import from Chess.com, Lichess or any PGN file. Every move is
  graded and every mistake explained: what it allowed, what was better and why.
  The diagnosis adds up what costs you the most points.
- **Puzzles.** 113,326 positions from real games by theme and level, with
  spaced repetition for the ones you miss, and rush, streak and survival modes.
- **Play.** Thirteen opponents. Most of them use Maia networks, which make the
  mistakes people make. The strongest is Stockfish 19.
- **Openings.** Eighteen courses with 126 lines and the plans behind them,
  learnt from memory by spaced repetition.
- **Endgames and great games.** Drills against the engine, and 26 classics in
  which you guess the moves of the winner.
- **Tools.** Analysis board with opening books and a “what would a human play”
  view, board editor, coordinates and vision trainers, chess clock, glossary and
  an Elo calculator.

## Install

| Device | How |
| --- | --- |
| Android, iPhone, iPad | Open the site, then “Add to Home Screen” |
| Windows, macOS, Linux | An installer from the [releases](../../releases), or “Install app” in Chrome or Edge |

The installers are not signed with a paid certificate. On macOS open the app
once, then allow it under System Settings, Privacy & Security, **Open Anyway**.
On Windows choose **More info**, then **Run anyway**.

## Build it yourself

You need [Rust](https://rustup.rs), Node 22 or newer and `wasm-bindgen` in the
version that `crates/firzan-wasm/Cargo.toml` asks for.

```bash
rustup target add wasm32-unknown-unknown
npm ci
npm run wasm       # the Rust core as WebAssembly
npm run content    # checks the lessons and writes them for the app
npm run dev        # http://localhost:5173
```

`npm run build` writes a static site to `apps/web/dist`. Any static host will
do; no special headers are needed. `npm run desktop` builds the installer for
the system you are on and needs the
[Tauri prerequisites](https://v2.tauri.app/start/prerequisites/).

```bash
npm test           # Rust and unit tests
npm run e2e        # every page and exercise in a real browser
```

## How it is organised

| Folder | Contents |
| --- | --- |
| `crates/firzan-core` | Rules, PGN, tactics, game review, ratings, spaced repetition, plans |
| `crates/firzan-maia` | Runs the Maia networks in plain Rust |
| `crates/firzan-wasm` | Makes both available to the browser |
| `apps/web` | The app: Vue 3 and TypeScript |
| `apps/desktop` | The Tauri shell for Windows, macOS and Linux |
| `content` | Lessons, openings, endgames and games as plain text in three languages |
| `tools/forge` | Builds the data packs and checks the content |

To correct or add a lesson, read [content/README.md](content/README.md).

## How the numbers are made

- **Grades and accuracy** follow the formulas Lichess
  [publishes](https://lichess.org/page/accuracy). “Played like” was calibrated
  on rated Lichess games with known ratings.
- **Ratings** use the Lichess scale. A Chess.com rating is converted when you
  enter it, which is an estimate.
- **The level** weighs puzzles, choice of moves and results by how certain each
  of them is.

## Licence

GPL-3.0-or-later. [NOTICE.md](NOTICE.md) lists the engines, networks, data and
artwork by others that made this possible.
