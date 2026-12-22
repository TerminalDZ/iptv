<script setup lang="ts">
import { ArrowRight, Check, ChevronDown, Clock, Search } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import CoachFigure from '@/components/CoachFigure.vue'
import { lessonIndex, type LessonInfo } from '@/content/lessons'
import { STAGES } from '@/content/stages'
import { number, pick, t, tn } from '@/i18n'
import { vRise } from '@/lib/motion'
import { nextLesson } from '@/lib/plan'
import { useProfile } from '@/stores/profile'
import { pieceUrl, useSettings } from '@/stores/settings'
import { useStudy } from '@/stores/study'

const profile = useProfile()
const study = useStudy()
const settings = useSettings()
const lessons = ref<LessonInfo[]>([])
const failed = ref('')
const query = ref('')
onMounted(() => lessonIndex().then((l) => (lessons.value = l)).catch((e) => (failed.value = String(e))))

// The stages climb through the pieces, from the pawn to the king.
const PIECES = ['wP', 'wN', 'wB', 'wR', 'wQ', 'wK']
const done = (id: string) => !!study.lessons[id]?.done
const upcoming = computed(() => nextLesson(lessons.value, done, profile.stage))
const begun = computed(() => !!upcoming.value && (study.lessons[upcoming.value.id]?.step ?? 0) > 0)
const stages = computed(() =>
  STAGES.map((stage, i) => {
    const list = lessons.value.filter((l) => l.stage === stage.id)
    return { ...stage, i, list, finished: list.filter((l) => done(l.id)).length }
  }),
)
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').toLowerCase()
const found = computed(() => {
  const q = plain(query.value.trim())
  return q ? lessons.value.filter((l) => plain(Object.values(l.title).concat(Object.values(l.goal)).join(' ')).includes(q)) : null
})
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div><h1>{{ t('nav.learn') }}</h1><p class="muted">{{ t('academy.sub') }}</p></div>
      <label class="search"><Search :size="19" aria-hidden="true" /><input v-model="query" class="input" type="search" :placeholder="t('academy.search')" :aria-label="t('academy.search')" /></label>
    </header>
    <p v-if="failed" role="alert">{{ t('academy.failed', { detail: failed }) }}</p>

    <template v-if="found">
      <ul class="lessons card"><li v-for="l in found" :key="l.id"><RouterLink :to="`/learn/${l.id}`" :class="{ done: done(l.id) }"><i class="mark"><Check v-if="done(l.id)" :size="17" :stroke-width="3.2" /></i><span><b>{{ pick(l.title) }}</b><small>{{ pick(l.goal) }}</small></span></RouterLink></li></ul>
      <p v-if="!found.length" class="muted">{{ t('academy.noResult') }}</p>
    </template>

    <template v-else>
      <RouterLink v-if="upcoming" :to="`/learn/${upcoming.id}`" class="hero">
        <CoachFigure :size="92" />
        <span class="grow"><small>{{ t('academy.nextUp') }}</small><b>{{ pick(upcoming.title) }}</b><span>{{ pick(upcoming.goal) }}</span></span>
        <span class="btn">{{ t(begun ? 'academy.resume' : 'start') }}<ArrowRight :size="19" class="flip" /></span>
      </RouterLink>

      <ol v-if="lessons.length" v-rise class="stages">
        <li v-for="st in stages" :key="st.id" :class="{ current: st.i === profile.stage, full: st.list.length > 0 && st.finished === st.list.length }">
          <details :open="st.i === profile.stage">
            <summary>
              <span class="badge"><img v-if="PIECES[st.i]" :src="pieceUrl(PIECES[st.i]!, settings.pieces)" alt="" /><CoachFigure v-else :size="44" /></span>
              <span class="grow">
                <span class="row wrap name"><h2>{{ pick(st.name) }}</h2><span v-if="st.from" class="faint num">{{ t('academy.from', { n: number(st.from) }) }}</span><span v-if="st.i === profile.stage" class="tag">{{ t('academy.yourStage') }}</span></span>
                <span class="muted">{{ pick(st.goal) }}</span>
                <span class="progress"><span class="bar"><i :style="{ width: st.list.length ? `${(100 * st.finished) / st.list.length}%` : 0 }" /></span><small class="faint num">{{ t('academy.done', { done: st.finished, total: st.list.length }) }}</small></span>
              </span>
              <ChevronDown :size="22" class="chev" aria-hidden="true" />
            </summary>
            <ol class="lessons">
              <li v-for="(l, n) in st.list" :key="l.id">
                <RouterLink :to="`/learn/${l.id}`" :class="{ done: done(l.id), next: l.id === upcoming?.id }">
                  <i class="mark num"><Check v-if="done(l.id)" :size="17" :stroke-width="3.2" /><template v-else>{{ number(n + 1) }}</template></i>
                  <span><b>{{ pick(l.title) }}</b><small>{{ pick(l.goal) }}</small></span>
                  <small class="time"><Clock :size="14" aria-hidden="true" />{{ tn('minutes', l.minutes) }}</small>
                </RouterLink>
              </li>
            </ol>
          </details>
        </li>
      </ol>
    </template>
  </div>
