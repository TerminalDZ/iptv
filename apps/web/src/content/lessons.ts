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

export type LessonStep =
  | { type: 'text'; fen: string; text: Localized; arrows?: string[]; squares?: string[]; flip?: boolean }
  | { type: 'move'; fen: string; prompt: Localized; solution: string[]; alts?: string[]; hint?: Localized; success?: Localized; flip?: boolean }
  | { type: 'quiz'; fen?: string; question: Localized; options: { text: Localized; correct?: boolean; why?: Localized }[]; arrows?: string[]; squares?: string[]; flip?: boolean }
  | { type: 'squares'; fen: string; question: Localized; answer: string[]; why?: Localized; flip?: boolean }
  | { type: 'demo'; fen: string; intro?: Localized; moves: { san: string; note?: Localized; arrows?: string[] }[]; flip?: boolean }
  | { type: 'play'; fen: string; goal: 'win' | 'draw' | 'mate'; text: Localized; flip?: boolean }
  | { type: 'practice'; theme: string[]; rating: number; count: number; text?: Localized }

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
