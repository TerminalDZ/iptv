<script setup lang="ts">
import { ArrowLeft, ArrowRight, Check, Compass, Lightbulb, RotateCcw, Swords } from '@lucide/vue'
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import BoardControls from '@/components/BoardControls.vue'
import BoardWithBar from '@/components/BoardWithBar.vue'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import CoachSays from '@/components/CoachSays.vue'
import LineMoves from '@/components/LineMoves.vue'
import { loadOpening, type OpeningCourse } from '@/content/library'
import type { Color } from '@/core/types'
import { pick, t, tn } from '@/i18n'
import { arrow } from '@/lib/board'
import { nowDays } from '@/lib/days'
import { celebrate, vRise } from '@/lib/motion'
import { repertoire, type Step } from '@/lib/repertoire'
import { sound } from '@/lib/sound'
import { useKeys } from '@/lib/useKeys'
import { useRecall } from '@/lib/useRecall'
import { useReplay, type Replay } from '@/lib/useReplay'
import { useProfile } from '@/stores/profile'
import { useStudy } from '@/stores/study'

/** An opening course: its ideas, its lines, and the drill that fixes them. */
const id = String(useRoute().params.id)
const study = useStudy()
const profile = useProfile()
const course = shallowRef<OpeningCourse>()
const steps = shallowRef<Step[][]>([])
const failed = ref('')
const orientation = ref<Color>('white')
const mode = ref<'ideas' | 'watch' | 'drill' | 'done'>('ideas')
const idea = ref(0)
const at = ref(0) // the line
const replay = shallowRef<Replay>()

const tested = (s: Step) => (study.cards[s.card.id]?.card.reps ?? 0) > 0
const learnt = (i: number) => steps.value[i]!.length > 0 && steps.value[i]!.every(tested)
onMounted(async () => {
  try {
    course.value = await loadOpening(id)
    orientation.value = course.value.side
    steps.value = repertoire(course.value)
    if (steps.value.some((x) => x.some(tested)) || !course.value.plans.length) {
      const open = steps.value.findIndex((_, i) => !learnt(i))
      watchLine(Math.max(0, open))
    }
  } catch (error) {
    failed.value = String(error)
  }
})

function watchLine(i: number) {
  at.value = i
  const item = course.value!.lines[i]!
  replay.value = useReplay(item.fen, item.moves)
  mode.value = 'watch'
}

// --- the drill ---------------------------------------------------------------
let queue: Step[] = []
const step = shallowRef<Step>()
const missed = ref(0)
const recall = useRecall((first) => {
  const s = step.value!
  if (!first) missed.value++
  const card = study.cards[s.card.id]
  if (!card) study.addAll([s.card])
  // Practising the same line twice in a row says nothing about memory.
  if (!card?.card.reps || card.card.due <= nowDays() || !first) study.review(s.card.id, first ? 'good' : 'again')
  setTimeout(advance, 420)
})
const r = recall.state
function drill() {
  const all = steps.value[at.value]!
  const from = all.findIndex((s) => !tested(s))
  // Begins at the first new move; a known line is repeated from where it leaves the opening's own moves.
  const own = course.value!.moves
  const leaves = replay.value!.plies.findIndex((ply, i) => ply.uci !== own[i])
  const known = all.findIndex((s) => s.index >= leaves)
  queue = all.slice(from >= 0 ? from : Math.max(0, known))
  missed.value = 0
  mode.value = 'drill'
  ask()
}
function ask() {
  step.value = queue.shift()
  if (!step.value) return finish()
  recall.ask(step.value.fen, step.value.card.answer!.split(' ').sort((a) => (a === step.value!.ply.uci ? -1 : 1)), step.value.card.last ?? null)
}
function advance() {
  if (mode.value !== 'drill') return
  const line = replay.value!
  line.at.value = step.value!.index + 1
  // The opponent answers; the next question then stands on the board.
  if (queue.length) ask()
  else finish()
}
function finish() {
  mode.value = 'done'
  replay.value!.at.value = replay.value!.plies.length
  profile.record({ reviews: 1 })
  sound('fanfare')
  if (!missed.value) celebrate()
}

