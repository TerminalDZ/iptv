<script setup lang="ts">
import { ArrowRight, Lightbulb } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import CoachSays from '@/components/CoachSays.vue'
import { openingIndex, type OpeningInfo } from '@/content/library'
import { describe } from '@/core/chess'
import { pick, t, tn } from '@/i18n'
import { celebrate, vPop } from '@/lib/motion'
import { notesText } from '@/lib/notes'
import { cardSide } from '@/lib/repertoire'
import { sound } from '@/lib/sound'
import { useKeys } from '@/lib/useKeys'
import { useRecall } from '@/lib/useRecall'
import { useProfile } from '@/stores/profile'
import { useStudy, type StudyCard } from '@/stores/study'

/** The opening moves that are due today, one position at a time. */
const study = useStudy()
const profile = useProfile()
const courses = ref<OpeningInfo[]>([])
const card = ref<StudyCard>()
const results = ref<boolean[]>([])
const over = ref(false)
let asked = 0

const recall = useRecall((first) => {
  const quick = Date.now() - asked < 6000
  results.value.push(first)
  study.review(card.value!.id, first ? (quick ? 'easy' : 'good') : 'again')
  profile.record({ reviews: 1 })
})
const r = recall.state
onMounted(() => {
  void openingIndex().then((o) => (courses.value = o)).catch(() => {})
  next()
})
function next() {
  const due = study.dueOpenings
  // A missed card is due again soon, but not as the very next question.
  card.value = due.find((c) => c.id !== card.value?.id) ?? due[0]
  if (!card.value) {
    over.value = true
    if (results.value.length) {
      profile.record({}, 'review_openings')
      sound('fanfare')
      celebrate()
    }
    return
  }
  recall.ask(card.value.fen!, card.value.answer!.split(' '), card.value.last ?? null)
  asked = Date.now()
}

const course = computed(() => courses.value.find((c) => c.id === card.value?.deck))
const side = computed(() => (card.value ? cardSide(card.value) : 'white'))
const arrows = computed<Arrow[]>(() => (r.phase === 'told' ? [{ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), brush: 'green' }] : []))
const why = computed(() => (r.phase === 'right' && card.value ? notesText(describe(card.value.fen!, r.last!), 1) : ''))
const speech = computed(() => {
  if (over.value) return results.value.length ? t('open.reviewDone', { right: results.value.filter(Boolean).length, n: results.value.length }) : t('open.nothingDue')
  if (r.phase === 'right') return `${t('open.right')} ${why.value}`
  if (r.phase === 'told') return r.other ? t('open.playable', { other: r.other, move: r.expected }) : t('open.wrong', { move: r.expected })
  return t('open.yourTurn')
})
useKeys({ Enter: () => r.phase === 'right' && next(), h: recall.tell })
</script>

<template>
  <div v-if="over" class="page done">
    <h1 class="sr">{{ t('open.review') }}</h1>
    <CoachSays :text="speech" mood="proud" />
    <div class="row wrap"><RouterLink to="/openings" class="btn primary">{{ t('open.back') }}</RouterLink><RouterLink to="/" class="btn">{{ t('puzzle.backToPlan') }}</RouterLink></div>
  </div>
  <div v-else-if="card" class="boardroom">
    <ChessBoard :fen="r.fen" :orientation="side" :last-move="r.last" :movable="r.phase === 'yours' || r.phase === 'told' ? side : null" :arrows="arrows" :marks="r.bad ? { [r.bad]: 'hl-bad' } : r.phase === 'right' ? { [r.last!.slice(2, 4)]: 'hl-good' } : {}" @move="recall.answer" />
    <aside>
      <header>
        <h1>{{ course ? pick(course.title) : t('open.review') }}</h1>
        <p class="muted">{{ tn('plan.review_openings', study.dueOpenings.length) }}</p>
      </header>
      <CoachSays :text="speech" :mood="r.phase === 'right' ? 'happy' : r.phase === 'wrong' ? 'worried' : 'think'" />
      <div class="row wrap">
        <button v-if="r.phase === 'right'" class="btn primary grow" autofocus @click="next">{{ t('continue') }}<ArrowRight :size="19" class="flip" /></button>
        <button v-else class="btn" :disabled="r.phase !== 'yours'" @click="recall.tell"><Lightbulb :size="19" />{{ t('hint') }}</button>
      </div>
      <ol v-if="results.length" class="dots ltr" aria-hidden="true"><li v-for="(ok, i) in results.slice(-24)" :key="i" v-pop :class="ok ? 'ok' : 'no'" /></ol>
    </aside>
  </div>
</template>

<style scoped>
h1 { font-size: 24px; }
.done { display: grid; gap: 20px; max-width: 620px; padding-top: 60px; }
.dots { display: flex; flex-wrap: wrap; gap: 5px; }
.dots li { width: 20px; height: 9px; border-radius: 4px; }
.ok { background: var(--good); }
.no { background: var(--bad); }
[dir='rtl'] .flip { transform: scaleX(-1); }
</style>
