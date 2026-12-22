import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { db } from '@/core/db'
import type { Color, Review } from '@/core/types'

export type Source = 'chesscom' | 'lichess' | 'pgn' | 'firzan'

export interface SavedGame {
  id: string
  source: Source
  url?: string
  /** Milliseconds; 0 when the source gives no date. */
  date: number
  white: string
  black: string
  whiteElo: number | null
  blackElo: number | null
  result: '1-0' | '0-1' | '1/2-1/2' | '*'
  /** Which side the user played, if known. */
  mine: Color | null
  speed: string
  /** Base seconds and increment. */
  time: [number, number] | null
  opening: string
  startFen: string
  moves: string[]
  clocks: (number | null)[]
  reviewed: boolean
  accuracy?: { white: number; black: number }
}

/** Kept apart from the game so that lists load quickly. */
export interface SavedReview {
  depth: number
  review: Review
}

export const useGames = defineStore('games', () => {
  const list = ref<SavedGame[]>([])
  let loading: Promise<void> | undefined

  const load = () =>
    (loading ??= db.all<SavedGame>('games').then((games) => {
      list.value = games.sort((a, b) => b.date - a.date)
    }))

  /** Adds new games and returns how many were new. */
  async function add(games: SavedGame[]): Promise<number> {
    await load()
    const known = new Set(list.value.map((g) => g.id))
    const fresh = games.filter((g) => !known.has(g.id) && g.moves.length > 0)
    if (fresh.length) {
      await db.putAll('games', fresh)
      list.value = [...fresh, ...list.value].sort((a, b) => b.date - a.date)
    }
    return fresh.length
  }

  async function saveReview(game: SavedGame, depth: number, review: Review) {
    const updated = { ...game, reviewed: true, accuracy: { white: review.white.accuracy, black: review.black.accuracy } }
    await db.put('kv', { depth, review } satisfies SavedReview, `review:${game.id}`)
    await db.put('games', updated)
    list.value = list.value.map((g) => (g.id === game.id ? updated : g))
  }

  /** Records which side the user played when the names did not tell. */
  async function claim(game: SavedGame, mine: Color): Promise<SavedGame> {
    const updated = { ...game, mine }
    await db.put('games', updated)
    list.value = list.value.map((g) => (g.id === game.id ? updated : g))
    return updated
  }

  const review = (id: string) => db.get<SavedReview>('kv', `review:${id}`)

  async function remove(ids: string[]) {
    const gone = new Set(ids)
    for (const id of ids) {
      await db.remove('games', id)
      await db.remove('kv', `review:${id}`)
    }
    list.value = list.value.filter((g) => !gone.has(g.id))
  }

  const get = (id: string) => list.value.find((g) => g.id === id)
  const mine = computed(() => list.value.filter((g) => g.mine))

  return { list, mine, load, add, claim, saveReview, review, remove, get }
})
