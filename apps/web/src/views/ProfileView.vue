<script setup lang="ts">
import { Compass, Flame, Lock } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import CoachFigure from '@/components/CoachFigure.vue'
import CountUp from '@/components/CountUp.vue'
import LineChart from '@/components/LineChart.vue'
import { BOTS } from '@/content/bots'
import { lessonIndex } from '@/content/lessons'
import { STAGES } from '@/content/stages'
import type { Skill } from '@/core/types'
import { date, number, pick, t, tn } from '@/i18n'
import { AWARDS, howTo, useAwards } from '@/lib/awards'
import { DAY, dayKey } from '@/lib/days'
import { vRise } from '@/lib/motion'
import { useGames } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useStudy } from '@/stores/study'

const profile = useProfile()
const study = useStudy()
const games = useGames()
const { progress } = useAwards()
const lessons = ref(0)
onMounted(async () => {
  void games.load()
  lessons.value = (await lessonIndex().catch(() => [])).length
})

const stage = computed(() => STAGES[profile.stage]!)
const next = computed(() => STAGES[profile.stage + 1])
const climbed = computed(() => (next.value ? Math.max(0, Math.min(1, (profile.level - stage.value.from) / (next.value.from - stage.value.from))) : 1))
const trust = computed(() => {
  const w = profile.evidence.map((e) => 1 / e.rd ** 2)
  const sum = w.reduce((a, b) => a + b, 0)
  return profile.evidence.map((e, i) => ({ ...e, share: w[i]! / sum })).sort((a, b) => b.share - a.share)
})
const points = (list: [number, number][]) => list.map(([day, y]) => ({ x: day * DAY, y }))
const skills = computed(() => {
  const list = Object.entries(profile.skills) as [Skill, { rating: number; rd: number }][]
  const all = list.map(([, r]) => r.rating)
  const [low, high] = [Math.min(...all) - 120, Math.max(...all) + 60]
  return list.sort((a, b) => b[1].rating - a[1].rating).map(([skill, r]) => ({ skill, rating: Math.round(r.rating), width: ((r.rating - low) / (high - low)) * 100 }))
})
const solved = computed(() => Object.values(profile.days).reduce((n, d) => n + d.solved, 0))
const count = (id: string) => {
  const d = profile.days[id]
  return d ? d.puzzles + d.lessons + d.games + d.reviews : 0
}
// Twenty-six weeks; each column runs from the first day of the week downwards.
const weeks = computed(() => {
  const today = new Date()
  const start = Date.now() - ((today.getDay() + 6) % 7) * DAY - 25 * 7 * DAY
  return Array.from({ length: 26 }, (_, w) => Array.from({ length: 7 }, (_, d) => {
    const at = start + (w * 7 + d) * DAY
    const n = count(dayKey(at))
    return { at, n, future: at > Date.now() + 1000, heat: n === 0 ? 0 : n < 5 ? 1 : n < 15 ? 2 : n < 40 ? 3 : 4 }
  }))
})
const hovered = ref<{ at: number; n: number } | null>(null)
</script>

