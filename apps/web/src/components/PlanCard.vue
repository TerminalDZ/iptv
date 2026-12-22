<script setup lang="ts">
import { BookOpen, Check, Crown, Flame, GraduationCap, Grid3x3, Puzzle, RotateCcw, ScanSearch, Swords } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import CoachFigure from './CoachFigure.vue'
import { STAGES } from '@/content/stages'
import type { PlanTask } from '@/core/types'
import { number, pick, t, tn } from '@/i18n'
import { usePlan } from '@/lib/plan'
import { useProfile } from '@/stores/profile'

const profile = useProfile()
const { load, tasks, minutesLeft } = usePlan()
const failed = ref('')
onMounted(() => load().catch((e) => (failed.value = String(e))))

const icons = {
  review_puzzles: RotateCcw, review_openings: BookOpen, lesson: GraduationCap, puzzles: Puzzle,
  review_game: ScanSearch, endgame: Crown, coordinates: Grid3x3, play: Swords,
}
const next = computed(() => tasks.value.find((x) => !x.done))
const stage = computed(() => STAGES[profile.stage]!)

function title(task: PlanTask & { lesson?: { title: Record<'en' | 'fr' | 'ar', string> } }): string {
  switch (task.kind) {
    case 'lesson': return task.lesson ? pick(task.lesson.title) : t('nav.learn')
    case 'puzzles': return t('plan.puzzles', { skill: t(`skill.${task.skill}`) })
    case 'review_puzzles': return tn('plan.review_puzzles', task.count)
    case 'review_openings': return tn('plan.review_openings', task.count)
    default: return t(`plan.${task.kind}`)
  }
}
</script>

<template>
  <div class="plan">
    <header>
      <CoachFigure :mood="next ? 'calm' : 'proud'" :size="80" />
      <div>
        <p class="muted">{{ profile.name ? t('home.welcomeBack', { name: profile.name }) : t('home.welcome') }}</p>
        <h1>{{ next || !tasks.length ? t('home.today') : t('home.todayDone') }}</h1>
      </div>
    </header>
    <p v-if="failed" role="alert">{{ t('error', { detail: failed }) }}</p>
    <ol>
      <li v-for="task in tasks" :key="task.kind">
        <RouterLink :to="task.route" :class="{ done: task.done, now: task === next }">
          <span class="dot"><Check v-if="task.done" :size="20" :stroke-width="3" /><component :is="icons[task.kind]" v-else :size="20" /></span>
          <span class="grow">{{ title(task) }}</span>
          <span class="faint small">{{ tn('minutes', task.minutes) }}</span>
        </RouterLink>
      </li>
    </ol>
    <RouterLink v-if="next" :to="next.route" class="btn primary big">{{ t(tasks.some((x) => x.done) ? 'continue' : 'start') }}</RouterLink>
    <dl>
      <RouterLink to="/profile"><dt>{{ t('home.level') }}</dt><dd><b class="num">{{ number(profile.level) }}</b> {{ pick(stage.name) }}</dd></RouterLink>
      <RouterLink to="/profile"><dt>{{ t('home.streak') }}</dt><dd><Flame :size="20" aria-hidden="true" /> <b class="num">{{ tn('days', profile.streak) }}</b></dd></RouterLink>
      <div v-if="next"><dt class="sr">{{ t('home.today') }}</dt><dd class="muted">{{ t('home.left', { time: tn('minutes', minutesLeft) }) }}</dd></div>
    </dl>
  </div>
</template>

<style scoped>
.plan { display: grid; gap: 18px; }
header { display: flex; align-items: center; gap: 16px; }
h1 { font-size: clamp(28px, 3.4vw, 42px); }
ol { display: grid; gap: 6px; }
li a { display: flex; align-items: center; gap: 14px; min-height: 58px; padding: 8px 18px 8px 12px; border-radius: 14px; background: var(--panel); text-decoration: none; font-weight: 500; }
[dir='rtl'] li a { padding: 8px 12px 8px 18px; }
li a:hover { background: var(--panel-2); }
li a.now { background: var(--panel-3); }
.dot { width: 40px; height: 40px; border-radius: 11px; display: grid; place-items: center; background: var(--glaze-soft); color: var(--glaze); flex: none; }
.now .dot { background: var(--clay); color: var(--on-clay); }
.done .dot { background: var(--good); color: #06281a; }
.done .grow { color: var(--ink-3); }
dl { display: flex; flex-wrap: wrap; gap: 8px 30px; margin: 0; }
dl > * { text-decoration: none; }
dl > div { align-self: end; }
dt { font-size: 14px; color: var(--ink-3); }
dd { margin: 0; display: flex; align-items: center; gap: 7px; font-weight: 500; }
dd b { font: 700 21px var(--display); }
dd svg { color: var(--clay); }
</style>
