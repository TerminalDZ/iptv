//! JavaScript bindings. Values cross the boundary as JSON strings, which keeps
//! the glue small; `apps/web/src/core` gives them TypeScript types.
//!
//! Errors are thrown as strings of the form `code: detail`.

use firzan_core::{
    Result, book, fsrs, glicko, insights, openings, pgn, plan,
    position::{self, parse_fen, parse_move},
    puzzles, review,
    shakmaty::Chess,
    tactics,
};
use serde::{Deserialize, Serialize, de::DeserializeOwned};
use wasm_bindgen::prelude::*;

type Js = std::result::Result<String, String>;

fn out<T: Serialize>(value: Result<T>) -> Js {
    let value = value.map_err(|e| e.to_string())?;
    serde_json::to_string(&value).map_err(|e| format!("json: {e}"))
}

fn input<T: DeserializeOwned>(json: &str) -> std::result::Result<T, String> {
    serde_json::from_str(json).map_err(|e| format!("json: {e}"))
}

#[wasm_bindgen]
pub fn position_info(fen: &str) -> Js {
    out(parse_fen(fen).map(|p| position::info(&p)))
}

/// Plays one move; returns `{ply, info}` for the resulting position.
#[wasm_bindgen]
pub fn play(fen: &str, mv: &str) -> Js {
    #[derive(Serialize)]
    struct Played {
        ply: position::Ply,
        info: position::Info,
    }
    out((|| {
        let pos = parse_fen(fen)?;
        let (next, ply) = position::play(&pos, parse_move(&pos, mv)?);
        Ok(Played { ply, info: position::info(&next) })
    })())
}

/// Plays as many of the given moves as are legal.
#[wasm_bindgen]
pub fn line(fen: &str, moves: &str) -> Js {
    out(parse_fen(fen).map(|p| position::play_line_lossy(&p, moves)))
}

#[wasm_bindgen]
pub fn is_threefold(fens: &str) -> std::result::Result<bool, String> {
    Ok(position::is_threefold(&input::<Vec<String>>(fens)?))
}

#[wasm_bindgen]
pub fn sanitize_fen(board: &str, turn: &str, castling: &str) -> std::result::Result<String, String> {
    position::sanitize_fen(board, turn, castling).map_err(|e| e.to_string())
}

/// Moves of one piece on a board that may lack kings.
#[wasm_bindgen]
pub fn free_moves(board: &str, square: &str) -> Js {
    out(position::square(square).and_then(|s| position::free_moves(board, s)))
}

#[wasm_bindgen]
pub fn parse_pgn(text: &str) -> Js {
    out(Ok(pgn::parse(text)))
}

#[wasm_bindgen]
pub fn write_pgn(game: &str) -> Js {
    Ok(pgn::write(&input(game)?))
}

#[wasm_bindgen]
pub fn review_game(data: &str) -> Js {
    out(review::review(&input(data)?))
}

#[wasm_bindgen]
pub fn win_percent(cp: i32) -> f64 {
    review::win_percent(cp)
}

#[wasm_bindgen]
pub fn performance(accuracy: f64) -> u32 {
    review::performance(accuracy)
}

/// Comments on a single move, for the live coach.
#[wasm_bindgen]
pub fn explain(data: &str) -> Js {
    #[derive(Deserialize)]
    struct Request {
        fen: String,
        played: String,
        #[serde(default)]
        best_line: String,
        #[serde(default)]
        reply_line: String,
        mate_before: Option<i32>,
        mate_after: Option<i32>,
        bad: bool,
    }
    let r: Request = input(data)?;
    out((|| {
        let pos = parse_fen(&r.fen)?;
        let best = tactics::first_uci(&pos, &r.best_line).and_then(|u| parse_move(&pos, &u).ok());
        Ok(tactics::explain(&tactics::Judged {
            played: parse_move(&pos, &r.played)?,
            pos: &pos,
            best,
            best_line: &r.best_line,
            reply_line: &r.reply_line,
            mate_before: r.mate_before,
            mate_after: r.mate_after,
            bad: r.bad,
        }))
    })())
}

#[wasm_bindgen]
pub fn describe(fen: &str, mv: &str) -> Js {
    out((|| {
        let pos = parse_fen(fen)?;
        Ok(tactics::describe(&pos, parse_move(&pos, mv)?))
    })())
}

#[wasm_bindgen]
pub fn threats(fen: &str) -> Js {
    out(parse_fen(fen).map(|p| tactics::threats(&p)))
}

#[wasm_bindgen]
pub fn rate(player: &str, opponent: f64, opponent_rd: f64, score: f64) -> Js {
    let player: glicko::Rating = input(player)?;
    let opponent = glicko::Rating { rating: opponent, rd: opponent_rd, vol: 0.06 };
    out(Ok(glicko::update(player, &[(opponent, score)])))
}

#[wasm_bindgen]
pub fn schedule(card: &str, grade: &str, now: f64) -> Js {
    let grade: fsrs::Grade = input(&format!("\"{grade}\""))?;
    out(Ok(fsrs::review(input(card)?, grade, now)))
}

#[wasm_bindgen]
pub fn retrievability(card: &str, now: f64) -> std::result::Result<f64, String> {
    Ok(fsrs::retrievability(&input(card)?, now))
}

