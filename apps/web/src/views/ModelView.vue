<script setup lang="ts">
import { ArrowLeft, ArrowRight, BookOpen, Eye, Microscope, Target } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import BoardControls from '@/components/BoardControls.vue'
import BoardWithBar from '@/components/BoardWithBar.vue'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import CoachSays from '@/components/CoachSays.vue'
import CountUp from '@/components/CountUp.vue'
import LineMoves from '@/components/LineMoves.vue'
import { loadModel, type ModelGame } from '@/content/library'
import { play } from '@/core/chess'
import { Aborted } from '@/core/engine'
import type { Color } from '@/core/types'
import { percent, pick, t } from '@/i18n'
import { turnOf } from '@/lib/board'
import { worth } from '@/lib/judge'
import { celebrate, vPop } from '@/lib/motion'
import { moveSound, sound } from '@/lib/sound'
import { useKeys } from '@/lib/useKeys'
import { useReplay, type Replay } from '@/lib/useReplay'
import { useProfile } from '@/stores/profile'

/** An annotated game to read, or to replay by finding the winner's moves. */
const id = String(useRoute().params.id)
const profile = useProfile()
const game = shallowRef<ModelGame>()
const replay = shallowRef<Replay>()
const failed = ref('')
const orientation = ref<Color>('white')
const mode = ref<'read' | 'guess' | 'over'>('read')
const abort = new AbortController()
onBeforeUnmount(() => abort.abort())
onMounted(async () => {
  try {
    game.value = await loadModel(id)
    replay.value = useReplay(game.value.fen, game.value.moves)
    orientation.value = game.value.side
  } catch (error) {
    failed.value = String(error)
  }
})

// --- guess the move -------------------------------------------------------------
/** Points per move: the move of the game, one as good, a playable one. */
const FULL = 3
/** The first moves are opening knowledge, not something to find. */
const SKIP = 8
const phase = ref<'yours' | 'judging' | 'shown'>('yours')
const guess = ref<{ uci: string; san: string; fen: string; points: number } | null>(null)
const score = ref(0)
const of = ref(0)
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

const mine = (i: number) => turnOf(replay.value!.before(i + 1)) === game.value!.side
function begin() {
  clearTimeout(timer)
  mode.value = 'guess'
  score.value = of.value = 0
  let from = Math.min(SKIP, replay.value!.plies.length - 1)
  while (!mine(from)) from++
  replay.value!.at.value = from
  guess.value = null
  phase.value = 'yours'
}
async function attempt(uci: string) {
  const r = replay.value!
  if (mode.value !== 'guess' || phase.value !== 'yours') return
  const real = r.plies[r.at.value]!
  const before = r.fen.value
  const { ply } = play(before, uci)
  guess.value = { uci, san: ply.san, fen: ply.fen, points: 0 }
  moveSound(ply)
  if (uci === real.uci) return settle(FULL)
  phase.value = 'judging'
  try {
    const [a, b] = [await worth(before, uci, abort.signal), await worth(before, real.uci, abort.signal)]
    const loss = b - a
    settle(loss <= 2 ? FULL : loss <= 7 ? 2 : loss <= 14 ? 1 : 0)
  } catch (error) {
    if (error instanceof Aborted) return
    failed.value = String(error)
  }
}
function settle(points: number) {
  guess.value!.points = points
  score.value += points
  of.value += FULL
  phase.value = 'shown'
  sound(points >= 2 ? 'success' : points ? 'tick' : 'fail')
  replay.value!.at.value++
}
function reveal() {
  guess.value = null
  of.value += FULL
  phase.value = 'shown'
  replay.value!.forward()
}
function proceed() {
  const r = replay.value!
  guess.value = null
  if (r.at.value >= r.plies.length) return finish()
  r.forward()
  if (r.at.value >= r.plies.length) return finish()
  phase.value = 'yours'
}
function finish() {
  mode.value = 'over'
  const before = profile.models[id]
  if (!before || score.value / of.value > before.score / before.of) profile.models[id] = { score: score.value, of: of.value }
  profile.record({ reviews: 1 })
  sound('fanfare')
  if (score.value / of.value >= 0.5) celebrate()
}

