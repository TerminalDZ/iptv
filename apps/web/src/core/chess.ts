// Typed access to the Rust core. `loadCore()` must resolve before anything
// here is called; the app does that before mounting.
import init, * as wasm from '@/wasm/firzan.js'
import type {
  BookMove, Card, GameFacts, InsightsReport, Note, Opening, OpeningMatch, ParsedGame, PlanState,
  PlanTask, Ply, PositionInfo, Puzzle, Rating, Review, ReviewGrade, ReviewInput, Skill,
} from './types'

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** An error from the core: `code` is stable and has a translation. */
export class ChessError extends Error {
  constructor(readonly code: string, readonly detail: string) {
    super(`${code}: ${detail}`)
  }
}

function call<T>(fn: () => string): T {
  return JSON.parse(raw(fn)) as T
}

function raw<T>(fn: () => T): T {
  try {
    return fn()
  } catch (error) {
    const [code = 'unknown', ...rest] = String(error).split(': ')
    throw new ChessError(code, rest.join(': '))
  }
}

let loading: Promise<unknown> | undefined
export function loadCore(source?: BufferSource): Promise<unknown> {
  return (loading ??= init(source ? { module_or_path: source } : undefined))
}

export const info = (fen: string) => call<PositionInfo>(() => wasm.position_info(fen))
export const play = (fen: string, move: string) =>
  call<{ ply: Ply; info: PositionInfo }>(() => wasm.play(fen, move))
export const line = (fen: string, moves: string) => call<Ply[]>(() => wasm.line(fen, moves))
export const isThreefold = (fens: string[]) => raw(() => wasm.is_threefold(JSON.stringify(fens)))
export const sanitizeFen = (board: string, turn: string, castling: string) =>
  raw(() => wasm.sanitize_fen(board, turn, castling))
export const freeMoves = (board: string, square: string) =>
  call<string[]>(() => wasm.free_moves(board, square))

export const parsePgn = (text: string) => call<ParsedGame[]>(() => wasm.parse_pgn(text))
export interface WritableNode {
  san: string
  nags?: number[]
  comment?: string | null
  clock?: number | null
  children: WritableNode[]
}
export const writePgn = (game: {
  headers?: Record<string, string>
  start_fen?: string
  moves: WritableNode[]
  result?: string
}) => raw(() => wasm.write_pgn(JSON.stringify(game)))

export const reviewGame = (input: ReviewInput) =>
  call<Review>(() => wasm.review_game(JSON.stringify(input)))
export const winPercent = (cp: number) => wasm.win_percent(Math.round(cp))
export const performanceOf = (accuracy: number) => wasm.performance(accuracy)
export const explain = (request: {
  fen: string
  played: string
  best_line: string
  reply_line: string
  mate_before: number | null
  mate_after: number | null
  bad: boolean
}) => call<Note[]>(() => wasm.explain(JSON.stringify(request)))
export const describe = (fen: string, move: string) => call<Note[]>(() => wasm.describe(fen, move))
export const threats = (fen: string) => call<Note[]>(() => wasm.threats(fen))

export const newRating = (rating = 1500, rd = 350): Rating => ({ rating, rd, vol: 0.06 })
export const rate = (player: Rating, opponent: number, opponentRd: number, score: number) =>
  call<Rating>(() => wasm.rate(JSON.stringify(player), opponent, opponentRd, score))

export const newCard = (): Card => ({ stability: 0, difficulty: 0, last: 0, due: 0, reps: 0, lapses: 0 })
export const schedule = (card: Card, grade: ReviewGrade, now: number) =>
  call<Card>(() => wasm.schedule(JSON.stringify(card), grade, now))
export const retrievability = (card: Card, now: number) =>
  raw(() => wasm.retrievability(JSON.stringify(card), now))

export const insightsReport = (games: GameFacts[]) =>
  call<InsightsReport>(() => wasm.insights_report(JSON.stringify(games)))
export const dailyPlan = (state: PlanState) =>
  call<PlanTask[]>(() => wasm.daily_plan(JSON.stringify(state)))
export const stageOf = (rating: number) => wasm.stage(rating)
export const skillThemes = () => call<Record<Skill, string[]>>(() => wasm.skill_themes())

const dataUrl = (path: string) => `${import.meta.env.BASE_URL}data/${path}`

