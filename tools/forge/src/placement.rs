//! Finds positions that tell players of different strength apart.
//!
//! For every candidate the Maia networks say how often players rated 1100 to
//! 1900 choose each move. The mutual information between the rating and the
//! chosen move measures how much one answer reveals about the player.

use crate::games::{mainline, rows};
use firzan_core::shakmaty::fen::Fen;
use firzan_core::shakmaty::{CastlingMode, Chess, EnPassantMode, Position};
use firzan_maia::Net;
use rayon::prelude::*;
use serde_json::{Value, json};
use std::collections::BTreeMap;

/// Moves nobody plays carry no information worth storing.
const MIN_SHARE: f32 = 0.01;

fn information(by_level: &[BTreeMap<String, f32>]) -> f64 {
    let n = by_level.len() as f64;
    let mut mean: BTreeMap<&str, f64> = BTreeMap::new();
    for level in by_level {
        for (m, p) in level {
            *mean.entry(m).or_default() += f64::from(*p) / n;
        }
    }
    by_level
        .iter()
        .flat_map(|level| level.iter())
        .map(|(m, p)| {
            let p = f64::from(*p);
            if p > 0.0 { p * (p / mean[m.as_str()]).ln() / n } else { 0.0 }
        })
        .sum()
}

/// Neighbouring levels should answer alike; what one network alone believes is
/// noise of its training rather than a habit of its players.
fn smooth(levels: &[BTreeMap<String, f32>]) -> Vec<BTreeMap<String, f32>> {
    (0..levels.len())
        .map(|i| {
            let near = &levels[i.saturating_sub(1)..(i + 2).min(levels.len())];
            let weight = near.len() as f32 + 1.0;
            levels[i]
                .iter()
                .map(|(m, p)| (m.clone(), (p + near.iter().map(|l| l[m]).sum::<f32>()) / weight))
                .collect()
        })
        .collect()
}

pub fn candidates(games: &str, nets: &[Net], sample: usize, keep: usize) -> Vec<Value> {
    let step = (games.lines().count() / sample).max(1);
    let lines: Vec<&str> = games.lines().step_by(step).collect();
    let mut found: Vec<(f64, Value)> = lines
        .par_iter()
        .enumerate()
        .filter_map(|(i, l)| {
            let row = rows(l).find_any(|_| true)?;
            let moves = mainline(row.moves, 90);
            // One position per game, anywhere from the late opening on.
            let ply = 14 + (i * 7919) % 50;
            if moves.len() < ply + 6 {
                return None;
            }
            let mut history = vec![Chess::default()];
            for m in &moves[..ply] {
                let mut next = history.last()?.clone();
                next.play_unchecked(*m);
                history.push(next);
            }
            let pos = history.last()?;
            if pos.is_check() || pos.legal_moves().len() < 12 {
                return None;
            }
            let uci = |m: firzan_core::shakmaty::Move| m.to_uci(CastlingMode::Standard).to_string();
            // The test shows a still position, so the nets see no history either.
            let levels: Vec<BTreeMap<String, f32>> = nets
                .iter()
                .map(|n| n.predict(std::slice::from_ref(pos)).into_iter().map(|p| (uci(p.mv), p.probability)).collect())
                .collect();
            let levels = smooth(&levels);
            let score = information(&levels);
            let shares: BTreeMap<&String, Vec<f64>> = levels[0]
                .keys()
                .filter(|m| levels.iter().any(|l| l[*m] >= MIN_SHARE))
                .map(|m| (m, levels.iter().map(|l| (f64::from(l[m]) * 1000.0).round() / 1000.0).collect()))
                .collect();
            let fen = Fen::from_position(pos, EnPassantMode::Legal).to_string();
            Some((score, json!({ "fen": fen, "last": uci(moves[ply - 1]), "info": (score * 1e4).round() / 1e4, "shares": shares })))
        })
        .collect();
    found.sort_by(|a, b| b.0.total_cmp(&a.0));
    found.truncate(keep);
    found.into_iter().map(|(_, v)| v).collect()
}
