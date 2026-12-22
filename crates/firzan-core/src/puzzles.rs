//! The offline puzzle collection: a compact binary format and a picker that
//! serves the right difficulty and theme.

use crate::pack::{Reader, decode_move, encode_move, put_position, read_position};
use crate::position::fen_of;
use crate::{Error, Result};
use serde::Serialize;
use shakmaty::{Chess, uci::UciMove};
use std::collections::{HashMap, HashSet};

const MAGIC: &[u8; 4] = b"FZP1";

/// Lichess puzzle themes kept in the pack; the index is the bit number.
pub const THEMES: [&str; 64] = [
    "mateIn1", "mateIn2", "mateIn3", "mateIn4", "mateIn5", "mate", "fork", "pin", "skewer",
    "discoveredAttack", "discoveredCheck", "doubleCheck", "hangingPiece", "trappedPiece",
    "deflection", "attraction", "interference", "intermezzo", "clearance", "capturingDefender",
    "xRayAttack", "zugzwang", "quietMove", "defensiveMove", "sacrifice", "advancedPawn",
    "promotion", "underPromotion", "enPassant", "castling", "exposedKing", "kingsideAttack",
    "queensideAttack", "attackingF2F7", "backRankMate", "smotheredMate", "anastasiaMate",
    "arabianMate", "bodenMate", "doubleBishopMate", "dovetailMate", "hookMate", "operaMate",
    "pillsburysMate", "morphysMate", "epauletteMate", "balestraMate", "blindSwineMate",
    "cornerMate", "killBoxMate", "swallowstailMate", "triangleMate", "vukovicMate", "opening",
    "middlegame", "endgame", "rookEndgame", "bishopEndgame", "knightEndgame", "pawnEndgame",
    "queenEndgame", "queenRookEndgame", "crushing", "advantage",
];

pub fn theme_bit(name: &str) -> Option<u64> {
    THEMES.iter().position(|t| *t == name).map(|i| 1 << i)
}

/// Whether puzzles are labelled with this theme.
pub fn is_theme(name: &str) -> bool {
    THEMES.contains(&name)
}

fn theme_names(mask: u64) -> Vec<&'static str> {
    (0..64).filter(|i| mask >> i & 1 == 1).map(|i| THEMES[i]).collect()
}

/// A puzzle as written by the data builder.
pub struct Source {
    pub id: String,
    pub rating: u16,
    pub themes: u64,
    pub position: Chess,
    pub moves: Vec<UciMove>,
}

pub fn encode(puzzles: &[Source]) -> Vec<u8> {
    let mut out = MAGIC.to_vec();
    out.extend((puzzles.len() as u32).to_le_bytes());
    for p in puzzles {
        let mut id = [b' '; 5];
        for (slot, byte) in id.iter_mut().zip(p.id.bytes()) {
            *slot = byte;
        }
        out.extend(id);
        out.extend(p.rating.to_le_bytes());
        out.extend(p.themes.to_le_bytes());
        put_position(&mut out, &p.position);
        out.push(p.moves.len() as u8);
        for m in &p.moves {
            out.extend(encode_move(m).to_le_bytes());
        }
    }
    out
}

#[derive(Debug, Clone, Serialize)]
pub struct Puzzle {
    pub id: String,
    pub rating: u16,
    pub themes: Vec<&'static str>,
    /// Position before the opponent's introductory move.
    pub fen: String,
    /// The opponent's move, then the solution with replies, in UCI.
    pub moves: Vec<String>,
}

struct Entry {
    shard: usize,
    offset: usize,
    rating: u16,
    themes: u64,
}

/// All loaded shards. Puzzles stay encoded until asked for.
#[derive(Default)]
pub struct Library {
    shards: Vec<Vec<u8>>,
    entries: Vec<Entry>,
    by_id: HashMap<[u8; 5], usize>,
    seen: HashSet<usize>,
}

