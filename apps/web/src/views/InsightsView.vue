<script setup lang="ts">
import { ArrowRight, Dumbbell, GraduationCap } from '@lucide/vue'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import CoachFigure from '@/components/CoachFigure.vue'
import CoachSays from '@/components/CoachSays.vue'
import CountUp from '@/components/CountUp.vue'
import ImportPanel from '@/components/ImportPanel.vue'
import { lessonIndex, type LessonInfo } from '@/content/lessons'
import { STAGES } from '@/content/stages'
import type { InsightsReport, Phase, Skill, Weakness } from '@/core/types'
import { number, percent, pick, t, tn } from '@/i18n'
import { diagnose, useBatch } from '@/lib/diagnosis'
import { vRise } from '@/lib/motion'
import { openingName } from '@/lib/openings'
import { useGames } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useStudy } from '@/stores/study'

const games = useGames()
const profile = useProfile()
const study = useStudy()
const { batch, run, stop } = useBatch()
const report = shallowRef<InsightsReport | null>(null)
const lessons = ref<LessonInfo[]>([])
const range = ref(30)
const ready = ref(false)
const failure = ref('')
const waiting = computed(() => games.mine.filter((g) => !g.reviewed))
const reviewed = computed(() => games.mine.length - waiting.value.length)

async function refresh() {
  try {
    report.value = reviewed.value ? await diagnose(range.value) : null
  } catch (error) {
    failure.value = String(error)
  }
}
onMounted(async () => {
  void lessonIndex().then((l) => (lessons.value = l)).catch(() => {})
  await games.load()
  await refresh()
  ready.value = true
})
watch([range, reviewed], refresh)

const worst = computed(() => report.value?.weaknesses.slice(0, 6) ?? [])
const top = computed(() => worst.value[0])
const share = (w: Weakness) => `${(w.cost / (top.value?.cost || 1)) * 100}%`

function training(skill: Skill, themes: string[]): RouteLocationRaw {
  if (skill === 'openings') return '/openings'
  if (skill === 'endgames') return '/endgames'
  if (skill === 'time_management') return { path: '/puzzles/rush', query: { mode: 'rush3' } }
  return { path: '/puzzles/train', query: { themes: themes.join(','), count: 10 } }
}
/** The first open lesson about the weakness, at the learner's stage or above. */
function lessonFor(skill: Skill): LessonInfo | undefined {
  const rank = (l: LessonInfo) => STAGES.findIndex((s) => s.id === l.stage)
  const open = lessons.value.filter((l) => l.skill === skill && !study.lessons[l.id]?.done)
  return open.find((l) => rank(l) >= profile.stage) ?? open.at(-1)
}
const example = ([id, ply]: [string, number]) => ({ path: `/games/${encodeURIComponent(id)}`, query: { ply } })