<template>
  <div class="page">
    <section class="top">
      <CoachFigure :size="118" mood="proud" class="who" />
      <div class="lvl">
        <h1>{{ profile.name || t('me.title') }}</h1>
        <p class="rating"><CountUp :value="profile.level" /></p>
        <p class="stage">{{ pick(stage.name) }}</p>
      </div>
      <div class="climb">
        <ol aria-hidden="true"><li v-for="(s, i) in STAGES" :key="s.id" :class="{ past: i < profile.stage, here: i === profile.stage }" :style="{ height: `${30 + i * 11.5}%` }"><i v-if="i === profile.stage" :style="{ height: `${climbed * 100}%` }" /></li></ol>
        <p>{{ next ? t('me.toNext', { n: Math.max(1, next.from - profile.level), stage: pick(next.name) }) : t('me.top') }}</p>
      </div>
      <RouterLink to="/welcome?test=1" class="btn test"><Compass :size="19" />{{ t(profile.placement ? 'me.retest' : 'me.test') }}</RouterLink>
    </section>

    <section v-rise class="figures">
      <div><dt>{{ t('me.streak') }}</dt><dd><Flame :size="26" :class="{ lit: profile.streak }" aria-hidden="true" /><CountUp :value="profile.streak" /></dd></div>
      <div><dt>{{ t('me.lessons') }}</dt><dd><CountUp :value="study.lessonsDone" /><small v-if="lessons">/ {{ number(lessons) }}</small></dd></div>
      <div><dt>{{ t('me.solved') }}</dt><dd><CountUp :value="solved" /></dd></div>
      <div><dt>{{ t('me.beaten') }}</dt><dd><CountUp :value="profile.botsBeaten.length" /><small>/ {{ number(BOTS.length) }}</small></dd></div>
    </section>

    <div class="cols">
      <section class="card">
        <h2>{{ t('me.how') }}</h2><p class="muted small">{{ t('me.howNote') }}</p>
        <ul class="trust">
          <li v-for="e in trust" :key="e.source"><span>{{ t(`me.from.${e.source}`) }}</span><b class="num">{{ number(Math.round(e.rating)) }}</b><i><u :style="{ width: `${e.share * 100}%` }" /></i></li>
        </ul>
      </section>
      <section class="card">
        <h2>{{ t('me.skills') }}</h2>
        <p v-if="!skills.length" class="muted">{{ t('me.skillsLater') }}</p>
        <ul v-else class="trust skills">
          <li v-for="s in skills" :key="s.skill"><span>{{ t(`skill.${s.skill}`) }}</span><b class="num">{{ number(s.rating) }}</b><i><u :style="{ width: `${s.width}%` }" /></i></li>
        </ul>
      </section>
      <section class="card">
        <h2>{{ t('me.levelChart') }}</h2>
        <LineChart v-if="profile.levelHistory.length > 1" :points="points(profile.levelHistory)" :label="t('me.levelChart')" />
        <p v-else class="muted later">{{ t('me.chartLater') }}</p>
      </section>
      <section class="card">
        <h2>{{ t('me.puzzleChart') }}</h2>
        <LineChart v-if="profile.puzzleHistory.length > 1" :points="points(profile.puzzleHistory)" :label="t('me.puzzleChart')" />
        <p v-else class="muted later">{{ t('me.chartLater') }}</p>
      </section>
    </div>

    <section class="card">
      <div class="row between wrap"><h2>{{ t('me.activity') }}</h2><p class="muted small" aria-live="polite">{{ hovered ? `${date(hovered.at)}: ${tn('me.done', hovered.n)}` : tn('days', Object.keys(profile.days).length) }}</p></div>
      <div class="heat" @pointerleave="hovered = null">
        <div v-for="(week, w) in weeks" :key="w"><i v-for="d in week" :key="d.at" :class="[`h${d.heat}`, { future: d.future }]" @pointerenter="hovered = d" @click="hovered = d" /></div>
      </div>
      <p class="legend small faint">{{ t('me.less') }} <i v-for="n in 5" :key="n" :class="`h${n - 1}`" /> {{ t('me.more') }}</p>
    </section>

    <section class="awards">
      <h2>{{ t('me.awards') }} <span class="num faint">{{ number(Object.keys(profile.achievements).length) }} / {{ number(AWARDS.length) }}</span></h2>
      <ul v-rise>
        <li v-for="a in AWARDS" :key="a.id" :class="{ won: profile.achievements[a.id] }">
          <span class="medal"><component :is="a.icon" :size="27" /><Lock v-if="!profile.achievements[a.id]" :size="14" class="lock" /></span>
          <div><b>{{ t(`award.${a.id}` as 'award.placed') }}</b><p class="small">{{ profile.achievements[a.id] ? date(profile.achievements[a.id]!) : howTo(a) }}</p>
            <div v-if="!profile.achievements[a.id] && progress(a) > 0" class="bar"><i :style="{ width: `${progress(a) * 100}%` }" /></div></div>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
