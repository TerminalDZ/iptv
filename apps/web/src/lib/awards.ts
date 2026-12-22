import { watch } from 'vue'
import {
  BookMarked, Brain, CalendarCheck, CalendarDays, Castle, Compass, Crosshair, Crown, Eye, Flame, GraduationCap,
  Library, Medal, Microscope, Mountain, Rocket, ScanSearch, Scroll, Shield, Sparkles, Star, Swords, Target, Trophy,
} from '@lucide/vue'
import type { Component } from 'vue'
import { list, t, tn } from '@/i18n'
import { useGames } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useStudy } from '@/stores/study'
import { celebrate } from './motion'
import { sound } from './sound'
import { toast } from './toast'

interface Facts {
  lessons: number
  placed: number
  solved: number
  rush: number
  streak: number
  days: number
  reviews: number
  bots: number
  ends: number
  opens: number
  models: number
  level: number
}
type Kind = keyof Facts
export interface Award { id: string; kind: Kind; at: number; icon: Component }

export const AWARDS: Award[] = [
  { id: 'lesson1', kind: 'lessons', at: 1, icon: GraduationCap },
  { id: 'lesson25', kind: 'lessons', at: 25, icon: Library },
  { id: 'lesson75', kind: 'lessons', at: 75, icon: Scroll },
  { id: 'placed', kind: 'placed', at: 1, icon: Compass },
  { id: 'puzzle25', kind: 'solved', at: 25, icon: Eye },
  { id: 'puzzle250', kind: 'solved', at: 250, icon: Crosshair },
  { id: 'puzzle1000', kind: 'solved', at: 1000, icon: Brain },
  { id: 'rush20', kind: 'rush', at: 20, icon: Rocket },
  { id: 'streak25', kind: 'streak', at: 25, icon: Target },
  { id: 'days3', kind: 'days', at: 3, icon: CalendarCheck },
  { id: 'days7', kind: 'days', at: 7, icon: CalendarDays },
  { id: 'days30', kind: 'days', at: 30, icon: Flame },
  { id: 'review1', kind: 'reviews', at: 1, icon: ScanSearch },
  { id: 'review20', kind: 'reviews', at: 20, icon: Microscope },
  { id: 'bot1', kind: 'bots', at: 1, icon: Swords },
  { id: 'bot6', kind: 'bots', at: 6, icon: Shield },
  { id: 'end5', kind: 'ends', at: 5, icon: Castle },
  { id: 'end25', kind: 'ends', at: 25, icon: Crown },
  { id: 'open20', kind: 'opens', at: 20, icon: BookMarked },
  { id: 'open150', kind: 'opens', at: 150, icon: Mountain },
  { id: 'model1', kind: 'models', at: 1, icon: Sparkles },
  { id: 'level1400', kind: 'level', at: 1400, icon: Star },
  { id: 'level1800', kind: 'level', at: 1800, icon: Medal },
  { id: 'level2100', kind: 'level', at: 2100, icon: Trophy },
]

const COUNTED: Kind[] = ['lessons', 'reviews', 'bots']
export const howTo = (a: Award) =>
  COUNTED.includes(a.kind) ? tn(`award.how.${a.kind}` as 'award.how.lessons', a.at) : t(`award.how.${a.kind}` as 'award.how.solved', { n: a.at })

export function useAwards() {
  const profile = useProfile()
  const study = useStudy()
  const games = useGames()
  const facts = (): Facts => ({
    lessons: study.lessonsDone,
    placed: profile.placement ? 1 : 0,
    solved: Object.values(profile.days).reduce((n, d) => n + d.solved, 0),
    rush: profile.bests.rush3,
    streak: profile.bests.streak,
    days: profile.streak,
    reviews: games.mine.filter((g) => g.reviewed).length,
    bots: profile.botsBeaten.length,
    ends: Object.values(profile.endgames).filter((n) => n === 2).length,
    opens: Object.values(study.cards).filter((c) => c.kind === 'opening' && c.card.reps > 0).length,
    models: Object.keys(profile.models).length,
    // Without evidence the level is only what the user said.
    level: profile.known ? profile.level : 0,
  })
  const progress = (a: Award) => Math.min(1, facts()[a.kind] / a.at)

  /** Watches the numbers and celebrates each new achievement once. */
  function follow() {
    watch(
      () => {
        const now = facts()
        return AWARDS.filter((a) => now[a.kind] >= a.at && !profile.achievements[a.id])
      },
      (fresh) => {
        if (!fresh.length) return
        for (const a of fresh) profile.achievements[a.id] = Date.now()
        // One message, however many come at once.
        toast(t('me.awardNew', { name: list(fresh.map((a) => t(`award.${a.id}` as 'award.placed'))) }))
        profile.save()
        sound('fanfare')
        celebrate()
      },
      { immediate: true },
    )
  }
  return { progress, follow }
}