fn key(id: &str) -> [u8; 5] {
    let mut out = [b' '; 5];
    for (slot, byte) in out.iter_mut().zip(id.bytes()) {
        *slot = byte;
    }
    out
}

impl Library {
    pub fn add_shard(&mut self, bytes: Vec<u8>) -> Result<usize> {
        let shard = self.shards.len();
        let mut r = Reader::new(&bytes);
        r.magic(MAGIC)?;
        let count = r.u32()? as usize;
        let mut entries = Vec::with_capacity(count);
        for _ in 0..count {
            let offset = r.pos;
            let id: [u8; 5] = r.take(5)?.try_into().expect("five bytes");
            let rating = r.u16()?;
            let themes = r.u64()?;
            let pieces = r.u64()?.count_ones() as usize;
            r.take(pieces.div_ceil(2))?;
            if r.u8()? >> 5 & 1 == 1 {
                r.u8()?;
            }
            let moves = r.u8()? as usize;
            r.take(moves * 2)?;
            entries.push((id, Entry { shard, offset, rating, themes }));
        }
        for (id, entry) in entries {
            if !self.by_id.contains_key(&id) {
                self.by_id.insert(id, self.entries.len());
                self.entries.push(entry);
            }
        }
        self.shards.push(bytes);
        Ok(count)
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    /// Excludes puzzles the user already met from later picks.
    pub fn mark_seen<'a>(&mut self, ids: impl IntoIterator<Item = &'a str>) {
        for id in ids {
            if let Some(i) = self.by_id.get(&key(id)) {
                self.seen.insert(*i);
            }
        }
    }

    fn read(&self, index: usize) -> Result<Puzzle> {
        let entry = &self.entries[index];
        let mut r = Reader::new(&self.shards[entry.shard]);
        r.pos = entry.offset;
        let id = String::from_utf8_lossy(r.take(5)?).trim().to_string();
        r.take(10)?;
        let position = read_position(&mut r)?;
        let count = r.u8()?;
        let moves = (0..count).map(|_| r.u16().map(decode_move)).collect::<Result<_>>()?;
        Ok(Puzzle {
            id,
            rating: entry.rating,
            themes: theme_names(entry.themes),
            fen: fen_of(&position),
            moves,
        })
    }

    pub fn get(&self, id: &str) -> Result<Puzzle> {
        let index = self.by_id.get(&key(id)).ok_or_else(|| Error::new("puzzle_unknown", id))?;
        self.read(*index)
    }

    pub fn count(&self, themes: u64, min: u16, max: u16) -> usize {
        self.entries
            .iter()
            .filter(|e| (themes == 0 || e.themes & themes != 0) && (min..=max).contains(&e.rating))
            .count()
    }

    /// Picks up to `n` unseen puzzles close to `rating` that carry any of the
    /// themes in the mask (zero for all). The search widens until it has a
    /// healthy choice, then draws at random with the caller's `seed`.
    pub fn pick(&self, rating: u16, themes: u64, n: usize, seed: u64) -> Result<Vec<Puzzle>> {
        let mut rng = seed | 1;
        let mut next = || {
            // xorshift64*
            rng ^= rng >> 12;
            rng ^= rng << 25;
            rng ^= rng >> 27;
            rng.wrapping_mul(0x2545_f491_4f6c_dd1d)
        };
        let matching = |spread: u16, allow_seen: bool| -> Vec<usize> {
            self.entries
                .iter()
                .enumerate()
                .filter(|(i, e)| {
                    (themes == 0 || e.themes & themes != 0)
                        && e.rating.abs_diff(rating) <= spread
                        && (allow_seen || !self.seen.contains(i))
                })
                .map(|(i, _)| i)
                .collect()
        };
        let mut pool = Vec::new();
        for spread in [50, 100, 200, 400, 800, 3500] {
            pool = matching(spread, false);
            if pool.len() >= n * 4 {
                break;
            }
        }
        if pool.len() < n {
            pool = matching(3500, true);
        }
        let mut chosen = Vec::with_capacity(n);
        while chosen.len() < n && !pool.is_empty() {
            let i = (next() % pool.len() as u64) as usize;
            chosen.push(self.read(pool.swap_remove(i))?);
        }
        Ok(chosen)
    }

