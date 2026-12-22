//! Positions, legal moves and move application in the notations a UI needs.

use crate::{Error, Result};
use serde::Serialize;
use shakmaty::{
    CastlingMode, Chess, Color, EnPassantMode, Move, Piece, Position, PositionErrorKinds,
    Rank, Role, Square, fen::Fen, san::SanPlus, uci::UciMove,
};
use std::collections::BTreeMap;

pub const START_FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

/// Parses a FEN into a legal position.
///
/// Sloppy input is common in the wild (missing counters, stale castling rights
/// or en-passant squares), so those defects are repaired; positions that cannot
/// occur at all, such as one without a king, are refused.
#[allow(clippy::result_large_err)] // The library's own error type, repaired or translated right here.
pub fn parse_fen(fen: &str) -> Result<Chess> {
    let fen = fen.trim();
    let parsed: Fen = fen.parse().map_err(|_| Error::new("fen_syntax", fen))?;
    parsed
        .into_position::<Chess>(CastlingMode::Standard)
        .or_else(|e| e.ignore_invalid_castling_rights())
        .or_else(|e| e.ignore_invalid_ep_square())
        .or_else(|e| e.ignore_too_much_material())
        .map_err(|e| {
            let kinds = e.kinds();
            let code = if kinds.contains(PositionErrorKinds::MISSING_KING) {
                "fen_missing_king"
            } else if kinds.contains(PositionErrorKinds::TOO_MANY_KINGS) {
                "fen_too_many_kings"
            } else if kinds.contains(PositionErrorKinds::OPPOSITE_CHECK) {
                "fen_opposite_check"
            } else if kinds.contains(PositionErrorKinds::PAWNS_ON_BACKRANK) {
                "fen_pawns_on_backrank"
            } else if kinds.contains(PositionErrorKinds::IMPOSSIBLE_CHECK) {
                "fen_impossible_check"
            } else {
                "fen_illegal"
            };
            Error::new(code, fen)
        })
}

pub fn fen_of(pos: &Chess) -> String {
    Fen::from_position(pos, EnPassantMode::Legal).to_string()
}

/// The first four FEN fields: identifies a position regardless of move counters.
pub fn epd_of(pos: &Chess) -> String {
    let fen = fen_of(pos);
    fen.splitn(5, ' ').take(4).collect::<Vec<_>>().join(" ")
}

pub fn uci_of(m: Move) -> String {
    UciMove::from_standard(m).to_string()
}

/// Accepts UCI (`e2e4`, `e1h1` for castling too) and, failing that, SAN.
pub fn parse_move(pos: &Chess, text: &str) -> Result<Move> {
    let text = text.trim();
    if let Ok(uci) = text.parse::<UciMove>()
        && let Ok(m) = uci.to_move(pos)
        && pos.is_legal(m)
    {
        return Ok(m);
    }
    parse_san(pos, text)
}

pub fn parse_san(pos: &Chess, text: &str) -> Result<Move> {
    let cleaned = normalize_san(text);
    SanPlus::from_ascii(cleaned.as_bytes())
        .map_err(|_| Error::new("move_syntax", text))?
        .san
        .to_move(pos)
        .map_err(|_| Error::new("move_illegal", text))
}

/// Folds the SAN dialects found in exported games into standard SAN.
fn normalize_san(text: &str) -> String {
    let mut s: String = text
        .trim()
        .trim_end_matches(['!', '?'])
        .chars()
        .filter_map(|c| match c {
            '♔' | '♚' => Some('K'),
            '♕' | '♛' => Some('Q'),
            '♖' | '♜' => Some('R'),
            '♗' | '♝' => Some('B'),
            '♘' | '♞' => Some('N'),
            '♙' | '♟' => None,
            '–' | '−' => Some('-'),
            c => Some(c),
        })
        .collect();
    if s.starts_with("0-0") {
        s = s.replace('0', "O");
    }
    if let Some(stripped) = s.strip_suffix("e.p.") {
        s = stripped.trim().to_string();
    }
    // "e8Q" and "e8(Q)" both mean "e8=Q".
    let bytes = s.as_bytes();
    if bytes.first().is_some_and(u8::is_ascii_lowercase) && !s.contains('=') {
        let core = s.trim_end_matches(['+', '#']).to_string();
        let suffix = s[core.len()..].to_string();
        let core = core.replace(['(', ')', '/'], "");
        if let Some(last) = core.chars().last()
            && matches!(last, 'Q' | 'R' | 'B' | 'N')
            && core.len() >= 3
        {
            s = format!("{}={}{}", &core[..core.len() - 1], last, suffix);
        }
    }
    s
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Status {
    Checkmate,
    Stalemate,
    InsufficientMaterial,
}

/// A snapshot of a position, with everything the board component needs.
#[derive(Debug, Clone, Serialize)]
pub struct Info {
    pub fen: String,
    pub epd: String,
    pub turn: &'static str,
    /// Legal destinations by origin square; castling is offered on the king's
    /// target square (g1), not on the rook.
    pub dests: BTreeMap<String, Vec<String>>,
    /// Pawn moves that need a promotion choice, as `e7e8`.
    pub promotions: Vec<String>,
    pub check: bool,
    pub king: Option<String>,
    pub status: Option<Status>,
    pub halfmoves: u32,
    pub fullmoves: u32,
    /// Material balance in pawns from White's side.
    pub material: i32,
}

pub fn color_name(c: Color) -> &'static str {
    c.fold_wb("white", "black")
}

