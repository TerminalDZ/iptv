//! Opening statistics: for each position, the moves played and how they scored.

use crate::pack::{Reader, decode_move, put_varint};
use crate::position::{parse_fen, parse_move, play};
use crate::Result;
use serde::Serialize;
use shakmaty::{Chess, EnPassantMode, Position, zobrist::Zobrist64};
use std::collections::HashMap;

const MAGIC: &[u8; 4] = b"FZB1";

pub fn hash(pos: &Chess) -> u64 {
    pos.zobrist_hash::<Zobrist64>(EnPassantMode::Legal).0
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Tally {
    pub white: u32,
    pub draws: u32,
    pub black: u32,
}

impl Tally {
    pub fn total(&self) -> u32 {
        self.white + self.draws + self.black
    }
}

/// Positions must be sorted by hash; moves by popularity.
pub fn encode(positions: &[(u64, Vec<(u16, Tally)>)]) -> Vec<u8> {
    let mut out = MAGIC.to_vec();
    out.extend((positions.len() as u32).to_le_bytes());
    for (hash, moves) in positions {
        out.extend(hash.to_le_bytes());
        out.push(moves.len() as u8);
        for (mv, t) in moves {
            out.extend(mv.to_le_bytes());
            put_varint(&mut out, t.white);
            put_varint(&mut out, t.draws);
            put_varint(&mut out, t.black);
        }
    }
    out
}

pub struct Book {
    bytes: Vec<u8>,
    index: HashMap<u64, usize>,
}

#[derive(Debug, Clone, Serialize)]
pub struct BookMove {
    pub uci: String,
    pub san: String,
    pub white: u32,
    pub draws: u32,
    pub black: u32,
    pub total: u32,
    /// Share of the games in this position, 0–1.
    pub share: f64,
}

impl Book {
    pub fn open(bytes: Vec<u8>) -> Result<Self> {
        let mut r = Reader::new(&bytes);
        r.magic(MAGIC)?;
        let count = r.u32()? as usize;
        let mut index = HashMap::with_capacity(count);
        for _ in 0..count {
            let hash = r.u64()?;
            index.insert(hash, r.pos);
            for _ in 0..r.u8()? {
                r.u16()?;
                for _ in 0..3 {
                    r.varint()?;
                }
            }
        }
        Ok(Self { bytes, index })
    }

    pub fn len(&self) -> usize {
        self.index.len()
    }

    pub fn is_empty(&self) -> bool {
        self.index.is_empty()
    }

    pub fn moves(&self, pos: &Chess) -> Result<Vec<BookMove>> {
        let Some(offset) = self.index.get(&hash(pos)) else { return Ok(vec![]) };
        let mut r = Reader::new(&self.bytes);
        r.pos = *offset;
        let mut out = Vec::new();
        for _ in 0..r.u8()? {
            let uci = decode_move(r.u16()?);
            let (white, draws, black) = (r.varint()?, r.varint()?, r.varint()?);
            let Ok(m) = parse_move(pos, &uci) else { continue };
            let total = white + draws + black;
            let san = play(pos, m).1.san;
            out.push(BookMove { uci, san, white, draws, black, total, share: 0.0 });
        }
        let sum: u32 = out.iter().map(|m| m.total).sum();
        for m in &mut out {
            m.share = f64::from(m.total) / f64::from(sum.max(1));
        }
        Ok(out)
    }

    /// How many leading plies of a game stay inside the book.
    pub fn known_plies(&self, start_fen: &str, moves: &[String]) -> usize {
        let Ok(mut pos) = parse_fen(start_fen) else { return 0 };
        for (i, token) in moves.iter().enumerate() {
            let Ok(m) = parse_move(&pos, token) else { return i };
            let uci = crate::position::uci_of(m);
            let known = self.moves(&pos).is_ok_and(|b| b.iter().any(|b| b.uci == uci));
            if !known {
                return i;
            }
            pos = play(&pos, m).0;
        }
        moves.len()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::pack::encode_legal;

    #[test]
    fn book_round_trip() {
        let start = Chess::default();
        let e4 = parse_move(&start, "e4").unwrap();
        let d4 = parse_move(&start, "d4").unwrap();
        let after = play(&start, e4).0;
        let e5 = parse_move(&after, "e5").unwrap();
        let t = |w, d, b| Tally { white: w, draws: d, black: b };
        let bytes = encode(&[
            (hash(&start), vec![(encode_legal(e4), t(300, 200, 100)), (encode_legal(d4), t(100, 200, 100))]),
            (hash(&after), vec![(encode_legal(e5), t(1, 0, 0))]),
        ]);
        let book = Book::open(bytes).unwrap();
        let moves = book.moves(&start).unwrap();
        assert_eq!((moves[0].san.as_str(), moves[0].total, moves[0].share), ("e4", 600, 0.6));
        let line: Vec<String> = ["e4", "e5", "Nf3"].map(String::from).to_vec();
        assert_eq!(book.known_plies(crate::position::START_FEN, &line), 2);
    }
}
