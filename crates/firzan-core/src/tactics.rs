//! Recognises tactical and positional ideas on the board, so that the coach can
//! say *why* a move is good or bad and not only how many centipawns it cost.

use crate::position::{color_name, piece_value, play_line_lossy, uci_of};
use serde::Serialize;
use shakmaty::{
    Bitboard, Board, Chess, Color, File, Move, Position, Rank, Role, Square, attacks,
    san::SanPlus, uci::UciMove,
};
use std::collections::BTreeMap;

/// A statement for the user: a translation key plus its parameters.
///
/// Parameter names carry their type: `piece*` holds piece letters, `move*`
/// SAN moves, `square*` squares, anything else plain text or numbers.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Note {
    pub key: &'static str,
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    pub params: BTreeMap<&'static str, String>,
}

impl Note {
    pub fn new(key: &'static str) -> Self {
        Self { key, params: BTreeMap::new() }
    }

    pub fn with(mut self, name: &'static str, value: impl ToString) -> Self {
        self.params.insert(name, value.to_string());
        self
    }
}

fn letter(role: Role) -> char {
    role.upper_char()
}

/// All pieces of `by` that attack `sq`, given an occupancy (so that sliders can
/// see through pieces that already left the square).
fn attackers(board: &Board, sq: Square, by: Color, occupied: Bitboard) -> Bitboard {
    board.attacks_to(sq, by, occupied) & occupied
}

fn least_valuable(board: &Board, set: Bitboard) -> Option<(Square, Role)> {
    set.into_iter()
        .filter_map(|s| board.role_at(s).map(|r| (s, r)))
        .min_by_key(|(_, r)| piece_value(*r))
}

/// Static exchange evaluation: what `by` gains, in pawns, by starting captures
/// on `target`. Never negative, because nobody is forced to capture.
pub fn exchange_gain(board: &Board, target: Square, by: Color) -> i32 {
    fn swap(board: &Board, target: Square, victim: i32, side: Color, occ: Bitboard) -> i32 {
        let candidates = attackers(board, target, side, occ) & board.by_color(side);
        let Some((from, role)) = least_valuable(board, candidates) else { return 0 };
        let occ = occ.without(from);
        if role == Role::King && attackers(board, target, !side, occ).any() {
            return 0; // the king may not capture a defended piece
        }
        (victim - swap(board, target, piece_value(role), !side, occ)).max(0)
    }
    let Some(piece) = board.piece_at(target).filter(|p| p.color != by) else { return 0 };
    if piece.role == Role::King {
        return 0;
    }
    swap(board, target, piece_value(piece.role), by, board.occupied())
}

/// What the capture or quiet move `m` nets once the exchanges on its target
/// square are over. Negative for sacrifices.
pub fn move_exchange(pos: &Chess, m: Move) -> i32 {
    let mover = pos.turn();
    let gained = m.capture().map_or(0, piece_value)
        + m.promotion().map_or(0, |r| piece_value(r) - 1);
    let mut next = pos.clone();
    next.play_unchecked(m);
    if m.is_castle() {
        return 0;
    }
    gained - exchange_gain(next.board(), m.to(), !mover)
}

/// Pieces of `color` the opponent could profitably capture right now.
pub fn hanging(board: &Board, color: Color) -> Vec<(Square, Role, i32)> {
    let mut found: Vec<_> = (board.by_color(color) & !board.kings())
        .into_iter()
        .filter_map(|sq| {
            let gain = exchange_gain(board, sq, !color);
            (gain > 0).then(|| (sq, board.role_at(sq).expect("occupied"), gain))
        })
        .collect();
    found.sort_by_key(|(_, _, gain)| -gain);
    found
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Motif {
    Mate,
    BackRankMate,
    SmotheredMate,
    DoubleCheck,
    DiscoveredCheck,
    Fork,
    Skewer,
    Pin,
    DiscoveredAttack,
    HangingPiece,
    TrappedPiece,
    Promotion,
    Sacrifice,
}

impl Motif {
    pub fn key(self) -> &'static str {
        match self {
            Motif::Mate => "mate",
            Motif::BackRankMate => "back_rank_mate",
            Motif::SmotheredMate => "smothered_mate",
            Motif::DoubleCheck => "double_check",
            Motif::DiscoveredCheck => "discovered_check",
            Motif::Fork => "fork",
            Motif::Skewer => "skewer",
            Motif::Pin => "pin",
            Motif::DiscoveredAttack => "discovered_attack",
            Motif::HangingPiece => "hanging_piece",
            Motif::TrappedPiece => "trapped_piece",
            Motif::Promotion => "promotion",
            Motif::Sacrifice => "sacrifice",
        }
    }
}

