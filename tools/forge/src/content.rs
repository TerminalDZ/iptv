//! Checks the teaching material in `content/` and writes the JSON the app loads.
//!
//! Every position must be legal, every move playable, every text present in the
//! three languages with the same moves in each of them. Whether a solution is
//! also the best move is checked separately, with an engine, by
//! `scripts/verify-content.mjs`.

use crate::source::{self, Block, LANGS};
use firzan_core::position::{self, START_FEN};
use serde_json::{Map, Value, json};
use shakmaty::{Chess, Position};
use std::{collections::HashSet, fs, path::Path};

const STAGES: [&str; 7] = ["foundations", "beginner", "improver", "club", "advanced", "expert", "master"];
const SKILLS: [&str; 8] = [
    "board_vision", "tactics", "checkmates", "openings", "strategy", "endgames", "time_management", "conversion",
];

/// Collects problems so that one run reports them all.
#[derive(Default)]
pub struct Report {
    file: String,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
}

impl Report {
    fn error(&mut self, line: usize, text: impl std::fmt::Display) {
        self.errors.push(format!("{}:{line}: {text}", self.file));
    }
    fn warn(&mut self, line: usize, text: impl std::fmt::Display) {
        self.warnings.push(format!("{}:{line}: {text}", self.file));
    }
}

/// Moves and squares marked `[[…]]` in a text.
fn references(text: &str) -> Vec<&str> {
    text.split("[[").skip(1).filter_map(|s| s.split_once("]]").map(|x| x.0)).collect()
}

fn is_square(s: &str) -> bool {
    matches!(s.as_bytes(), [b'a'..=b'h', b'1'..=b'8'])
}

/// Finds notation such as `Nf3` left outside `[[ ]]`, where it would not follow
/// the reader's choice of figurines or letters.
fn loose_notation(text: &str) -> Option<String> {
    let mut outside = String::new();
    let mut rest = text;
    while let Some((before, after)) = rest.split_once("[[") {
        outside.push_str(before);
        outside.push(' ');
        rest = after.split_once("]]").map_or("", |x| x.1);
    }
    outside.push_str(rest);
    outside
        .split(|c: char| !(c.is_ascii_alphanumeric() || "+#=-".contains(c)))
        .map(|w| w.trim_end_matches(['+', '#', '-']))
        .find(|w| {
            let b = w.as_bytes();
            (b.len() >= 3 && b"KQRBNCFTD".contains(&b[0]) && is_square(&w[w.len() - 2..]))
                || *w == "O-O"
                || *w == "O-O-O"
        })
        .map(str::to_string)
}

struct Checker<'a> {
    report: &'a mut Report,
}

