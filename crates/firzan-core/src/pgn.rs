//! A tolerant PGN reader and a strict PGN writer.
//!
//! Games arrive from Chess.com, Lichess, ChessBase, SCID, phone apps and
//! copy-paste, so the reader accepts every common deviation and stops a game at
//! the first illegal move instead of rejecting the file.

use crate::position::{self, Ply};
use serde::{Deserialize, Serialize};
use shakmaty::Chess;
use std::collections::BTreeMap;

#[derive(Debug, Clone, Serialize)]
pub struct Node {
    #[serde(flatten)]
    pub ply: Ply,
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub nags: Vec<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub comment: Option<String>,
    /// Remaining clock time in seconds after the move.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub clock: Option<f32>,
    /// Evaluation in centipawns from White's side, if the PGN carried one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub eval_cp: Option<i32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub eval_mate: Option<i32>,
    /// `Gd4`, `Ye5`, … highlighted squares and arrows (`Ge2e4`).
    #[serde(skip_serializing_if = "Vec::is_empty")]
    pub shapes: Vec<String>,
    /// Continuations: the first is the main line.
    pub children: Vec<Node>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Game {
    pub headers: BTreeMap<String, String>,
    pub start_fen: String,
    pub comment: Option<String>,
    pub moves: Vec<Node>,
    pub result: String,
    /// The first unreadable token of the main line, when the game was cut short.
    pub error: Option<String>,
}

impl Game {
    /// The main line as a flat list.
    pub fn mainline(&self) -> Vec<&Node> {
        let mut line = Vec::new();
        let mut level = &self.moves;
        while let Some(node) = level.first() {
            line.push(node);
            level = &node.children;
        }
        line
    }
}

#[derive(Debug, PartialEq)]
enum Token<'a> {
    Tag(String, String),
    Comment(&'a str),
    Nag(u8),
    Open,
    Close,
    Result(&'a str),
    Move(&'a str),
}

struct Lexer<'a> {
    src: &'a str,
    pos: usize,
}

impl<'a> Lexer<'a> {
    fn rest(&self) -> &'a str {
        &self.src[self.pos..]
    }

    fn next(&mut self) -> Option<Token<'a>> {
        loop {
            let rest = self.rest();
            let trimmed = rest.trim_start_matches(|c: char| c.is_whitespace() || c == '\u{feff}');
            self.pos += rest.len() - trimmed.len();
            let first = trimmed.chars().next()?;
            match first {
                '%' if self.pos == 0 || self.src.as_bytes()[self.pos - 1] == b'\n' => {
                    self.pos += trimmed.find('\n').unwrap_or(trimmed.len());
                }
                ';' => {
                    let end = trimmed.find('\n').unwrap_or(trimmed.len());
                    self.pos += end;
                    return Some(Token::Comment(trimmed[1..end].trim()));
                }
                '{' => {
                    let end = trimmed.find('}').unwrap_or(trimmed.len());
                    self.pos += (end + 1).min(trimmed.len());
                    return Some(Token::Comment(trimmed[1..end].trim()));
                }
                '[' => {
                    if let Some((name, value, len)) = read_tag(trimmed) {
                        self.pos += len;
                        return Some(Token::Tag(name, value));
                    }
                    self.pos += 1;
                }
                '(' => {
                    self.pos += 1;
                    return Some(Token::Open);
                }
                ')' => {
                    self.pos += 1;
                    return Some(Token::Close);
                }
                '$' => {
                    let digits: &str = &trimmed[1..];
                    let n = digits.find(|c: char| !c.is_ascii_digit()).unwrap_or(digits.len());
                    self.pos += 1 + n;
                    return Some(Token::Nag(digits[..n].parse().unwrap_or(0)));
                }
                '}' | ']' => self.pos += 1,
                _ => {
                    let end = trimmed
                        .find(|c: char| c.is_whitespace() || "(){}[];$".contains(c))
                        .filter(|e| *e > 0)
                        .unwrap_or(trimmed.len());
                    let mut word = &trimmed[..end];
                    // A promotion such as "e8(Q)" is the one move that contains a bracket.
                    if word.len() >= 2 && trimmed[end..].starts_with('(') {
                        let tail = &trimmed.as_bytes()[end..];
                        if tail.len() >= 3 && b"QRBN".contains(&tail[1]) && tail[2] == b')' {
                            word = &trimmed[..end + 3];
                        }
                    }
                    self.pos += word.len();
                    if matches!(word, "1-0" | "0-1" | "1/2-1/2" | "*" | "½-½" | "1/2") {
                        return Some(Token::Result(word));
                    }
                    if let Some(nag) = glyph(word) {
                        return Some(Token::Nag(nag));
                    }
                    let mv = strip_move_number(word);
                    if !mv.is_empty() {
                        return Some(Token::Move(mv));
                    }
                }
            }
        }
    }
}