/// A motif together with the enemy pieces it works against.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Tactic {
    pub motif: Motif,
    #[serde(serialize_with = "ser_targets")]
    pub targets: Vec<(Square, Role)>,
}

fn ser_targets<S: serde::Serializer>(v: &[(Square, Role)], s: S) -> Result<S::Ok, S::Error> {
    s.collect_seq(v.iter().map(|(sq, r)| format!("{}{}", letter(*r), sq)))
}

fn landing(m: Move) -> Square {
    // Castling moves are stored as king-takes-rook; the rook is the piece that matters.
    if let Move::Castle { king, rook } = m {
        let file = if rook > king { File::F } else { File::D };
        return Square::from_coords(file, king.rank());
    }
    m.to()
}

/// The tactical ideas that `m` puts on the board, strongest first.
pub fn tactics_of(pos: &Chess, m: Move) -> Vec<Tactic> {
    let us = pos.turn();
    let them = !us;
    let mut next = pos.clone();
    next.play_unchecked(m);
    let board = next.board();
    let to = landing(m);
    let role = board.role_at(to).unwrap_or(m.role());
    let mut found = Vec::new();
    let mut push = |motif, targets| found.push(Tactic { motif, targets });

    let king = board.king_of(them);
    if next.is_checkmate() {
        let king = king.expect("mated king");
        let home = them.fold_wb(Rank::First, Rank::Eighth);
        let escape = attacks::king_attacks(king) & !Bitboard::from_rank(king.rank());
        let blocked = escape.any() && (escape & !board.by_color(them)).is_empty();
        let checker_slides = next.checkers().into_iter().any(|c| {
            matches!(board.role_at(c), Some(Role::Rook | Role::Queen)) && c.rank() == king.rank()
        });
        let motif = if role == Role::Knight
            && next.checkers().single_square() == Some(to)
            && (attacks::king_attacks(king) & !board.by_color(them)).is_empty()
        {
            Motif::SmotheredMate
        } else if king.rank() == home && blocked && checker_slides {
            Motif::BackRankMate
        } else {
            Motif::Mate
        };
        push(motif, vec![(king, Role::King)]);
        return found;
    }

    let checkers = next.checkers();
    if checkers.more_than_one() {
        push(Motif::DoubleCheck, vec![]);
    } else if checkers.any() && !checkers.contains(to) {
        push(Motif::DiscoveredCheck, vec![]);
    }

    let safe = exchange_gain(board, to, them) == 0;
    let worth_it = |sq: Square, r: Role| {
        r == Role::King || piece_value(r) > piece_value(role) || exchange_gain(board, sq, us) > 0
    };

    // Fork: two or more targets that cannot both be saved.
    let mut targets: Vec<(Square, Role)> = (board.attacks_from(to) & board.by_color(them))
        .into_iter()
        .filter_map(|s| board.role_at(s).map(|r| (s, r)))
        .filter(|(s, r)| worth_it(*s, *r) && (*r != Role::Pawn || checkers.contains(to)))
        .collect();
    targets.sort_by_key(|(_, r)| -piece_value(*r));
    let heavy = targets.iter().filter(|(_, r)| *r != Role::Pawn).count();
    if heavy >= 2 && safe {
        targets.retain(|(_, r)| *r != Role::Pawn);
        push(Motif::Fork, targets);
    } else if heavy == 1 && targets.len() >= 2 && safe {
        targets.truncate(2);
        push(Motif::Fork, targets);
    }

    // Pins and skewers along each line of a slider.
    if matches!(role, Role::Bishop | Role::Rook | Role::Queen) && safe {
        let through = board.attacks_from(to) & board.by_color(them);
        for front in through {
            let Some(front_role) = board.role_at(front) else { continue };
            let xray = attacks::attacks(
                to,
                shakmaty::Piece { color: us, role },
                board.occupied().without(front),
            ) & !attacks::attacks(to, shakmaty::Piece { color: us, role }, board.occupied());
            let Some(back) = (xray & board.by_color(them)).into_iter().next() else { continue };
            let back_role = board.role_at(back).expect("occupied");
            let (fv, bv) = (piece_value(front_role), piece_value(back_role));
            let same_line = attacks::aligned(to, front, back);
            if !same_line {
                continue;
            }
            if fv > bv && fv > piece_value(role) && back_role != Role::Pawn {
                let back_falls = bv > piece_value(role)
                    || attackers(board, back, them, board.occupied().without(front)).is_empty();
                if back_falls {
                    push(Motif::Skewer, vec![(front, front_role), (back, back_role)]);
                }
            } else if bv > fv
                && front_role != Role::Pawn
                && (back_role == Role::King || bv > piece_value(role))
            {
                push(Motif::Pin, vec![(front, front_role), (back, back_role)]);
            }
        }
    }

    // Discovered attack: another slider sees a target through the vacated square.
    if let Some(from) = m.from().filter(|_| !m.is_castle()) {
        let sliders = board.by_color(us)
            & (board.bishops() | board.rooks() | board.queens())
            & !Bitboard::from_square(to);
        for s in sliders {
            let before = pos.board().attacks_from(s);
            let opened = board.attacks_from(s) & !before & board.by_color(them) & !board.kings();
            for t in opened {
                let r = board.role_at(t).expect("occupied");
                let slider = board.role_at(s).expect("occupied");
                let gain = piece_value(r) > piece_value(slider) || exchange_gain(board, t, us) > 0;
                if r != Role::Pawn && gain && attacks::aligned(s, from, t) {
                    push(Motif::DiscoveredAttack, vec![(t, r)]);
                }
            }
        }
    }

    if m.promotion().is_some() {
        push(Motif::Promotion, vec![]);
    }
    if let Some(victim) = m.capture()
        && !m.is_en_passant()
        && victim != Role::Pawn
        && attackers(pos.board(), m.to(), them, pos.board().occupied()).is_empty()
    {
        push(Motif::HangingPiece, vec![(m.to(), victim)]);
    }

    // Trapped: an attacked piece with no safe square left.
    if !next.is_check() {
        for (sq, r, _) in hanging(board, them) {
            if r == Role::Pawn || hanging(pos.board(), them).iter().any(|(s, _, _)| *s == sq) {
                continue;
            }
            let escapes = next.legal_moves().iter().any(|e| {
                e.from() == Some(sq) && {
                    let mut after = next.clone();
                    after.play_unchecked(*e);
                    let given = e.capture().map_or(0, piece_value);
                    exchange_gain(after.board(), e.to(), us) <= given
                }
            });
            if !escapes && piece_value(r) > 1 {
                push(Motif::TrappedPiece, vec![(sq, r)]);
            }
        }
    }

    if move_exchange(pos, m) <= -2 && !safe {
        push(Motif::Sacrifice, vec![(to, role)]);
    }
    found
}

