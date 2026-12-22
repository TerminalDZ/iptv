//! Byte-level helpers shared by the data packs shipped with the app.

use crate::{Error, Result};
use shakmaty::{
    Board, CastlingMode, Chess, Color, Move, Piece, Position, Role, Square,
    fen::Fen,
    uci::UciMove,
};

pub struct Reader<'a> {
    bytes: &'a [u8],
    pub pos: usize,
}

impl<'a> Reader<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        Self { bytes, pos: 0 }
    }

    pub fn take(&mut self, n: usize) -> Result<&'a [u8]> {
        let end = self.pos.checked_add(n).filter(|e| *e <= self.bytes.len());
        let end = end.ok_or_else(|| Error::new("pack_truncated", self.pos.to_string()))?;
        let slice = &self.bytes[self.pos..end];
        self.pos = end;
        Ok(slice)
    }

    pub fn u8(&mut self) -> Result<u8> {
        Ok(self.take(1)?[0])
    }

    pub fn u16(&mut self) -> Result<u16> {
        Ok(u16::from_le_bytes(self.take(2)?.try_into().expect("two bytes")))
    }

    pub fn u32(&mut self) -> Result<u32> {
        Ok(u32::from_le_bytes(self.take(4)?.try_into().expect("four bytes")))
    }

    pub fn u64(&mut self) -> Result<u64> {
        Ok(u64::from_le_bytes(self.take(8)?.try_into().expect("eight bytes")))
    }

    pub fn varint(&mut self) -> Result<u32> {
        let mut value = 0u32;
        for shift in (0..35).step_by(7) {
            let byte = self.u8()?;
            value |= u32::from(byte & 0x7f) << shift;
            if byte & 0x80 == 0 {
                return Ok(value);
            }
        }
        Err(Error::new("pack_varint", self.pos.to_string()))
    }

    pub fn magic(&mut self, expected: &[u8; 4]) -> Result<()> {
        if self.take(4)? == expected {
            Ok(())
        } else {
            Err(Error::new("pack_magic", String::from_utf8_lossy(expected)))
        }
    }
}

pub fn put_varint(out: &mut Vec<u8>, mut value: u32) {
    while value >= 0x80 {
        out.push(value as u8 | 0x80);
        value >>= 7;
    }
    out.push(value as u8);
}

/// A move in 16 bits: origin, destination, promotion.
pub fn encode_move(uci: &UciMove) -> u16 {
    match *uci {
        UciMove::Normal { from, to, promotion } => {
            let p = match promotion {
                Some(Role::Knight) => 1,
                Some(Role::Bishop) => 2,
                Some(Role::Rook) => 3,
                Some(Role::Queen) => 4,
                _ => 0,
            };
            u16::from(u8::from(from)) | u16::from(u8::from(to)) << 6 | p << 12
        }
        _ => 0,
    }
}

pub fn decode_move(bits: u16) -> String {
    let from = Square::new(u32::from(bits & 63));
    let to = Square::new(u32::from(bits >> 6 & 63));
    let promotion = ["", "n", "b", "r", "q"].get(usize::from(bits >> 12)).unwrap_or(&"");
    format!("{from}{to}{promotion}")
}

pub fn encode_legal(m: Move) -> u16 {
    encode_move(&UciMove::from_standard(m))
}

/// Occupancy bitboard, one nibble per piece, then a byte of state.
pub fn put_position(out: &mut Vec<u8>, pos: &Chess) {
    let board = pos.board();
    out.extend(board.occupied().0.to_le_bytes());
    let mut nibbles: Vec<u8> = board
        .iter()
        .map(|(_, p)| p.color.fold_wb(0, 8) | (u32::from(p.role) as u8 - 1))
        .collect();
    if nibbles.len() % 2 == 1 {
        nibbles.push(0);
    }
    out.extend(nibbles.chunks(2).map(|c| c[0] | c[1] << 4));
    let castles = pos.castles();
    let rights = [
        (Color::White, shakmaty::CastlingSide::KingSide),
        (Color::White, shakmaty::CastlingSide::QueenSide),
        (Color::Black, shakmaty::CastlingSide::KingSide),
        (Color::Black, shakmaty::CastlingSide::QueenSide),
    ];
    let mut state = u8::from(pos.turn().is_black());
    for (i, (color, side)) in rights.into_iter().enumerate() {
        state |= u8::from(castles.has(color, side)) << (i + 1);
    }
    let ep = pos.ep_square(shakmaty::EnPassantMode::Legal);
    state |= u8::from(ep.is_some()) << 5;
    out.push(state);
    if let Some(ep) = ep {
        out.push(u8::from(ep));
    }
}

pub fn read_position(r: &mut Reader) -> Result<Chess> {
    let occupied = shakmaty::Bitboard(r.u64()?);
    let mut board = Board::empty();
    let nibbles = r.take(occupied.count().div_ceil(2))?;
    for (i, sq) in occupied.into_iter().enumerate() {
        let n = nibbles[i / 2] >> (4 * (i % 2)) & 15;
        let role = Role::try_from(u32::from(n & 7) + 1)
            .map_err(|_| Error::new("pack_piece", n.to_string()))?;
        let color = if n & 8 == 0 { Color::White } else { Color::Black };
        board.set_piece_at(sq, Piece { color, role });
    }
    let state = r.u8()?;
    let mut rights = String::new();
    for (i, c) in ['K', 'Q', 'k', 'q'].into_iter().enumerate() {
        if state >> (i + 1) & 1 == 1 {
            rights.push(c);
        }
    }
    let ep = if state >> 5 & 1 == 1 {
        Square::try_from(u32::from(r.u8()?))
            .map_err(|_| Error::new("pack_square", "ep"))?
            .to_string()
    } else {
        "-".into()
    };
    let fen = format!(
        "{} {} {} {} 0 1",
        board.board_fen(),
        if state & 1 == 1 { 'b' } else { 'w' },
        if rights.is_empty() { "-" } else { &rights },
        ep
    );
    let fen: Fen = fen.parse().map_err(|_| Error::new("pack_position", fen.clone()))?;
    fen.into_position(CastlingMode::Standard).map_err(|e| Error::new("pack_position", e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::position::{fen_of, parse_fen};

    #[test]
    fn positions_round_trip() {
        for fen in [
            crate::position::START_FEN,
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w Kq - 0 1",
            "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 1",
            "8/8/8/4k3/8/8/4K3/7r b - - 0 1",
        ] {
            let pos = parse_fen(fen).unwrap();
            let mut bytes = vec![];
            put_position(&mut bytes, &pos);
            let mut r = Reader::new(&bytes);
            assert_eq!(fen_of(&read_position(&mut r).unwrap()), fen_of(&pos));
            assert_eq!(r.pos, bytes.len());
        }
    }

    #[test]
    fn moves_and_varints_round_trip() {
        for uci in ["e2e4", "a7a8q", "h2h1n", "e1g1"] {
            assert_eq!(decode_move(encode_move(&uci.parse().unwrap())), uci);
        }
        for n in [0, 1, 127, 128, 300, 1 << 21, u32::MAX] {
            let mut out = vec![];
            put_varint(&mut out, n);
            assert_eq!(Reader::new(&out).varint().unwrap(), n);
        }
        assert_eq!(Reader::new(&[]).u8().unwrap_err().code, "pack_truncated");
    }
}