fn read_tag(src: &str) -> Option<(String, String, usize)> {
    let body = &src[1..];
    let name_end = body.find(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))?;
    let name = &body[..name_end];
    if name.is_empty() {
        return None;
    }
    let after = body[name_end..].trim_start();
    let mut offset = src.len() - after.len();
    let mut chars = after.char_indices();
    if chars.next()?.1 != '"' {
        return None;
    }
    let mut value = String::new();
    let mut escaped = false;
    for (i, c) in chars {
        if escaped {
            value.push(c);
            escaped = false;
        } else if c == '\\' {
            escaped = true;
        } else if c == '"' {
            offset += i + 1;
            let close = src[offset..].find(']').map_or(0, |p| p + 1);
            return Some((name.to_string(), value, offset + close));
        } else if c == '\n' {
            return None;
        } else {
            value.push(c);
        }
    }
    None
}

fn glyph(word: &str) -> Option<u8> {
    Some(match word {
        "!" => 1,
        "?" => 2,
        "!!" => 3,
        "??" => 4,
        "!?" => 5,
        "?!" => 6,
        "□" => 7,
        "=" => 10,
        "∞" => 13,
        "+=" | "⩲" => 14,
        "=+" | "⩱" => 15,
        "±" | "+/-" => 16,
        "∓" | "-/+" => 17,
        "+-" => 18,
        "-+" => 19,
        "N" => 146,
        _ => return None,
    })
}

/// `12.Nf3`, `12...`, `12…Nf6` → the move part, possibly empty.
fn strip_move_number(word: &str) -> &str {
    let digits = word.trim_start_matches(|c: char| c.is_ascii_digit());
    if digits.len() == word.len() {
        return word.trim_start_matches(['.', '…']);
    }
    if digits.is_empty() || digits.starts_with(['.', '…']) {
        digits.trim_start_matches(['.', '…'])
    } else {
        word // "0-0"
    }
}

fn suffix_nag(mv: &str) -> Option<u8> {
    let core = mv.trim_end_matches(['!', '?']);
    glyph(&mv[core.len()..])
}

#[derive(Default)]
struct Annotations {
    text: Option<String>,
    clock: Option<f32>,
    eval_cp: Option<i32>,
    eval_mate: Option<i32>,
    shapes: Vec<String>,
}

