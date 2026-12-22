<script setup lang="ts">
import { ArrowLeft, ArrowRight, Check, Eye, Lightbulb, RotateCcw, X } from '@lucide/vue'
import { computed, effectScope, onBeforeUnmount, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import CoachSays from '@/components/CoachSays.vue'
import PlayoutPanel from '@/components/PlayoutPanel.vue'
import RichText from '@/components/RichText.vue'
import { lessonIndex, loadLesson, type LessonInfo } from '@/content/lessons'
import { STAGES } from '@/content/stages'
import { list, percent, pick, t } from '@/i18n'
import { celebrate, vPop, vRise } from '@/lib/motion'
import { useKeys } from '@/lib/useKeys'
import { isExercise, useLesson } from '@/lib/useLesson'
import { useStudy } from '@/stores/study'

const route = useRoute()
const study = useStudy()
const id = String(route.params.id)
const run = shallowRef<ReturnType<typeof useLesson>>()
const lessons = ref<LessonInfo[]>([])
const failed = ref('')
const scope = effectScope()
onBeforeUnmount(() => scope.stop())

async function load(from?: number) {
  try {
    const [all, lesson] = await Promise.all([lessonIndex(), loadLesson(id)])
    lessons.value = all
    const saved = study.lessons[id]
    run.value = scope.run(() => useLesson(lesson, from ?? (saved?.step ?? 0)))
  } catch (error) {
    failed.value = String(error)
  }
}
onMounted(load)

const s = computed(() => run.value!.state)
const step = computed(() => run.value?.step.value)
const kind = computed(() => step.value?.type)
const finished = computed(() => run.value?.finished.value ?? false)
watch(finished, (yes) => yes && celebrate())
const stage = computed(() => STAGES.find((x) => x.id === run.value?.lesson.stage))

/** One board serves every kind of step. */
const board = computed(() => {
  const r = run.value!
  const st = r.state
  if (kind.value === 'play') {
    const p = r.playout.state
    const arrows: Arrow[] = p.phase === 'slipped' && p.better ? [{ from: p.better.slice(0, 2), to: p.better.slice(2, 4), brush: 'green' }]
      : p.hint ? [{ from: p.hint.slice(0, 2), to: p.hint.slice(2, 4), brush: 'yellow' }] : []
    return { fen: p.fen, orientation: p.side, lastMove: p.last, movable: p.phase === 'yours' ? p.side : null, arrows, marks: {} }
  }
  if (kind.value === 'practice' && r.puzzle.state.fen) {
    const p = r.puzzle.state
    return { fen: p.fen, orientation: p.orientation, lastMove: p.last, movable: p.phase === 'solve' ? p.orientation : null, arrows: r.puzzle.arrows.value, marks: r.puzzle.marks.value }
  }
  return { fen: st.fen, orientation: st.orientation, lastMove: st.last, movable: st.wrong ? null : st.movable, arrows: st.arrows, marks: st.marks, pickSquares: st.pick, free: st.free }
})
const speech = computed(() => {
  const r = run.value!
  if (kind.value === 'practice') {
    const p = r.puzzle.state
    if (p.phase === 'solved') return t(p.failed ? 'puzzle.gotThere' : 'puzzle.right')
    if (p.phase === 'shown') return t('puzzle.shown')
    if (p.phase === 'wrong') return t('puzzle.wrong')
    if (p.hint) return t(p.hint === 1 ? 'puzzle.hint1' : 'puzzle.hint2')
  }
  return r.text.value
})
const mood = computed(() => {
  if (kind.value !== 'practice') return s.value.mood
  const phase = run.value!.puzzle.state.phase
  return phase === 'solved' ? 'happy' : phase === 'wrong' ? 'worried' : 'think'
})
const puzzleOver = computed(() => ['solved', 'shown'].includes(run.value?.puzzle.state.phase ?? ''))
const following = computed(() => {
  const at = lessons.value.findIndex((l) => l.id === id)
  return lessons.value.slice(at + 1).find((l) => !study.lessons[l.id]?.done) ?? null
})
const verdict = computed(() => {
  const score = run.value!.score.value
  return score === 1 ? t('lesson.scoreFull') : t(score >= 0.7 ? 'lesson.scoreGood' : 'lesson.scoreLow', { score: percent(Math.round(score * 100)) })
})

function main() {
  const r = run.value
  if (!r || finished.value) return
  if (kind.value === 'demo' && !r.state.ready) r.forward()
  else if (r.state.wrong) r.retry()
  else if (kind.value === 'practice' && puzzleOver.value && !r.state.ready) r.nextPuzzle()
  else r.next()
}
useKeys({ Enter: main, ArrowRight: () => kind.value === 'demo' && !s.value.ready && run.value!.forward() })
</script>

<template>
  <div v-if="failed" class="page">
    <h1>{{ t('nav.learn') }}</h1>
    <p role="alert">{{ t('lesson.missing') }} <bdi class="faint small">{{ failed }}</bdi></p>
    <RouterLink to="/learn" class="btn primary">{{ t('lesson.leave') }}</RouterLink>
  </div>

  <div v-else-if="run && finished" class="page end">
    <CoachSays :text="verdict" mood="proud" />
    <h1><Check :size="34" :stroke-width="3" />{{ t('lesson.done') }}</h1>
    <p class="muted big-title">{{ pick(run.lesson.title) }}</p>
    <div v-rise class="steps ltr" aria-hidden="true">
      <i v-for="(ok, i) in run.results" :key="i" :class="ok ? 'ok' : 'no'" />
    </div>
    <div class="row wrap center">
      <RouterLink v-if="following" :to="`/learn/${following.id}`" class="btn primary big">{{ t('lesson.next') }}<ArrowRight :size="20" class="flip" /></RouterLink>
      <RouterLink to="/learn" class="btn">{{ t('lesson.leave') }}</RouterLink>
      <button class="btn ghost" @click="load(0)"><RotateCcw :size="18" />{{ t('lesson.repeat') }}</button>
    </div>
    <p v-if="following" class="muted">{{ pick(following.title) }}: {{ pick(following.goal) }}</p>
  </div>

  <div v-else-if="run && step" class="lesson">
    <header class="row">
      <RouterLink to="/learn" class="icon-btn" :aria-label="t('lesson.leave')" :title="t('lesson.leave')"><X :size="22" /></RouterLink>
      <div class="steps ltr" role="img" :aria-label="t('lesson.stepOf', { n: run.index.value + 1, total: run.lesson.steps.length })">
        <i v-for="(x, i) in run.lesson.steps" :key="i" :class="{ past: i < run.index.value, now: i === run.index.value, no: run.results[i] === false, ex: isExercise(x) }" />
      </div>
      <button class="icon-btn" :disabled="run.index.value === 0" :aria-label="t('lesson.back')" :title="t('lesson.back')" @click="run.back"><ArrowLeft :size="22" class="flip" /></button>
    </header>

    <div class="boardroom">
      <ChessBoard v-bind="board" @move="run.move" @square="run.square" />
      <aside>
        <header class="crumb"><span v-if="stage" class="muted">{{ pick(stage.name) }}</span><h1>{{ pick(run.lesson.title) }}</h1></header>

        <PlayoutPanel v-if="kind === 'play'" :playout="run.playout" :intro="run.text.value" />
        <CoachSays v-else :text="speech" :mood="mood" />
        <p v-if="s.error" role="alert" class="small">{{ t('error', { detail: s.error }) }}</p>

        <ul v-if="step.type === 'quiz'" v-rise="run.index.value" class="options">
          <li v-for="(o, i) in step.options" :key="i">
            <button :disabled="s.ready || s.chosen.includes(i)" :class="{ right: s.chosen.includes(i) && o.correct, bad: s.chosen.includes(i) && !o.correct }" @click="run.choose(i)">
              <RichText :text="pick(o.text)" /><Check v-if="s.chosen.includes(i) && o.correct" v-pop :size="20" :stroke-width="3" /><X v-else-if="s.chosen.includes(i)" v-pop :size="20" :stroke-width="3" />
            </button>
          </li>
        </ul>
        <p v-if="step.type === 'squares'" class="muted num">{{ t('lesson.found', { n: s.found.length, total: step.answer.length }) }}</p>
        <p v-if="step.type === 'practice'" class="muted num">{{ list([t('puzzle.solvedOf', { solved: s.count, tried: step.count })]) }}</p>

        <div class="row wrap">
          <button v-if="s.ready" class="btn primary grow" autofocus @click="run.next">{{ t('continue') }}<ArrowRight :size="19" class="flip" /></button>
          <template v-else>
            <button v-if="kind === 'demo'" class="btn primary grow" @click="run.forward">{{ t('lesson.nextMove') }}<ArrowRight :size="19" class="flip" /></button>
            <button v-if="s.wrong" class="btn primary grow" @click="run.retry"><RotateCcw :size="18" />{{ t('lesson.tryAgain') }}</button>
            <button v-if="kind === 'practice' && puzzleOver" class="btn primary grow" @click="run.nextPuzzle">{{ t('puzzle.next') }}<ArrowRight :size="19" class="flip" /></button>
            <button v-if="kind === 'move' || (kind === 'practice' && !puzzleOver)" class="btn" :disabled="!board.movable" @click="run.hint"><Lightbulb :size="19" />{{ t('hint') }}</button>
            <button v-if="kind === 'practice' && !puzzleOver" class="btn" @click="run.puzzle.reveal"><Eye :size="19" />{{ t('solution') }}</button>
            <button v-if="kind === 'collect' && s.moves" class="btn" @click="run.restartStep"><RotateCcw :size="18" />{{ t('lesson.startOver') }}</button>
          </template>
          <button v-if="kind === 'demo' && s.ready" class="btn" @click="run.replay"><RotateCcw :size="18" />{{ t('lesson.watchAgain') }}</button>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.lesson > header { gap: 14px; max-width: 1240px; margin-inline: auto; padding: 14px clamp(12px, 2vw, 28px) 0; }
.steps { display: flex; gap: 5px; flex: 1; }
[dir='rtl'] .steps { direction: rtl; }
.steps i { flex: 1; height: 9px; border-radius: 5px; background: var(--panel-3); transition: background 0.35s, scale 0.35s cubic-bezier(0.3, 1.8, 0.5, 1); }
.lesson .steps .now { scale: 1 1.45; }
.steps .past { background: var(--glaze); }
.steps .now { background: var(--clay); }
.steps .past.no { background: color-mix(in oklab, var(--glaze), var(--panel-3) 60%); }
.boardroom { padding-top: 14px; }
.crumb { display: flex; flex-wrap: wrap; gap: 4px 10px; align-items: baseline; }
.crumb h1 { font: 700 20px var(--display); }
.options { display: grid; gap: 9px; list-style: none; padding: 0; margin: 0; }
.options button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12px; text-align: start; min-height: 50px; padding: 11px 16px; border-radius: 13px; background: var(--panel); border: 1.5px solid var(--line-strong); font-size: 16.5px; }
.options button:hover:not(:disabled) { background: var(--panel-2); border-color: var(--glaze); }
.options button:disabled { opacity: 1; cursor: default; }
.options .right { border-color: var(--good); background: color-mix(in oklab, var(--good), var(--panel) 82%); }
.options .bad { animation: shake 0.34s; }
@keyframes shake { 20% { translate: -7px; } 45% { translate: 6px; } 70% { translate: -3px; } }
.options .bad { border-color: var(--bad); background: color-mix(in oklab, var(--bad), var(--panel) 86%); }
.options svg { flex: none; }
[dir='rtl'] .flip { transform: scaleX(-1); }
.end { display: grid; gap: 14px; justify-items: center; text-align: center; max-width: 620px; padding-top: 60px; }
.end :deep(.says) { text-align: start; }
.end h1 { display: flex; align-items: center; gap: 12px; color: var(--good); }
.end .steps { width: 100%; max-width: 380px; }
.end .ok { background: var(--good); }
.end .no { background: var(--sun); }
.big-title { font-size: 20px; }
.center { justify-content: center; }
@media (max-width: 560px) {
  .lesson > header { padding-top: 8px; }
  .crumb h1 { font-size: 17px; }
  .options { gap: 7px; }
  .options button { min-height: 46px; padding: 8px 13px; font-size: 15.5px; }
}
</style>