impl Checker<'_> {
    fn check_texts(&mut self, line: usize, name: &str, texts: [&str; 3], limit: usize) {
        for (lang, text) in LANGS.iter().zip(texts) {
            if text.is_empty() {
                self.report.error(line, format!("{name}: no text in `{lang}`"));
            }
            let length = text.chars().count();
            if length > limit * if *lang == "fr" { 13 } else { 10 } / 10 {
                self.report.error(line, format!("{name}.{lang}: {length} characters, keep it under {limit}"));
            }
            if let Some(word) = loose_notation(text) {
                self.report.error(line, format!("{name}.{lang}: write `{word}` as [[{word}]] in English notation"));
            }
            if text.matches("[[").count() != text.matches("]]").count() || text.matches("**").count() % 2 != 0 {
                self.report.error(line, format!("{name}.{lang}: unbalanced [[ ]] or **"));
            }
            if text.contains(" - ") || text.contains('—') {
                self.report.error(line, format!("{name}.{lang}: no dashes as punctuation"));
            }
        }
        if !texts[2].is_empty() && !texts[2].chars().any(|c| ('\u{600}'..='\u{6ff}').contains(&c)) {
            self.report.error(line, format!("{name}.ar is not Arabic"));
        }
        let mut refs = texts.map(references);
        refs.iter_mut().for_each(|r| r.sort_unstable());
        if refs[0] != refs[1] || refs[0] != refs[2] {
            self.report.error(line, format!("{name}: the languages mention different moves: {refs:?}"));
        }
    }

    /// Reads `<prefix>en`, `<prefix>fr` and `<prefix>ar`.
    fn localized(&mut self, b: &Block, prefix: &str, limit: usize, required: bool) -> Option<Value> {
        let keys = LANGS.map(|l| format!("{prefix}{l}"));
        let texts = [b.get(&keys[0]), b.get(&keys[1]), b.get(&keys[2])];
        if texts.iter().all(Option::is_none) {
            if required {
                self.report.error(b.line, format!("[{}] needs {}, {} and {}", b.kind, keys[0], keys[1], keys[2]));
            }
            return None;
        }
        let line = b.line_of(&keys[0]);
        let texts = texts.map(Option::unwrap_or_default);
        self.check_texts(line, if prefix.is_empty() { "text" } else { prefix.trim_end_matches('.') }, texts, limit);
        Some(localize(texts))
    }

    fn triple(&mut self, line: usize, name: &str, src: &str, limit: usize) -> Option<Value> {
        let parts: Vec<&str> = src.split(" | ").map(str::trim).collect();
        let [en, fr, ar] = parts[..] else {
            self.report.error(line, format!("{name}: expected `en | fr | ar`, found {} parts", parts.len()));
            return None;
        };
        self.check_texts(line, name, [en, fr, ar], limit);
        Some(localize([en, fr, ar]))
    }

    /// The position of a block; `None` for boards without two kings.
    fn position(&mut self, b: &Block, default: Option<&str>) -> (String, Option<Chess>) {
        let Some(fen) = b.get("fen").or(default) else {
            self.report.error(b.line, format!("[{}] needs a fen", b.kind));
            return (START_FEN.into(), None);
        };
        let line = b.line_of("fen");
        let fen = if fen == "start" { START_FEN } else { fen };
        let board = fen.split(' ').next().unwrap_or_default();
        if board.contains('K') && board.contains('k') {
            match position::parse_fen(fen) {
                Ok(pos) => (position::fen_of(&pos), Some(pos)),
                Err(e) => {
                    self.report.error(line, format!("illegal position ({e}): {fen}"));
                    (fen.into(), None)
                }
            }
        } else {
            if shakmaty::Board::from_ascii_board_fen(board.as_bytes()).is_err() {
                self.report.error(line, format!("cannot read the position {fen}"));
            }
            let turn = fen.split(' ').nth(1).unwrap_or("w");
            (format!("{board} {turn} - - 0 1"), None)
        }
    }

    /// Plays SAN moves and returns the positions met on the way.
    fn line(&mut self, line: usize, start: &Chess, moves: &str) -> Vec<(Chess, position::Ply)> {
        let mut pos = start.clone();
        let mut out = vec![];
        for san in moves.split_whitespace() {
            match position::parse_san(&pos, san) {
                Ok(m) => {
                    let (next, ply) = position::play(&pos, m);
                    pos = next.clone();
                    out.push((next, ply));
                }
                Err(_) => {
                    self.report.error(line, format!("{san} is not possible in {}", position::fen_of(&pos)));
                    break;
                }
            }
        }
        out
    }

    /// Warns about moves in the text that nobody could play in what is shown.
    fn mentions(&mut self, line: usize, text: Option<&Value>, seen: &[Chess]) {
        let Some(text) = text.and_then(|t| t["en"].as_str()) else { return };
        for r in references(text) {
            let san = r.trim_start_matches(|c: char| c.is_ascii_digit()).trim_start_matches(['.', '…', ' ']);
            if is_square(san) || seen.is_empty() {
                continue;
            }
            let playable = |p: &Chess| {
                position::parse_san(p, san).is_ok()
                    || p.clone().swap_turn().is_ok_and(|q| position::parse_san(&q, san).is_ok())
            };
            if !seen.iter().any(playable) {
                self.report.warn(line, format!("[[{r}]] cannot be played in the positions shown"));
            }
        }
    }

    fn marks(&mut self, b: &Block, out: &mut Map<String, Value>) {
        if let Some(arrows) = b.get("arrows") {
            out.insert("arrows".into(), self.arrows(b.line_of("arrows"), arrows));
        }
        if let Some(squares) = b.get("squares") {
            out.insert("squares".into(), self.squares(b.line_of("squares"), squares));
        }
        if b.flag("flip") {
            out.insert("flip".into(), true.into());
        }
    }

    /// `d1d8` or, with a colour, `r:d1d8`.
    fn arrows(&mut self, line: usize, src: &str) -> Value {
        for a in src.split_whitespace() {
            let path = a.split_once(':').map_or(a, |(c, p)| if "grby".contains(c) { p } else { "" });
            if !path.is_ascii() || path.len() != 4 || !is_square(&path[..2]) || !is_square(&path[2..]) || path[..2] == path[2..] {
                self.report.error(line, format!("bad arrow `{a}`"));
            }
        }
        src.split_whitespace().collect()
    }

    fn squares(&mut self, line: usize, src: &str) -> Value {
        for s in src.split_whitespace().filter(|s| !is_square(s)) {
            self.report.error(line, format!("bad square `{s}`"));
        }
        src.split_whitespace().collect()
    }

    pub fn step(&mut self, b: &Block) -> Value {
        let mut out = Map::new();
        out.insert("type".into(), b.kind.clone().into());
        match b.kind.as_str() {
            "text" => {
                let (fen, pos) = self.position(b, None);
                let text = self.localized(b, "", 340, true);
                self.mentions(b.line, text.as_ref(), pos.as_slice());
                out.insert("fen".into(), fen.into());
                out.insert("text".into(), text.into());
            }
            "move" => self.move_step(b, &mut out),
            "quiz" => {
                if b.get("fen").is_some() {
                    out.insert("fen".into(), self.position(b, None).0.into());
                }
                out.insert("question".into(), self.localized(b, "", 240, true).into());
                let mut options: Vec<Value> = vec![];
                for (mark, text, line) in &b.list {
                    match (mark, options.last_mut()) {
                        ('?', Some(o)) => o["why"] = self.triple(*line, "why", text, 220).into(),
                        ('+' | '-', _) => options.push(json!({ "text": self.triple(*line, "option", text, 90), "correct": *mark == '+' })),
                        _ => self.report.error(*line, "options start with `+` or `-`, explanations with `?`"),
                    }
                }
                let right = options.iter().filter(|o| o["correct"] == true).count();
                if right != 1 || !(2..=5).contains(&options.len()) {
                    self.report.error(b.line, "a quiz has 2 to 5 options, exactly one of them right");
                }
                if options.iter().all(|o| o["why"].is_null()) {
                    self.report.error(b.line, "explain at least one option with a `?` line");
                }
                out.insert("options".into(), options.into());
            }
            "squares" => {
                let (fen, _) = self.position(b, None);
                let line = b.line_of("answer");
                let board = fen.split(' ').next().unwrap_or_default().to_string();
                let answer: Vec<String> = match b.get("answer") {
                    Some(a) if a.starts_with("@moves ") => position::square(a[7..].trim())
                        .and_then(|sq| position::free_moves(&board, sq))
                        .unwrap_or_default(),
                    Some(a) => {
                        self.squares(line, a);
                        a.split_whitespace().map(str::to_string).collect()
                    }
                    None => vec![],
                };
                if answer.is_empty() || answer.len() > 28 {
                    self.report.error(line, "`answer` must name 1 to 28 squares");
                }
                out.insert("fen".into(), fen.into());
                out.insert("answer".into(), answer.into());
                out.insert("question".into(), self.localized(b, "", 240, true).into());
                if let Some(why) = self.localized(b, "why.", 240, false) {
                    out.insert("why".into(), why);
                }
            }
            "collect" => self.collect_step(b, &mut out),
            "demo" => self.demo_step(b, &mut out),
            "play" => {
                let (fen, pos) = self.position(b, None);
                let goal = b.get("goal").unwrap_or_default();
                if !["win", "draw", "mate"].contains(&goal) {
                    self.report.error(b.line, "`goal` is win, draw or mate");
                }
                if pos.is_none_or(|p| p.is_game_over()) {
                    self.report.error(b.line, "the position to play is not playable");
                }
                out.insert("goal".into(), goal.into());
                out.insert("fen".into(), fen.into());
                out.insert("text".into(), self.localized(b, "", 260, true).into());
            }
            "practice" => {
                let themes: Vec<&str> = b.get("themes").unwrap_or_default().split_whitespace().collect();
                let rating: u32 = b.get("rating").and_then(|r| r.parse().ok()).unwrap_or(0);
                let count: u32 = b.get("count").and_then(|r| r.parse().ok()).unwrap_or(5);
                if !(500..=2900).contains(&rating) || !(2..=12).contains(&count) {
                    self.report.error(b.line, "practice needs a rating of 500 to 2900 and a count of 2 to 12");
                }
                for theme in themes.iter().filter(|t| !firzan_core::puzzles::is_theme(t)) {
                    self.report.error(b.line, format!("unknown puzzle theme `{theme}`"));
                }
                out.insert("themes".into(), themes.into());
                out.insert("rating".into(), rating.into());
                out.insert("count".into(), count.into());
                if let Some(text) = self.localized(b, "", 240, false) {
                    out.insert("text".into(), text);
                }
            }
            other => self.report.error(b.line, format!("unknown block [{other}]")),
        }
        self.marks(b, &mut out);
        for (key, line) in b.unknown() {
            self.report.error(line, format!("[{}] has no `{key}`", b.kind));
        }
        if !b.list.is_empty() && !["quiz", "demo"].contains(&b.kind.as_str()) {
            self.report.error(b.list[0].2, format!("[{}] takes no list", b.kind));
        }
        out.into()
    }

    fn move_step(&mut self, b: &Block, out: &mut Map<String, Value>) {
        let (fen, pos) = self.position(b, None);
        let prompt = self.localized(b, "", 260, true);
        let hint = self.localized(b, "hint.", 200, false);
        let success = self.localized(b, "success.", 260, true);
        let mut seen = vec![];
        if let Some(pos) = &pos {
            let line = b.line_of("solution");
            let plies = self.line(line, pos, b.get("solution").unwrap_or_default());
            if plies.len().is_multiple_of(2) {
                self.report.error(line, "the solution must start and end with the learner's move");
            }
            let alts: Vec<String> = b
                .get("alts")
                .unwrap_or_default()
                .split_whitespace()
                .flat_map(|san| self.line(b.line_of("alts"), pos, san).pop())
                .map(|(_, ply)| ply.uci)
                .collect();
            out.insert("solution".into(), plies.iter().map(|(_, p)| p.uci.clone()).collect());
            if !alts.is_empty() {
                out.insert("alts".into(), alts.into());
            }
            seen.push(pos.clone());
            seen.extend(plies.into_iter().map(|(p, _)| p));
        }
        for text in [&prompt, &hint, &success] {
            self.mentions(b.line, text.as_ref(), &seen);
        }
        out.insert("fen".into(), fen.into());
        out.insert("prompt".into(), prompt.into());
        out.insert("success".into(), success.into());
        if let Some(hint) = hint {
            out.insert("hint".into(), hint);
        }
        // The prompt names the move, so it need not be the best one.
        if b.flag("told") {
            out.insert("told".into(), true.into());
        }
    }

    /// One piece alone on the board picks up targets.
    fn collect_step(&mut self, b: &Block, out: &mut Map<String, Value>) {
        let (fen, _) = self.position(b, None);
        let board = fen.split(' ').next().unwrap_or_default().to_string();
        let piece = b.get("piece").unwrap_or_default();
        let targets: Vec<&str> = b.get("targets").unwrap_or_default().split_whitespace().collect();
        let line = b.line_of("targets");
        self.squares(line, b.get("targets").unwrap_or_default());
        let par = shortest(&board, piece, &targets);
        if par.is_none() {
            self.report.error(line, format!("the piece on `{piece}` cannot collect every target"));
        }
        out.insert("fen".into(), fen.into());
        out.insert("piece".into(), piece.into());
        out.insert("targets".into(), targets.into());
        out.insert("par".into(), par.into());
        out.insert("text".into(), self.localized(b, "", 260, true).into());
    }

    fn demo_step(&mut self, b: &Block, out: &mut Map<String, Value>) {
        let (fen, pos) = self.position(b, Some("start"));
        let intro = self.localized(b, "", 340, false);
        let mut moves: Vec<Value> = vec![];
        let mut texts = vec![(b.line, intro.clone())];
        let mut seen: Vec<Chess> = pos.iter().cloned().collect();
        for (mark, text, line) in &b.list {
            if *mark != '>' {
                self.report.error(*line, "moves start with `>`");
            }
            let (sans, note) = match text.split_once(" | ") {
                Some((sans, note)) => (sans, self.triple(*line, "note", note, 300)),
                None => (text.as_str(), None),
            };
            let (sans, arrows) = match sans.split_once('{') {
                Some((s, a)) => (s, Some(self.arrows(*line, a.trim().trim_end_matches('}')))),
                None => (sans, None),
            };
            let Some(current) = seen.last().cloned() else { break };
            let words: Vec<&str> = sans.split_whitespace().collect();
            let plain: Vec<_> = words.iter().map(|w| w.trim_end_matches(['!', '?'])).collect();
            for (word, (next, ply)) in words.iter().zip(self.line(*line, &current, &plain.join(" "))) {
                let mut m = json!({ "uci": ply.uci });
                let glyph = word.trim_start_matches(|c| c != '!' && c != '?');
                if !glyph.is_empty() {
                    m["mark"] = glyph.into();
                }
                moves.push(m);
                seen.push(next);
            }
            if let Some(last) = moves.last_mut() {
                if let Some(note) = &note {
                    last["note"] = note.clone();
                }
                if let Some(arrows) = arrows {
                    last["arrows"] = arrows;
                }
            }
            texts.push((*line, note));
        }
        if moves.is_empty() {
            self.report.error(b.line, "a demo needs moves");
        }
        if moves.last().is_some_and(|m| m["note"].is_null()) {
            self.report.error(b.line, "end a demo with a note that says what to remember");
        }
        for (line, text) in &texts {
            self.mentions(*line, text.as_ref(), &seen);
        }
        out.insert("fen".into(), fen.into());
        out.insert("moves".into(), moves.into());
        if let Some(intro) = intro {
            out.insert("intro".into(), intro);
        }
    }

    /// Reports keys that nothing has read.
    fn done(&mut self, b: &Block) {
        let name = if b.kind.is_empty() { "the header".to_string() } else { format!("[{}]", b.kind) };
        for (key, line) in b.unknown() {
            self.report.error(line, format!("{name} has no `{key}`"));
        }
    }

    fn number(&mut self, b: &Block, key: &str, range: std::ops::RangeInclusive<u32>) -> u32 {
        let n = b.get(key).and_then(|v| v.parse().ok()).unwrap_or(0);
        if !range.contains(&n) {
            self.report.error(b.line_of(key), format!("`{key}` must be {} to {}", range.start(), range.end()));
        }
        n
    }

    /// A family of endgames: positions to win or to hold against the engine.
    fn endgames(&mut self, id: &str, blocks: &[Block], known: &mut HashSet<String>) -> Value {
        let head = &blocks[0];
        let title = self.localized(head, "title.", 46, true);
        let intro = self.localized(head, "intro.", 260, true);
        let icon = head.get("icon").unwrap_or_default();
        if !matches!(icon, "K" | "Q" | "R" | "B" | "N" | "P") {
            self.report.error(head.line_of("icon"), "`icon` is one of K Q R B N P");
        }
        self.done(head);
        let mut drills = vec![];
        for b in &blocks[1..] {
            if b.kind != "drill" {
                self.report.error(b.line, "only [drill] blocks belong here");
                continue;
            }
            let name = b.get("id").unwrap_or_default();
            if name.is_empty() || !known.insert(name.into()) {
                self.report.error(b.line_of("id"), format!("a drill needs its own id, not `{name}`"));
            }
            let (fen, pos) = self.position(b, None);
            let goal = b.get("goal").unwrap_or_default();
            if !["win", "draw", "mate"].contains(&goal) || pos.as_ref().is_none_or(|p| p.is_game_over()) {
                self.report.error(b.line, "a drill needs a playable position and the goal win, draw or mate");
            }
            let text = self.localized(b, "", 340, true);
            self.mentions(b.line, text.as_ref(), pos.as_slice());
            let mut out = Map::new();
            self.marks(b, &mut out);
            out.insert("id".into(), name.into());
            out.insert("rating".into(), self.number(b, "rating", 400..=2700).into());
            out.insert("fen".into(), fen.into());
            out.insert("goal".into(), goal.into());
            out.insert("name".into(), self.localized(b, "name.", 60, true).into());
            out.insert("text".into(), text.into());
            self.done(b);
            drills.push(Value::from(out));
        }
        json!({ "id": id, "icon": icon, "title": title, "intro": intro, "drills": drills })
    }

    /// An opening for one side: its plans, then lines to learn by heart.
    fn opening(&mut self, id: &str, blocks: &[Block]) -> (Value, Value) {
        let head = &blocks[0];
        let side = head.get("side").unwrap_or_default();
        if !["white", "black"].contains(&side) {
            self.report.error(head.line_of("side"), "`side` is white or black");
        }
        let start = Chess::default();
        let first = self.line(head.line_of("moves"), &start, head.get("moves").unwrap_or_default());
        let fen = first.last().map_or_else(|| START_FEN.to_string(), |(p, _)| position::fen_of(p));
        let info = json!({
            "id": id, "side": side, "fen": fen,
            "moves": first.iter().map(|(_, p)| p.uci.clone()).collect::<Vec<_>>(),
            "rating": self.number(head, "rating", 400..=2700),
            "title": self.localized(head, "title.", 46, true),
            "goal": self.localized(head, "goal.", 160, true),
        });
        self.done(head);
        let (mut plans, mut lines) = (vec![], vec![]);
        for b in &blocks[1..] {
            match b.kind.as_str() {
                "plan" => {
                    let (fen, pos) = self.position(b, None);
                    let text = self.localized(b, "", 340, true);
                    self.mentions(b.line, text.as_ref(), pos.as_slice());
                    let mut out = Map::new();
                    self.marks(b, &mut out);
                    out.insert("title".into(), self.localized(b, "title.", 60, true).into());
                    out.insert("fen".into(), fen.into());
                    out.insert("text".into(), text.into());
                    plans.push(Value::from(out));
                }
                "line" => {
                    let mut out = Map::new();
                    out.insert("title".into(), self.localized(b, "title.", 60, true).into());
                    self.demo_step(b, &mut out);
                    let moves = out["moves"].as_array().map_or(0, Vec::len);
                    if !(6..=30).contains(&moves) {
                        self.report.error(b.line, format!("a line has 6 to 30 moves of both sides, not {moves}"));
                    }
                    if out["fen"] != START_FEN {
                        self.report.error(b.line, "lines begin at the start of the game");
                    }
                    lines.push(Value::from(out));
                }
                other => self.report.error(b.line, format!("unknown block [{other}]")),
            }
            self.done(b);
        }
        if plans.is_empty() || lines.len() < 2 {
            self.report.error(1, "an opening needs a [plan] and at least two [line] blocks");
        }
        let mut entry = info.clone();
        entry["lines"] = lines.len().into();
        let mut full = info;
        full["plans"] = plans.into();
        full["lines"] = lines.into();
        (entry, full)
    }

    /// A famous game with comments; the learner guesses the moves of `side`.
    fn game(&mut self, id: &str, blocks: &[Block]) -> (Value, Value) {
        let head = &blocks[0];
        let side = head.get("side").unwrap_or_default().to_string();
        if !["white", "black"].contains(&side.as_str()) {
            self.report.error(head.line_of("side"), "`side` is white or black");
        }
        let result = head.get("result").unwrap_or_default().to_string();
        if !["1-0", "0-1", "1/2-1/2"].contains(&result.as_str()) {
            self.report.error(head.line_of("result"), "`result` is 1-0, 0-1 or 1/2-1/2");
        }
        for key in ["white", "black", "place"] {
            if head.get(key).is_none() {
                self.report.error(1, format!("the header needs `{key}`"));
            }
        }
        let players = ["white", "black"].map(|k| self.triple(head.line_of(k), k, head.get(k).unwrap_or_default(), 40));
        let info = json!({
            "id": id, "side": side, "result": result, "white": players[0], "black": players[1],
            "place": self.triple(head.line_of("place"), "place", head.get("place").unwrap_or_default(), 60),
            "year": self.number(head, "year", 1400..=2026),
            "rating": self.number(head, "rating", 400..=2700),
            "title": self.localized(head, "title.", 60, true),
            "goal": self.localized(head, "goal.", 200, true),
        });
        self.done(head);
        let mut body = Map::new();
        // The final position illustrates the list.
        let mut last = Chess::default();
        match &blocks[1..] {
            [b] if b.kind == "moves" => {
                self.demo_step(b, &mut body);
                self.done(b);
                // The moves must agree with the result.
                for m in body["moves"].as_array().into_iter().flatten() {
                    if let Ok(m) = position::parse_move(&last, m["uci"].as_str().unwrap_or_default()) {
                        last = position::play(&last, m).0;
                    }
                }
                let mated = last.is_checkmate().then(|| if last.turn().is_white() { "0-1" } else { "1-0" });
                if mated.is_some_and(|r| r != result) {
                    self.report.error(b.line, format!("the game ends in checkmate, so the result is not {result}"));
                }
                let notes = body["moves"].as_array().into_iter().flatten().filter(|m| !m["note"].is_null()).count();
                if notes < 6 {
                    self.report.error(b.line, "comment on at least 6 moves");
                }
            }
            _ => self.report.error(1, "a game has exactly one block, [moves]"),
        }
        let mut entry = info.clone();
        entry["fen"] = position::fen_of(&last).into();
        entry["length"] = body.get("moves").and_then(Value::as_array).map_or(0, |m| m.len().div_ceil(2)).into();
        let mut full = info;
        for (k, v) in body {
            full[k.as_str()] = v;
        }
        (entry, full)
    }
}

