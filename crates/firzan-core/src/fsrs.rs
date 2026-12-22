//! FSRS-6 spaced repetition, the scheduler used by Anki, with its published
//! default parameters. Times are days as floats so callers own the clock.

use serde::{Deserialize, Serialize};

const W: [f64; 21] = [
    0.212, 1.2931, 2.3065, 8.2956, 6.4133, 0.8334, 3.0194, 0.001, 1.8722, 0.1666, 0.796, 1.4835,
    0.0614, 0.2629, 1.6483, 0.6014, 1.8729, 0.5425, 0.0912, 0.0658, 0.1542,
];
const RETENTION: f64 = 0.9;
const MAX_INTERVAL: f64 = 3650.0;
const MIN_STABILITY: f64 = 0.001;

/// How a review went.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Grade {
    Again = 1,
    Hard = 2,
    Good = 3,
    Easy = 4,
}

#[derive(Debug, Clone, Copy, PartialEq, Default, Serialize, Deserialize)]
pub struct Card {
    /// Zero marks a card that has never been reviewed.
    #[serde(default)]
    pub stability: f64,
    #[serde(default)]
    pub difficulty: f64,
    /// Day number of the last review.
    #[serde(default)]
    pub last: f64,
    /// Day number when the card is next due.
    #[serde(default)]
    pub due: f64,
    #[serde(default)]
    pub reps: u32,
    #[serde(default)]
    pub lapses: u32,
}

fn decay() -> f64 {
    -W[20]
}

fn factor() -> f64 {
    0.9_f64.powf(1.0 / decay()) - 1.0
}

/// Probability of recalling the card on day `now`.
pub fn retrievability(card: &Card, now: f64) -> f64 {
    if card.stability <= 0.0 {
        return 0.0;
    }
    let elapsed = (now - card.last).max(0.0);
    (1.0 + factor() * elapsed / card.stability).powf(decay())
}

pub fn interval(stability: f64) -> f64 {
    (stability / factor() * (RETENTION.powf(1.0 / decay()) - 1.0)).round().clamp(1.0, MAX_INTERVAL)
}

fn initial_difficulty(grade: f64) -> f64 {
    W[4] - (W[5] * (grade - 1.0)).exp() + 1.0
}

pub fn review(card: Card, grade: Grade, now: f64) -> Card {
    let g = grade as u8 as f64;
    let (stability, difficulty) = if card.stability <= 0.0 {
        (W[grade as usize - 1], initial_difficulty(g).clamp(1.0, 10.0))
    } else {
        let s = card.stability;
        let d = card.difficulty;
        let elapsed = now - card.last;
        let stability = if elapsed < 1.0 {
            // Same-day repetition strengthens a memory only a little.
            let gain = (W[17] * (g - 3.0 + W[18])).exp() * s.powf(-W[19]);
            s * if grade == Grade::Again { gain } else { gain.max(1.0) }
        } else {
            let r = retrievability(&card, now);
            if grade == Grade::Again {
                let long = W[11]
                    * d.powf(-W[12])
                    * ((s + 1.0).powf(W[13]) - 1.0)
                    * ((1.0 - r) * W[14]).exp();
                long.min(s / (W[17] * W[18]).exp())
            } else {
                let hard = if grade == Grade::Hard { W[15] } else { 1.0 };
                let easy = if grade == Grade::Easy { W[16] } else { 1.0 };
                s * (1.0
                    + W[8].exp()
                        * (11.0 - d)
                        * s.powf(-W[9])
                        * (((1.0 - r) * W[10]).exp() - 1.0)
                        * hard
                        * easy)
            }
        };
        let delta = -W[6] * (g - 3.0);
        let damped = d + (10.0 - d) * delta / 9.0;
        let difficulty = W[7] * initial_difficulty(4.0) + (1.0 - W[7]) * damped;
        (stability, difficulty.clamp(1.0, 10.0))
    };
    let stability = stability.max(MIN_STABILITY);
    // A miss comes back within the same session: ten minutes later.
    let wait = if grade == Grade::Again { 10.0 / 1440.0 } else { interval(stability) };
    Card {
        stability,
        difficulty,
        last: now,
        due: now + wait,
        reps: card.reps + 1,
        lapses: card.lapses + u32::from(grade == Grade::Again && card.reps > 0),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interval_equals_stability_at_ninety_percent_retention() {
        for s in [1.0, 5.0, 40.0, 300.0] {
            assert_eq!(interval(s), s);
        }
    }

    #[test]
    fn retention_is_ninety_percent_when_due() {
        let card = review(Card::default(), Grade::Good, 0.0);
        assert!((retrievability(&card, card.stability) - 0.9).abs() < 1e-9);
    }

    #[test]
    fn successes_space_out_and_failures_come_back_soon() {
        let mut card = Card::default();
        let mut now = 0.0;
        let mut previous = 0.0;
        for _ in 0..6 {
            card = review(card, Grade::Good, now);
            let gap = card.due - now;
            assert!(gap > previous, "{gap} <= {previous}");
            previous = gap;
            now = card.due;
        }
        let failed = review(card, Grade::Again, now);
        assert!(failed.due - now < 0.01);
        assert!(failed.stability < card.stability);
        assert_eq!(failed.lapses, 1);
    }

    #[test]
    fn grades_order_the_next_interval() {
        let card = review(Card::default(), Grade::Good, 0.0);
        let due = |g| review(card, g, card.due).stability;
        assert!(due(Grade::Hard) < due(Grade::Good) && due(Grade::Good) < due(Grade::Easy));
    }
}