fn parse_comment(raw: &str) -> Annotations {
    let mut out = Annotations::default();
    let mut text = String::new();
    let mut rest = raw;
    while let Some(start) = rest.find("[%") {
        text.push_str(&rest[..start]);
        let Some(end) = rest[start..].find(']') else {
            rest = &rest[start..];
            break;
        };
        let command = &rest[start + 2..start + end];
        let (name, value) = command.split_once(' ').unwrap_or((command, ""));
        let value = value.trim();
        match name {
            "clk" => out.clock = parse_clock(value),
            "eval" => {
                let value = value.split(',').next().unwrap_or("");
                if let Some(mate) = value.strip_prefix('#') {
                    out.eval_mate = mate.parse().ok();
                } else {
                    out.eval_cp = value.parse::<f32>().ok().map(|p| (p * 100.0).round() as i32);
                }
            }
            "csl" | "cal" => {
                out.shapes.extend(value.split(',').map(|s| s.trim().to_string()));
            }
            _ => {}
        }
        rest = &rest[start + end + 1..];
    }
    text.push_str(rest);
    let text = text.split_whitespace().collect::<Vec<_>>().join(" ");
    out.text = (!text.is_empty()).then_some(text);
    out
}

fn parse_clock(value: &str) -> Option<f32> {
    value.split(':').try_fold(0.0, |acc, part| Some(acc * 60.0 + part.parse::<f32>().ok()?))
}

/// One open line while reading: the position before each of its moves, so a
/// variation can rewind by a single ply.
struct Line {
    path: Vec<usize>,
    before: Chess,
    current: Chess,
}

fn children_mut<'g>(moves: &'g mut Vec<Node>, path: &[usize]) -> &'g mut Vec<Node> {
    path.iter().fold(moves, |level, i| &mut level[*i].children)
}

fn open(game: &mut Game) -> Line {
    let start =
        game.headers.get("FEN").and_then(|f| position::parse_fen(f).ok()).unwrap_or_default();
    game.start_fen = position::fen_of(&start);
    Line { path: vec![], before: start.clone(), current: start }
}

/// Files the finished game, unless nothing was read for it.
fn close(game: &mut Game, opened: bool, games: &mut Vec<Game>) {
    if game.headers.is_empty() && game.moves.is_empty() {
        *game = Game::default();
        return;
    }
    if !opened {
        open(game);
    }
    if game.result.is_empty() {
        game.result = game.headers.get("Result").cloned().unwrap_or("*".into());
    }
    games.push(std::mem::take(game));
}

