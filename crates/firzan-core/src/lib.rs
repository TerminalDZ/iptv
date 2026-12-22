//! Everything Firzan knows about chess that does not need a search engine.
//!
//! The crate has no I/O and no clock: callers pass bytes, evaluations and
//! timestamps in, and get plain serialisable data back. The browser, the
//! desktop shell and the data builder all share it.

pub mod book;
pub mod fsrs;
pub mod glicko;
pub mod insights;
pub mod openings;
pub mod pack;
pub mod pgn;
pub mod plan;
pub mod position;
pub mod puzzles;
pub mod review;
pub mod tactics;

pub use shakmaty;

/// Errors reported to the user interface as stable, translatable codes.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Error {
    pub code: &'static str,
    pub detail: String,
}

impl Error {
    pub fn new(code: &'static str, detail: impl Into<String>) -> Self {
        Self { code, detail: detail.into() }
    }
}

impl std::fmt::Display for Error {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.detail)
    }
}

impl std::error::Error for Error {}

pub type Result<T> = std::result::Result<T, Error>;
