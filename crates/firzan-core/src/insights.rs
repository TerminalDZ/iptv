//! Looks across many reviewed games for the habits that cost a player points.

use crate::review::{Grade, Phase, performance};
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// One move of the user, reduced to what the report needs.
#[derive(Debug, Clone, Deserialize)]
pub struct MoveFacts {
    pub ply: usize,
    pub grade: Grade,
    pub phase: Phase,
    /// Winning chances lost, in percentage points.
    pub loss: f64,
    /// Winning chances of the user before the move.
    pub win_before: f64,
    #[serde(default)]
    pub keys: Vec<String>,
    #[serde(default)]
    pub clock: Option<f32>,
    #[serde(default)]
    pub spent: Option<f32>,
}

#[derive(Debug, Clone, Deserialize)]
pub struct GameFacts {
    pub id: String,
    pub white: bool,
    /// 1, 0.5 or 0 for the user.
    pub score: f64,
    #[serde(default)]
    pub rating: Option<f64>,
    #[serde(default)]
    pub opponent: Option<f64>,
    #[serde(default)]
    pub opening: Option<String>,
    #[serde(default)]
    pub base: Option<f32>,
    pub accuracy: f64,
    #[serde(default)]
    pub phases: BTreeMap<String, f64>,
    pub moves: Vec<MoveFacts>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum Skill {
    BoardVision,
    Tactics,
    Checkmates,
    Openings,
    Strategy,
    Endgames,
    TimeManagement,
    Conversion,
}

impl Skill {
    pub const ALL: [Skill; 8] = [
        Skill::BoardVision,
        Skill::Tactics,
        Skill::Checkmates,
        Skill::Openings,
        Skill::Strategy,
        Skill::Endgames,
        Skill::TimeManagement,
        Skill::Conversion,
    ];

    /// Puzzle themes that train this skill.
    pub fn themes(self) -> &'static [&'static str] {
        match self {
            Skill::BoardVision => &["hangingPiece", "trappedPiece", "defensiveMove"],
            Skill::Tactics => {
                &["fork", "pin", "skewer", "discoveredAttack", "deflection", "capturingDefender"]
            }
            Skill::Checkmates => &["mateIn1", "mateIn2", "mateIn3", "backRankMate"],
            Skill::Openings => &["opening", "attackingF2F7"],
            Skill::Strategy => &["quietMove", "exposedKing", "kingsideAttack"],
            Skill::Endgames => &["pawnEndgame", "rookEndgame", "endgame", "promotion"],
            Skill::TimeManagement => &["mateIn1", "hangingPiece", "fork"],
            Skill::Conversion => &["advantage", "crushing", "advancedPawn"],
        }
    }
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct Record {
    pub games: u32,
    pub wins: u32,
    pub draws: u32,
    pub losses: u32,
    pub score: f64,
    pub accuracy: f64,
}

impl Record {
    fn add(&mut self, g: &GameFacts) {
        self.games += 1;
        match g.score {
            s if s >= 1.0 => self.wins += 1,
            s if s > 0.0 => self.draws += 1,
            _ => self.losses += 1,
        }
        self.score += g.score;
        self.accuracy += g.accuracy;
    }

    fn finish(mut self) -> Self {
        let n = f64::from(self.games.max(1));
        self.score = self.score / n * 100.0;
        self.accuracy /= n;
        self
    }
}

#[derive(Debug, Clone, Serialize)]
pub struct OpeningRecord {
    pub name: String,
    pub white: bool,
    #[serde(flatten)]
    pub record: Record,
}

#[derive(Debug, Clone, Serialize)]
pub struct Weakness {
    pub skill: Skill,
    /// Winning chances lost per game through this weakness, in points.
    pub cost: f64,
    /// How often it happened across all games.
    pub count: u32,
    pub themes: &'static [&'static str],
    /// Games and plies to look at, costliest first.
    pub examples: Vec<(String, usize)>,
}

#[derive(Debug, Clone, Default, Serialize)]
pub struct TimeReport {
    /// Share of serious errors made with less than a tenth of the clock left.
    pub errors_in_trouble: f64,
    /// Average seconds spent on serious errors and on all other moves.
    pub spent_on_errors: f64,
    pub spent_on_others: f64,
    pub games_with_clock: u32,
}

