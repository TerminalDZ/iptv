//! Names for opening positions, from the Lichess `chess-openings` table (CC0).

use crate::position::{epd_of, parse_fen, parse_move, play};
use crate::{Error, Result};
use serde::Serialize;
use shakmaty::Chess;
use std::collections::HashMap;

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Opening {
    pub eco: String,
    pub name: String,
    /// Moves in SAN, without numbers.
    pub line: Vec<String>,
    pub uci: Vec<String>,
}

impl Opening {
    /// `Sicilian Defense: Najdorf Variation` → `Sicilian Defense`.
    pub fn family(&self) -> &str {
        self.name.split(':').next().unwrap_or(&self.name).trim()
    }
}

#[derive(Default)]
pub struct Table {
    openings: Vec<Opening>,
    by_epd: HashMap<String, usize>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Match {
    pub eco: String,
    pub name: String,
    pub family: String,
    /// How many plies of the game the name covers.
    pub plies: usize,
}

impl Table {
    /// Reads lines of `eco <tab> name <tab> moves in UCI`.
    pub fn parse(tsv: &str) -> Result<Self> {
        let mut table = Self::default();
        for line in tsv.lines().filter(|l| !l.is_empty()) {
            let mut columns = line.split('\t');
            let (Some(eco), Some(name), Some(moves)) =
                (columns.next(), columns.next(), columns.next())
            else {
                return Err(Error::new("openings_line", line));
            };
            let mut pos = Chess::default();
            let mut san = Vec::new();
            let mut uci = Vec::new();
            for token in moves.split_whitespace() {
                let (next, ply) = play(&pos, parse_move(&pos, token)?);
                san.push(ply.san);
                uci.push(ply.uci);
                pos = next;
            }
            // Transpositions: the first, shortest entry of an EPD wins.
            table.by_epd.entry(epd_of(&pos)).or_insert(table.openings.len());
            table.openings.push(Opening { eco: eco.into(), name: name.into(), line: san, uci });
        }
        Ok(table)
    }

    pub fn len(&self) -> usize {
        self.openings.len()
    }

    pub fn is_empty(&self) -> bool {
        self.openings.is_empty()
    }

    pub fn at(&self, fen: &str) -> Option<&Opening> {
        let pos = parse_fen(fen).ok()?;
        self.by_epd.get(&epd_of(&pos)).map(|i| &self.openings[*i])
    }

    /// The most specific name reached by a game from the usual start.
    pub fn identify(&self, moves: &[String]) -> Option<Match> {
        let mut pos = Chess::default();
        let mut found = None;
        for (i, token) in moves.iter().take(40).enumerate() {
            let Ok(m) = parse_move(&pos, token) else { break };
            pos = play(&pos, m).0;
            if let Some(index) = self.by_epd.get(&epd_of(&pos)) {
                found = Some((i + 1, *index));
            }
        }
        found.map(|(plies, index)| {
            let o = &self.openings[index];
            Match {
                eco: o.eco.clone(),
                name: o.name.clone(),
                family: o.family().to_string(),
                plies,
            }
        })
    }

    /// Case-insensitive search over names, ECO codes and move prefixes.
    pub fn search(&self, query: &str, limit: usize) -> Vec<&Opening> {
        let words: Vec<String> = query.to_lowercase().split_whitespace().map(String::from).collect();
        if words.is_empty() {
            return vec![];
        }
        let mut hits: Vec<&Opening> = self
            .openings
            .iter()
            .filter(|o| {
                let hay = format!("{} {} {}", o.eco, o.name, o.line.join(" ")).to_lowercase();
                words.iter().all(|w| hay.contains(w.as_str()))
            })
            .collect();
        hits.sort_by_key(|o| (o.uci.len(), o.name.len()));
        hits.truncate(limit);
        hits
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const TSV: &str = "B20\tSicilian Defense\te4 c5\nB90\tSicilian Defense: Najdorf Variation\te4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6\nC60\tRuy Lopez\te2e4 e7e5 g1f3 b8c6 f1b5\n";

    fn moves(s: &str) -> Vec<String> {
        s.split(' ').map(String::from).collect()
    }

    #[test]
    fn names_the_deepest_known_position() {
        let t = Table::parse(TSV).unwrap();
        let m = t.identify(&moves("e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3")).unwrap();
        assert_eq!((m.eco.as_str(), m.plies, m.family.as_str()), ("B90", 10, "Sicilian Defense"));
        assert_eq!(t.identify(&moves("e4 c5 b3")).unwrap().eco, "B20");
        assert!(t.identify(&moves("a3 a6")).is_none());
    }

    #[test]
    fn recognises_transpositions() {
        let t = Table::parse(TSV).unwrap();
        assert_eq!(t.identify(&moves("Nf3 Nc6 e4 e5 Bb5")).unwrap().name, "Ruy Lopez");
    }

    #[test]
    fn searches_names_and_moves() {
        let t = Table::parse(TSV).unwrap();
        assert_eq!(t.search("najdorf", 5)[0].eco, "B90");
        assert_eq!(t.search("sicilian", 5).len(), 2);
        assert!(t.search("  ", 5).is_empty());
    }
}
