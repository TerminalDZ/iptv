//! Work on large game collections: opening books, calibration of the
//! performance rating and accuracy checks of the Maia networks.
//!
//! Input files have one game per line, tab separated:
//! `white elo, black elo, result, time control, movetext`.

use firzan_core::book::{Tally, encode, hash};
use firzan_core::pack::encode_legal;
use firzan_core::pgn;
use firzan_core::position::parse_san;
use firzan_core::review::{game_accuracy, win_percent};
use firzan_core::shakmaty::{Chess, Color, Move, Position};
use rayon::prelude::*;
use std::collections::HashMap;

pub struct Row<'a> {
    pub white: f64,
    pub black: f64,
    pub result: &'a str,
    pub control: &'a str,
    pub moves: &'a str,
}

pub fn rows(text: &str) -> impl ParallelIterator<Item = Row<'_>> {
    text.par_lines().filter_map(|l| {
        let mut c = l.split('\t');
        Some(Row {
            white: c.next()?.parse().ok()?,
            black: c.next()?.parse().ok()?,
            result: c.next()?,
            control: c.next()?,
            moves: c.next()?,
        })
    })
}

/// Fast mainline reader for clean, machine-written movetext.
pub fn mainline(text: &str, limit: usize) -> Vec<Move> {
    let mut pos = Chess::default();
    let mut out = Vec::new();
    let mut in_comment = false;
    for word in text.split_whitespace() {
        if in_comment || word.starts_with('{') {
            in_comment = !word.ends_with('}');
            continue;
        }
        if word.as_bytes()[0].is_ascii_digit() || word == "*" {
            continue;
        }
        let Ok(m) = parse_san(&pos, word) else { break };
        pos.play_unchecked(m);
        out.push(m);
        if out.len() >= limit {
            break;
        }
    }
    out
}

type Counts = HashMap<u64, HashMap<u16, Tally>>;

pub fn book(text: &str, plies: usize, min_games: u32, max_moves: usize) -> Vec<u8> {
    let counts: Counts = rows(text)
        .fold(Counts::new, |mut acc, row| {
            let mut pos = Chess::default();
            for m in mainline(row.moves, plies) {
                let t = acc.entry(hash(&pos)).or_default().entry(encode_legal(m)).or_default();
                match row.result {
                    "1-0" => t.white += 1,
                    "0-1" => t.black += 1,
                    _ => t.draws += 1,
                }
                pos.play_unchecked(m);
            }
            acc
        })
        .reduce(Counts::new, |a, b| {
            let (mut big, small) = if a.len() > b.len() { (a, b) } else { (b, a) };
            for (h, moves) in small {
                let slot = big.entry(h).or_default();
                for (m, t) in moves {
                    let s = slot.entry(m).or_default();
                    s.white += t.white;
                    s.draws += t.draws;
                    s.black += t.black;
                }
            }
            big
        });
    let mut positions: Vec<(u64, Vec<(u16, Tally)>)> = counts
        .into_iter()
        .filter_map(|(h, moves)| {
            let total: u32 = moves.values().map(Tally::total).sum();
            if total < min_games {
                return None;
            }
            let mut moves: Vec<_> = moves
                .into_iter()
                .filter(|(_, t)| t.total() * 200 >= total && t.total() >= 2)
                .collect();
            moves.sort_by_key(|(m, t)| (std::cmp::Reverse(t.total()), *m));
            moves.truncate(max_moves);
            (!moves.is_empty()).then_some((h, moves))
        })
        .collect();
    positions.sort_by_key(|(h, _)| *h);
    encode(&positions)
}

/// Prints the mean game accuracy per rating band from games with evaluations.
pub fn calibrate(text: &str) {
    let samples: Vec<(f64, f64)> = rows(text)
        .filter_map(|row| {
            let base: u32 = row.control.split('+').next()?.parse().ok()?;
            if base < 180 {
                return None;
            }
            let game = pgn::parse(row.moves).pop()?;
            let line = game.mainline();
            if line.len() < 24 {
                return None;
            }
            let mut wins = vec![win_percent(15)];
            for n in &line {
                match (n.eval_cp, n.eval_mate) {
                    (_, Some(m)) => wins.push(win_percent(if m > 0 { 1000 } else { -1000 })),
                    (Some(cp), None) => wins.push(win_percent(cp)),
                    (None, None) => break, // the final mate carries no evaluation
                }
            }
            if wins.len() + 1 < line.len() {
                return None;
            }
            let (w, b) = game_accuracy(&wins, Color::White);
            Some([(row.white, w?), (row.black, b?)])
        })
        .flatten_iter()
        .collect();
    println!("{} player-games", samples.len());
    let mut bands: HashMap<i32, Vec<f64>> = HashMap::new();
    for (rating, accuracy) in samples {
        bands.entry((rating / 100.0) as i32).or_default().push(accuracy);
    }
    let mut keys: Vec<_> = bands.keys().copied().collect();
    keys.sort_unstable();
    for k in keys {
        let v = &bands[&k];
        println!("{:>5}  n={:<6} accuracy={:.2}", k * 100 + 50, v.len(), v.iter().sum::<f64>() / v.len() as f64);
    }
}

/// Measures how often a network names the move a human actually played, and
/// which network explains the players of each rating band best.
pub fn check_maia(text: &str, nets: &[firzan_maia::Net], games: usize) {
    let sample: Vec<&str> = text.lines().step_by((text.lines().count() / games).max(1)).collect();
    let stats: Vec<(i32, usize, [u32; 2], f64)> = sample
        .par_iter()
        .flat_map_iter(|l| {
            let mut c = l.split('\t');
            let ratings: [f64; 2] = [0; 2].map(|_: i32| c.next().and_then(|v| v.parse().ok()).unwrap_or(0.0));
            let moves = mainline(c.nth(2).unwrap_or(""), 200);
            let mut history = vec![Chess::default()];
            let mut out = Vec::new();
            for (i, m) in moves.iter().enumerate() {
                if (10..60).contains(&i) && i % 7 == 0 {
                    let from = history.len().saturating_sub(12);
                    let band = (ratings[i % 2] / 200.0) as i32 * 200;
                    for (n, net) in nets.iter().enumerate() {
                        let p = net.predict(&history[from..]);
                        let hit = u32::from(p[0].mv == *m);
                        let ln = p.iter().find(|p| p.mv == *m).map_or(-9.0, |p| f64::from(p.probability).max(1e-4).ln());
                        out.push((band, n, [1, hit], ln));
                    }
                }
                let mut next = history.last().unwrap().clone();
                next.play_unchecked(*m);
                history.push(next);
            }
            out
        })
        .collect();
    let mut table: HashMap<(i32, usize), ([u32; 2], f64)> = HashMap::new();
    for (band, n, [total, hit], ln) in stats {
        let slot = table.entry((band, n)).or_default();
        slot.0[0] += total;
        slot.0[1] += hit;
        slot.1 += ln;
    }
    let mut keys: Vec<_> = table.keys().copied().collect();
    keys.sort_unstable();
    for (band, n) in keys {
        let ([total, hit], ln) = table[&(band, n)];
        println!(
            "players {band:>4}+  maia-{}  n={total:<6} top-1 {:.1}%  mean ln p {:.3}",
            nets[n].rating,
            f64::from(hit) * 100.0 / f64::from(total),
            ln / f64::from(total)
        );
    }
}
