//! Glicko-2, one opponent at a time.
//!
//! Follows Glickman's "Example of the Glicko-2 system" (2022). A puzzle or a
//! game against a bot counts as a rating period of its own.

use serde::{Deserialize, Serialize};
use std::f64::consts::PI;

const SCALE: f64 = 173.7178;
const TAU: f64 = 0.5;
const EPSILON: f64 = 1e-6;
/// Below this, results would barely move the rating any more.
pub const MIN_RD: f64 = 60.0;
pub const MAX_RD: f64 = 350.0;

#[derive(Debug, Clone, Copy, PartialEq, Serialize, Deserialize)]
pub struct Rating {
    pub rating: f64,
    pub rd: f64,
    pub vol: f64,
}

impl Default for Rating {
    fn default() -> Self {
        Self { rating: 1500.0, rd: MAX_RD, vol: 0.06 }
    }
}

/// Expected score of `player` against an opponent.
pub fn expected(player: Rating, opponent: Rating) -> f64 {
    let phi = opponent.rd / SCALE;
    let g = 1.0 / (1.0 + 3.0 * phi * phi / (PI * PI)).sqrt();
    1.0 / (1.0 + (-g * (player.rating - opponent.rating) / SCALE).exp())
}

/// Rates a set of results `(opponent, score)` as a single period.
pub fn update(player: Rating, results: &[(Rating, f64)]) -> Rating {
    let mu = (player.rating - 1500.0) / SCALE;
    let phi = player.rd / SCALE;
    if results.is_empty() {
        let rd = (phi * phi + player.vol * player.vol).sqrt() * SCALE;
        return Rating { rd: rd.min(MAX_RD), ..player };
    }

    let (mut v_inv, mut delta_sum) = (0.0, 0.0);
    for (opponent, score) in results {
        let mu_j = (opponent.rating - 1500.0) / SCALE;
        let phi_j = opponent.rd / SCALE;
        let g = 1.0 / (1.0 + 3.0 * phi_j * phi_j / (PI * PI)).sqrt();
        let e = 1.0 / (1.0 + (-g * (mu - mu_j)).exp());
        v_inv += g * g * e * (1.0 - e);
        delta_sum += g * (score - e);
    }
    let v = 1.0 / v_inv;
    let delta = v * delta_sum;

    let a = (player.vol * player.vol).ln();
    let f = |x: f64| {
        let ex = x.exp();
        let d = phi * phi + v + ex;
        ex * (delta * delta - phi * phi - v - ex) / (2.0 * d * d) - (x - a) / (TAU * TAU)
    };
    let mut lo = a;
    let mut hi = if delta * delta > phi * phi + v {
        (delta * delta - phi * phi - v).ln()
    } else {
        let mut k = 1.0;
        while f(a - k * TAU) < 0.0 {
            k += 1.0;
        }
        a - k * TAU
    };
    let (mut f_lo, mut f_hi) = (f(lo), f(hi));
    while (hi - lo).abs() > EPSILON {
        let mid = lo + (lo - hi) * f_lo / (f_hi - f_lo);
        let f_mid = f(mid);
        if f_mid * f_hi <= 0.0 {
            lo = hi;
            f_lo = f_hi;
        } else {
            f_lo /= 2.0;
        }
        hi = mid;
        f_hi = f_mid;
    }
    let vol = (lo / 2.0).exp();

    let phi_star = (phi * phi + vol * vol).sqrt();
    let phi_new = 1.0 / (1.0 / (phi_star * phi_star) + v_inv).sqrt();
    let mu_new = mu + phi_new * phi_new * delta_sum;
    Rating {
        rating: (mu_new * SCALE + 1500.0).clamp(100.0, 3500.0),
        rd: (phi_new * SCALE).clamp(MIN_RD, MAX_RD),
        vol,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn r(rating: f64, rd: f64) -> Rating {
        Rating { rating, rd, vol: 0.06 }
    }

    #[test]
    fn reproduces_the_example_in_the_paper() {
        let out = update(
            r(1500.0, 200.0),
            &[(r(1400.0, 30.0), 1.0), (r(1550.0, 100.0), 0.0), (r(1700.0, 300.0), 0.0)],
        );
        assert!((out.rating - 1464.06).abs() < 0.05, "{}", out.rating);
        assert!((out.rd - 151.52).abs() < 0.05, "{}", out.rd);
        assert!((out.vol - 0.05999).abs() < 0.0001, "{}", out.vol);
    }

    #[test]
    fn converges_on_the_true_strength() {
        // A deterministic 1800 player: scores exactly what the model expects.
        let truth = r(1800.0, 60.0);
        let mut player = r(1200.0, 350.0);
        let mut seed = 1u32;
        for i in 0..200 {
            let opponent = r(player.rating + f64::from(i % 5 - 2) * 40.0, 60.0);
            seed = seed.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
            let score = f64::from(f64::from(seed) / f64::from(u32::MAX) < expected(truth, opponent));
            player = update(player, &[(opponent, score)]);
        }
        assert!((player.rating - 1800.0).abs() < 130.0, "{}", player.rating);
    }
}
