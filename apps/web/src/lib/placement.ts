// The placement test. Every answer updates a probability distribution over the
// learner's rating (Bayes' rule on a grid), so the result comes with an honest
// margin instead of a single number that claims too much.

export interface PlacementPosition {
  fen: string
  last: string
  /** Share of players rated 1100, 1300, 1500, 1700 and 1900 who choose a move. */
  shares: Record<string, number[]>
  /** Winning chances (0–100) that each legal move gives away. */
  loss: Record<string, number>
}

const LEVELS = [1100, 1300, 1500, 1700, 1900]
const GRID = Array.from({ length: 95 }, (_, i) => 350 + i * 25)
/** Puzzle ratings run above playing strength: a puzzle says that there is something to find. */
export const PUZZLE_OFFSET = 150
/** Nobody plays at one level throughout; no single answer may decide the result. */
const FLOOR = 0.012

type Belief = Float64Array
const normal = (mean: number, sd: number): Belief => scale(Float64Array.from(GRID, (r) => Math.exp(-((r - mean) ** 2) / (2 * sd * sd))))
function scale(b: Belief): Belief {
  const sum = b.reduce((x, y) => x + y, 0)
  return b.map((x) => x / sum)
}
const update = (b: Belief, likelihood: (rating: number) => number): Belief => scale(b.map((p, i) => p * likelihood(GRID[i]!)))
function summary(b: Belief): { rating: number; margin: number } {
  const mean = b.reduce((s, p, i) => s + p * GRID[i]!, 0)
  const variance = b.reduce((s, p, i) => s + p * (GRID[i]! - mean) ** 2, 0)
  return { rating: mean, margin: 1.96 * Math.sqrt(variance) }
}

/** Chance that a player finds the whole solution of a puzzle. */
export const solveChance = (rating: number, puzzle: number) => 0.03 + 0.95 / (1 + 10 ** ((puzzle - PUZZLE_OFFSET - rating) / 400))

/** Chance that a player of this rating chooses the move. */
export function moveChance(rating: number, position: PlacementPosition, uci: string): number {
  const at = Math.min(4, Math.max(0, (rating - LEVELS[0]!) / 200))
  const low = Math.floor(at)
  const share = position.shares[uci] ?? [0, 0, 0, 0, 0]
  let p = share[low]! + (share[Math.min(4, low + 1)]! - share[low]!) * (at - low)
  if (rating < 1100) {
    // Below the networks' range more and more moves are played at random.
    const random = Math.min(0.75, (1100 - rating) / 900)
    p = p * (1 - random) + random / Object.keys(position.loss).length
  } else if (rating > 1900) {
    // Above it the choice moves towards what the engine recommends.
    const strong = Math.min(0.85, (rating - 1900) / 750)
    const weight = (loss: number) => Math.exp(-loss / 2.5)
    const total = Object.values(position.loss).reduce((s, l) => s + weight(l), 0)
    p = p * (1 - strong) + (strong * weight(position.loss[uci] ?? 100)) / total
  }
  return FLOOR + (1 - FLOOR) * p
}

export function createPlacement(stated: number, spread = 380) {
  let all = normal(stated, spread)
  let tactics = normal(stated, 600)
  let play = normal(stated, 600)
  let moves = 0
  return {
    puzzle(rating: number, solved: boolean) {
      const likelihood = (r: number) => (solved ? solveChance(r, rating) : 1 - solveChance(r, rating))
      all = update(all, likelihood)
      tactics = update(tactics, likelihood)
    },
    move(position: PlacementPosition, uci: string) {
      all = update(all, (r) => moveChance(r, position, uci))
      play = update(play, (r) => moveChance(r, position, uci))
      moves++
    },
    /** Rating of the next puzzle: a coin toss at the present estimate tells most. */
    nextPuzzle: () => Math.round(summary(all).rating + PUZZLE_OFFSET),
    result() {
      const { rating, margin } = summary(all)
      return {
        rating: Math.round(rating),
        margin: Math.round(margin),
        tactics: Math.round(summary(tactics).rating + PUZZLE_OFFSET),
        play: moves ? Math.round(summary(play).rating) : null,
      }
    },
  }
}
export type PlacementTest = ReturnType<typeof createPlacement>
