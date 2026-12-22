//! Puzzle shards and the opening name table.

use firzan_core::openings::Table;
use firzan_core::position::{parse_fen, parse_move};
use firzan_core::puzzles::{Source, encode, theme_bit};
use firzan_core::shakmaty::{Position, uci::UciMove};

/// Upper rating bound of each shard; the app loads only the ones it needs.
pub const BANDS: [u16; 10] = [800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500, 4000];

/// Input: `id, rating, fen, moves, themes` per line. Every solution is replayed
/// and mates are confirmed before a puzzle is accepted.
pub fn shards(tsv: &str) -> Vec<(String, Vec<u8>)> {
    let mut bands: Vec<Vec<Source>> = BANDS.iter().map(|_| vec![]).collect();
    let mut rejected = 0;
    for line in tsv.lines() {
        let c: Vec<&str> = line.split('\t').collect();
        let [id, rating, fen, moves, themes] = c[..] else { panic!("bad line: {line}") };
        let rating: u16 = rating.parse().expect("rating");
        let Some(source) = verify(id, rating, fen, moves, themes) else {
            rejected += 1;
            continue;
        };
        let band = BANDS.iter().position(|b| rating < *b).expect("band");
        bands[band].push(source);
    }
    println!("rejected: {rejected}");
    bands
        .into_iter()
        .enumerate()
        .map(|(i, mut b)| {
            b.sort_by(|x, y| (x.rating, &x.id).cmp(&(y.rating, &y.id)));
            println!("band {i}: {} puzzles", b.len());
            (format!("puzzles-{i}.bin"), encode(&b))
        })
        .collect()
}

fn verify(id: &str, rating: u16, fen: &str, moves: &str, themes: &str) -> Option<Source> {
    let start = parse_fen(fen).ok()?;
    let mut pos = start.clone();
    let mut list: Vec<UciMove> = vec![];
    for token in moves.split(' ') {
        let m = parse_move(&pos, token).ok()?;
        pos.play_unchecked(m);
        list.push(UciMove::from_standard(m));
    }
    let names: Vec<&str> = themes.split(' ').collect();
    if names.contains(&"mate") && !pos.is_checkmate() {
        return None;
    }
    let mask = names.iter().filter_map(|t| theme_bit(t)).fold(0, |a, b| a | b);
    (list.len() >= 2 && list.len().is_multiple_of(2)).then(|| Source {
        id: id.into(),
        rating,
        themes: mask,
        position: start,
        moves: list,
    })
}

/// Turns the `eco, name, pgn` tables of lichess-org/chess-openings into the
/// `eco, name, uci` form the app reads.
pub fn openings(text: &str) -> String {
    let mut out = String::new();
    for line in text.lines().filter(|l| !l.starts_with("eco\t") && !l.is_empty()) {
        let c: Vec<&str> = line.split('\t').collect();
        let sans: Vec<&str> =
            c[2].split_whitespace().filter(|w| !w.as_bytes()[0].is_ascii_digit()).collect();
        out.push_str(&format!("{}\t{}\t{}\n", c[0], c[1], sans.join(" ")));
    }
    let table = Table::parse(&out).expect("legal openings");
    println!("{} openings", table.len());
    out
}
