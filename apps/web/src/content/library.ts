import type { Color } from '@/core/types'
import type { Localized } from '@/i18n'
import { contentIndex, contentJson } from './lessons'

// Endgame drills, opening courses and annotated games, as `forge content`
// writes them; the source format is described in content/README.md.

export interface EndgameDrill {
  id: string
  rating: number
  fen: string
  goal: 'win' | 'draw' | 'mate'
  name: Localized
  text: Localized
  arrows?: string[]
  squares?: string[]
}
export interface EndgameSet {
  id: string
  icon: string
  title: Localized
  intro: Localized
  drills: EndgameDrill[]
}

export interface LineMove {
  uci: string
  /** `!`, `?!` and so on. */
  mark?: string
  note?: Localized
  arrows?: string[]
}

export interface OpeningInfo {
  id: string
  side: Color
  /** The position the opening is known by, and the way there. */
  fen: string
  moves: string[]
  rating: number
  title: Localized
  goal: Localized
  lines: number
}
export interface OpeningLine {
  title: Localized
  fen: string
  moves: LineMove[]
}
export interface OpeningCourse extends Omit<OpeningInfo, 'lines'> {
  plans: { title: Localized; fen: string; text: Localized; arrows?: string[]; squares?: string[] }[]
  lines: OpeningLine[]
}

export interface ModelInfo {
  id: string
  /** The side whose play is the lesson. */
  side: Color
  result: string
  white: Localized
  black: Localized
  place: Localized
  year: number
  rating: number
  title: Localized
  goal: Localized
  length: number
  /** The final position. */
  fen: string
}
export interface ModelGame extends Omit<ModelInfo, 'length'> {
  intro?: Localized
  moves: LineMove[]
}

export const endgameSets = async () => (await contentIndex()).endgames
export const openingIndex = async () => (await contentIndex()).openings
export const modelIndex = async () => (await contentIndex()).games
export const loadOpening = (id: string) => contentJson<OpeningCourse>(`openings/${id}.json`)
export const loadModel = (id: string) => contentJson<ModelGame>(`games/${id}.json`)