#[wasm_bindgen]
pub fn insights_report(games: &str) -> Js {
    out(Ok(insights::report(&input::<Vec<insights::GameFacts>>(games)?)))
}

#[wasm_bindgen]
pub fn daily_plan(state: &str) -> Js {
    out(Ok(plan::daily(&input(state)?)))
}

#[wasm_bindgen]
pub fn stage(rating: f64) -> usize {
    plan::stage(rating)
}

#[wasm_bindgen]
pub fn skill_themes() -> Js {
    let map: std::collections::BTreeMap<_, _> =
        insights::Skill::ALL.into_iter().map(|s| (s, s.themes())).collect();
    out(Ok(map))
}

#[wasm_bindgen]
pub struct Openings(openings::Table);

#[wasm_bindgen]
impl Openings {
    #[wasm_bindgen(constructor)]
    pub fn new(tsv: &str) -> std::result::Result<Openings, String> {
        openings::Table::parse(tsv).map(Self).map_err(|e| e.to_string())
    }

    pub fn identify(&self, moves: &str) -> Js {
        out(Ok(self.0.identify(&input::<Vec<String>>(moves)?)))
    }

    pub fn at(&self, fen: &str) -> Js {
        out(Ok(self.0.at(fen)))
    }

    pub fn search(&self, query: &str, limit: usize) -> Js {
        out(Ok(self.0.search(query, limit)))
    }
}

#[wasm_bindgen]
pub struct Book(book::Book);

#[wasm_bindgen]
impl Book {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: Vec<u8>) -> std::result::Result<Book, String> {
        book::Book::open(bytes).map(Self).map_err(|e| e.to_string())
    }

    pub fn moves(&self, fen: &str) -> Js {
        out(parse_fen(fen).and_then(|p| self.0.moves(&p)))
    }

    pub fn known_plies(&self, fen: &str, moves: &str) -> std::result::Result<usize, String> {
        Ok(self.0.known_plies(fen, &input::<Vec<String>>(moves)?))
    }
}

fn mask(themes: &str) -> std::result::Result<u64, String> {
    let names: Vec<String> = input(themes)?;
    Ok(names.iter().filter_map(|t| puzzles::theme_bit(t)).fold(0, |a, b| a | b))
}

#[wasm_bindgen]
#[derive(Default)]
pub struct Puzzles(puzzles::Library);

#[wasm_bindgen]
impl Puzzles {
    #[wasm_bindgen(constructor)]
    pub fn new() -> Puzzles {
        Self::default()
    }

    pub fn add(&mut self, bytes: Vec<u8>) -> std::result::Result<usize, String> {
        self.0.add_shard(bytes).map_err(|e| e.to_string())
    }

    pub fn size(&self) -> usize {
        self.0.len()
    }

    pub fn mark_seen(&mut self, ids: &str) -> std::result::Result<(), String> {
        self.0.mark_seen(input::<Vec<String>>(ids)?.iter().map(String::as_str));
        Ok(())
    }

    pub fn get(&self, id: &str) -> Js {
        out(self.0.get(id))
    }

    pub fn count(&self, themes: &str, min: u16, max: u16) -> std::result::Result<usize, String> {
        Ok(self.0.count(mask(themes)?, min, max))
    }

    pub fn pick(&self, rating: u16, themes: &str, n: usize, seed: f64) -> Js {
        out(self.0.pick(rating, mask(themes)?, n, seed as u64))
    }

    pub fn ladder(&self, from: u16, to: u16, n: usize, seed: f64) -> Js {
        out(self.0.ladder(from, to, n, seed as u64))
    }
}

#[wasm_bindgen]
pub struct Maia(firzan_maia::Net);

fn history(fens: &str) -> std::result::Result<Vec<Chess>, String> {
    input::<Vec<String>>(fens)?
        .iter()
        .map(|f| parse_fen(f).map_err(|e| e.to_string()))
        .collect()
}

#[wasm_bindgen]
impl Maia {
    #[wasm_bindgen(constructor)]
    pub fn new(bytes: &[u8]) -> std::result::Result<Maia, String> {
        firzan_maia::format::decode(bytes).map(Self).ok_or_else(|| "maia_format: bad file".into())
    }

    pub fn rating(&self) -> u16 {
        self.0.rating
    }

    /// Move probabilities for the last position of the given history.
    pub fn predict(&self, fens: &str) -> Js {
        #[derive(Serialize)]
        struct Choice {
            uci: String,
            san: String,
            p: f32,
        }
        let history = history(fens)?;
        let Some(pos) = history.last() else { return Err("maia_history: empty".into()) };
        let choices: Vec<Choice> = self
            .0
            .predict(&history)
            .into_iter()
            .map(|c| {
                let ply = position::play(pos, c.mv).1;
                Choice { uci: ply.uci, san: ply.san, p: c.probability }
            })
            .collect();
        out(Ok(choices))
    }

    /// Log-probability this network gives to a move that was played.
    pub fn likelihood(&self, fens: &str, mv: &str) -> std::result::Result<f64, String> {
        let history = history(fens)?;
        let Some(pos) = history.last() else { return Err("maia_history: empty".into()) };
        let m = parse_move(pos, mv).map_err(|e| e.to_string())?;
        Ok(firzan_maia::log_likelihood(&self.0, &history, m))
    }
}