/// Reads every game in `src`.
pub fn parse(src: &str) -> Vec<Game> {
    let mut lexer = Lexer { src, pos: 0 };
    let mut games = Vec::new();
    let mut game = Game::default();
    let mut line: Option<Line> = None;
    let mut stack: Vec<Line> = Vec::new();
    let mut skip = 0usize; // depth of variations being ignored after an error
    let mut dead = false;
    let mut finished = false;

    macro_rules! flush {
        () => {{
            close(&mut game, line.is_some(), &mut games);
            line = None;
            stack.clear();
            skip = 0;
            dead = false;
            finished = false;
        }};
    }

    while let Some(token) = lexer.next() {
        match token {
            Token::Tag(name, value) => {
                if line.is_some() || finished {
                    flush!();
                }
                game.headers.insert(name, value);
            }
            Token::Result(r) => {
                if stack.is_empty() {
                    game.result = match r {
                        "½-½" | "1/2" => "1/2-1/2".into(),
                        r => r.into(),
                    };
                    if line.is_none() {
                        line = Some(open(&mut game));
                    }
                    finished = true;
                }
            }
            Token::Comment(raw) => {
                if skip > 0 || dead {
                    continue;
                }
                let notes = parse_comment(raw);
                let l = line.get_or_insert_with(|| open(&mut game));
                if l.path.is_empty() {
                    if let Some(text) = notes.text {
                        append(&mut game.comment, text);
                    }
                    continue;
                }
                let (last, parent) = l.path.split_last().expect("path is not empty");
                let node = &mut children_mut(&mut game.moves, parent)[*last];
                if let Some(text) = notes.text {
                    append(&mut node.comment, text);
                }
                node.clock = notes.clock.or(node.clock);
                node.eval_cp = notes.eval_cp.or(node.eval_cp);
                node.eval_mate = notes.eval_mate.or(node.eval_mate);
                node.shapes.extend(notes.shapes);
            }
            Token::Nag(n) => {
                if skip > 0 || dead {
                    continue;
                }
                if let Some((last, parent)) = line.as_ref().and_then(|l| l.path.split_last()) {
                    children_mut(&mut game.moves, parent)[*last].nags.push(n);
                }
            }
            Token::Open => {
                if skip > 0 || dead {
                    skip += 1;
                    continue;
                }
                match line.take() {
                    Some(l) if !l.path.is_empty() => {
                        let fork = Line {
                            path: l.path[..l.path.len() - 1].to_vec(),
                            before: l.before.clone(),
                            current: l.before.clone(),
                        };
                        stack.push(l);
                        line = Some(fork);
                    }
                    other => {
                        line = other;
                        skip += 1;
                    }
                }
            }
            Token::Close => {
                if skip > 0 {
                    skip -= 1;
                } else if let Some(parent) = stack.pop() {
                    line = Some(parent);
                    dead = false;
                }
            }
            Token::Move(text) => {
                if finished && stack.is_empty() && skip == 0 {
                    flush!();
                }
                if skip > 0 || dead {
                    continue;
                }
                let l = line.get_or_insert_with(|| open(&mut game));
                if matches!(text, "--" | "Z0" | "null") {
                    dead = true;
                    continue;
                }
                match position::parse_san(&l.current, text)
                    .or_else(|_| position::parse_move(&l.current, text))
                {
                    Ok(m) => {
                        let (next, ply) = position::play(&l.current, m);
                        let siblings = children_mut(&mut game.moves, &l.path);
                        siblings.push(Node {
                            ply,
                            nags: suffix_nag(text).into_iter().collect(),
                            comment: None,
                            clock: None,
                            eval_cp: None,
                            eval_mate: None,
                            shapes: vec![],
                            children: vec![],
                        });
                        l.path.push(siblings.len() - 1);
                        l.before = std::mem::replace(&mut l.current, next);
                    }
                    Err(_) => {
                        dead = true;
                        if stack.is_empty() {
                            game.error = Some(text.to_string());
                        }
                    }
                }
            }
        }
    }
    close(&mut game, line.is_some(), &mut games);
    games
}

fn append(slot: &mut Option<String>, text: String) {
    match slot {
        Some(existing) => {
            existing.push(' ');
            existing.push_str(&text);
        }
        None => *slot = Some(text),
    }
}