// --- what is shown ----------------------------------------------------------------
const text = computed(() => {
  const r = replay.value!
  const g = game.value!
  const at = r.at.value
  if (mode.value === 'over') return t('model.over', { score: percent(Math.round((100 * score.value) / of.value)) })
  if (mode.value === 'guess') {
    if (phase.value === 'yours') return [r.comment(at), t('model.your', { name: pick(g[g.side]) })].filter(Boolean).join('\n\n')
    if (phase.value === 'judging') return t('model.judging')
    const x = guess.value
    const move = r.ply.value!.san
    const verdict = !x ? '' : x.uci === r.ply.value!.uci ? t('model.same') : t(x.points === FULL ? 'model.asGood' : x.points === 0 ? 'model.weak' : 'model.fair', { mine: x.san, move })
    return [verdict, r.comment(at)].filter(Boolean).join('\n\n')
  }
  return at ? r.comment(at) || `[[${r.ply.value!.san}]]` : g.intro ? pick(g.intro) : `${pick(g.goal)}\n\n${t('model.intro')}`
})
const mood = computed(() => {
  if (mode.value === 'over') return 'proud'
  if (mode.value === 'read') return 'calm'
  if (phase.value !== 'shown') return 'think'
  return !guess.value ? 'calm' : guess.value.points >= 2 ? 'happy' : guess.value.points ? 'calm' : 'worried'
})
const board = computed(() => {
  const r = replay.value!
  if (mode.value === 'guess' && phase.value === 'judging') return { fen: guess.value!.fen, lastMove: guess.value!.uci }
  const own: Arrow[] = phase.value === 'shown' && guess.value && guess.value.uci !== r.ply.value?.uci ? [{ from: guess.value.uci.slice(0, 2), to: guess.value.uci.slice(2, 4), brush: 'yellow' }] : []
  return { fen: r.fen.value, lastMove: r.ply.value?.uci, arrows: mode.value === 'guess' && phase.value === 'yours' ? [] : [...r.arrows.value, ...own], badge: mode.value === 'guess' && phase.value === 'yours' ? null : r.badge.value }
})
const ended = computed(() => !!replay.value && replay.value.at.value === replay.value.plies.length)
const reading = computed(() => mode.value !== 'guess')
useKeys({
  ArrowRight: () => reading.value && replay.value!.forward(),
  ArrowLeft: () => reading.value && replay.value!.back(),
  Enter: () => (reading.value ? replay.value!.forward() : phase.value === 'shown' && proceed()),
})
</script>

<template>
  <div v-if="failed" class="page"><h1>{{ t('nav.models') }}</h1><p role="alert">{{ t('model.missing') }} <bdi class="faint small">{{ failed }}</bdi></p><RouterLink to="/models" class="btn primary">{{ t('model.back') }}</RouterLink></div>
  <div v-else-if="game && replay" class="boardroom">
    <BoardWithBar>
      <template #top><p class="player"><b>{{ pick(game[orientation === 'white' ? 'black' : 'white']) }}</b></p></template>
      <ChessBoard v-bind="board" :orientation="orientation" :movable="mode === 'guess' && phase === 'yours' ? game.side : null" @move="attempt" />
      <template #bottom>
        <p class="player"><b>{{ pick(game[orientation]) }}</b></p>
        <BoardControls v-if="reading" :at-start="!replay.at.value" :at-end="ended" @first="replay.go(0)" @back="replay.back" @forward="replay.forward" @last="replay.go(999)" @flip="orientation = orientation === 'white' ? 'black' : 'white'" />
      </template>
    </BoardWithBar>

    <aside>
      <header>
        <RouterLink to="/models" class="crumb"><ArrowLeft :size="17" class="flip" />{{ t('nav.models') }}</RouterLink>
        <h1>{{ pick(game.title) }}</h1>
        <p class="muted">{{ pick(game.place) }} · <span class="num">{{ game.year }}</span> · <span class="ltr num">{{ game.result }}</span></p>
      </header>

      <CoachSays :text="text" :mood="mood" />

      <div v-if="mode === 'guess'" class="row between score" aria-live="polite">
        <span class="muted">{{ t('model.points', { n: score, of }) }}</span>
        <b v-if="phase === 'shown' && guess" v-pop class="num ltr" :class="guess.points >= 2 ? 'up' : guess.points ? '' : 'down'">+{{ guess.points }}</b>
      </div>
      <p v-else-if="mode === 'over'" class="total num"><CountUp :value="Math.round((100 * score) / of)" :format="(n) => percent(Math.round(n))" /></p>

      <div class="row wrap">
        <template v-if="mode === 'guess'">
          <button v-if="phase === 'shown'" class="btn primary grow" autofocus @click="proceed">{{ t('continue') }}<ArrowRight :size="19" class="flip" /></button>
          <button v-else class="btn" :disabled="phase !== 'yours'" @click="reveal"><Eye :size="19" />{{ t('model.show') }}</button>
          <button class="btn ghost" @click="mode = 'read'"><BookOpen :size="18" />{{ t('model.read') }}</button>
        </template>
        <template v-else>
          <button v-if="mode === 'read' && !ended" class="btn primary grow" @click="replay.forward">{{ t('lesson.nextMove') }}<ArrowRight :size="19" class="flip" /></button>
          <button class="btn" :class="{ 'primary grow': ended }" @click="begin"><Target :size="19" />{{ t('model.guess') }}</button>
        </template>
      </div>

      <LineMoves v-if="reading" :replay="replay" />
      <RouterLink v-if="reading" class="btn small ghost" :to="{ path: '/analysis', query: { moves: replay.plies.map((p) => p.uci).join(' '), color: game.side } }"><Microscope :size="17" />{{ t('analyse') }}</RouterLink>
    </aside>
  </div>
</template>

<style scoped>
h1 { font-size: 25px; }
.crumb { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; color: var(--ink-3); text-decoration: none; }
.crumb:hover { color: var(--ink); }
.player { display: flex; align-items: center; gap: 8px; min-height: 26px; }
.score b { font: 800 27px var(--display); }
.up { color: var(--good); }
.down { color: var(--bad); }
.total { font: 800 60px/1.1 var(--display); color: var(--sun); }
[dir='rtl'] .flip { transform: scaleX(-1); }
</style>