const causes = computed(() => {
  const list = Object.entries(report.value?.causes ?? {}).filter(([k]) => k !== 'bad.better' && k !== 'bad.better_because')
  return list.sort((a, b) => b[1] - a[1]).slice(0, 7)
})
const phases = computed(() => (['opening', 'middlegame', 'endgame'] as Phase[]).filter((p) => report.value?.phases[p] !== undefined))
const seconds = (n: number) => number(n, n < 10 ? 1 : 0)
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div><h1>{{ t('dia.title') }}</h1><p>{{ t('dia.sub') }}</p></div>
      <div v-if="reviewed > 10" class="segmented range" role="group">
        <button v-for="n in [10, 30, 0]" :key="n" :aria-pressed="range === n" @click="range = n">{{ n ? t('dia.last', { n }) : t('dia.all') }}</button>
      </div>
    </header>
    <p v-if="failure" role="alert">{{ t('error', { detail: failure }) }}</p>

    <div v-if="ready && !games.mine.length" class="first"><CoachSays :text="t('dia.empty')" /><ImportPanel /></div>
    <template v-else-if="ready">
      <div v-if="batch" class="card row wrap job" role="status">
        <p class="grow">{{ t('dia.working', { n: Math.min(batch.done + 1, batch.total), total: batch.total }) }}</p>
        <div class="bar grow"><i :style="{ width: `${((batch.done + batch.part) / batch.total) * 100}%` }" /></div>
        <button class="btn small" @click="stop">{{ t('dia.stop') }}</button>
      </div>
      <div v-else-if="waiting.length" class="card row wrap job">
        <p class="grow">{{ tn('dia.waiting', waiting.length) }}</p>
        <button class="btn small glaze" @click="run(waiting.slice(0, 20))">{{ tn('dia.analyse', Math.min(20, waiting.length)) }}</button>
      </div>

      <template v-if="report">
        <section v-if="top" class="verdict">
          <CoachFigure :size="128" mood="think" />
          <div>
            <p class="over">{{ t('dia.costs') }}</p>
            <h2>{{ t(`skill.${top.skill}`) }}</h2>
            <p>{{ t(`advice.${top.skill}`) }}</p>
            <div class="row wrap">
              <RouterLink :to="training(top.skill, top.themes)" class="btn"><Dumbbell :size="19" />{{ t('dia.train') }}</RouterLink>
              <RouterLink v-if="lessonFor(top.skill)" :to="`/learn/${lessonFor(top.skill)!.id}`" class="btn"><GraduationCap :size="19" />{{ t('dia.lesson', { title: pick(lessonFor(top.skill)!.title) }) }}</RouterLink>
            </div>
          </div>
        </section>
        <p v-if="report.total.games < 10" class="muted few">{{ tn('dia.few', report.total.games) }}</p>

        <section v-rise class="figures">
          <div><dt>{{ t('dia.accuracy') }}</dt><dd><CountUp :value="report.total.accuracy" :format="(n) => percent(n, 1)" /></dd></div>
          <div><dt>{{ t('dia.like') }}</dt><dd><CountUp :value="report.performance" /></dd></div>
          <div><dt>{{ t('dia.score') }}</dt><dd><CountUp :value="report.total.score" :format="(n) => percent(n)" /></dd></div>
          <div class="wide">
            <dt>{{ t('dia.record') }}</dt>
            <dd class="record"><i class="won" :style="{ flex: report.total.wins }" /><i class="drawn" :style="{ flex: report.total.draws }" /><i class="lost" :style="{ flex: report.total.losses }" /></dd>
            <p class="num">{{ number(report.total.wins) }} – {{ number(report.total.draws) }} – {{ number(report.total.losses) }}</p>
          </div>
        </section>

        <div class="cols">
          <section class="card">
            <h2>{{ t('dia.costs') }}</h2><p class="muted small">{{ t('dia.costNote') }}</p>
            <ol v-rise class="costs">
              <li v-for="w in worst" :key="w.skill">
                <div class="row between"><b>{{ t(`skill.${w.skill}`) }}</b><span class="num">{{ number(w.cost, 1) }}</span></div>
                <div class="meter"><i :style="{ width: share(w) }" /></div>
                <div class="row wrap links">
                  <span class="faint small">{{ tn('dia.times', w.count) }}</span>
                  <RouterLink :to="training(w.skill, w.themes)" class="small">{{ t('dia.train') }}</RouterLink>
                  <span class="examples small"><span class="faint">{{ t('dia.examples') }}</span>
                    <RouterLink v-for="e in w.examples.slice(0, 3)" :key="e.join()" :to="example(e)" class="num">{{ t('dia.example', { n: Math.ceil(e[1] / 2) }) }}</RouterLink>
                  </span>
                </div>
              </li>
            </ol>
          </section>

          <div class="stack">
            <section v-if="causes.length" class="card">
              <h2>{{ t('dia.causes') }}</h2>
              <ol class="causes">
                <li v-for="[key, n] in causes" :key="key"><span>{{ t(`cause.${key}` as 'cause.bad.hangs') }}</span><i :style="{ width: `${(n / causes[0]![1]) * 100}%` }" /><b class="num">{{ number(n) }}</b></li>
              </ol>
            </section>
            <section class="card">
              <h2>{{ t('dia.phases') }}</h2>
              <ol class="phases">
                <li v-for="p in phases" :key="p"><span>{{ t(`phase.${p}`) }}</span><b class="num">{{ percent(report.phases[p]!, 1) }}</b><div class="meter"><i :style="{ width: `${report.phases[p]}%` }" /></div></li>
              </ol>
            </section>
          </div>
        </div>

        <section v-if="report.time.games_with_clock || report.winning_positions || report.lost_positions" class="card">
          <h2>{{ t('dia.time') }}</h2>
          <div class="nerves">
            <p v-if="report.winning_positions"><b class="num">{{ percent(report.converted) }}</b>{{ t('dia.converted', { n: report.winning_positions }) }}</p>
            <p v-if="report.lost_positions"><b class="num">{{ percent(report.saved) }}</b>{{ t('dia.saved', { n: report.lost_positions }) }}</p>
            <p v-if="report.time.games_with_clock"><b class="num">{{ percent(report.time.errors_in_trouble) }}</b>{{ t('dia.trouble') }}</p>
          </div>
          <p v-if="report.time.spent_on_errors" class="muted">{{ t('dia.spent', { a: seconds(report.time.spent_on_errors), b: seconds(report.time.spent_on_others) }) }}</p>
        </section>

        <section v-if="report.openings.length" class="card">
          <h2>{{ t('dia.openings') }}</h2>
          <div class="scroll-x">
            <table class="table">
              <thead><tr><th scope="col">{{ t('dia.opening') }}</th><th scope="col">{{ t('dia.side') }}</th><th scope="col">{{ t('dia.games') }}</th><th scope="col">{{ t('dia.score') }}</th><th scope="col">{{ t('dia.accuracy') }}</th></tr></thead>
              <tbody>
                <tr v-for="o in report.openings.slice(0, 12)" :key="o.name + o.white">
                  <th scope="row"><bdi>{{ openingName(o.name) }}</bdi></th>
                  <td><i class="side" :class="{ white: o.white }" />{{ t(o.white ? 'dia.sideWhite' : 'dia.sideBlack') }}</td>
                  <td class="num">{{ number(o.games) }}</td><td class="num">{{ percent(o.score) }}</td><td class="num">{{ percent(o.accuracy, 1) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <RouterLink to="/openings" class="btn small more">{{ t('nav.openings') }}<ArrowRight :size="17" class="flip" /></RouterLink>
        </section>
      </template>
    </template>
  </div>
</template>

<style scoped>
.first { display: grid; gap: 20px; max-width: 680px; }

.range { flex: none; }
.range button { white-space: nowrap; }
.job { margin-bottom: 16px; }
.job .bar { min-width: 120px; }
.verdict { display: flex; align-items: center; gap: 28px; padding: 26px 30px; border-radius: 24px; background: var(--clay); color: var(--on-clay); }
.verdict > :first-child, .verdict .btn svg { flex: none; }
.verdict > div { display: grid; gap: 8px; }
.verdict .over { font-weight: 600; font-size: 15px; }
.verdict h2 { font-size: clamp(30px, 4.4vw, 48px); line-height: 1.1; }
.verdict p { max-width: 62ch; }
.verdict .btn { background: var(--on-clay); color: #fff; box-shadow: none; white-space: normal; text-align: start; }
.verdict .row { margin-top: 8px; }
.few { margin-top: 14px; }
.figures { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)) minmax(0, 1.6fr); gap: 12px; margin-block: 16px; }
.figures > div { background: var(--panel); border-radius: 18px; padding: 16px 20px; }
.figures dt { font-size: 14px; color: var(--ink-3); }
.figures dd { margin: 0; font: 700 clamp(26px, 3vw, 36px)/1.25 var(--display); }
.record { display: flex; gap: 2px; height: 16px; margin: 11px 0 8px !important; }
.record i { border-radius: 4px; }
.won { background: var(--good); } .drawn { background: var(--ink-3); } .lost { background: var(--bad); }
.wide p { font-weight: 600; font-size: 15px; }
.cols { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); gap: 16px; align-items: start; }
.page > .card { margin-top: 16px; }
.card h2 { font-size: 21px; }
.costs { display: grid; gap: 18px; margin-top: 16px; }
.costs .row b, .costs .row .num { font-size: 17px; }
.meter { height: 12px; margin: 6px 0; border-radius: 4px; background: var(--panel-3); overflow: hidden; }
.meter i { display: block; height: 100%; border-radius: 4px; background: var(--glaze); transition: width 0.6s cubic-bezier(0.2, 0.9, 0.3, 1); }
.costs li:first-child .meter i { background: var(--clay); }
.links { gap: 4px 16px; }
.links a { display: inline-flex; align-items: center; min-height: 32px; font-weight: 500; }
.examples { display: flex; flex-wrap: wrap; align-items: center; gap: 0 12px; }
.causes { display: grid; gap: 12px; margin-top: 14px; }
.causes li { display: grid; grid-template-columns: 1fr auto; gap: 3px 12px; font-size: 15.5px; }
.causes i { grid-row: 2; height: 9px; border-radius: 4px; background: var(--glaze); min-width: 6px; }
.causes b { grid-row: 1 / 3; grid-column: 2; align-self: center; font-size: 18px; }
.phases { display: grid; gap: 12px; margin-top: 14px; }
.phases li { display: grid; grid-template-columns: 1fr auto; }
.phases .meter { grid-column: 1 / -1; }
.nerves { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 16px 28px; margin: 14px 0; }
.nerves b { display: block; font: 700 34px/1.2 var(--display); }
.table tbody th { color: var(--ink); font-size: 15.5px; border-top: 1px solid var(--line); min-width: 150px; }
.side { display: inline-block; width: 13px; height: 13px; border-radius: 4px; background: #16211f; box-shadow: 0 0 0 1.5px var(--ink-3); margin-inline-end: 8px; vertical-align: -1px; }
.side.white { background: #fff; }
.more { margin-top: 14px; }
[dir='rtl'] .flip { transform: scaleX(-1); }
@media (max-width: 960px) { .cols { grid-template-columns: minmax(0, 1fr); } }
@media (max-width: 760px) { .figures { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; } .figures > div { padding: 12px; } .figures .wide { grid-column: 1 / -1; } .verdict { flex-direction: column; align-items: start; padding: 20px; gap: 12px; } .verdict > :first-child { width: 88px; height: auto; } .range { width: 100%; } .range button { padding-inline: 6px; font-size: 14.5px; } .side { display: block; margin-bottom: 3px; } }
</style>