fn localize([en, fr, ar]: [&str; 3]) -> Value {
    // `//` separates paragraphs.
    let clean = |s: &str| s.replace(" // ", "\n\n");
    json!({ "en": clean(en), "fr": clean(fr), "ar": clean(ar) })
}

/// Fewest moves with which the piece visits all targets, by breadth-first search.
fn shortest(board: &str, piece: &str, targets: &[&str]) -> Option<usize> {
    let start = position::square(piece).ok()?;
    let goals: Vec<_> = targets.iter().filter_map(|t| position::square(t).ok()).collect();
    if goals.is_empty() || goals.len() > 8 {
        return None;
    }
    let base = shakmaty::Board::from_ascii_board_fen(board.as_bytes()).ok()?;
    let man = base.piece_at(start)?;
    let mut queue = std::collections::VecDeque::from([(start, 0u16, 0usize)]);
    let mut seen = HashSet::from([(start, 0u16)]);
    while let Some((at, got, n)) = queue.pop_front() {
        if got.count_ones() as usize == goals.len() {
            return Some(n);
        }
        if n > 14 {
            break;
        }
        let mut b = base.clone();
        b.discard_piece_at(start);
        b.set_piece_at(at, man);
        for to in position::free_moves(&b.to_string(), at).ok()? {
            let to = position::square(&to).ok()?;
            // Other pieces are obstacles, not targets.
            if base.piece_at(to).is_some() && to != start {
                continue;
            }
            let got = goals.iter().position(|g| *g == to).map_or(got, |i| got | 1 << i);
            if seen.insert((to, got)) {
                queue.push_back((to, got, n + 1));
            }
        }
    }
    None
}