fn san_of(pos: &Chess, m: Move) -> String {
    SanPlus::from_move(pos.clone(), m).to_string()
}

fn target_letters(targets: &[(Square, Role)]) -> String {
    targets.iter().map(|(_, r)| letter(*r).to_string()).collect::<Vec<_>>().join(",")
}

/// What a move achieves, in the order a coach would mention it.
pub fn describe(pos: &Chess, m: Move) -> Vec<Note> {
    let us = pos.turn();
    let them = !us;
    let mut next = pos.clone();
    next.play_unchecked(m);
    let board = next.board();
    let before = pos.board();
    let to = landing(m);
    let role = m.role();
    let mut notes = Vec::new();

    for t in tactics_of(pos, m) {
        let note = match t.motif {
            Motif::Mate | Motif::BackRankMate | Motif::SmotheredMate => match t.motif {
                Motif::BackRankMate => Note::new("does.back_rank_mate"),
                Motif::SmotheredMate => Note::new("does.smothered_mate"),
                _ => Note::new("does.mate"),
            },
            Motif::DoubleCheck => Note::new("does.double_check"),
            Motif::DiscoveredCheck => Note::new("does.discovered_check"),
            Motif::Fork => Note::new("does.fork").with("pieces", target_letters(&t.targets)),
            Motif::Skewer => Note::new("does.skewer")
                .with("piece", letter(t.targets[0].1))
                .with("piece2", letter(t.targets[1].1)),
            Motif::Pin => Note::new("does.pin")
                .with("piece", letter(t.targets[0].1))
                .with("piece2", letter(t.targets[1].1)),
            Motif::DiscoveredAttack => {
                Note::new("does.discovered_attack").with("piece", letter(t.targets[0].1))
            }
            Motif::HangingPiece => Note::new("does.takes_hanging")
                .with("piece", letter(t.targets[0].1))
                .with("square", t.targets[0].0),
            Motif::TrappedPiece => Note::new("does.traps")
                .with("piece", letter(t.targets[0].1))
                .with("square", t.targets[0].0),
            Motif::Promotion => Note::new("does.promotes"),
            Motif::Sacrifice => Note::new("does.sacrifice").with("piece", letter(role)),
        };
        notes.push(note);
    }
    if next.is_checkmate() {
        return notes;
    }

    let was_hanging = hanging(before, us);
    let now_hanging = hanging(board, us);
    if let Some(from) = m.from()
        && was_hanging.iter().any(|(s, r, _)| *s == from && *r != Role::Pawn)
        && !now_hanging.iter().any(|(s, _, _)| *s == to)
    {
        notes.push(Note::new("does.saves").with("piece", letter(role)));
    }
    if let Some((sq, r, _)) = was_hanging
        .iter()
        .find(|(s, _, _)| Some(*s) != m.from() && !now_hanging.iter().any(|(n, _, _)| n == s))
    {
        notes.push(Note::new("does.defends").with("piece", letter(*r)).with("square", sq));
    }
    let newly = hanging(board, them)
        .into_iter()
        .find(|(s, r, _)| *r != Role::Pawn && !hanging(before, them).iter().any(|(b, _, _)| b == s));
    if let Some((sq, r, _)) = newly
        && !next.is_check()
        && notes.iter().all(|n| !matches!(n.key, "does.fork" | "does.traps" | "does.discovered_attack"))
    {
        notes.push(Note::new("does.attacks").with("piece", letter(r)).with("square", sq));
    }

    if m.is_castle() {
        notes.push(Note::new("does.castles"));
    }
    let opening = pos.fullmoves().get() <= 12;
    let home = us.fold_wb(Rank::First, Rank::Eighth);
    if opening
        && matches!(role, Role::Knight | Role::Bishop)
        && m.from().is_some_and(|f| f.rank() == home)
    {
        notes.push(Note::new("does.develops").with("piece", letter(role)));
    }
    if role == Role::Pawn {
        if opening && matches!(to, Square::D4 | Square::E4 | Square::D5 | Square::E5) {
            notes.push(Note::new("does.center"));
        }
        if is_passed(board, to, us) {
            let left = us.fold_wb(7 - u32::from(to.rank()), u32::from(to.rank()));
            if left <= 3 {
                notes.push(Note::new("does.passed_pawn").with("square", to));
            }
        }
    }
    if matches!(role, Role::Rook) || m.is_castle() {
        let file = Bitboard::from_file(to.file());
        let pawns = board.pawns() & file;
        let seventh = us.fold_wb(Rank::Seventh, Rank::Second);
        if to.rank() == seventh && !m.is_castle() {
            notes.push(Note::new("does.seventh"));
        } else if pawns.is_empty() {
            notes.push(Note::new("does.open_file").with("file", to.file()));
        } else if (pawns & board.by_color(us)).is_empty() && !m.is_castle() {
            notes.push(Note::new("does.half_open_file").with("file", to.file()));
        }
    }
    if role == Role::Knight && is_outpost(board, to, us) {
        notes.push(Note::new("does.outpost").with("square", to));
    }
    if m.capture().is_some_and(|c| piece_value(c) == piece_value(role) && c != Role::Pawn)
        && crate::position::material_balance(pos) * us.fold_wb(1, -1) >= 3
    {
        notes.push(Note::new("does.simplifies"));
    }
    notes
}

