import type { Localized } from '@/i18n'
import type { Skill } from '@/core/types'

export interface LessonInfo {
  id: string
  stage: string
  title: Localized
  goal: Localized
  minutes: number
  skill: Skill
  steps: number
}

interface Marks {
  /** `e2e4` or, with a colour, `r:e2e4`. */
  arrows?: string[]
  squares?: string[]
  flip?: boolean
}

/** What `forge content` writes; the format is described in content/README.md. */
export type LessonStep =
  | ({ type: 'text'; fen: string; text: Localized } & Marks)
  | ({ type: 'move'; fen: string; prompt: Localized; solution: string[]; alts?: string[]; hint?: Localized; success: Localized; told?: boolean } & Marks)
  | ({ type: 'quiz'; fen?: string; question: Localized; options: { text: Localized; correct: boolean; why?: Localized }[] } & Marks)
  | ({ type: 'squares'; fen: string; question: Localized; answer: string[]; why?: Localized } & Marks)
  | ({ type: 'collect'; fen: string; piece: string; targets: string[]; par: number; text: Localized } & Marks)
  | ({ type: 'demo'; fen: string; intro?: Localized; moves: { uci: string; mark?: string; note?: Localized; arrows?: string[] }[] } & Marks)
  | ({ type: 'play'; fen: string; goal: 'win' | 'draw' | 'mate'; text: Localized } & Marks)
  | { type: 'practice'; themes: string[]; rating: number; count: number; text?: Localized }

export interface Lesson extends Omit<LessonInfo, 'steps'> {
  steps: LessonStep[]
}

const url = (path: string) => `${import.meta.env.BASE_URL}data/content/${path}`
async function json<T>(path: string): Promise<T> {
  const response = await fetch(url(path))
  if (!response.ok) throw new Error(`${path}: ${response.status}`)
  return (await response.json()) as T
}

let index: Promise<LessonInfo[]> | undefined
export function lessonIndex(): Promise<LessonInfo[]> {
  return (index ??= json<{ lessons: LessonInfo[] }>('index.json')
    .then((i) => i.lessons)
    .catch((error) => {
      index = undefined
      throw error
    }))
}
export const loadLesson = (id: string) => json<Lesson>(`lessons/${id}.json`)
export { json as contentJson }
