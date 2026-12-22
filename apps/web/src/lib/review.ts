import { line, loadBook, reviewGame } from '@/core/chess'
import { evaluateAll } from '@/core/engine'
import type { GameFacts, Review } from '@/core/types'
import type { SavedGame } from '@/stores/games'

/** Every position of a game, the starting one included. */
export function positionsOf(game: Pick<SavedGame, 'startFen' | 'moves'>): string[] {
  return [game.startFen, ...line(game.startFen, game.moves.join(' ')).map((p) => p.fen)]
}

export async function analyseGame(
  game: SavedGame,
  options: { depth: number; onProgress?: (done: number, total: number) => void; signal?: AbortSignal },
): Promise<Review> {
  const fens = positionsOf(game)
  const [masters, club] = await Promise.all([loadBook('masters'), loadBook('club')])
  const evals = await evaluateAll(fens, options)
  return reviewGame({
    start_fen: game.startFen,
    moves: game.moves,
    evals,
    clocks: game.clocks,
    time_control: game.time && game.time[0] < 86_400 ? game.time : null,
    ratings: [game.whiteElo, game.blackElo],
    book_plies: Math.max(
      masters.knownPlies(game.startFen, game.moves),
      club.knownPlies(game.startFen, game.moves),
    ),
  })
}

/** What the diagnosis needs to know about one of the user's games. */
export function factsOf(game: SavedGame, review: Review): GameFacts | null {
  if (!game.mine) return null
  const white = game.mine === 'white'
  const report = white ? review.white : review.black
  const score = game.result === '1/2-1/2' ? 0.5 : game.result === (white ? '1-0' : '0-1') ? 1 : 0
  return {
    id: game.id,
    white,
    score,
    rating: white ? game.whiteElo : game.blackElo,
    opponent: white ? game.blackElo : game.whiteElo,
    opening: game.opening.split(':')[0] || null,
    base: game.time?.[0] ?? null,
    accuracy: report.accuracy,
    phases: report.phases,
    moves: review.moves
      .filter((m) => m.color === game.mine)
      .map((m) => {
        const before = m.ply >= 2 ? review.moves[m.ply - 2]!.win : 52
        return {
          ply: m.ply,
          grade: m.grade,
          phase: m.phase,
          loss: m.loss,
          win_before: white ? before : 100 - before,
          keys: m.notes.map((n) => n.key),
          clock: m.clock,
          spent: m.spent,
        }
      }),
  }
}