.top { display: grid; grid-template-columns: auto auto minmax(0, 1fr); align-items: center; gap: 12px 30px; padding: 26px 30px; border-radius: 24px; background: var(--panel); position: relative; }
.top h1 { font-size: 21px; color: var(--ink-2); }
.rating { font: 800 clamp(64px, 8vw, 96px)/1 var(--display); color: var(--sun); }
.stage { font: 700 22px var(--display); }
.climb { justify-self: end; width: min(100%, 420px); }
.climb ol { display: flex; align-items: end; gap: 6px; height: 118px; }
.climb li { flex: 1; border-radius: 8px; background: var(--panel-3); position: relative; overflow: hidden; }
.climb .past { background: var(--glaze); }
.climb li i { position: absolute; inset: auto 0 0; background: var(--clay); min-height: 8px; }
.climb p { margin-top: 10px; font-weight: 500; color: var(--ink-2); font-size: 15.5px; }
.test { grid-column: 1 / -1; justify-self: start; }
.figures { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; margin-block: 16px; }
.figures > div { background: var(--panel); border-radius: 18px; padding: 15px 20px; }
.figures dt { font-size: 14px; color: var(--ink-3); }
.figures dd { margin: 0; display: flex; align-items: center; gap: 8px; font: 700 34px/1.3 var(--display); }
.figures small { font-size: 18px; color: var(--ink-3); }
.figures svg { color: var(--ink-3); } .figures .lit { color: var(--clay); }
.cols { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 16px; margin-bottom: 16px; }
.card h2, .awards h2 { font-size: 21px; }
.trust { display: grid; gap: 14px; margin-top: 16px; }
.trust li { display: grid; grid-template-columns: 1fr auto; gap: 5px 12px; }
.trust b { font-size: 17px; }
.trust i { grid-column: 1 / -1; height: 9px; border-radius: 4px; background: var(--panel-3); }
.trust u { display: block; height: 100%; min-width: 6px; border-radius: 4px; background: var(--glaze); transition: width 0.6s; }
.later { padding: 40px 0; text-align: center; }
.heat { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 4px; margin: 16px 0 12px; max-width: 900px; direction: ltr; }
.heat > div { display: grid; gap: 4px; }
.heat i, .legend i { aspect-ratio: 1; border-radius: 22%; display: block; }
.legend { display: flex; align-items: center; gap: 5px; }
.legend i { width: 15px; }
.h0 { background: var(--panel-3); } .h1 { background: color-mix(in oklab, var(--glaze) 34%, var(--panel-3)); } .h2 { background: color-mix(in oklab, var(--glaze) 58%, var(--panel-3)); } .h3 { background: color-mix(in oklab, var(--glaze) 80%, var(--panel-3)); } .h4 { background: var(--glaze); }
.future { visibility: hidden; }
.awards { margin-top: 30px; }
.awards ul { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 10px; margin-top: 14px; }
.awards li { display: flex; align-items: center; gap: 14px; padding: 14px; border-radius: 16px; background: var(--panel); }
.awards li > div { flex: 1; min-width: 0; }
.awards p { color: var(--ink-3); }
.awards li:not(.won) b { color: var(--ink-2); }
.awards .bar { height: 6px; margin-top: 7px; }
/* An eight-pointed star of Moroccan tiling: two squares turned against each other. */
.medal { position: relative; width: 56px; height: 56px; flex: none; display: grid; place-items: center; isolation: isolate; color: var(--ink-3); }
.medal::before, .medal::after { content: ''; position: absolute; inset: 7px; z-index: -1; background: var(--panel-3); border-radius: 5px; transition: rotate 0.6s; }
.medal::after { rotate: 45deg; }
.won .medal { color: #2b1c00; }
.won .medal::before, .won .medal::after { background: var(--sun); }
.won:hover .medal::before { rotate: 45deg; } .won:hover .medal::after { rotate: 90deg; }
.lock { position: absolute; inset-inline-end: 0; bottom: 2px; color: var(--ink-3); }
@media (max-width: 860px) { .top { grid-template-columns: auto minmax(0, 1fr); padding: 20px; gap: 16px 20px; } .climb { grid-column: 1 / -1; width: 100%; } .cols { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 640px) { .figures { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; } .figures > div { padding: 12px 15px; } .heat { gap: 2px; } .heat > div { gap: 2px; } .heat > div:nth-child(-n + 8) { display: none; } .who { width: 84px; height: auto; } .test { width: 100%; } }
</style>