#[derive(Debug, Clone, Serialize)]
pub struct Report {
    pub total: Record,
    pub as_white: Record,
    pub as_black: Record,
    pub performance: u32,
    pub average_rating: Option<f64>,
    pub grades: BTreeMap<Grade, u32>,
    pub phases: BTreeMap<String, f64>,
    pub openings: Vec<OpeningRecord>,
    /// How errors happened: explanation key → count.
    pub causes: BTreeMap<String, u32>,
    pub time: TimeReport,
    /// Winning positions reached and the share of points taken from them.
    pub winning_positions: u32,
    pub converted: f64,
    pub lost_positions: u32,
    pub saved: f64,
    pub weaknesses: Vec<Weakness>,
}

fn is_serious(g: Grade) -> bool {
    matches!(g, Grade::Mistake | Grade::Miss | Grade::Blunder)
}

/// Which skill would have prevented this error.
fn skill_for(m: &MoveFacts, in_trouble: bool) -> Skill {
    let has = |k: &str| m.keys.iter().any(|x| x == k);
    if in_trouble {
        return Skill::TimeManagement;
    }
    if has("bad.allows_mate") || has("bad.misses_mate") || has("bad.stalemate") {
        return Skill::Checkmates;
    }
    if has("bad.hangs") || has("bad.loses_trapped") {
        return Skill::BoardVision;
    }
    if m.keys.iter().any(|k| k.starts_with("bad.loses_") || k.starts_with("bad.missed_")) {
        return Skill::Tactics;
    }
    match m.phase {
        Phase::Endgame => Skill::Endgames,
        Phase::Opening => Skill::Openings,
        Phase::Middlegame => Skill::Strategy,
    }
}

/// The cost of the mistakes behind one skill, and each of them with its game and ply.
type Bucket = (f64, Vec<(f64, String, usize)>);