</template>

<style scoped>
.page-head { align-items: end; }
.search { position: relative; width: min(100%, 300px); }
.search svg { position: absolute; inset-inline-start: 14px; top: 50%; translate: 0 -50%; color: var(--ink-3); }
.search .input { width: 100%; padding-inline-start: 42px; }
.hero { display: flex; align-items: center; gap: 20px; padding: 20px 26px; border-radius: 20px; background: var(--clay); color: var(--on-clay); text-decoration: none; margin-bottom: 26px; }
.hero:hover { background: color-mix(in oklab, var(--clay), #fff 12%); }
.hero small, .hero b { display: block; }
.hero small { font-size: 14px; font-weight: 600; }
.hero b { font: 800 27px/1.25 var(--display); }
.hero .btn { background: var(--on-clay); color: var(--clay); box-shadow: none; }
.stages { display: grid; gap: 12px; list-style: none; padding: 0; margin: 0; }
.stages > li { background: var(--panel); border-radius: 18px; overflow: hidden; }
summary { display: flex; align-items: center; gap: 18px; padding: 17px 22px; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary:hover { background: var(--panel-2); }
.badge { width: 62px; height: 62px; flex: none; display: grid; place-items: center; border-radius: 16px; background: var(--dark); }
.badge img { width: 50px; }
.current .badge { background: var(--clay); }
.name { gap: 4px 12px; align-items: baseline; }
h2 { font-size: 21px; }
.tag { font-size: 13px; font-weight: 600; padding: 2px 10px; border-radius: 20px; background: var(--clay); color: var(--on-clay); }
.progress { display: flex; align-items: center; gap: 12px; margin-top: 8px; }
.progress .bar { flex: 1; max-width: 340px; }
.chev { flex: none; color: var(--ink-3); transition: rotate 0.2s; }
details[open] .chev { rotate: 180deg; }
.lessons { list-style: none; margin: 0; padding: 4px 14px 16px; display: grid; gap: 4px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); }
.lessons.card { padding: 14px; }
.lessons a { display: flex; gap: 14px; align-items: flex-start; padding: 11px 12px; border-radius: 13px; text-decoration: none; height: 100%; }
.lessons a:hover { background: var(--panel-2); }
.lessons span { flex: 1; min-width: 0; }
.lessons b { display: block; font-weight: 600; }
.lessons small { color: var(--ink-3); font-size: 14px; line-height: 1.45; }
.mark { width: 32px; height: 32px; flex: none; display: grid; place-items: center; border-radius: 50%; background: var(--panel-3); font-style: normal; font-size: 14.5px; font-weight: 600; }
.done .mark { background: var(--glaze); color: var(--on-glaze, #06201e); }
.next { background: var(--panel-2); }
.next .mark { background: var(--clay); color: var(--on-clay); }
.time { display: flex; align-items: center; gap: 5px; white-space: nowrap; }
[dir='rtl'] .flip { transform: scaleX(-1); }
@media (max-width: 640px) {
  .hero { flex-wrap: wrap; padding: 16px; gap: 12px; }
  .hero > svg { width: 60px; height: auto; }
  .hero b { font-size: 22px; }
  .hero .btn { width: 100%; }
  summary { padding: 14px; gap: 13px; align-items: flex-start; }
  .badge { width: 48px; height: 48px; border-radius: 13px; }
  .badge img { width: 40px; }
  .time { display: none; }
  .lessons { padding: 2px 6px 10px; }
}
</style>
