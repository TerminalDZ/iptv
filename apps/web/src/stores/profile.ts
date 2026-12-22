import { defineStore } from 'pinia'
import { computed, reactive, ref, toRefs } from 'vue'
import { newRating, rate, stageOf } from '@/core/chess'
import { db } from '@/core/db'
import type { Rating, Skill } from '@/core/types'
import { DAY, dayKey, dayNumber } from '@/lib/days'

export interface Placement {
  date: number
  rating: number
  /** Half-width of the 95 % interval. */
  margin: number
  tactics: number
  /** What the strongest Maia fit to the moves says; null without enough moves. */
  play: number | null
}

export interface Day {
  id: string
  seconds: number
  puzzles: number
  solved: number
  lessons: number
  games: number
  reviews: number
  /** Kinds of plan tasks finished that day. */
  done: string[]
}

const emptyDay = (id: string): Day => ({
  id, seconds: 0, puzzles: 0, solved: 0, lessons: 0, games: 0, reviews: 0, done: [],
})

const defaults = () => ({
  name: '',
  onboarded: false,
  /** Self-reported at the start, replaced by evidence as it comes in. */
  stated: 800,
  puzzle: newRating(1000, 350) as Rating,
  play: null as Rating | null,
  skills: {} as Partial<Record<Skill, Rating>>,
  /** Mean "played like" rating of the user's own reviewed games. */
  games: null as { rating: number; count: number } | null,
  /** Rating on Chess.com or Lichess according to the imported games. */
  site: null as { rating: number; date: number } | null,
  placement: null as Placement | null,
  bests: { rush3: 0, rush5: 0, survival: 0, streak: 0, coordinates: 0, naming: 0, vision: 0, squares: 0 },
  botsBeaten: [] as string[],
  endgames: {} as Record<string, number>,
  models: {} as Record<string, { score: number; of: number }>,
  puzzleHistory: [] as [day: number, rating: number][],
  levelHistory: [] as [day: number, rating: number][],
  achievements: {} as Record<string, number>,
  createdAt: Date.now(),
})
export type ProfileState = ReturnType<typeof defaults>
export type Best = keyof ProfileState['bests']

export const useProfile = defineStore('profile', () => {
  const state = reactive(defaults())
  const days = ref<Record<string, Day>>({})

  let saving: ReturnType<typeof setTimeout> | undefined
  function save() {
    clearTimeout(saving)
    saving = setTimeout(flush, 250)
  }
  async function flush() {
    clearTimeout(saving)
    await db.put('kv', { ...state }, 'profile')
  }

  async function load() {
    const saved = await db.get<Partial<ProfileState>>('kv', 'profile').catch(() => undefined)
    if (saved) Object.assign(state, saved, { bests: { ...state.bests, ...saved.bests } })
    const all = await db.all<Day>('activity').catch(() => [])
    days.value = Object.fromEntries(all.map((d) => [d.id, d]))
    addEventListener('pagehide', () => void flush())
  }

  /**
   * Every kind of evidence is a rating with an uncertainty; the level is their
   * precision-weighted mean. Puzzle ratings run above playing strength because
   * a puzzle announces that there is something to find, hence the offset.
   */
  const evidence = computed(() => {
    const list: { source: 'stated' | 'placement' | 'puzzles' | 'play' | 'games' | 'site'; rating: number; rd: number }[] = []
    if (state.placement) {
      const age = (Date.now() - state.placement.date) / DAY
      list.push({ source: 'placement', rating: state.placement.rating, rd: state.placement.margin / 2 + age * 1.5 })
    } else list.push({ source: 'stated', rating: state.stated, rd: 300 })
    if (state.puzzle.rd < 200) list.push({ source: 'puzzles', rating: state.puzzle.rating - 150, rd: state.puzzle.rd + 90 })
    if (state.play && state.play.rd < 200) list.push({ source: 'play', rating: state.play.rating, rd: state.play.rd + 30 })
    if (state.games) list.push({ source: 'games', rating: state.games.rating, rd: 60 + 300 / Math.sqrt(state.games.count) })
    if (state.site) list.push({ source: 'site', rating: state.site.rating, rd: 70 + ((Date.now() - state.site.date) / DAY) * 0.3 })
    return list
  })
  const level = computed(() => {
    const weights = evidence.value.map((e) => 1 / e.rd ** 2)
    const sum = weights.reduce((a, b) => a + b, 0)
    return Math.round(evidence.value.reduce((a, e, i) => a + e.rating * weights[i]!, 0) / sum)
  })
  const stage = computed(() => stageOf(level.value))
  const known = computed(() => evidence.value.some((e) => e.source !== 'stated'))

  const today = computed(() => days.value[dayKey()] ?? emptyDay(dayKey()))
  const active = (d?: Day) => !!d && (d.puzzles > 0 || d.lessons > 0 || d.games > 0 || d.reviews > 0)
  /** Consecutive days of training; today counts once something is done. */
  const streak = computed(() => {
    let n = 0
    let at = Date.now()
    if (!active(days.value[dayKey(at)])) at -= DAY
    while (active(days.value[dayKey(at)])) {
      n++
      at -= DAY
    }
    return n
  })

  function record(change: Partial<Omit<Day, 'id' | 'done'>>, done?: string) {
    const id = dayKey()
    const day = { ...(days.value[id] ?? emptyDay(id)) }
    for (const [k, v] of Object.entries(change) as [keyof typeof change, number][]) day[k] += v
    if (done && !day.done.includes(done)) day.done = [...day.done, done]
    days.value = { ...days.value, [id]: day }
    void db.put('activity', day)
    const last = state.levelHistory.at(-1)
    if (last?.[0] === dayNumber()) last[1] = level.value
    else if (known.value) state.levelHistory.push([dayNumber(), level.value])
    save()
  }

  /** Rated puzzle result; also moves the skills the puzzle belongs to. */
  function puzzleResult(rating: number, solved: boolean, skills: Skill[]) {
    state.puzzle = rate(state.puzzle, rating, 60, solved ? 1 : 0)
    for (const skill of skills) {
      const now = state.skills[skill] ?? newRating(state.puzzle.rating, 250)
      state.skills[skill] = rate(now, rating, 60, solved ? 1 : 0)
    }
    const point: [number, number] = [dayNumber(), Math.round(state.puzzle.rating)]
    if (state.puzzleHistory.at(-1)?.[0] === point[0]) state.puzzleHistory.pop()
    state.puzzleHistory.push(point)
    save()
  }

  function gameResult(opponent: number, score: number) {
    state.play = rate(state.play ?? newRating(level.value, 250), opponent, 60, score)
    save()
  }

  function best(kind: Best, value: number): boolean {
    if (value <= state.bests[kind]) return false
    state.bests[kind] = value
    save()
    return true
  }

  function place(result: Placement) {
    state.placement = result
    state.onboarded = true
    if (state.puzzle.rd > 200) state.puzzle = newRating(result.tactics, 150)
    save()
  }

  return {
    ...toRefs(state), days, today, streak, level, stage, evidence, known,
    load, save, flush, record, puzzleResult, gameResult, best, place,
  }
})
