//! Turns engine evaluations into a game review: accuracy, move grades, phases
//! and explanations.
//!
//! Win percentages, move accuracy and game accuracy are the formulas Lichess
//! publishes; the grade boundaries are the expected-points thresholds published
//! by Chess.com, so results feel familiar to users of either site.

use crate::position::{self, color_name, parse_fen, parse_move, piece_value};
use crate::tactics::{self, Judged, Note};
use crate::{Error, Result};
use serde::{Deserialize, Serialize};
use shakmaty::{Bitboard, Board, Chess, Color, Position, Rank};
use std::collections::BTreeMap;

/// Engine verdict on one position, from White's side.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct Eval {
    pub cp: Option<i32>,
    pub mate: Option<i32>,
    /// Principal variation in UCI.
    #[serde(default)]
    pub pv: String,
    /// Second-best line, when the engine searched more than one.
    pub cp2: Option<i32>,
    pub mate2: Option<i32>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct Input {
    #[serde(default)]
    pub start_fen: Option<String>,
    /// Moves in UCI or SAN.
    pub moves: Vec<String>,
    /// One evaluation per position, the starting position included.
    pub evals: Vec<Eval>,
    /// Seconds left after each move, when known.
    #[serde(default)]
    pub clocks: Vec<Option<f32>>,
    /// Base time and increment in seconds.
    #[serde(default)]
    pub time_control: Option<(f32, f32)>,
    /// Number of leading plies that follow known opening theory.
    #[serde(default)]
    pub book_plies: usize,
    /// Ratings of White and Black, where known.
    #[serde(default)]
    pub ratings: [Option<f64>; 2],
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Grade {
    Brilliant,
    Great,
    Best,
    Excellent,
    Good,
    Book,
    Forced,
    Inaccuracy,
    Mistake,
    Miss,
    Blunder,
}

impl Grade {
    pub fn is_bad(self) -> bool {
        matches!(self, Grade::Inaccuracy | Grade::Mistake | Grade::Miss | Grade::Blunder)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Opening,
    Middlegame,
    Endgame,
}

#[derive(Debug, Clone, Serialize)]
pub struct ReviewedMove {
    pub ply: usize,
    pub color: &'static str,
    pub san: String,
    pub uci: String,
    pub fen: String,
    pub grade: Grade,
    pub accuracy: f64,
    /// White's winning chances after the move, 0–100.
    pub win: f64,
    /// Winning chances the mover gave away, in percentage points.
    pub loss: f64,
    pub cp: Option<i32>,
    pub mate: Option<i32>,
    pub best_uci: Option<String>,
    pub best_san: Option<String>,
    pub phase: Phase,
    pub notes: Vec<Note>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub spent: Option<f32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clock: Option<f32>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct SideReport {
    pub accuracy: f64,
    pub acpl: f64,
    pub performance: u32,
    pub grades: BTreeMap<Grade, u32>,
    pub phases: BTreeMap<&'static str, f64>,
}

#[derive(Debug, Clone, Serialize)]
pub struct Review {
    pub moves: Vec<ReviewedMove>,
    pub white: SideReport,
    pub black: SideReport,
    pub middlegame_ply: Option<usize>,
    pub endgame_ply: Option<usize>,
}

const CEILING: i32 = 1000;

/// Winning chances in percent for a centipawn score.
pub fn win_percent(cp: i32) -> f64 {
    let cp = f64::from(cp.clamp(-CEILING, CEILING));
    50.0 + 50.0 * (2.0 / (1.0 + (-0.003_682_08 * cp).exp()) - 1.0)
}

fn centipawns(cp: Option<i32>, mate: Option<i32>) -> Option<i32> {
    match (cp, mate) {
        (_, Some(m)) => Some(if m > 0 { CEILING } else { -CEILING }),
        (Some(cp), None) => Some(cp.clamp(-CEILING, CEILING)),
        (None, None) => None,
    }
}

pub fn move_accuracy(before: f64, after: f64) -> f64 {
    if after >= before {
        return 100.0;
    }
    let raw = 103.166_810_071_164_9 * (-0.043_544_153_867_539_51 * (before - after)).exp()
        - 3.166_924_740_191_411;
    (raw + 1.0).clamp(0.0, 100.0)
}

fn std_dev(values: &[f64]) -> f64 {
    let mean = values.iter().sum::<f64>() / values.len() as f64;
    (values.iter().map(|v| (v - mean).powi(2)).sum::<f64>() / values.len() as f64).sqrt()
}

/// The accuracy of every move and its weight: moves count for more where the
/// chances of the game were swinging. `wins` holds White's winning chances for
/// every position, start included.
fn weigh(wins: &[f64], start: Color) -> Vec<(f64, f64)> {
    if wins.len() < 2 {
        return vec![];
    }
    let window = ((wins.len() - 1) / 10).clamp(2, 8);
    let mut windows: Vec<&[f64]> =
        vec![&wins[..window.min(wins.len())]; window.min(wins.len()) - 2];
    windows.extend(wins.windows(window));
    let weights = windows.iter().map(|w| std_dev(w).clamp(0.5, 12.0));
    let accuracy = |i: usize, pair: &[f64]| {
        if i.is_multiple_of(2) == start.is_white() {
            move_accuracy(pair[0], pair[1])
        } else {
            move_accuracy(100.0 - pair[0], 100.0 - pair[1])
        }
    };
    wins.windows(2).zip(weights).enumerate().map(|(i, (p, w))| (accuracy(i, p), w)).collect()
}

/// Mean of the volatility-weighted and harmonic means of move accuracies.
fn combine(moves: impl Iterator<Item = (f64, f64)> + Clone) -> Option<f64> {
    let count = moves.clone().count();
    if count == 0 {
        return None;
    }
    let total: f64 = moves.clone().map(|(_, w)| w).sum();
    let weighted = moves.clone().map(|(a, w)| a * w).sum::<f64>() / total;
    let harmonic = count as f64 / moves.map(|(a, _)| 1.0 / a.max(1.0)).sum::<f64>();
    Some((weighted + harmonic) / 2.0)
}

/// Accuracy of both sides in percent, computed like on Lichess:
/// <https://lichess.org/page/accuracy>.
pub fn game_accuracy(wins: &[f64], start: Color) -> (Option<f64>, Option<f64>) {
    let all = weigh(wins, start);
    let first = combine(all.iter().copied().step_by(2));
    let second = combine(all.iter().copied().skip(1).step_by(2));
    start.fold_wb((first, second), (second, first))
}

/// Where the middlegame and the endgame begin, following Lichess's `Divider`.
pub fn divide(boards: &[Board]) -> (Option<usize>, Option<usize>) {
    let pieces = |b: &Board| (b.occupied() & !(b.kings() | b.pawns())).count();
    let sparse = |b: &Board| {
        (Bitboard::from_rank(Rank::First) & b.white()).count() < 4
            || (Bitboard::from_rank(Rank::Eighth) & b.black()).count() < 4
    };
    let middle = boards.iter().position(|b| pieces(b) <= 10 || sparse(b) || mixedness(b) > 150);
    let end = middle.and_then(|_| boards.iter().position(|b| pieces(b) <= 6));
    (middle.filter(|m| end.is_none_or(|e| *m < e)), end)
}

fn mixedness(board: &Board) -> i32 {
    let mut total = 0;
    for y in 0..7i32 {
        for x in 0..7i32 {
            let region = Bitboard(0x0303 << (x + 8 * y));
            let (w, b) = ((board.white() & region).count(), (board.black() & region).count());
            let y = y + 1;
            total += match (w, b) {
                (0, 1) => 1 + y,
                (0, 2) if y < 6 => 2 + (6 - y),
                (0, 3 | 4) if y < 7 => 3 + (7 - y),
                (1, 0) => 1 + (8 - y),
                (1, 1) => 5 + (4 - y).abs(),
                (1, 2) => 4 + (7 - y),
                (1, 3) => 5 + (7 - y),
                (2, 0) if y > 2 => 2 + (y - 2),
                (2, 1) => 4 + (y - 1),
                (2, 2) => 7,
                (3 | 4, 0) if y > 1 => 3 + (y - 1),
                (3, 1) => 5 + (y - 1),
                _ => 0,
            };
        }
    }
    total
}

/// Average game accuracy by Lichess rating, measured with `forge calibrate` on
/// 35 640 player-games (January 2023, three minutes or slower) that carry
/// Lichess's own analysis. The ends are extrapolated.
const ACCURACY_BY_RATING: &[(f64, f64)] = &[
    (50.0, 200.0),
    (62.0, 650.0),
    (66.0, 850.0),
    (69.7, 1050.0),
    (72.5, 1250.0),
    (74.8, 1450.0),
    (76.9, 1650.0),
    (78.7, 1850.0),
    (80.6, 2050.0),
    (82.3, 2250.0),
    (83.6, 2450.0),
    (86.0, 2650.0),
    (89.0, 2850.0),
    (95.0, 3100.0),
];

/// One game is a small sample: a single blunder can halve its accuracy. Where
/// the player's rating is known it gets as much say as the game itself.
fn single_game(played_like: u32, rating: Option<f64>) -> u32 {
    let played_like = f64::from(played_like.clamp(300, 2900));
    rating.map_or(played_like, |r| (played_like + r) / 2.0) as u32 / 10 * 10
}

/// The rating whose average accuracy matches this one.
pub fn performance(accuracy: f64) -> u32 {
    let table = ACCURACY_BY_RATING;
    let first = table[0];
    let last = table[table.len() - 1];
    if accuracy <= first.0 {
        return 200;
    }
    if accuracy >= last.0 {
        return last.1 as u32;
    }
    let i = table.iter().position(|(a, _)| *a > accuracy).unwrap_or(table.len() - 1);
    let ((a0, r0), (a1, r1)) = (table[i - 1], table[i]);
    let rating = r0 + (r1 - r0) * (accuracy - a0) / (a1 - a0);
    ((rating / 10.0).round() * 10.0) as u32
}

struct Context<'a> {
    pos: &'a Chess,
    played: shakmaty::Move,
    best: Option<shakmaty::Move>,
    before: &'a Eval,
    win_before: f64,
    win_after: f64,
    /// Winning chances after the engine's second choice.
    win_second: Option<f64>,
    opponent_erred: bool,
    /// Takes back on the square where the opponent just captured.
    recapture: bool,
}

fn grade(c: &Context) -> Grade {
    let us = c.pos.turn();
    let legal = c.pos.legal_moves().len();
    let loss = (c.win_before - c.win_after).max(0.0);
    let is_best = c.best == Some(c.played);
    if legal == 1 {
        return Grade::Forced;
    }
    let had_mate = c.before.mate.map(|m| m * us.fold_wb(1, -1)).is_some_and(|m| m > 0);
    if is_best || loss <= 2.0 {
        let mut next = c.pos.clone();
        next.play_unchecked(c.played);
        let given = tactics::move_exchange(c.pos, c.played);
        // Material left en prise elsewhere on purpose counts as a sacrifice too.
        let left_behind = tactics::hanging(next.board(), us)
            .iter()
            .filter(|(_, r, _)| piece_value(*r) >= 3)
            .map(|(_, _, gain)| *gain)
            .max()
            .unwrap_or(0);
        let offered = tactics::hanging(c.pos.board(), us).first().map_or(0, |(_, _, g)| *g);
        let sacrifice = given <= -2 || (left_behind >= 3 && offered == 0 && !next.is_check());
        let already_winning = c.win_second.is_some_and(|w| w >= 95.0);
        if sacrifice && c.win_after >= 50.0 && !already_winning && !next.is_checkmate() {
            return Grade::Brilliant;
        }
        let only_move = c.win_second.is_some_and(|w| c.win_after - w >= 12.0);
        let recapture = c.recapture
            || (c.played.capture().is_some() && given >= 0 && c.opponent_erred);
        let obvious = c.played.capture().map_or(0, piece_value) > piece_value(c.played.role());
        if is_best && only_move && !recapture && !obvious && c.win_after >= 30.0 {
            return Grade::Great;
        }
    }
    if is_best {
        return Grade::Best;
    }
    match loss {
        l if l <= 2.0 => Grade::Excellent,
        l if l <= 5.0 => Grade::Good,
        l if (c.opponent_erred || had_mate) && l > 8.0 && c.win_after >= 40.0 => Grade::Miss,
        l if l <= 10.0 => Grade::Inaccuracy,
        l if l <= 20.0 => Grade::Mistake,
        _ => Grade::Blunder,
    }
}

pub fn review(input: &Input) -> Result<Review> {
    let start = parse_fen(input.start_fen.as_deref().unwrap_or(position::START_FEN))?;
    if input.evals.len() != input.moves.len() + 1 {
        return Err(Error::new(
            "review_evals",
            format!("{} evals for {} moves", input.evals.len(), input.moves.len()),
        ));
    }
    let mut positions = vec![start.clone()];
    let mut played = Vec::new();
    for text in &input.moves {
        let pos = positions.last().expect("start");
        let m = parse_move(pos, text)?;
        let mut next = pos.clone();
        next.play_unchecked(m);
        played.push(m);
        positions.push(next);
    }

    // A finished game needs no engine to be judged; elsewhere a missing
    // evaluation inherits its predecessor so that one gap does not ruin a review.
    let mut wins: Vec<f64> = Vec::with_capacity(positions.len());
    let mut cps: Vec<i32> = Vec::with_capacity(positions.len());
    for (pos, eval) in positions.iter().zip(&input.evals) {
        let cp = if pos.is_checkmate() {
            pos.turn().fold_wb(-CEILING, CEILING)
        } else if pos.is_stalemate() || pos.is_insufficient_material() {
            0
        } else {
            centipawns(eval.cp, eval.mate).unwrap_or_else(|| cps.last().copied().unwrap_or(15))
        };
        cps.push(cp);
        wins.push(win_percent(cp));
    }

    let boards: Vec<Board> = positions.iter().map(|p| p.board().clone()).collect();
    let (middle, end) = divide(&boards);
    let phase_of = |ply: usize| {
        if end.is_some_and(|e| ply >= e) {
            Phase::Endgame
        } else if middle.is_some_and(|m| ply >= m) {
            Phase::Middlegame
        } else {
            Phase::Opening
        }
    };

    let mut moves = Vec::with_capacity(played.len());
    let mut previous_loss = 0.0;
    for (i, m) in played.iter().enumerate() {
        let pos = &positions[i];
        let us = pos.turn();
        let pov = |w: f64| if us.is_white() { w } else { 100.0 - w };
        let sign = us.fold_wb(1, -1);
        let before = &input.evals[i];
        let after = &input.evals[i + 1];
        let best = tactics::first_uci(pos, &before.pv).and_then(|u| parse_move(pos, &u).ok());
        let (win_before, win_after) = (pov(wins[i]), pov(wins[i + 1]));
        let loss = if best == Some(*m) { 0.0 } else { (win_before - win_after).max(0.0) };
        let context = Context {
            pos,
            played: *m,
            best,
            before,
            win_before,
            win_after,
            win_second: centipawns(before.cp2, before.mate2).map(|cp| pov(win_percent(cp))),
            opponent_erred: previous_loss > 10.0,
            recapture: i > 0 && played[i - 1].is_capture() && played[i - 1].to() == m.to(),
        };
        let mut g = grade(&context);
        if i < input.book_plies && loss <= 10.0 {
            g = Grade::Book;
        }
        let notes = if g == Grade::Book {
            vec![]
        } else {
            tactics::explain(&Judged {
                pos,
                played: *m,
                best,
                best_line: &before.pv,
                reply_line: &after.pv,
                mate_before: before.mate.map(|n| n * sign),
                mate_after: after.mate.map(|n| n * sign),
                bad: g.is_bad(),
            })
        };
        let clock = input.clocks.get(i).copied().flatten();
        let previous_clock = match i {
            0 | 1 => input.time_control.map(|(base, _)| base),
            _ => input.clocks.get(i - 2).copied().flatten(),
        };
        let increment = input.time_control.map_or(0.0, |(_, inc)| inc);
        let spent = match (previous_clock, clock) {
            (Some(a), Some(b)) => Some((a - b + increment).max(0.0)),
            _ => None,
        };
        let (_, ply) = position::play(pos, *m);
        moves.push(ReviewedMove {
            ply: i + 1,
            color: color_name(us),
            san: ply.san,
            uci: ply.uci,
            fen: ply.fen,
            grade: g,
            accuracy: if best == Some(*m) { 100.0 } else { move_accuracy(win_before, win_after) },
            win: wins[i + 1],
            loss,
            cp: after.cp.filter(|_| after.mate.is_none()),
            mate: after.mate,
            best_san: best.map(|b| position::play(pos, b).1.san),
            best_uci: best.map(position::uci_of),
            phase: phase_of(i),
            notes,
            spent,
            clock,
        });
        previous_loss = loss;
    }

    let (white_acc, black_acc) = game_accuracy(&wins, start.turn());
    let weighed = weigh(&wins, start.turn());
    let side = |color: Color, accuracy: Option<f64>| {
        let name = color_name(color);
        let own: Vec<&ReviewedMove> = moves.iter().filter(|m| m.color == name).collect();
        let mut report = SideReport {
            accuracy: accuracy.unwrap_or(0.0),
            performance: accuracy
                .map_or(0, |a| single_game(performance(a), input.ratings[color.fold_wb(0, 1)])),
            ..Default::default()
        };
        let sign = color.fold_wb(1, -1);
        let lost: i32 = own
            .iter()
            .map(|m| ((cps[m.ply - 1] - cps[m.ply]) * sign).max(0))
            .sum();
        report.acpl = f64::from(lost) / own.len().max(1) as f64;
        for m in &own {
            *report.grades.entry(m.grade).or_default() += 1;
        }
        for (phase, key) in [
            (Phase::Opening, "opening"),
            (Phase::Middlegame, "middlegame"),
            (Phase::Endgame, "endgame"),
        ] {
            // The same formula as for the whole game, so that the numbers compare.
            let part: Vec<(f64, f64)> =
                own.iter().filter(|m| m.phase == phase).map(|m| weighed[m.ply - 1]).collect();
            if part.len() >= 3 {
                report.phases.extend(combine(part.iter().copied()).map(|a| (key, a)));
            }
        }
        report
    };
    let (white, black) = (side(Color::White, white_acc), side(Color::Black, black_acc));
    Ok(Review { moves, white, black, middlegame_ply: middle, endgame_ply: end })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn eval(cp: i32, pv: &str) -> Eval {
        Eval { cp: Some(cp), pv: pv.into(), ..Default::default() }
    }

    fn mate(n: i32, pv: &str) -> Eval {
        Eval { mate: Some(n), pv: pv.into(), ..Default::default() }
    }

    #[test]
    fn win_percent_matches_the_published_curve() {
        assert_eq!(win_percent(0), 50.0);
        assert!((win_percent(100) - 59.1).abs() < 0.1);
        assert!((win_percent(-300) - 24.9).abs() < 0.1);
        assert_eq!(win_percent(5000), win_percent(1000));
    }

    #[test]
    fn move_accuracy_matches_the_published_curve() {
        assert_eq!(move_accuracy(50.0, 60.0), 100.0);
        // Ten points lost are worth 63.6 % plus the one-point uncertainty bonus.
        assert!((move_accuracy(60.0, 50.0) - 64.6).abs() < 0.1);
        assert_eq!(move_accuracy(100.0, 0.0), 0.0);
    }

    #[test]
    fn the_whole_game_lies_between_its_halves() {
        let wins: Vec<f64> = (0..41).map(|i| if i % 9 == 4 { 25.0 } else { 55.0 }).collect();
        let all = weigh(&wins, Color::White);
        let part = |range: std::ops::Range<usize>| combine(all[range].iter().copied()).unwrap();
        let (a, b, whole) = (part(0..20), part(20..40), part(0..40));
        assert!(a.min(b) - 1.0 <= whole && whole <= a.max(b) + 1.0, "{a} {b} {whole}");
    }

    #[test]
    fn a_flawless_game_scores_one_hundred() {
        let (w, b) = game_accuracy(&[50.0; 30], Color::White);
        assert_eq!((w, b), (Some(100.0), Some(100.0)));
        assert_eq!(game_accuracy(&[50.0], Color::White), (None, None));
        assert!(game_accuracy(&[50.0, 40.0], Color::White).0.unwrap() < 70.0);
    }

    #[test]
    fn reviews_the_scholars_mate() {
        let input = Input {
            start_fen: None,
            moves: ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"].map(String::from).to_vec(),
            evals: vec![
                eval(30, "e2e4"),
                eval(30, "e7e5"),
                eval(30, "g1f3"),
                eval(-20, "b8c6"),
                eval(-20, "h5f3"),
                eval(-10, "g7g6"),
                mate(1, "h5f7"),
                mate(0, ""),
            ],
            clocks: vec![Some(178.0), Some(179.0), Some(170.0)],
            time_control: Some((180.0, 0.0)),
            book_plies: 2,
            ratings: [None; 2],
        };
        let r = review(&input).unwrap();
        let grades: Vec<Grade> = r.moves.iter().map(|m| m.grade).collect();
        assert_eq!(grades[0], Grade::Book);
        assert_eq!(grades[5], Grade::Blunder);
        assert!(!grades[6].is_bad());
        let blunder = &r.moves[5];
        assert_eq!(blunder.notes[0].key, "bad.allows_mate");
        assert_eq!(blunder.notes[0].params["move"], "Qxf7#");
        assert_eq!(blunder.best_san.as_deref(), Some("g6"));
        assert_eq!(r.moves[2].spent, Some(8.0));
        assert!(r.white.accuracy > r.black.accuracy);
        assert_eq!(r.black.grades[&Grade::Blunder], 1);
    }

    #[test]
    fn recognises_a_brilliant_sacrifice() {
        // Morphy's Opera Game: 16.Qb8+!! Nxb8 17.Rd8#
        let input = Input {
            start_fen: Some("4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 1 16".into()),
            moves: ["Qb8+", "Nxb8", "Rd8#"].map(String::from).to_vec(),
            evals: vec![
                Eval { cp2: Some(350), ..mate(2, "b3b8 d7b8 d1d8") },
                mate(1, "d7b8 d1d8"),
                mate(1, "d1d8"),
                mate(0, ""),
            ],
            clocks: vec![],
            time_control: None,
            book_plies: 0,
            ratings: [None; 2],
        };
        let r = review(&input).unwrap();
        assert_eq!(r.moves[0].grade, Grade::Brilliant);
        assert_eq!(r.moves[1].grade, Grade::Forced);
    }

    #[test]
    fn rejects_mismatched_evaluations() {
        let input = Input {
            start_fen: None,
            moves: vec!["e4".into()],
            evals: vec![],
            clocks: vec![],
            time_control: None,
            book_plies: 0,
            ratings: [None; 2],
        };
        assert_eq!(review(&input).unwrap_err().code, "review_evals");
    }

    #[test]
    fn performance_rises_with_accuracy() {
        let ratings: Vec<u32> = [40.0, 65.0, 78.0, 88.0, 99.0].map(performance).to_vec();
        assert!(ratings.windows(2).all(|w| w[0] < w[1]), "{ratings:?}");
    }
}