    /// A ladder of `n` puzzles rising from `from` to `to`, as in puzzle rush.
    pub fn ladder(&self, from: u16, to: u16, n: usize, seed: u64) -> Result<Vec<Puzzle>> {
        let mut out: Vec<Puzzle> = Vec::with_capacity(n);
        for i in 0..n {
            let t = i as f64 / n.saturating_sub(1).max(1) as f64;
            let target = f64::from(from) + (f64::from(to) - f64::from(from)) * t;
            let picks = self.pick(target as u16, 0, 6, seed.wrapping_add(i as u64 * 7919))?;
            if let Some(p) = picks.into_iter().find(|p| out.iter().all(|o| o.id != p.id)) {
                out.push(p);
            }
        }
        Ok(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::position::parse_fen;

    fn sample(n: u16) -> Vec<Source> {
        (0..n)
            .map(|i| Source {
                id: format!("p{i:04}"),
                rating: 600 + i * 10,
                themes: if i % 2 == 0 { theme_bit("fork").unwrap() } else { theme_bit("pin").unwrap() },
                position: parse_fen("r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1").unwrap(),
                moves: vec!["e8g8".parse().unwrap(), "e1g1".parse().unwrap()],
            })
            .collect()
    }

    fn library() -> Library {
        let mut lib = Library::default();
        assert_eq!(lib.add_shard(encode(&sample(100))).unwrap(), 100);
        lib
    }

    #[test]
    fn puzzles_round_trip() {
        let p = library().get("p0007").unwrap();
        assert_eq!((p.rating, p.themes.as_slice()), (670, ["pin"].as_slice()));
        assert_eq!(p.moves, ["e8g8", "e1g1"]);
        assert_eq!(p.fen, "r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 1");
    }

    #[test]
    fn picks_near_the_rating_with_the_right_theme() {
        let lib = library();
        let picks = lib.pick(1000, theme_bit("fork").unwrap(), 5, 42).unwrap();
        assert_eq!(picks.len(), 5);
        assert!(picks.iter().all(|p| p.themes == ["fork"] && p.rating.abs_diff(1000) <= 200));
        let mut ids: Vec<_> = picks.iter().map(|p| &p.id).collect();
        ids.dedup();
        assert_eq!(ids.len(), 5);
    }

    #[test]
    fn avoids_seen_puzzles_until_none_are_left() {
        let mut lib = library();
        let all: Vec<String> = (0..100).map(|i| format!("p{i:04}")).collect();
        lib.mark_seen(all[1..].iter().map(String::as_str));
        assert_eq!(lib.pick(1500, 0, 1, 7).unwrap()[0].id, "p0000");
        lib.mark_seen(["p0000"]);
        assert_eq!(lib.pick(1500, 0, 3, 7).unwrap().len(), 3);
    }

    #[test]
    fn ladders_climb_without_repeats() {
        let ladder = library().ladder(600, 1500, 20, 3).unwrap();
        assert_eq!(ladder.len(), 20);
        assert!(ladder[0].rating < ladder[19].rating);
        let ids: HashSet<_> = ladder.iter().map(|p| p.id.clone()).collect();
        assert_eq!(ids.len(), 20);
    }

    #[test]
    fn corrupt_shards_are_reported() {
        let mut lib = Library::default();
        assert_eq!(lib.add_shard(b"nope".to_vec()).unwrap_err().code, "pack_magic");
        let mut bytes = encode(&sample(3));
        bytes.truncate(40);
        assert_eq!(lib.add_shard(bytes).unwrap_err().code, "pack_truncated");
        assert!(lib.is_empty());
    }
}