// --- what is shown -------------------------------------------------------------
const plan = computed(() => course.value?.plans[idea.value])
const item = computed(() => course.value?.lines[at.value])
const board = computed(() => {
  if (mode.value === 'ideas' && plan.value) {
    return { fen: plan.value.fen, arrows: (plan.value.arrows ?? []).map(arrow), marks: Object.fromEntries((plan.value.squares ?? []).map((q) => [q, 'hl-focus'])) }
  }
  if (mode.value === 'drill') {
    const arrows: Arrow[] = r.phase === 'told' ? [{ from: r.uci.slice(0, 2), to: r.uci.slice(2, 4), brush: 'green' }] : []
    return { fen: r.fen, lastMove: r.last, movable: r.phase === 'yours' || r.phase === 'told' ? course.value!.side : null, arrows, marks: r.bad ? { [r.bad]: 'hl-bad' } : {} }
  }
  const x = replay.value!
  return { fen: x.fen.value, lastMove: x.ply.value?.uci, arrows: x.arrows.value, badge: x.badge.value }
})
const speech = computed(() => {
  const x = replay.value
  if (mode.value === 'ideas') return plan.value ? `**${pick(plan.value.title)}**\n\n${pick(plan.value.text)}` : ''
  if (mode.value === 'done') return missed.value ? tn('open.lineAgain', missed.value) : t('open.lineDone')
  if (mode.value === 'drill') {
    if (r.phase === 'right') return t('open.right')
    if (r.phase === 'told' || r.phase === 'wrong') return r.other ? t('open.playable', { other: r.other, move: r.expected }) : r.phase === 'told' ? t('open.wrong', { move: r.expected }) : t('open.yourTurn')
    return t('open.yourTurn')
  }
  return (x && x.comment(x.at.value)) || t('open.begin')
})
const mood = computed(() => (mode.value === 'done' ? 'proud' : mode.value === 'drill' ? (r.phase === 'right' ? 'happy' : r.phase === 'wrong' ? 'worried' : 'think') : 'calm'))
const nextLine = computed(() => {
  const n = course.value?.lines.length ?? 0
  for (let k = 1; k < n; k++) if (!learnt((at.value + k) % n)) return (at.value + k) % n
  return at.value + 1 < n ? at.value + 1 : null
})
const ended = computed(() => !!replay.value && replay.value.at.value === replay.value.plies.length)
watch(mode, () => scrollTo({ top: 0 }))

const watching = () => mode.value === 'watch' || mode.value === 'done'
useKeys({
  ArrowRight: () => watching() && replay.value!.forward(),
  ArrowLeft: () => watching() && replay.value!.back(),
  Enter: () => (mode.value === 'watch' ? (ended.value ? drill() : replay.value!.forward()) : undefined),
})
</script>

