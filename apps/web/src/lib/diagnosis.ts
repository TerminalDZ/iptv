import { ref } from 'vue'
import { insightsReport, performanceOf } from '@/core/chess'
import { Aborted } from '@/core/engine'
import type { GameFacts, InsightsReport } from '@/core/types'
import { t, tn } from '@/i18n'
import { useGames, type SavedGame } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useSettings } from '@/stores/settings'
import { onLichessScale } from './import'
import { analyseGame, factsOf } from './review'
import { toast } from './toast'

const RECENT = 30
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

/** What the user's own games say about their level. */
export function learnFromGames() {
  const games = useGames()
  const profile = useProfile()
  const reviewed = games.mine.filter((g) => g.accuracy).slice(0, RECENT)
  profile.games = reviewed.length
    ? { rating: Math.round(performanceOf(mean(reviewed.map((g) => g.accuracy![g.mine!])))), count: reviewed.length }
    : null
  const rated = games.mine
    .filter((g) => (g.source === 'chesscom' || g.source === 'lichess') && (g.mine === 'white' ? g.whiteElo : g.blackElo))
    .slice(0, RECENT)
  profile.site = rated.length < 5 ? null : {
    rating: Math.round(mean(rated.map((g) => onLichessScale(g.source, g.speed, (g.mine === 'white' ? g.whiteElo : g.blackElo)!)))),
    date: rated[0]!.date,
  }
  profile.save()
}

/** The latest `limit` reviewed games (0: all) seen together. */
export async function diagnose(limit: number): Promise<InsightsReport> {
  const games = useGames()
  const list = games.mine.filter((g) => g.reviewed).slice(0, limit || undefined)
  const facts = await Promise.all(list.map(async (g) => {
    const saved = await games.review(g.id)
    return saved ? factsOf(g, saved.review) : null
  }))
  return insightsReport(facts.filter((f): f is GameFacts => f !== null))
}

// Reviewing several games takes minutes, so the work goes on while the user
// looks at other pages.
const batch = ref<{ done: number; total: number; part: number } | null>(null)
let job: AbortController | undefined

export function useBatch() {
  const games = useGames()
  const profile = useProfile()
  const settings = useSettings()

  async function run(list: SavedGame[], onEach?: () => void) {
    if (batch.value || !list.length) return
    job = new AbortController()
    batch.value = { done: 0, total: list.length, part: 0 }
    const depth = Math.min(settings.reviewDepth, 13)
    try {
      for (const game of list) {
        const review = await analyseGame(game, {
          depth,
          signal: job.signal,
          onProgress: (a, b) => batch.value && (batch.value.part = a / b),
        })
        await games.saveReview(game, depth, review)
        profile.record({ reviews: 1 }, 'review_game')
        learnFromGames()
        batch.value = { ...batch.value, done: batch.value.done + 1, part: 0 }
        onEach?.()
      }
      toast(tn('games.reviewed', list.length))
    } catch (error) {
      if (!(error instanceof Aborted)) toast(t('error', { detail: String(error) }), true)
    } finally {
      batch.value = null
    }
  }
  return { batch, run, stop: () => job?.abort() }
}
