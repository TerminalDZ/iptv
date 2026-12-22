# forge

Builds and verifies the data packs in `apps/web/public/data`. The packs are
committed, so this is only needed to refresh them.

```bash
python tools/forge/prepare.py /path/to/data
cargo run --release -p forge -- puzzles  data/puzzles.tsv apps/web/public/data/puzzles
cargo run --release -p forge -- book     data/masters.tsv 30 12 apps/web/public/data/book-masters.bin
cargo run --release -p forge -- book     data/club.tsv    20 12 apps/web/public/data/book-club.bin
cargo run --release -p forge -- openings apps/web/public/data/openings.tsv a.tsv b.tsv c.tsv d.tsv e.tsv
cargo run --release -p forge -- maia     maia-1500.pb.gz 1500 apps/web/public/data/maia/maia-1500.bin
cargo run --release -p forge -- content  content apps/web/public/data/content
```

Two commands measure rather than build:

- `calibrate data/evals.tsv` prints mean accuracy per rating band, the source of
  the "played like" rating in `firzan-core::review`.
- `maia-check data/club.tsv 400 <nets…>` compares the networks with the moves
  people really played. Each network should fit its own rating band best.

The positions of the level test (`apps/web/src/content/placement.json`) are
chosen in two steps: positions from real games in which the five Maia networks
disagree most about the likely move, then Stockfish's verdict on every legal
move of each. `tests/placement.test.ts` checks the result with simulated players.

```bash
cargo run --release -p forge -- placement data/club.tsv 6000 400 found.json maia-1100.bin … maia-1900.bin
node scripts/pick-placement.mjs found.json apps/web/src/content/placement.json 0/1 52
```

Sources: puzzles, games and opening names from Lichess (see `NOTICE.md`), Maia
weights from <https://github.com/CSSLab/maia-chess>.
