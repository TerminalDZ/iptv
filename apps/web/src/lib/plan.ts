import { computed, ref } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import { lessonIndex, type LessonInfo } from '@/content/lessons'
import { STAGES } from '@/content/stages'
import { dailyPlan } from '@/core/chess'
import { db } from '@/core/db'
import type { PlanTask, Skill } from '@/core/types'
import { useGames } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useSettings } from '@/stores/settings'
import { useStudy } from '@/stores/study'
import { dayNumber } from './days'

interface SavedPlan {
  day: number
  minutes: number
  tasks: PlanTask[]
}

const plan = ref<SavedPlan | null>(null)
const index = ref<LessonInfo[]>([])

/**
 * The next lesson: the first unfinished one of the learner's stage. Earlier
 * stages count as known once the level is established above them.
 */
export function nextLesson(lessons: LessonInfo[], done: (id: string) => boolean, stage: number): LessonInfo | undefined {
  const rank = (l: LessonInfo) => STAGES.findIndex((s) => s.id === l.stage)
  return lessons.find((l) => rank(l) >= stage && !done(l.id)) ?? lessons.find((l) => !done(l.id))
}

export function usePlan() {
  const profile = useProfile()
  const settings = useSettings()
  const study = useStudy()
  const games = useGames()

  const upcoming = computed(() => nextLesson(index.value, (id) => !!study.lessons[id]?.done, profile.stage))

  async function load() {
    index.value = await lessonIndex()
    await games.load()
    const today = dayNumber()
    plan.value ??= (await db.get<SavedPlan>('kv', 'plan')) ?? null
    if (plan.value?.day === today && plan.value.minutes === settings.minutes) return
    const lesson = upcoming.value
    const skills = Object.fromEntries(
      Object.entries(profile.skills).map(([k, v]) => [k, v.rating]),
    ) as Partial<Record<Skill, number>>
    plan.value = {
      day: today,
      minutes: settings.minutes,
      tasks: dailyPlan({
        rating: profile.level,
        minutes: settings.minutes,
        day: today,
        due_puzzles: study.duePuzzles.length,
        due_openings: study.dueOpenings.length,
        next_lesson: lesson?.id ?? null,
        lesson_minutes: lesson?.minutes ?? 0,
        unreviewed_games: games.list.filter((g) => !g.reviewed && g.mine).length,
        skills,
      }),
    }
    await db.put('kv', plan.value, 'plan')
  }

  /** Where a task happens. */
  function route(task: PlanTask): RouteLocationRaw {
    switch (task.kind) {
      case 'review_puzzles':
        return { path: '/puzzles/review', query: { count: task.count } }
      case 'review_openings':
        return '/openings/review'
      case 'lesson':
        return `/learn/${task.id}`
      case 'puzzles':
        return { path: '/puzzles/train', query: { themes: task.themes.join(','), count: task.count, plan: '1' } }
      case 'review_game': {
        const game = games.list.find((g) => !g.reviewed && g.mine) ?? games.list[0]
        return game ? `/games/${encodeURIComponent(game.id)}` : '/games'
      }
      case 'endgame':
        return '/endgames'
      case 'coordinates':
        return '/tools/coordinates'
      case 'play':
        return '/play'
    }
  }

  const tasks = computed(() =>
    (plan.value?.tasks ?? []).map((task) => ({
      ...task,
      route: route(task),
      lesson: task.kind === 'lesson' ? index.value.find((l) => l.id === task.id) : undefined,
      done: profile.today.done.includes(task.kind) || (task.kind === 'lesson' && !!study.lessons[task.id]?.done),
    })),
  )
  const minutesLeft = computed(() => tasks.value.filter((x) => !x.done).reduce((a, x) => a + x.minutes, 0))

  return { load, tasks, minutesLeft, upcoming, index }
}