async function fetchBytes(path: string): Promise<Uint8Array> {
  const response = await fetch(dataUrl(path))
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return new Uint8Array(await response.arrayBuffer())
}

/** Runs `load` once; a failure is forgotten so that the next call retries. */
function once<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined
  return () =>
    (pending ??= load().catch((error) => {
      pending = undefined
      throw error
    }))
}

export class OpeningTable {
  constructor(private readonly table: wasm.Openings) {}
  identify = (moves: string[]) =>
    call<OpeningMatch | null>(() => this.table.identify(JSON.stringify(moves)))
  at = (fen: string) => call<Opening | null>(() => this.table.at(fen))
  search = (query: string, limit = 30) => call<Opening[]>(() => this.table.search(query, limit))
}

export const loadOpenings = once(async () => {
  const response = await fetch(dataUrl('openings.tsv'))
  if (!response.ok) throw new Error(`openings: ${response.status}`)
  return new OpeningTable(new wasm.Openings(await response.text()))
})

export class OpeningBook {
  constructor(private readonly book: wasm.Book) {}
  moves = (fen: string) => call<BookMove[]>(() => this.book.moves(fen))
  knownPlies = (fen: string, moves: string[]) =>
    raw(() => this.book.known_plies(fen, JSON.stringify(moves)))
}

export type BookName = 'masters' | 'club'
const books: Record<BookName, () => Promise<OpeningBook>> = {
  masters: once(async () => new OpeningBook(new wasm.Book(await fetchBytes('book-masters.bin')))),
  club: once(async () => new OpeningBook(new wasm.Book(await fetchBytes('book-club.bin')))),
}
export const loadBook = (name: BookName) => books[name]()

/** Upper rating bound of each puzzle shard; mirrors `forge`. */
const BANDS = [800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500, 4000]
const bandOf = (rating: number) => Math.max(0, BANDS.findIndex((max) => rating < max))

export class PuzzleLibrary {
  private readonly lib = new wasm.Puzzles()
  private readonly shards = BANDS.map((_, i) =>
    once(async () => {
      this.lib.add(await fetchBytes(`puzzles/puzzles-${i}.bin`))
      if (this.seen.size) this.lib.mark_seen(JSON.stringify([...this.seen]))
    }),
  )
  private readonly seen = new Set<string>()

  /** Loads the shards covering a rating range. */
  async ensure(min: number, max: number) {
    const from = bandOf(min)
    const to = bandOf(max)
    await Promise.all(this.shards.slice(from, to + 1).map((load) => load()))
  }

  markSeen(ids: Iterable<string>) {
    const fresh = [...ids].filter((id) => !this.seen.has(id))
    fresh.forEach((id) => this.seen.add(id))
    if (fresh.length) this.lib.mark_seen(JSON.stringify(fresh))
  }

  async pick(rating: number, themes: string[] = [], n = 1): Promise<Puzzle[]> {
    const target = Math.round(Math.min(3200, Math.max(400, rating)))
    await this.ensure(target - 100, target + 100)
    let found = this.query(target, themes, n)
    // Rare themes may be absent near this rating: look one band further out.
    if (found.length < n) {
      await this.ensure(target - 500, target + 500)
      found = this.query(target, themes, n)
    }
    return found
  }

  private query = (rating: number, themes: string[], n: number) =>
    call<Puzzle[]>(() => this.lib.pick(rating, JSON.stringify(themes), n, seed()))

  async ladder(from: number, to: number, n: number): Promise<Puzzle[]> {
    await this.ensure(from, to)
    return call<Puzzle[]>(() => this.lib.ladder(from, to, n, seed()))
  }

  /** Finds a puzzle by id; the rating tells which shard holds it. */
  async get(id: string, rating: number): Promise<Puzzle> {
    await this.ensure(rating, rating)
    return call<Puzzle>(() => this.lib.get(id))
  }

  /** A puzzle that is the same for everybody on a given day. */
  async daily(day: number, rating: number): Promise<Puzzle> {
    await this.ensure(rating - 100, rating + 100)
    const [puzzle] = call<Puzzle[]>(() => this.lib.pick(rating, '[]', 1, day * 7919 + 1))
    if (!puzzle) throw new Error('no puzzle')
    return puzzle
  }
}

const seed = () => Math.floor(Math.random() * 2 ** 52)
export const puzzles = once(async () => new PuzzleLibrary())
