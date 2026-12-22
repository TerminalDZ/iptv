//! Runs the Maia networks (McIlroy-Young et al., KDD 2020), which predict the
//! move a *human* of a given rating would play.
//!
//! Maia is a small squeeze-and-excitation residual network in the Leela Chess
//! Zero format: 112 input planes, six blocks of 64 filters and a convolutional
//! policy head. That is little enough to evaluate in a few milliseconds without
//! any machine-learning runtime, in the browser included.

pub mod format;
mod moves;

use shakmaty::{Bitboard, CastlingSide, Chess, Color, EnPassantMode, Move, Position, Role, uci::UciMove};
use std::collections::HashMap;

pub use moves::MOVES;

pub const FILTERS: usize = 64;
pub const PLANES: usize = 112;
pub const POLICY_PLANES: usize = 80;
const HISTORY: usize = 8;
const PER_BOARD: usize = 13;
const AUX: usize = HISTORY * PER_BOARD;

type Plane = [f32; 64];

/// A 3×3 convolution with batch normalisation already folded in.
#[derive(Debug, Clone, PartialEq)]
pub struct Conv {
    pub inputs: usize,
    /// `[output][input][row][column]`, flattened.
    pub weights: Vec<f32>,
    pub biases: Vec<f32>,
}

impl Conv {
    fn run(&self, input: &[Plane], output: &mut [Plane]) {
        // Pad every input plane once, then slide the kernel row by row; the inner
        // loops have constant bounds so the compiler vectorises them.
        let padded: Vec<[f32; 100]> = input
            .iter()
            .map(|plane| {
                let mut p = [0.0; 100];
                for y in 0..8 {
                    p[(y + 1) * 10 + 1..(y + 1) * 10 + 9]
                        .copy_from_slice(&plane[y * 8..y * 8 + 8]);
                }
                p
            })
            .collect();
        for (o, out) in output.iter_mut().enumerate() {
            out.fill(self.biases[o]);
            let kernels = &self.weights[o * self.inputs * 9..(o + 1) * self.inputs * 9];
            for (src, k) in padded.iter().zip(kernels.as_chunks::<9>().0) {
                for y in 0..8 {
                    let r0: &[f32; 10] = src[y * 10..y * 10 + 10].try_into().expect("row");
                    let r1: &[f32; 10] = src[y * 10 + 10..y * 10 + 20].try_into().expect("row");
                    let r2: &[f32; 10] = src[y * 10 + 20..y * 10 + 30].try_into().expect("row");
                    let row: &mut [f32; 8] = (&mut out[y * 8..y * 8 + 8]).try_into().expect("row");
                    for x in 0..8 {
                        row[x] += k[0] * r0[x]
                            + k[1] * r0[x + 1]
                            + k[2] * r0[x + 2]
                            + k[3] * r1[x]
                            + k[4] * r1[x + 1]
                            + k[5] * r1[x + 2]
                            + k[6] * r2[x]
                            + k[7] * r2[x + 1]
                            + k[8] * r2[x + 2];
                    }
                }
            }
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Dense {
    /// `[output][input]`, flattened.
    pub weights: Vec<f32>,
    pub biases: Vec<f32>,
}

impl Dense {
    fn run(&self, input: &[f32]) -> Vec<f32> {
        self.weights
            .chunks_exact(input.len())
            .zip(&self.biases)
            .map(|(row, b)| b + row.iter().zip(input).map(|(w, x)| w * x).sum::<f32>())
            .collect()
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Block {
    pub conv1: Conv,
    pub conv2: Conv,
    pub squeeze: Dense,
    pub excite: Dense,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Net {
    pub rating: u16,
    pub input: Conv,
    pub blocks: Vec<Block>,
    pub policy1: Conv,
    pub policy2: Conv,
}

fn relu(planes: &mut [Plane]) {
    for v in planes.iter_mut().flatten() {
        *v = v.max(0.0);
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct Prediction {
    pub mv: Move,
    pub probability: f32,
}

impl Net {
    fn policy_planes(&self, input: &[Plane]) -> Vec<Plane> {
        let mut x = vec![[0.0; 64]; FILTERS];
        let mut a = x.clone();
        let mut b = x.clone();
        self.input.run(input, &mut x);
        relu(&mut x);
        for block in &self.blocks {
            block.conv1.run(&x, &mut a);
            relu(&mut a);
            block.conv2.run(&a, &mut b);
            let pooled: Vec<f32> = b.iter().map(|p| p.iter().sum::<f32>() / 64.0).collect();
            let mut hidden = block.squeeze.run(&pooled);
            hidden.iter_mut().for_each(|v| *v = v.max(0.0));
            let se = block.excite.run(&hidden);
            for c in 0..FILTERS {
                let gamma = 1.0 / (1.0 + (-se[c]).exp());
                let beta = se[FILTERS + c];
                for s in 0..64 {
                    x[c][s] = (x[c][s] + gamma * b[c][s] + beta).max(0.0);
                }
            }
        }
        self.policy1.run(&x, &mut a);
        relu(&mut a);
        let mut out = vec![[0.0; 64]; POLICY_PLANES];
        self.policy2.run(&a, &mut out);
        out
    }

    /// Probabilities of every legal move, most likely first.
    ///
    /// `history` ends with the current position; up to seven earlier ones make
    /// the prediction sharper, because people follow up on their own ideas.
    pub fn predict(&self, history: &[Chess]) -> Vec<Prediction> {
        let Some(pos) = history.last() else { return vec![] };
        let planes = self.policy_planes(&encode(history));
        let flip = pos.turn() == Color::Black;
        let index = move_index();
        let mut scored: Vec<Prediction> = pos
            .legal_moves()
            .iter()
            .filter_map(|m| {
                let output = usize::from(*index.get(&policy_name(*m, flip))?);
                Some(Prediction { mv: *m, probability: planes[output / 64][output % 64] })
            })
            .collect();
        let top = scored.iter().map(|p| p.probability).fold(f32::MIN, f32::max);
        scored.iter_mut().for_each(|p| p.probability = (p.probability - top).exp());
        let total: f32 = scored.iter().map(|p| p.probability).sum();
        scored.iter_mut().for_each(|p| p.probability /= total);
        scored.sort_by(|a, b| b.probability.total_cmp(&a.probability));
        scored
    }
}

fn move_index() -> &'static HashMap<&'static str, u16> {
    static INDEX: std::sync::OnceLock<HashMap<&'static str, u16>> = std::sync::OnceLock::new();
    INDEX.get_or_init(|| MOVES.iter().copied().collect())
}

/// The network always looks from the mover's side, writes castling as
/// king-takes-rook and leaves knight promotions without a suffix.
fn policy_name(m: Move, flip: bool) -> &'static str {
    let uci = match m {
        Move::Castle { king, rook } => UciMove::Normal { from: king, to: rook, promotion: None },
        m => UciMove::from_standard(m),
    };
    let UciMove::Normal { from, to, promotion } = uci else { return "" };
    let (from, to) = if flip { (from.flip_vertical(), to.flip_vertical()) } else { (from, to) };
    let suffix = match promotion {
        Some(Role::Queen) => "q",
        Some(Role::Rook) => "r",
        Some(Role::Bishop) => "b",
        _ => "",
    };
    let name = format!("{from}{to}{suffix}");
    move_index().get_key_value(name.as_str()).map_or("", |(k, _)| *k)
}

fn fill(plane: &mut Plane, squares: Bitboard) {
    for sq in squares {
        plane[usize::from(sq)] = 1.0;
    }
}

fn encode(history: &[Chess]) -> Vec<Plane> {
    let mut planes = vec![[0.0; 64]; PLANES];
    let current = history.last().expect("not empty");
    let us = current.turn();
    let orient = |b: Bitboard| if us.is_black() { b.flip_vertical() } else { b };
    let start = Chess::default();

    for i in 0..HISTORY {
        // Before the first known position the oldest one is repeated, except
        // when the game began from the usual array.
        let missing = i >= history.len();
        let board_pos = &history[history.len().saturating_sub(i + 1)];
        if missing && *board_pos == start {
            break;
        }
        let board = board_pos.board();
        for (side, color) in [us, !us].into_iter().enumerate() {
            for (r, role) in Role::ALL.into_iter().enumerate() {
                fill(
                    &mut planes[i * PER_BOARD + side * 6 + r],
                    orient(board.by_color(color) & board.by_role(role)),
                );
            }
        }
        let upto = history.len() - i.min(history.len());
        let repeated = !missing
            && history[..upto.saturating_sub(1)].iter().any(|p| {
                p.turn() == board_pos.turn() && p.board() == board && p.castles().castling_rights() == board_pos.castles().castling_rights()
            });
        if repeated {
            planes[i * PER_BOARD + 12] = [1.0; 64];
        }
    }

    for (i, (color, side)) in [
        (us, CastlingSide::QueenSide),
        (us, CastlingSide::KingSide),
        (!us, CastlingSide::QueenSide),
        (!us, CastlingSide::KingSide),
    ]
    .into_iter()
    .enumerate()
    {
        if current.castles().has(color, side) {
            planes[AUX + i] = [1.0; 64];
        }
    }
    if us.is_black() {
        planes[AUX + 4] = [1.0; 64];
    }
    planes[AUX + 5] = [current.halfmoves() as f32; 64];
    planes[AUX + 7] = [1.0; 64];
    planes
}

/// How surprised a network is by a played move: its log-probability, floored so
/// that one mouse slip cannot dominate an estimate.
pub fn log_likelihood(net: &Net, history: &[Chess], played: Move) -> f64 {
    let p = net
        .predict(history)
        .into_iter()
        .find(|p| p.mv == played)
        .map_or(0.0, |p| f64::from(p.probability));
    p.max(1e-4).ln()
}

/// Identifies a position for tests and tools.
pub fn fen(pos: &Chess) -> String {
    shakmaty::fen::Fen::from_position(pos, EnPassantMode::Legal).to_string()
}