/// The subset of a node the writer needs; the UI edits these.
#[derive(Debug, Clone, Deserialize)]
pub struct WriteNode {
    pub san: String,
    #[serde(default)]
    pub nags: Vec<u8>,
    #[serde(default)]
    pub comment: Option<String>,
    #[serde(default)]
    pub clock: Option<f32>,
    #[serde(default)]
    pub children: Vec<WriteNode>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WriteGame {
    #[serde(default)]
    pub headers: BTreeMap<String, String>,
    #[serde(default)]
    pub start_fen: Option<String>,
    #[serde(default)]
    pub moves: Vec<WriteNode>,
    #[serde(default)]
    pub result: Option<String>,
}

pub fn write(game: &WriteGame) -> String {
    let result = game.result.clone().unwrap_or_else(|| "*".into());
    let mut out = String::new();
    let tag = |out: &mut String, name: &str, value: &str| {
        let value = value.replace('\\', "\\\\").replace('"', "\\\"");
        out.push_str(&format!("[{name} \"{value}\"]\n"));
    };
    for (name, default) in
        [("Event", "?"), ("Site", "?"), ("Date", "????.??.??"), ("Round", "?"), ("White", "?"), ("Black", "?")]
    {
        tag(&mut out, name, game.headers.get(name).map_or(default, String::as_str));
    }
    tag(&mut out, "Result", &result);
    for (name, value) in &game.headers {
        let written = ["Event", "Site", "Date", "Round", "White", "Black", "Result", "FEN", "SetUp"];
        if !written.contains(&name.as_str()) {
            tag(&mut out, name, value);
        }
    }
    let start = game.start_fen.as_deref().unwrap_or(position::START_FEN);
    let start_pos = position::parse_fen(start).unwrap_or_default();
    if position::fen_of(&start_pos) != position::START_FEN {
        tag(&mut out, "SetUp", "1");
        tag(&mut out, "FEN", start);
    }
    out.push('\n');

    let info = position::info(&start_pos);
    let ply = (info.fullmoves - 1) * 2 + u32::from(info.turn == "black");
    let mut body = String::new();
    write_line(&game.moves, ply, true, &mut body);
    body.push_str(&result);

    // Wrap at 80 columns, as the export format asks.
    let mut width = 0;
    for word in body.split_whitespace() {
        let len = word.chars().count();
        if width > 0 && width + 1 + len > 80 {
            out.push('\n');
            width = 0;
        } else if width > 0 {
            out.push(' ');
            width += 1;
        }
        out.push_str(word);
        width += len;
    }
    out.push('\n');
    out
}

fn write_line(level: &[WriteNode], ply: u32, mut number: bool, out: &mut String) {
    let mut level = level;
    let mut ply = ply;
    while let Some((main, variations)) = level.split_first() {
        number = write_move(main, ply, number, out);
        for variation in variations {
            out.push_str("( ");
            let forced = write_move(variation, ply, true, out);
            write_line(&variation.children, ply + 1, forced, out);
            out.push_str(") ");
            number = true;
        }
        level = &main.children;
        ply += 1;
    }
}

/// Writes one move and tells whether the next one needs its move number.
fn write_move(node: &WriteNode, ply: u32, number: bool, out: &mut String) -> bool {
    if ply.is_multiple_of(2) {
        out.push_str(&format!("{}. ", ply / 2 + 1));
    } else if number {
        out.push_str(&format!("{}... ", ply / 2 + 1));
    }
    out.push_str(&node.san);
    out.push(' ');
    for nag in &node.nags {
        out.push_str(&format!("${nag} "));
    }
    let mut comment = String::new();
    if let Some(clock) = node.clock {
        let s = clock.max(0.0) as u32;
        comment.push_str(&format!("[%clk {}:{:02}:{:02}] ", s / 3600, s / 60 % 60, s % 60));
    }
    if let Some(text) = &node.comment {
        comment.push_str(&text.replace(['{', '}'], ""));
    }
    if comment.trim().is_empty() {
        return false;
    }
    out.push_str(&format!("{{ {} }} ", comment.trim()));
    true
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sans(game: &Game) -> Vec<String> {
        game.mainline().iter().map(|n| n.ply.san.clone()).collect()
    }

    #[test]
    fn reads_a_chesscom_export_with_clocks() {
        let pgn = "[Event \"Live Chess\"]\n[White \"a\"]\n[Black \"b\"]\n[Result \"1-0\"]\n\n1. e4 {[%clk 0:02:58.9]} 1... e5 {[%clk 0:02:59]} 2. Qh5 {[%clk 0:02:50]} 2... Nc6 3. Bc4 Nf6 4. Qxf7# 1-0\n";
        let games = parse(pgn);
        assert_eq!(games.len(), 1);
        assert_eq!(sans(&games[0]), ["e4", "e5", "Qh5", "Nc6", "Bc4", "Nf6", "Qxf7#"]);
        assert_eq!(games[0].moves[0].clock, Some(178.9));
        assert_eq!(games[0].result, "1-0");
        assert!(games[0].error.is_none());
    }

    #[test]
    fn reads_nested_variations_nags_and_shapes() {
        let pgn = "1. e4! e5 (1... c5 2. Nf3 (2. c3 d5) 2... d6 $1) (1... e6) 2. Nf3 { good [%csl Gd4][%cal Ge2e4,Rd8h4] } *";
        let g = &parse(pgn)[0];
        let e4 = &g.moves[0];
        assert_eq!(e4.nags, [1]);
        let replies: Vec<_> = e4.children.iter().map(|n| n.ply.san.as_str()).collect();
        assert_eq!(replies, ["e5", "c5", "e6"]);
        let sicilian: Vec<_> = e4.children[1].children.iter().map(|n| n.ply.san.as_str()).collect();
        assert_eq!(sicilian, ["Nf3", "c3"]);
        assert_eq!(e4.children[1].children[0].children[0].nags, [1]);
        let nf3 = &e4.children[0].children[0];
        assert_eq!(nf3.comment.as_deref(), Some("good"));
        assert_eq!(nf3.shapes, ["Gd4", "Ge2e4", "Rd8h4"]);
    }

    #[test]
    fn separates_games_with_and_without_tags() {
        let pgn = "[Event \"A\"]\n\n1. e4 e5 1/2-1/2\n\n[Event \"B\"]\n\n1. d4 *\n\n1. c4 c5 0-1";
        let games = parse(pgn);
        assert_eq!(games.len(), 3);
        assert_eq!(games[0].result, "1/2-1/2");
        assert_eq!(sans(&games[2]), ["c4", "c5"]);
    }

    #[test]
    fn starts_from_a_custom_position() {
        let pgn = "[FEN \"4k3/8/8/8/8/8/4P3/4K3 w - - 0 1\"]\n[SetUp \"1\"]\n\n1. e4 Ke7 2. Ke2 *";
        let g = &parse(pgn)[0];
        assert_eq!(sans(g), ["e4", "Ke7", "Ke2"]);
        assert!(g.start_fen.starts_with("4k3/"));
    }

    #[test]
    fn keeps_the_legal_part_of_a_broken_game() {
        let g = &parse("1. e4 e5 2. Ke3 Nc6 *")[0];
        assert_eq!(sans(g), ["e4", "e5"]);
        assert_eq!(g.error.as_deref(), Some("Ke3"));
    }

    #[test]
    fn keeps_a_game_that_only_has_tags() {
        let games = parse("[Event \"X\"]\n[Result \"1-0\"]\n\n1-0\n\n[Event \"Y\"]\n\n1. e4 *");
        assert_eq!(games.len(), 2);
        assert_eq!(games[0].start_fen, position::START_FEN);
    }

    #[test]
    fn written_games_read_back_identically() {
        let src = "[White \"A \\\"B\\\"\"]\n\n1. e4 e5 (1... c5 2. Nf3 (2. c3 d5) 2... d6 $1) 2. Nf3 { good } 2... Nc6 1-0";
        let first = &parse(src)[0];
        fn convert(nodes: &[Node]) -> Vec<WriteNode> {
            nodes
                .iter()
                .map(|n| WriteNode {
                    san: n.ply.san.clone(),
                    nags: n.nags.clone(),
                    comment: n.comment.clone(),
                    clock: n.clock,
                    children: convert(&n.children),
                })
                .collect()
        }
        let out = write(&WriteGame {
            headers: first.headers.clone(),
            start_fen: Some(first.start_fen.clone()),
            moves: convert(&first.moves),
            result: Some(first.result.clone()),
        });
        let second = &parse(&out)[0];
        assert_eq!(second.headers["White"], "A \"B\"");
        assert_eq!(
            serde_json::to_string(&first.moves).unwrap(),
            serde_json::to_string(&second.moves).unwrap()
        );
    }

    #[test]
    fn garbage_never_panics() {
        for src in ["", "{", "[", "[Event", "(((", ")))", "1. e4 (", "$", "1. (e4", "[Event \"", "é♞ 1. ♘f3 ½-½"] {
            parse(src);
        }
        assert_eq!(sans(&parse("1. ♘f3 d5 ½-½")[0]), ["Nf3", "d5"]);
    }
}
