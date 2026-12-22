import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { newCard, schedule } from '@/core/chess'
import { db } from '@/core/db'
import type { Card, Puzzle, ReviewGrade } from '@/core/types'
import { nowDays } from '@/lib/days'

/** Something to remember: a failed puzzle or a position of a repertoire. */
export interface StudyCard {
  id: string
  kind: 'puzzle' | 'opening'
  card: Card
  /** Puzzle rating, needed to find its data shard. */
  rating?: number
  /** Set for puzzles made from the user's own mistakes. */
  own?: Puzzle
  /** Opening cards: the position, the moves that count, and the line it is from. */
  fen?: string
  answer?: string
  /** The move that led to the position. */
  last?: string
  deck?: string
}

export interface LessonProgress {
  id: string
  step: number
  steps: number
  /** Share of exercises solved at the first attempt, 0–1. */
  score: number
  done: number | null
}

export const useStudy = defineStore('study', () => {
  const cards = ref<Record<string, StudyCard>>({})
  const lessons = ref<Record<string, LessonProgress>>({})
  const clock = ref(nowDays())

  async function load() {
    const [c, l] = await Promise.all([
      db.all<StudyCard>('cards').catch(() => []),
      db.all<LessonProgress>('lessons').catch(() => []),
    ])
    cards.value = Object.fromEntries(c.map((x) => [x.id, x]))
    lessons.value = Object.fromEntries(l.map((x) => [x.id, x]))
    setInterval(() => (clock.value = nowDays()), 60_000)
  }

  const due = (kind: StudyCard['kind'], deck?: string) =>
    Object.values(cards.value)
      .filter((c) => c.kind === kind && (!deck || c.deck === deck) && c.card.due <= clock.value)
      .sort((a, b) => a.card.due - b.card.due)
  const duePuzzles = computed(() => due('puzzle'))
  const dueOpenings = computed(() => due('opening'))

  function put(card: StudyCard) {
    cards.value = { ...cards.value, [card.id]: card }
    clock.value = nowDays()
    void db.put('cards', card)
  }

  /** Adds a card that is due straight away, unless it exists. */
  function add(card: Omit<StudyCard, 'card'>) {
    if (!cards.value[card.id]) put({ ...card, card: { ...newCard(), due: nowDays() } })
  }

  function addAll(list: Omit<StudyCard, 'card'>[]) {
    const fresh = list
      .filter((c) => !cards.value[c.id])
      .map((c) => ({ ...c, card: { ...newCard(), due: nowDays() } }))
    if (!fresh.length) return
    cards.value = { ...cards.value, ...Object.fromEntries(fresh.map((c) => [c.id, c])) }
    clock.value = nowDays()
    void db.putAll('cards', fresh)
  }

  function review(id: string, grade: ReviewGrade) {
    const entry = cards.value[id]
    if (entry) put({ ...entry, card: schedule(entry.card, grade, nowDays()) })
  }

  function remove(id: string) {
    const { [id]: _gone, ...rest } = cards.value
    cards.value = rest
    void db.remove('cards', id)
  }

  function saveLesson(progress: LessonProgress) {
    const before = lessons.value[progress.id]
    const merged = {
      ...progress,
      score: Math.max(progress.score, before?.done ? before.score : 0),
      done: progress.done ?? before?.done ?? null,
    }
    lessons.value = { ...lessons.value, [progress.id]: merged }
    void db.put('lessons', merged)
  }

  const lessonsDone = computed(() => Object.values(lessons.value).filter((l) => l.done).length)

  return { cards, lessons, lessonsDone, clock, load, due, duePuzzles, dueOpenings, add, addAll, review, remove, saveLesson }
})
