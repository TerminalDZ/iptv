//! The plain-text format of the teaching material: a header followed by
//! `[kind]` blocks, each made of `key: value` lines and list lines.
//! See `content/README.md`.

use std::{cell::RefCell, collections::HashSet};

/// Languages in the order used by `a | b | c` triples.
pub const LANGS: [&str; 3] = ["en", "fr", "ar"];

pub struct Block {
    pub kind: String,
    pub line: usize,
    fields: Vec<(String, String, usize)>,
    /// Lines that start with `>`, `+`, `-` or `?`, marker included.
    pub list: Vec<(char, String, usize)>,
    used: RefCell<HashSet<String>>,
}

impl Block {
    fn new(kind: &str, line: usize) -> Self {
        Block { kind: kind.into(), line, fields: vec![], list: vec![], used: RefCell::default() }
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        self.used.borrow_mut().insert(key.into());
        self.fields.iter().find(|(k, ..)| k == key).map(|(_, v, _)| v.as_str())
    }

    pub fn line_of(&self, key: &str) -> usize {
        self.fields.iter().find(|(k, ..)| k == key).map_or(self.line, |f| f.2)
    }

    pub fn flag(&self, key: &str) -> bool {
        self.get(key) == Some("yes")
    }

    /// Keys nobody asked for: typing mistakes.
    pub fn unknown(&self) -> Vec<(&str, usize)> {
        let used = self.used.borrow();
        self.fields.iter().filter(|(k, ..)| !used.contains(k)).map(|(k, _, l)| (k.as_str(), *l)).collect()
    }
}

/// Splits a file into its blocks; the first one, without a kind, is the header.
pub fn parse(src: &str) -> Result<Vec<Block>, (usize, String)> {
    let mut blocks = vec![Block::new("", 1)];
    for (i, raw) in src.lines().enumerate() {
        let n = i + 1;
        let line = raw.trim_end();
        if line.trim().is_empty() || line.starts_with('#') {
            continue;
        }
        let block = blocks.last_mut().expect("header");
        if let Some(kind) = line.strip_prefix('[').and_then(|l| l.strip_suffix(']')) {
            blocks.push(Block::new(kind.trim(), n));
        } else if line.starts_with("  ") {
            let last = block.fields.last_mut().ok_or((n, "nothing to continue".to_string()))?;
            last.1.push(' ');
            last.1.push_str(line.trim());
        } else if let Some(mark) = line.chars().next().filter(|c| ">+-?".contains(*c)) {
            block.list.push((mark, line[1..].trim().to_string(), n));
        } else if let Some((key, value)) = line.split_once(':')
            && key.chars().all(|c| c.is_ascii_lowercase() || c == '.' || c == '_')
        {
            if block.fields.iter().any(|(k, ..)| k == key) {
                return Err((n, format!("`{key}` given twice")));
            }
            block.fields.push((key.into(), value.trim().into(), n));
        } else {
            return Err((n, format!("cannot read `{line}`")));
        }
    }
    Ok(blocks)
}