/// What a move gives up, positionally.
pub fn drawbacks(pos: &Chess, m: Move) -> Vec<Note> {
    let us = pos.turn();
    let mut next = pos.clone();
    next.play_unchecked(m);
    let mut notes = Vec::new();
    let opening = pos.fullmoves().get() <= 12;
    if !m.is_castle()
        && matches!(m.role(), Role::King)
        && pos.castles().has_color(us)
        && !next.castles().has_color(us)
    {
        notes.push(Note::new("cost.castling"));
    }
    let undeveloped = {
        let home = Bitboard::from_rank(us.fold_wb(Rank::First, Rank::Eighth));
        (pos.board().by_color(us) & (pos.board().knights() | pos.board().bishops()) & home).count()
    };
    if opening && m.role() == Role::Queen && undeveloped >= 3 && m.capture().is_none() {
        notes.push(Note::new("cost.early_queen"));
    }
    if let (Role::Pawn, Some(king), Some(from)) = (m.role(), pos.board().king_of(us), m.from()) {
        let home = us.fold_wb(Rank::First, Rank::Eighth);
        let near = (u32::from(king.file())).abs_diff(u32::from(from.file())) <= 1;
        let castled = king.rank() == home && king.file() != File::E && king.file() != File::D;
        if castled && near && pos.board().queens().any() {
            notes.push(Note::new("cost.king_shield"));
        }
    }
    notes
}

