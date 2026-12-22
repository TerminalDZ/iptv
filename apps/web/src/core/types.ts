export type Color = 'white' | 'black'
export type Status = 'checkmate' | 'stalemate' | 'insufficient_material'

export interface PositionInfo {
  fen: string
  epd: string
  turn: Color
  dests: Record<string, string[]>
  promotions: string[]
  check: boolean
  king: string | null
  status: Status | null
  halfmoves: number
  fullmoves: number
  material: number
}

export interface Ply {
  uci: string
  san: string
  fen: string
  from: string
  to: string
  piece: string
  captured: string | null
  promotion: string | null
  castle: boolean
  en_passant: boolean
  check: boolean
  color: Color
  status: Status | null
}

export interface GameNode extends Ply {
  nags?: number[]
  comment?: string
  clock?: number
  eval_cp?: number
  eval_mate?: number
  shapes?: string[]
  children: GameNode[]
}

export interface ParsedGame {
  headers: Record<string, string>
  start_fen: string
  comment: string | null
  moves: GameNode[]
  result: string
  error: string | null
}

export interface Note {
  key: string
  params?: Record<string, string>
}

export type Grade =
  | 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'forced'
  | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'
export type Phase = 'opening' | 'middlegame' | 'endgame'

export interface PositionEval {
  cp?: number | null
  mate?: number | null
  pv: string
  cp2?: number | null
  mate2?: number | null
}

export interface ReviewInput {
  start_fen?: string | null
  moves: string[]
  evals: PositionEval[]
  clocks?: (number | null)[]
  time_control?: [number, number] | null
  book_plies?: number
  ratings?: [number | null, number | null]
}

export interface ReviewedMove {
  ply: number
  color: Color
  san: string
  uci: string
  fen: string
  grade: Grade
  accuracy: number
  win: number
  loss: number
  cp: number | null
  mate: number | null
  best_uci: string | null
  best_san: string | null
  phase: Phase
  notes: Note[]
  spent?: number
  clock?: number
}

export interface SideReport {
  accuracy: number
  acpl: number
  performance: number
  grades: Partial<Record<Grade, number>>
  phases: Partial<Record<Phase, number>>
}

export interface Review {
  moves: ReviewedMove[]
  white: SideReport
  black: SideReport
  middlegame_ply: number | null
  endgame_ply: number | null
}

export interface Rating {
  rating: number
  rd: number
  vol: number
}

export interface Card {
  stability: number
  difficulty: number
  last: number
  due: number
  reps: number
  lapses: number
}
export type ReviewGrade = 'again' | 'hard' | 'good' | 'easy'

export interface Puzzle {
  id: string
  rating: number
  themes: string[]
  fen: string
  moves: string[]
}

export interface OpeningMatch {
  eco: string
  name: string
  family: string
  plies: number
}

export interface Opening {
  eco: string
  name: string
  line: string[]
  uci: string[]
}

export interface BookMove {
  uci: string
  san: string
  white: number
  draws: number
  black: number
  total: number
  share: number
}

export interface HumanMove {
  uci: string
  san: string
  p: number
}

export type Skill =
  | 'board_vision' | 'tactics' | 'checkmates' | 'openings'
  | 'strategy' | 'endgames' | 'time_management' | 'conversion'

export interface GameFacts {
  id: string
  white: boolean
  score: number
  rating?: number | null
  opponent?: number | null
  opening?: string | null
  base?: number | null
  accuracy: number
  phases: Partial<Record<Phase, number>>
  moves: {
    ply: number
    grade: Grade
    phase: Phase
    loss: number
    win_before: number
    keys: string[]
    clock?: number
    spent?: number
  }[]
}

export interface GameRecord {
  games: number
  wins: number
  draws: number
  losses: number
  score: number
  accuracy: number
}

export interface Weakness {
  skill: Skill
  cost: number
  count: number
  themes: string[]
  examples: [string, number][]
}

export interface InsightsReport {
  total: GameRecord
  as_white: GameRecord
  as_black: GameRecord
  performance: number
  average_rating: number | null
  grades: Partial<Record<Grade, number>>
  phases: Partial<Record<Phase, number>>
  openings: (GameRecord & { name: string; white: boolean })[]
  causes: Record<string, number>
  time: { errors_in_trouble: number; spent_on_errors: number; spent_on_others: number; games_with_clock: number }
  winning_positions: number
  converted: number
  lost_positions: number
  saved: number
  weaknesses: Weakness[]
}

export type PlanTask =
  | { kind: 'review_puzzles'; count: number; minutes: number }
  | { kind: 'review_openings'; count: number; minutes: number }
  | { kind: 'lesson'; id: string; minutes: number }
  | { kind: 'puzzles'; skill: Skill; themes: string[]; count: number; minutes: number }
  | { kind: 'review_game'; minutes: number }
  | { kind: 'endgame'; minutes: number }
  | { kind: 'coordinates'; minutes: number }
  | { kind: 'play'; minutes: number }

export interface PlanState {
  rating: number
  minutes: number
  day: number
  due_puzzles: number
  due_openings: number
  next_lesson: string | null
  lesson_minutes: number
  unreviewed_games: number
  skills: Partial<Record<Skill, number>>
}