pub fn report(games: &[GameFacts]) -> Report {
    let mut total = Record::default();
    let (mut as_white, mut as_black) = (Record::default(), Record::default());
    let mut grades: BTreeMap<Grade, u32> = BTreeMap::new();
    let mut phases: BTreeMap<String, (f64, u32)> = BTreeMap::new();
    let mut openings: BTreeMap<(String, bool), Record> = BTreeMap::new();
    let mut causes: BTreeMap<String, u32> = BTreeMap::new();
    let mut buckets: BTreeMap<Skill, Bucket> = BTreeMap::new();
    let (mut errors, mut trouble_errors) = (0u32, 0u32);
    let (mut err_time, mut err_n, mut ok_time, mut ok_n) = (0.0, 0u32, 0.0, 0u32);
    let (mut winning, mut converted, mut lost, mut saved) = (0u32, 0.0, 0u32, 0.0);
    let mut clocked = 0;

    for g in games {
        total.add(g);
        if g.white { &mut as_white } else { &mut as_black }.add(g);
        if let Some(name) = &g.opening {
            openings.entry((name.clone(), g.white)).or_default().add(g);
        }
        for (phase, accuracy) in &g.phases {
            let slot = phases.entry(phase.clone()).or_default();
            slot.0 += accuracy;
            slot.1 += 1;
        }
        clocked += u32::from(g.moves.iter().any(|m| m.clock.is_some()));
        if g.moves.iter().any(|m| m.win_before >= 85.0) {
            winning += 1;
            converted += g.score;
            if g.score < 1.0
                && let Some(m) = g
                    .moves
                    .iter()
                    .filter(|m| m.win_before >= 70.0)
                    .max_by(|a, b| a.loss.total_cmp(&b.loss))
            {
                let slot = buckets.entry(Skill::Conversion).or_default();
                slot.0 += m.loss;
                slot.1.push((m.loss, g.id.clone(), m.ply));
            }
        }
        if g.moves.iter().any(|m| m.win_before <= 15.0) {
            lost += 1;
            saved += g.score;
        }
        for m in &g.moves {
            *grades.entry(m.grade).or_default() += 1;
            let serious = is_serious(m.grade);
            let in_trouble = match (m.clock, g.base) {
                (Some(c), Some(b)) if b > 0.0 => c < (b * 0.1).max(5.0),
                _ => false,
            };
            if let Some(spent) = m.spent {
                if serious {
                    err_time += f64::from(spent);
                    err_n += 1;
                } else {
                    ok_time += f64::from(spent);
                    ok_n += 1;
                }
            }
            if !serious {
                continue;
            }
            errors += 1;
            trouble_errors += u32::from(in_trouble);
            if let Some(key) = m.keys.first() {
                *causes.entry(key.clone()).or_default() += 1;
            }
            let slot = buckets.entry(skill_for(m, in_trouble)).or_default();
            slot.0 += m.loss;
            slot.1.push((m.loss, g.id.clone(), m.ply));
        }
    }

    let n = games.len().max(1) as f64;
    let mut weaknesses: Vec<Weakness> = buckets
        .into_iter()
        .map(|(skill, (cost, mut examples))| {
            examples.sort_by(|a, b| b.0.total_cmp(&a.0));
            Weakness {
                skill,
                cost: cost / n,
                count: examples.len() as u32,
                themes: skill.themes(),
                examples: examples.into_iter().take(6).map(|(_, id, ply)| (id, ply)).collect(),
            }
        })
        .collect();
    weaknesses.sort_by(|a, b| b.cost.total_cmp(&a.cost));

    let mut openings: Vec<OpeningRecord> = openings
        .into_iter()
        .map(|((name, white), record)| OpeningRecord { name, white, record: record.finish() })
        .collect();
    openings.sort_by_key(|o| std::cmp::Reverse(o.record.games));

    let ratings: Vec<f64> = games.iter().filter_map(|g| g.rating).collect();
    let total = total.finish();
    let mean = |sum: f64, n: u32| if n == 0 { 0.0 } else { sum / f64::from(n) };
    Report {
        performance: if games.is_empty() { 0 } else { performance(total.accuracy) },
        average_rating: (!ratings.is_empty())
            .then(|| ratings.iter().sum::<f64>() / ratings.len() as f64),
        total,
        as_white: as_white.finish(),
        as_black: as_black.finish(),
        grades,
        phases: phases.into_iter().map(|(k, (sum, n))| (k, mean(sum, n))).collect(),
        openings,
        causes,
        time: TimeReport {
            errors_in_trouble: mean(f64::from(trouble_errors) * 100.0, errors),
            spent_on_errors: mean(err_time, err_n),
            spent_on_others: mean(ok_time, ok_n),
            games_with_clock: clocked,
        },
        winning_positions: winning,
        converted: mean(converted * 100.0, winning),
        lost_positions: lost,
        saved: mean(saved * 100.0, lost),
        weaknesses,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mv(ply: usize, grade: Grade, phase: Phase, loss: f64, win: f64, key: &str) -> MoveFacts {
        MoveFacts {
            ply,
            grade,
            phase,
            loss,
            win_before: win,
            keys: if key.is_empty() { vec![] } else { vec![key.into()] },
            clock: Some(100.0),
            spent: Some(5.0),
        }
    }

    fn game(id: &str, score: f64, moves: Vec<MoveFacts>) -> GameFacts {
        GameFacts {
            id: id.into(),
            white: true,
            score,
            rating: Some(1200.0),
            opponent: Some(1210.0),
            opening: Some("Italian Game".into()),
            base: Some(180.0),
            accuracy: 80.0,
            phases: [("opening".to_string(), 90.0)].into(),
            moves,
        }
    }

    #[test]
    fn ranks_the_costliest_habit_first() {
        let games = [
            game("a", 0.0, vec![
                mv(9, Grade::Blunder, Phase::Middlegame, 40.0, 60.0, "bad.hangs"),
                mv(11, Grade::Mistake, Phase::Middlegame, 12.0, 30.0, "bad.better"),
            ]),
            game("b", 1.0, vec![mv(21, Grade::Blunder, Phase::Endgame, 25.0, 55.0, "bad.hangs")]),
        ];
        let r = report(&games);
        assert_eq!(r.weaknesses[0].skill, Skill::BoardVision);
        assert_eq!(r.weaknesses[0].count, 2);
        assert_eq!(r.weaknesses[0].examples[0], ("a".to_string(), 9));
        assert_eq!(r.causes["bad.hangs"], 2);
        assert_eq!((r.total.wins, r.total.losses, r.total.score), (1, 1, 50.0));
        assert_eq!(r.openings[0].record.games, 2);
    }

    #[test]
    fn separates_time_trouble_and_thrown_wins() {
        let mut late = mv(61, Grade::Blunder, Phase::Endgame, 60.0, 90.0, "bad.hangs");
        late.clock = Some(3.0);
        let r = report(&[game("c", 0.0, vec![late])]);
        assert_eq!(r.time.errors_in_trouble, 100.0);
        assert_eq!((r.winning_positions, r.converted), (1, 0.0));
        let skills: Vec<Skill> = r.weaknesses.iter().map(|w| w.skill).collect();
        assert!(skills.contains(&Skill::TimeManagement) && skills.contains(&Skill::Conversion));
    }

    #[test]
    fn an_empty_report_is_harmless() {
        let r = report(&[]);
        assert_eq!((r.performance, r.total.games), (0, 0));
        assert!(r.weaknesses.is_empty());
    }
}