pub fn is_passed(board: &Board, sq: Square, us: Color) -> bool {
    let file = u32::from(sq.file()) as i32;
    (board.pawns() & board.by_color(!us)).into_iter().all(|p| {
        let near = (u32::from(p.file()) as i32 - file).abs() <= 1;
        let ahead = us.fold_wb(p.rank() > sq.rank(), p.rank() < sq.rank());
        !(near && ahead)
    })
}

fn is_outpost(board: &Board, sq: Square, us: Color) -> bool {
    let rank = us.fold_wb(u32::from(sq.rank()) + 1, 8 - u32::from(sq.rank()));
    if !(4..=6).contains(&rank) {
        return false;
    }
    let guarded = attacks::pawn_attacks(!us, sq) & board.pawns() & board.by_color(us);
    let file = u32::from(sq.file()) as i32;
    let chased = (board.pawns() & board.by_color(!us)).into_iter().any(|p| {
        (u32::from(p.file()) as i32 - file).abs() == 1
            && us.fold_wb(p.rank() > sq.rank(), p.rank() < sq.rank())
    });
    guarded.any() && !chased
}

/// Material won or lost by `side` along an engine line, counted once the
/// captures have died down, with the most valuable piece that changed hands.
pub struct LineOutcome {
    pub swing: i32,
    pub piece: Option<(Role, String)>,
    pub plies: usize,
}

