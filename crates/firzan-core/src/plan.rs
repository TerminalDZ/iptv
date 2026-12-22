//! The daily training plan.
//!
//! Every session mixes review, one new idea, practice aimed at the weakest
//! skill and real play. The proportions follow the level: tactics dominate at
//! the start, then endgames, strategy and openings gain weight.

use crate::insights::Skill;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// The seven stages of the academy with the rating at which each one starts.
pub const STAGES: [(&str, u16); 7] = [
    ("foundations", 0),
    ("beginner", 600),
    ("improver", 1000),
    ("club", 1400),
    ("advanced", 1800),
    ("expert", 2100),
    ("master", 2350),
];

pub fn stage(rating: f64) -> usize {
    STAGES.iter().rposition(|(_, min)| rating >= f64::from(*min)).unwrap_or(0)
}

#[derive(Debug, Clone, Deserialize)]
pub struct State {
    pub rating: f64,
    /// Minutes the user wants to train today.
    pub minutes: u32,
    /// Days since the epoch in the user's time zone; varies the plan.
    pub day: u32,
    #[serde(default)]
    pub due_puzzles: u32,
    #[serde(default)]
    pub due_openings: u32,
    #[serde(default)]
    pub next_lesson: Option<String>,
    #[serde(default)]
    pub lesson_minutes: u32,
    #[serde(default)]
    pub unreviewed_games: u32,
    /// Estimated strength per skill, where known.
    #[serde(default)]
    pub skills: BTreeMap<Skill, f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "snake_case", tag = "kind")]
pub enum Task {
    ReviewPuzzles { count: u32, minutes: u32 },
    ReviewOpenings { count: u32, minutes: u32 },
    Lesson { id: String, minutes: u32 },
    Puzzles { skill: Skill, themes: Vec<&'static str>, count: u32, minutes: u32 },
    ReviewGame { minutes: u32 },
    Endgame { minutes: u32 },
    Coordinates { minutes: u32 },
    Play { minutes: u32 },
}

impl Task {
    pub fn minutes(&self) -> u32 {
        match self {
            Task::ReviewPuzzles { minutes, .. }
            | Task::ReviewOpenings { minutes, .. }
            | Task::Lesson { minutes, .. }
            | Task::Puzzles { minutes, .. }
            | Task::ReviewGame { minutes }
            | Task::Endgame { minutes }
            | Task::Coordinates { minutes }
            | Task::Play { minutes } => *minutes,
        }
    }
}

/// The skill to work on today: usually the weakest one relative to the user's
/// level, with the runners-up taking turns so that nothing is neglected.
fn focus(state: &State) -> Skill {
    let trainable = [
        Skill::BoardVision,
        Skill::Tactics,
        Skill::Checkmates,
        Skill::Endgames,
        Skill::Strategy,
    ];
    let mut ranked: Vec<(f64, usize, Skill)> = trainable
        .into_iter()
        .enumerate()
        .map(|(i, s)| (state.skills.get(&s).copied().unwrap_or(state.rating), i, s))
        .collect();
    ranked.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
    let turn = [0, 1, 0, 2][state.day as usize % 4];
    ranked[turn].2
}

/// Collects tasks while keeping track of the minutes that remain.
struct Session {
    tasks: Vec<Task>,
    left: u32,
}

impl Session {
    fn add(&mut self, task: Task) {
        self.left = self.left.saturating_sub(task.minutes());
        self.tasks.push(task);
    }
}

pub fn daily(state: &State) -> Vec<Task> {
    let budget = state.minutes.clamp(5, 180);
    let level = stage(state.rating);
    let mut session = Session { tasks: Vec::new(), left: budget };

    // 1. Memory first: what is due today is worth the most.
    if state.due_puzzles > 0 {
        let count = state.due_puzzles.min((budget / 4).max(3));
        session.add(Task::ReviewPuzzles { count, minutes: count.div_ceil(2) });
    }
    if state.due_openings > 0 && session.left > 5 {
        let count = state.due_openings.min((budget / 5).max(2));
        session.add(Task::ReviewOpenings { count, minutes: count.div_ceil(3) });
    }
    if level == 0 && session.left > 8 {
        session.add(Task::Coordinates { minutes: 2 });
    }

    // 2. One new idea.
    if let Some(id) = &state.next_lesson {
        let minutes = state.lesson_minutes.clamp(3, 20);
        if session.left >= minutes || session.tasks.is_empty() {
            session.add(Task::Lesson { id: id.clone(), minutes: minutes.min(budget) });
        }
    }

    // 3. Practice on the weakest skill.
    if session.left >= 4 {
        let skill = focus(state);
        let minutes = (session.left * 2 / 5).clamp(4, 25);
        // Harder puzzles deserve more thought.
        let per_puzzle = [0.75, 1.0, 1.25, 1.75, 2.5, 3.0, 4.0][level];
        let count = ((f64::from(minutes) / per_puzzle) as u32).clamp(3, 30);
        session.add(Task::Puzzles { skill, themes: skill.themes().to_vec(), count, minutes });
    }

    // 4. Learn from one's own games, then play.
    if state.unreviewed_games > 0 && session.left >= 8 {
        session.add(Task::ReviewGame { minutes: 8 });
    }
    if level >= 1 && state.day.is_multiple_of(3) && session.left >= 6 {
        session.add(Task::Endgame { minutes: 5 });
    }
    if session.left >= 8 {
        let minutes = session.left.min(45);
        session.add(Task::Play { minutes });
    }
    session.tasks
}

#[cfg(test)]
mod tests {
    use super::*;

    fn state(rating: f64, minutes: u32) -> State {
        State {
            rating,
            minutes,
            day: 0,
            due_puzzles: 0,
            due_openings: 0,
            next_lesson: Some("fork".into()),
            lesson_minutes: 6,
            unreviewed_games: 0,
            skills: BTreeMap::new(),
        }
    }

    #[test]
    fn stages_cover_every_rating() {
        assert_eq!(stage(0.0), 0);
        assert_eq!(stage(-50.0), 0);
        assert_eq!(stage(1399.0), 2);
        assert_eq!(stage(2800.0), 6);
    }

    #[test]
    fn plans_fit_the_time_available() {
        for minutes in [5, 10, 15, 20, 30, 45, 60, 90, 180] {
            for day in 0..12 {
                for rating in [300.0, 900.0, 1500.0, 2200.0] {
                    let mut s = state(rating, minutes);
                    s.day = day;
                    s.due_puzzles = 12;
                    s.due_openings = 8;
                    s.unreviewed_games = 2;
                    let plan = daily(&s);
                    let total: u32 = plan.iter().map(Task::minutes).sum();
                    assert!(!plan.is_empty());
                    assert!(total <= minutes + 2, "{minutes} min → {total}: {plan:?}");
                }
            }
        }
    }

    #[test]
    fn review_comes_first_and_play_last() {
        let mut s = state(1200.0, 60);
        s.due_puzzles = 5;
        let plan = daily(&s);
        assert!(matches!(plan[0], Task::ReviewPuzzles { .. }));
        assert!(matches!(plan.last(), Some(Task::Play { .. })));
    }

    #[test]
    fn practice_targets_the_weakest_skill() {
        let mut s = state(1500.0, 30);
        s.skills = [(Skill::Endgames, 1100.0), (Skill::Tactics, 1600.0)].into();
        let plan = daily(&s);
        assert!(plan.iter().any(|t| matches!(t, Task::Puzzles { skill: Skill::Endgames, .. })));
    }
}