<template>
  <div v-if="failed" class="page"><h1>{{ t('nav.openings') }}</h1><p role="alert">{{ t('open.missing') }} <bdi class="faint small">{{ failed }}</bdi></p><RouterLink to="/openings" class="btn primary">{{ t('open.back') }}</RouterLink></div>
  <div v-else-if="course && (mode === 'ideas' || replay)" class="boardroom">
    <BoardWithBar>
      <ChessBoard v-bind="board" :orientation="orientation" @move="recall.answer" />
      <template #bottom>
        <BoardControls
          :at-start="!watching() || !replay?.at.value" :at-end="!watching() || ended" @first="replay?.go(0)" @back="replay?.back()" @forward="replay?.forward()" @last="replay?.go(999)"
          @flip="orientation = orientation === 'white' ? 'black' : 'white'"
        />
      </template>
    </BoardWithBar>

    <aside>
      <header>
        <RouterLink to="/openings" class="crumb"><ArrowLeft :size="17" class="flip" />{{ t('nav.openings') }}</RouterLink>
        <h1>{{ pick(course.title) }}</h1>
      </header>
      <div v-if="course.plans.length" class="segmented" role="group">
        <button :aria-pressed="mode === 'ideas'" @click="mode = 'ideas'">{{ t('open.ideas') }}</button>
        <button :aria-pressed="mode !== 'ideas'" @click="mode === 'ideas' && watchLine(at)">{{ t('open.linesTab') }}</button>
      </div>

      <CoachSays :text="speech" :mood="mood" />

      <template v-if="mode === 'ideas'">
        <div class="row wrap">
          <button v-if="idea + 1 < course.plans.length" class="btn primary grow" @click="idea++">{{ t('open.nextIdea') }}<ArrowRight :size="19" class="flip" /></button>
          <button v-else class="btn primary grow" @click="watchLine(at)">{{ t('open.toLines') }}<ArrowRight :size="19" class="flip" /></button>
        </div>
        <ol v-rise class="lines">
          <li v-for="(p, i) in course.plans" :key="i"><button :class="{ on: i === idea }" @click="idea = i"><i class="num">{{ i + 1 }}</i>{{ pick(p.title) }}</button></li>
        </ol>
      </template>

      <template v-else>
        <div class="row wrap">
          <template v-if="mode === 'watch'">
            <button v-if="!ended" class="btn primary grow" @click="replay!.forward()">{{ t('lesson.nextMove') }}<ArrowRight :size="19" class="flip" /></button>
            <button class="btn" :class="{ 'primary grow': ended }" @click="drill">{{ t('open.practise') }}</button>
          </template>
          <button v-else-if="mode === 'drill'" class="btn" :disabled="r.phase !== 'yours'" @click="recall.tell"><Lightbulb :size="19" />{{ t('hint') }}</button>
          <template v-else>
            <button v-if="nextLine !== null" class="btn primary grow" @click="watchLine(nextLine)">{{ t('open.nextLine') }}<ArrowRight :size="19" class="flip" /></button>
            <button class="btn" @click="drill"><RotateCcw :size="18" />{{ t('lesson.startOver') }}</button>
          </template>
          <button v-if="mode === 'drill' || mode === 'done'" class="btn ghost" @click="watchLine(at)">{{ t('open.watch') }}</button>
        </div>

        <LineMoves v-if="mode !== 'drill'" :key="at" :replay="replay!" />

        <ol v-rise class="lines">
          <li v-for="(l, i) in course.lines" :key="i"><button :class="{ on: i === at, done: learnt(i) }" @click="watchLine(i)"><i class="num"><Check v-if="learnt(i)" :size="16" :stroke-width="3.2" /><template v-else>{{ i + 1 }}</template></i>{{ pick(l.title) }}</button></li>
        </ol>
        <div v-if="mode === 'done' || (mode === 'watch' && item)" class="row wrap">
          <RouterLink class="btn small" :to="{ path: '/play', query: { fen: replay!.fen.value } }"><Swords :size="17" />{{ t('open.playIt') }}</RouterLink>
          <RouterLink class="btn small" :to="{ path: '/analysis', query: { moves: replay!.plies.slice(0, replay!.at.value).map((p) => p.uci).join(' '), tab: 'book', color: course.side } }"><Compass :size="17" />{{ t('open.explore') }}</RouterLink>
        </div>
      </template>
    </aside>
  </div>
</template>

<style scoped>
h1 { font-size: 25px; }
.crumb { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; color: var(--ink-3); text-decoration: none; }
.crumb:hover { color: var(--ink); }
.lines { display: grid; gap: 4px; }
.lines button { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 46px; padding: 6px 12px; border-radius: 12px; text-align: start; font-weight: 500; }
.lines button:hover { background: var(--panel); }
.lines .on { background: var(--panel-2); }
.lines i { width: 28px; height: 28px; flex: none; display: grid; place-items: center; border-radius: 50%; background: var(--panel-3); font-style: normal; font-size: 14px; font-weight: 600; }
.lines .on i { background: var(--clay); color: var(--on-clay); }
.lines .done i { background: var(--glaze); color: var(--on-glaze); }
[dir='rtl'] .flip { transform: scaleX(-1); }
</style>