pub fn line_outcome(pos: &Chess, line: &str, side: Color) -> LineOutcome {
    let plies = play_line_lossy(pos, line);
    let sign = side.fold_wb(1, -1);
    let balance = |fen: &str| {
        crate::position::parse_fen(fen).map_or(0, |p| crate::position::material_balance(&p)) * sign
    };
    let start = crate::position::material_balance(pos) * sign;
    let noisy = |i: usize| {
        plies.get(i).is_some_and(|p| p.captured.is_some() || p.promotion.is_some() || p.check)
    };
    let mut end = 0;
    for i in 0..plies.len().min(9) {
        // Quiet after this ply: neither the next move nor this one is forcing.
        if !noisy(i + 1) && (i > 0 || !noisy(0)) {
            end = i;
            if i >= 2 || (0..=i).any(|k| plies[k].captured.is_some()) {
                break;
            }
        }
        end = i;
    }
    let swing = plies.get(end).map_or(0, |p| balance(&p.fen) - start);
    let loser = color_name(if swing < 0 { !side } else { side });
    let piece = plies[..plies.len().min(end + 1)]
        .iter()
        .filter(|p| p.color == loser)
        .filter_map(|p| {
            let role = Role::from_char(p.captured?)?;
            Some((role, p.to.clone()))
        })
        .max_by_key(|(r, _)| piece_value(*r));
    LineOutcome { swing, piece, plies: end + 1 }
}

/// Everything the coach needs to comment on one move.
pub struct Judged<'a> {
    pub pos: &'a Chess,
    pub played: Move,
    pub best: Option<Move>,
    /// Engine line starting with the best move.
    pub best_line: &'a str,
    /// Engine line answering the played move.
    pub reply_line: &'a str,
    /// Mate distances from the mover's side; positive means the mover mates.
    pub mate_before: Option<i32>,
    pub mate_after: Option<i32>,
    pub bad: bool,
}

/// Explains a move in at most three sentences, most important first.
pub fn explain(j: &Judged) -> Vec<Note> {
    let us = j.pos.turn();
    let mut after = j.pos.clone();
    after.play_unchecked(j.played);
    let best_san = j.best.map(|m| san_of(j.pos, m)).unwrap_or_default();
    let mut notes = Vec::new();

    if !j.bad {
        notes = describe(j.pos, j.played);
        if notes.is_empty()
            && let Some(n) = j.mate_after.filter(|n| *n > 0)
        {
            notes.push(Note::new("good.keeps_mate").with("n", n));
        }
        notes.truncate(2);
        return notes;
    }

    let reply = j.reply_line.split_whitespace().next().and_then(|u| {
        u.parse::<UciMove>().ok()?.to_move(&after).ok()
    });
    let reply_san = reply.map(|m| san_of(&after, m)).unwrap_or_default();
    let reply_tactic = reply.and_then(|m| tactics_of(&after, m).into_iter().next());

    if let Some(n) = j.mate_after.filter(|n| *n < 0) {
        notes.push(Note::new("bad.allows_mate").with("n", -n).with("move", &reply_san));
    } else if after.is_stalemate() {
        notes.push(Note::new("bad.stalemate"));
    } else {
        let lost = line_outcome(&after, j.reply_line, us);
        if lost.swing < 0
            && let Some((role, square)) = &lost.piece
        {
            let motif = reply_tactic.as_ref().map(|t| t.motif);
            let base = |key| {
                Note::new(key)
                    .with("move", &reply_san)
                    .with("piece", letter(*role))
                    .with("square", square)
            };
            notes.push(match motif {
                Some(Motif::Fork) => base("bad.loses_fork")
                    .with("pieces", target_letters(&reply_tactic.as_ref().unwrap().targets)),
                Some(Motif::Pin) => base("bad.loses_pin"),
                Some(Motif::Skewer) => base("bad.loses_skewer"),
                Some(Motif::DiscoveredAttack | Motif::DiscoveredCheck | Motif::DoubleCheck) => {
                    base("bad.loses_discovery")
                }
                Some(Motif::TrappedPiece) => base("bad.loses_trapped"),
                Some(Motif::HangingPiece) => base("bad.hangs"),
                _ if reply.is_some_and(|m| m.capture() == Some(*role)) => base("bad.hangs"),
                _ => base("bad.loses_piece"),
            });
        }
    }

    if let Some(n) = j.mate_before.filter(|n| *n > 0)
        && j.mate_after.is_none_or(|n| n < 0)
    {
        notes.push(Note::new("bad.misses_mate").with("n", n).with("move", &best_san));
    } else if let Some(best) = j.best.filter(|b| *b != j.played) {
        let gain = line_outcome(j.pos, j.best_line, us);
        let tactic = tactics_of(j.pos, best).into_iter().next();
        if gain.swing > 0
            && let Some((role, _)) = &gain.piece
        {
            let base = |key| Note::new(key).with("move", &best_san).with("piece", letter(*role));
            notes.push(match tactic.map(|t| t.motif) {
                Some(Motif::Fork) => base("bad.missed_fork"),
                Some(Motif::Pin) => base("bad.missed_pin"),
                Some(Motif::Skewer) => base("bad.missed_skewer"),
                Some(Motif::DiscoveredAttack | Motif::DiscoveredCheck | Motif::DoubleCheck) => {
                    base("bad.missed_discovery")
                }
                Some(Motif::TrappedPiece) => base("bad.missed_trap"),
                _ => base("bad.missed_gain"),
            });
        } else {
            notes.extend(drawbacks(j.pos, j.played).into_iter().take(1));
            let why = describe(j.pos, best).into_iter().find(|n| n.key != "does.sacrifice");
            notes.push(match why {
                Some(why) => {
                    let mut note = Note::new("bad.better_because").with("move", &best_san);
                    note.params.insert("why", why.key.to_string());
                    for (k, v) in why.params {
                        note.params.insert(k, v);
                    }
                    note
                }
                None => Note::new("bad.better").with("move", &best_san),
            });
        }
    }
    notes.truncate(3);
    notes
}