pub fn status_of(pos: &Chess) -> Option<Status> {
    if pos.is_checkmate() {
        Some(Status::Checkmate)
    } else if pos.is_stalemate() {
        Some(Status::Stalemate)
    } else if pos.is_insufficient_material() {
        Some(Status::InsufficientMaterial)
    } else {
        None
    }
}

pub fn piece_value(role: Role) -> i32 {
    match role {
        Role::Pawn => 1,
        Role::Knight | Role::Bishop => 3,
        Role::Rook => 5,
        Role::Queen => 9,
        Role::King => 100,
    }
}

pub fn material_balance(pos: &Chess) -> i32 {
    pos.board()
        .iter()
        .filter(|(_, p)| p.role != Role::King)
        .map(|(_, p)| p.color.fold_wb(1, -1) * piece_value(p.role))
        .sum()
}

pub fn info(pos: &Chess) -> Info {
    let mut dests: BTreeMap<String, Vec<String>> = BTreeMap::new();
    let mut promotions = Vec::new();
    for m in &pos.legal_moves() {
        let uci = uci_of(*m);
        let (from, to) = (uci[..2].to_string(), uci[2..4].to_string());
        if m.promotion().is_some() {
            let key = format!("{from}{to}");
            if promotions.contains(&key) {
                continue;
            }
            promotions.push(key);
        }
        dests.entry(from).or_default().push(to);
    }
    Info {
        fen: fen_of(pos),
        epd: epd_of(pos),
        turn: color_name(pos.turn()),
        dests,
        promotions,
        check: pos.is_check(),
        king: pos.board().king_of(pos.turn()).map(|s| s.to_string()),
        status: status_of(pos),
        halfmoves: pos.halfmoves(),
        fullmoves: pos.fullmoves().get(),
        material: material_balance(pos),
    }
}

/// One move, described from every angle the UI asks about.
#[derive(Debug, Clone, Serialize)]
pub struct Ply {
    pub uci: String,
    pub san: String,
    pub fen: String,
    pub from: String,
    pub to: String,
    pub piece: char,
    pub captured: Option<char>,
    pub promotion: Option<char>,
    pub castle: bool,
    pub en_passant: bool,
    pub check: bool,
    pub color: &'static str,
    pub status: Option<Status>,
}

pub fn play(pos: &Chess, m: Move) -> (Chess, Ply) {
    let mut next = pos.clone();
    let san = SanPlus::from_move_and_play_unchecked(&mut next, m).to_string();
    let uci = uci_of(m);
    let ply = Ply {
        from: uci[..2].to_string(),
        to: uci[2..4].to_string(),
        uci,
        san,
        fen: fen_of(&next),
        piece: m.role().upper_char(),
        captured: m.capture().map(Role::upper_char),
        promotion: m.promotion().map(Role::upper_char),
        castle: m.is_castle(),
        en_passant: m.is_en_passant(),
        check: next.is_check(),
        color: color_name(pos.turn()),
        status: status_of(&next),
    };
    (next, ply)
}

/// Plays a whitespace-separated list of moves (UCI or SAN).
pub fn play_line(pos: &Chess, moves: &str) -> Result<(Chess, Vec<Ply>)> {
    let mut current = pos.clone();
    let mut plies = Vec::new();
    for token in moves.split_whitespace() {
        let m = parse_move(&current, token)?;
        let (next, ply) = play(&current, m);
        current = next;
        plies.push(ply);
    }
    Ok((current, plies))
}

/// Like [`play_line`] but keeps the legal prefix of a truncated engine line.
pub fn play_line_lossy(pos: &Chess, moves: &str) -> Vec<Ply> {
    let mut current = pos.clone();
    let mut plies = Vec::new();
    for token in moves.split_whitespace() {
        let Ok(m) = parse_move(&current, token) else { break };
        let (next, ply) = play(&current, m);
        current = next;
        plies.push(ply);
    }
    plies
}

/// Whether the player to move may claim a draw by repetition: the final
/// position has occurred three times in the given history of FENs.
pub fn is_threefold(fens: &[String]) -> bool {
    let key = |f: &String| f.split(' ').take(4).collect::<Vec<_>>().join(" ");
    let Some(last) = fens.last().map(key) else { return false };
    fens.iter().filter(|f| key(f) == last).count() >= 3
}

/// Builds a FEN from an edited board, dropping castling rights that the
/// piece placement no longer supports.
pub fn sanitize_fen(board: &str, turn: &str, castling: &str) -> Result<String> {
    let candidate = format!("{board} {turn} {castling} - 0 1");
    let pos = parse_fen(&candidate)?;
    Ok(fen_of(&pos))
}

