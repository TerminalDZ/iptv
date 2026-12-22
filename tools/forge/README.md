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

Sources: puzzles, games and opening names from Lichess (see `NOTICE.md`), Maia
weights from <https://github.com/CSSLab/maia-chess>.