/// What the side *not* to move is threatening; the "stop and look" hint.
pub fn threats(pos: &Chess) -> Vec<Note> {
    if pos.is_check() {
        return vec![Note::new("threat.check")];
    }
    let mut notes: Vec<Note> = Vec::new();
    if let Ok(swapped) = pos.clone().swap_turn() {
        for m in &swapped.legal_moves() {
            let mut after = swapped.clone();
            after.play_unchecked(*m);
            if after.is_checkmate() {
                notes.push(Note::new("threat.mate").with("move", san_of(&swapped, *m)));
                break;
            }
        }
    }
    for (sq, role, gain) in hanging(pos.board(), pos.turn()).into_iter().take(2) {
        if gain >= 1 {
            notes.push(Note::new("threat.capture").with("piece", letter(role)).with("square", sq));
        }
    }
    notes
}

/// The answering move of a line, as UCI, when it exists.
pub fn first_uci(pos: &Chess, line: &str) -> Option<String> {
    let first = line.split_whitespace().next()?;
    crate::position::parse_move(pos, first).ok().map(uci_of)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::position::{parse_fen, parse_move};

    fn motifs(fen: &str, mv: &str) -> Vec<Motif> {
        let pos = parse_fen(fen).unwrap();
        let m = parse_move(&pos, mv).unwrap();
        tactics_of(&pos, m).into_iter().map(|t| t.motif).collect()
    }

    #[test]
    fn exchanges_are_counted_with_xrays_and_kings() {
        let see = |fen: &str, sq: &str, by| {
            exchange_gain(parse_fen(fen).unwrap().board(), sq.parse().unwrap(), by)
        };
        // A pawn guarded by a pawn is not worth a rook.
        assert_eq!(see("4k3/8/2p5/3p4/8/8/8/3RK3 w - - 0 1", "d5", Color::White), 0);
        assert_eq!(see("4k3/8/8/3p4/8/8/8/3RK3 w - - 0 1", "d5", Color::White), 1);
        // Two rooks against one defender: the second rook joins through the first.
        assert_eq!(see("3rk3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1", "d5", Color::White), 3);
        // The king cannot take a protected piece.
        assert_eq!(see("8/8/8/2p5/3n4/3K4/8/7k w - - 0 1", "d4", Color::White), 0);
    }

    #[test]
    fn finds_forks() {
        assert!(motifs("r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1", "Nc7+").contains(&Motif::Fork));
        assert!(motifs("4k3/8/8/2r1n3/8/3P4/8/4K3 w - - 0 1", "d4").contains(&Motif::Fork));
        // The forking square is covered, so it is no fork.
        assert!(!motifs("r2qk3/8/8/3N4/8/8/8/4K3 w - - 0 1", "Nc7+").contains(&Motif::Fork));
    }

    #[test]
    fn finds_pins_and_skewers() {
        assert!(motifs("4k3/8/2n5/8/8/8/8/4KB2 w - - 0 1", "Bb5").contains(&Motif::Pin));
        assert!(motifs("4k2r/8/8/8/8/8/8/R3K3 w - - 0 1", "Ra8+").contains(&Motif::Skewer));
    }

    #[test]
    fn finds_discoveries() {
        let fen = "4k3/8/8/4N3/8/8/8/4RK2 w - - 0 1";
        assert!(motifs(fen, "Nc6+").contains(&Motif::DiscoveredCheck));
        let double = "4k3/8/8/8/4N3/8/8/4RK2 w - - 0 1";
        assert!(motifs(double, "Nf6+").contains(&Motif::DoubleCheck));
        let attack = "3qk3/8/8/3N4/8/8/8/3RK3 w - - 0 1";
        assert!(motifs(attack, "Nf6+").contains(&Motif::DiscoveredAttack));
    }

    #[test]
    fn names_mates() {
        assert_eq!(motifs("6k1/5ppp/8/8/8/8/8/R3K3 w - - 0 1", "Ra8#"), [Motif::BackRankMate]);
        assert_eq!(motifs("6rk/6pp/8/6N1/8/8/8/4K3 w - - 0 1", "Nf7#"), [Motif::SmotheredMate]);
        assert_eq!(motifs("7k/8/5KQ1/8/8/8/8/8 w - - 0 1", "Qg7#"), [Motif::Mate]);
    }

    #[test]
    fn finds_trapped_pieces() {
        // The classic Noah's Ark trap: the bishop on b3 has no way out after c4.
        let fen = "r1bqkbnr/5ppp/p2p4/1pp5/3QP3/1B6/PPP2PPP/RNB1K2R b KQkq - 0 1";
        assert!(motifs(fen, "c5c4").contains(&Motif::TrappedPiece));
    }

    fn judge(fen: &str, played: &str, best: &str, best_line: &str, reply: &str) -> Vec<Note> {
        let pos = parse_fen(fen).unwrap();
        explain(&Judged {
            pos: &pos,
            played: parse_move(&pos, played).unwrap(),
            best: Some(parse_move(&pos, best).unwrap()),
            best_line,
            reply_line: reply,
            mate_before: None,
            mate_after: None,
            bad: true,
        })
    }

    #[test]
    fn explains_a_hanging_piece() {
        // 1.e4 e5 2.Nf3 Nc6 3.Nxe5?? Nxe5
        let notes = judge(
            "r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3",
            "f3e5",
            "f1b5",
            "f1b5 a7a6",
            "c6e5 d2d4 e5g6",
        );
        assert_eq!(notes[0].key, "bad.hangs");
        assert_eq!(notes[0].params["piece"], "N");
        assert_eq!(notes[1].key, "bad.better_because");
    }

    #[test]
    fn explains_a_missed_fork() {
        let notes = judge(
            "r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1",
            "e1e2",
            "d5c7",
            "d5c7 e8d7 c7a8",
            "a8a2 e2d3",
        );
        assert!(notes.iter().any(|n| n.key == "bad.missed_fork"), "{notes:?}");
    }

    #[test]
    fn warns_about_threats() {
        // Scholar's mate is on the board: Qxf7#.
        let fen = "r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3";
        let notes = threats(&parse_fen(fen).unwrap());
        assert_eq!(notes[0].key, "threat.mate");
        assert_eq!(notes[0].params["move"], "Qxf7#");
    }

    #[test]
    fn describes_quiet_moves() {
        let pos = parse_fen(crate::position::START_FEN).unwrap();
        let keys = |mv: &str| -> Vec<&str> {
            describe(&pos, parse_move(&pos, mv).unwrap()).iter().map(|n| n.key).collect()
        };
        assert_eq!(keys("e4"), ["does.center"]);
        assert_eq!(keys("Nf3"), ["does.develops"]);
    }
}