fn files(dir: &Path) -> Vec<std::path::PathBuf> {
    let mut list: Vec<_> = fs::read_dir(dir)
        .map(|d| d.flatten().map(|e| e.path()).filter(|p| p.extension().is_some_and(|x| x == "txt")).collect())
        .unwrap_or_default();
    list.sort();
    list
}

/// Reads one file; its name without the leading number is its id.
fn open(path: &Path, ids: &mut HashSet<String>, report: &mut Report) -> Option<(String, Vec<Block>)> {
    let name = path.file_stem()?.to_string_lossy().to_string();
    report.file = path.display().to_string();
    let id = name.split_once('-').map_or(name.as_str(), |x| x.1).to_string();
    if !ids.insert(id.clone()) {
        report.error(1, format!("the id `{id}` is taken"));
    }
    match source::parse(&fs::read_to_string(path).unwrap_or_default()) {
        Ok(blocks) => Some((id, blocks)),
        Err((line, message)) => {
            report.error(line, message);
            None
        }
    }
}

pub struct Output {
    pub files: Vec<(String, Value)>,
    pub report: Report,
}

/// Reads the whole `content/` folder, or only the parts named in `only`.
pub fn build(dir: &Path, only: &[&str]) -> Output {
    let mut report = Report::default();
    let mut out: Vec<(String, Value)> = vec![];
    let mut index = vec![];
    let mut ids = HashSet::new();

    for stage in STAGES.into_iter().filter(|s| only.is_empty() || only.contains(s)) {
        for path in files(&dir.join("lessons").join(stage)) {
            let Some((id, blocks)) = open(&path, &mut ids, &mut report) else { continue };
            let mut c = Checker { report: &mut report };
            let head = &blocks[0];
            let title = c.localized(head, "title.", 46, true);
            let goal = c.localized(head, "goal.", 130, true);
            let skill = head.get("skill").unwrap_or_default();
            let minutes: u32 = head.get("minutes").and_then(|m| m.parse().ok()).unwrap_or(0);
            if !SKILLS.contains(&skill) {
                c.report.error(head.line_of("skill"), format!("unknown skill `{skill}`"));
            }
            if !(2..=30).contains(&minutes) {
                c.report.error(head.line_of("minutes"), "`minutes` must be 2 to 30");
            }
            c.done(head);
            let steps: Vec<Value> = blocks[1..].iter().map(|b| c.step(b)).collect();
            let active = steps.iter().filter(|s| !["text", "demo"].contains(&s["type"].as_str().unwrap_or(""))).count();
            if steps.len() < 4 || active * 5 < steps.len() * 2 {
                c.report.error(1, "a lesson needs 4 steps or more, two in five of them exercises");
            }
            let info = json!({ "id": id, "stage": stage, "title": title, "goal": goal, "minutes": minutes, "skill": skill });
            let mut lesson = info.clone();
            lesson["steps"] = steps.clone().into();
            let mut entry = info;
            entry["steps"] = steps.len().into();
            index.push(entry);
            out.push((format!("lessons/{id}.json"), lesson));
        }
    }
    let wanted = |part: &str| only.is_empty() || only.contains(&part);
    let mut endgames = vec![];
    if wanted("endgames") {
        let mut drills = HashSet::new();
        for path in files(&dir.join("endgames")) {
            let Some((id, blocks)) = open(&path, &mut ids, &mut report) else { continue };
            endgames.push(Checker { report: &mut report }.endgames(&id, &blocks, &mut drills));
        }
    }
    let mut openings = vec![];
    if wanted("openings") {
        for path in files(&dir.join("openings")) {
            let Some((id, blocks)) = open(&path, &mut ids, &mut report) else { continue };
            let (entry, full) = Checker { report: &mut report }.opening(&id, &blocks);
            openings.push(entry);
            out.push((format!("openings/{id}.json"), full));
        }
    }
    let mut games = vec![];
    if wanted("games") {
        for path in files(&dir.join("games")) {
            let Some((id, blocks)) = open(&path, &mut ids, &mut report) else { continue };
            let (entry, full) = Checker { report: &mut report }.game(&id, &blocks);
            games.push(entry);
            out.push((format!("games/{id}.json"), full));
        }
    }
    out.push(("index.json".into(), json!({ "lessons": index, "endgames": endgames, "openings": openings, "games": games })));
    Output { files: out, report }
}