pub fn square(name: &str) -> Result<Square> {
    name.parse().map_err(|_| Error::new("square", name))
}

/// Squares attacked by the piece standing on `sq`, ignoring pins and turn.
pub fn attacks_from(pos: &Chess, sq: Square) -> Vec<String> {
    pos.board().attacks_from(sq).into_iter().map(|s| s.to_string()).collect()
}

/// Reachable squares for a lone piece on an otherwise empty or blocked board;
/// used by the very first lessons, where no kings are on the board.
pub fn free_moves(board_fen: &str, sq: Square) -> Result<Vec<String>> {
    let board = shakmaty::Board::from_ascii_board_fen(board_fen.as_bytes())
        .map_err(|_| Error::new("fen_syntax", board_fen))?;
    let Some(Piece { color, role }) = board.piece_at(sq) else { return Ok(vec![]) };
    let own = board.by_color(color);
    let mut targets = if role == Role::Pawn {
        let mut t = shakmaty::attacks::pawn_attacks(color, sq) & board.by_color(!color);
        let step = color.fold_wb(8, -8);
        if let Some(one) = sq.offset(step).filter(|s| !board.occupied().contains(*s)) {
            t.add(one);
            let home = sq.rank() == color.fold_wb(Rank::Second, Rank::Seventh);
            if let Some(two) =
                one.offset(step).filter(|s| home && !board.occupied().contains(*s))
            {
                t.add(two);
            }
        }
        t
    } else {
        board.attacks_from(sq)
    };
    targets &= !own;
    Ok(targets.into_iter().map(|s| s.to_string()).collect())
}

pub fn is_light(sq: Square) -> bool {
    (u32::from(sq.file()) + u32::from(sq.rank())) % 2 == 1
}

#[cfg(test)]
mod tests {
    use super::*;

    fn perft(pos: &Chess, depth: u32) -> u64 {
        shakmaty::perft(pos, depth)
    }

    #[test]
    fn perft_matches_published_counts() {
        assert_eq!(perft(&parse_fen(START_FEN).unwrap(), 4), 197_281);
        let kiwipete = "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1";
        assert_eq!(perft(&parse_fen(kiwipete).unwrap(), 3), 97_862);
        let endgame = "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1";
        assert_eq!(perft(&parse_fen(endgame).unwrap(), 4), 43_238);
    }

    #[test]
    fn legal_destinations_use_king_target_for_castling() {
        let pos = parse_fen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1").unwrap();
        let e1 = &info(&pos).dests["e1"];
        assert!(e1.contains(&"g1".to_string()) && e1.contains(&"c1".to_string()));
    }

    #[test]
    fn castling_is_accepted_in_every_spelling() {
        let pos = parse_fen("r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1").unwrap();
        for text in ["e1g1", "e1h1", "O-O", "0-0"] {
            assert_eq!(play(&pos, parse_move(&pos, text).unwrap()).1.san, "O-O", "{text}");
        }
    }

    #[test]
    fn promotions_are_listed_once_and_parsed_in_every_dialect() {
        let pos = parse_fen("8/4P2k/8/8/8/8/8/4K3 w - - 0 1").unwrap();
        assert_eq!(info(&pos).promotions, vec!["e7e8"]);
        assert_eq!(info(&pos).dests["e7"], vec!["e8"]);
        for text in ["e8=Q", "e8Q", "e8(Q)", "e7e8q"] {
            assert_eq!(parse_move(&pos, text).unwrap().promotion(), Some(Role::Queen), "{text}");
        }
    }

    #[test]
    fn bad_positions_are_refused_with_a_reason() {
        assert_eq!(parse_fen("8/8/8/8/8/8/8/K7 w - - 0 1").unwrap_err().code, "fen_missing_king");
        assert_eq!(parse_fen("nonsense").unwrap_err().code, "fen_syntax");
        assert_eq!(
            parse_fen("4k3/8/8/8/8/8/4R3/4K3 w - - 0 1").unwrap_err().code,
            "fen_opposite_check"
        );
    }

    #[test]
    fn stale_castling_rights_are_repaired() {
        let pos = parse_fen("4k3/8/8/8/8/8/8/4K3 w KQkq - 0 1").unwrap();
        assert_eq!(fen_of(&pos), "4k3/8/8/8/8/8/8/4K3 w - - 0 1");
    }

    #[test]
    fn threefold_counts_positions_not_counters() {
        let pos = parse_fen(START_FEN).unwrap();
        let (_, plies) =
            play_line(&pos, "g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8").unwrap();
        let mut fens = vec![START_FEN.to_string()];
        fens.extend(plies.into_iter().map(|p| p.fen));
        assert!(is_threefold(&fens));
        assert!(!is_threefold(&fens[..8]));
    }

    #[test]
    fn lone_pieces_move_without_kings() {
        let knight = free_moves("8/8/8/3N4/8/8/8/8", Square::D5).unwrap();
        assert_eq!(knight.len(), 8);
        let pawn = free_moves("8/8/8/8/8/3p4/4P3/8", Square::E2).unwrap();
        assert_eq!(pawn, vec!["d3", "e3", "e4"]);
    }
}
