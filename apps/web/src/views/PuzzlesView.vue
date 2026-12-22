<script setup lang="ts">
import { Flame, RotateCcw, Target, Timer, TimerOff, Zap } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import LineChart from '@/components/LineChart.vue'
import { themeAbout, themeName, THEME_GROUPS } from '@/content/themes'
import { puzzles } from '@/core/chess'
import { number, t, tn } from '@/i18n'
import { DAY } from '@/lib/days'
import { useProfile } from '@/stores/profile'
import { useStudy } from '@/stores/study'

const profile = useProfile()
const study = useStudy()
const rating = computed(() => Math.round(profile.puzzle.rating))
const history = computed(() => profile.puzzleHistory.map(([d, r]) => ({ x: d * DAY, y: r })))
const solved = computed(() => Object.values(profile.days).reduce((a, d) => a + d.solved, 0))
const tried = computed(() => Object.values(profile.days).reduce((a, d) => a + d.puzzles, 0))
const failed = ref('')
onMounted(() => puzzles().then((l) => l.ensure(rating.value - 100, rating.value + 100)).catch((e) => (failed.value = String(e))))
</script>

<template>
  <div class="page">
    <header class="page-head"><h1>{{ t('nav.puzzles') }}</h1></header>
    <p v-if="failed" role="alert">{{ t('error', { detail: failed }) }}</p>
    <div class="modes">
      <RouterLink to="/puzzles/train" class="card main">
        <Target :size="34" aria-hidden="true" />
        <div><h2>{{ t('puzzle.train') }}</h2><p>{{ t('puzzle.trainNote') }}</p></div>
        <b class="num">{{ number(rating) }}</b>
      </RouterLink>
      <RouterLink to="/puzzles/review" class="card review" :class="{ due: study.duePuzzles.length }">
        <RotateCcw :size="28" aria-hidden="true" /><h2>{{ t('puzzle.review') }}</h2>
        <p>{{ study.duePuzzles.length ? tn('puzzle.due', study.duePuzzles.length) : t('puzzle.nothingDue') }}</p>
      </RouterLink>
      <RouterLink :to="{ path: '/puzzles/rush', query: { mode: 'rush3' } }" class="card"><Zap :size="28" /><h2>{{ t('puzzle.rush3') }}</h2><p>{{ t('puzzle.best', { n: profile.bests.rush3 }) }}</p></RouterLink>
      <RouterLink :to="{ path: '/puzzles/rush', query: { mode: 'rush5' } }" class="card"><Timer :size="28" /><h2>{{ t('puzzle.rush5') }}</h2><p>{{ t('puzzle.best', { n: profile.bests.rush5 }) }}</p></RouterLink>
      <RouterLink :to="{ path: '/puzzles/rush', query: { mode: 'survival' } }" class="card"><TimerOff :size="28" /><h2>{{ t('puzzle.survival') }}</h2><p>{{ t('puzzle.best', { n: profile.bests.survival }) }}</p></RouterLink>
      <RouterLink :to="{ path: '/puzzles/rush', query: { mode: 'streak' } }" class="card"><Flame :size="28" /><h2>{{ t('puzzle.streak') }}</h2><p>{{ t('puzzle.best', { n: profile.bests.streak }) }}</p></RouterLink>
    </div>

    <section v-if="history.length > 1" class="card chart">
      <header class="row between wrap"><h2>{{ t('puzzle.progress') }}</h2><p class="muted">{{ t('puzzle.solvedOf', { solved, tried }) }}</p></header>
      <LineChart :points="history" :label="t('puzzle.progress')" />
    </section>

    <section v-for="g in THEME_GROUPS" :key="g.id" class="group">
      <h2>{{ t(`themes.${g.id}`) }}</h2>
      <div class="themes">
        <RouterLink v-for="(_, id) in g.themes" :key="id" :to="{ path: '/puzzles/train', query: { themes: id } }"><b>{{ themeName(id) }}</b><span>{{ themeAbout(id) }}</span></RouterLink>
      </div>
    </section>
  </div>
</template>

<style scoped>
.modes { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.modes .card { display: grid; gap: 4px; align-content: start; }
.modes h2 { font-size: 19px; margin-top: 8px; }
.modes p { color: var(--ink-2); }
.modes svg { color: var(--glaze); }
.modes .main { grid-column: span 3; grid-template-columns: auto 1fr auto; align-content: center; align-items: center; gap: 20px; background: var(--clay); color: var(--on-clay); padding: 26px; }
.main:hover { background: color-mix(in oklab, var(--clay), #fff 12%); }
.main h2 { font-size: 27px; margin: 0; }
.main p, .main svg { color: inherit; }
.main b { font: 800 40px var(--display); }
.due { background: var(--glaze-soft); }
.chart { margin-top: 16px; }
.group { margin-top: 34px; }
.group h2 { margin-bottom: 12px; font-size: 21px; }
.themes { display: grid; gap: 8px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); }
.themes a { display: grid; align-content: start; gap: 2px; padding: 12px 15px; border-radius: 12px; background: var(--panel); text-decoration: none; }
.themes a:hover { background: var(--panel-2); }
.themes b { font-weight: 600; }
.themes span { font-size: 14px; color: var(--ink-3); line-height: 1.5; }
@media (max-width: 900px) { .modes { grid-template-columns: repeat(2, minmax(0, 1fr)); } .modes .main { grid-column: span 2; } .review { grid-column: span 2; } }
@media (max-width: 480px) { .modes .main { grid-template-columns: 1fr auto; padding: 20px; } .main > svg { display: none; } .main h2 { font-size: 22px; } .main b { font-size: 30px; } }
</style>
