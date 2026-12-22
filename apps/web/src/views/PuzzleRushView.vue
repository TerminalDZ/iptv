<script setup lang="ts">
import { celebrate, vPop } from '@/lib/motion'
import { Heart, SkipForward, Trophy } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import CoachSays from '@/components/CoachSays.vue'
import CountUp from '@/components/CountUp.vue'
import PuzzleBoard from '@/components/PuzzleBoard.vue'
import { puzzles } from '@/core/chess'
import type { Puzzle } from '@/core/types'
import { number, t, tn } from '@/i18n'
import { sound } from '@/lib/sound'
import { usePuzzle } from '@/lib/usePuzzle'
import { useProfile, type Best } from '@/stores/profile'
import { useStudy } from '@/stores/study'

const route = useRoute()
const profile = useProfile()
const study = useStudy()
const MODES = {
  rush3: { seconds: 180, lives: 3 },
  rush5: { seconds: 300, lives: 3 },
  survival: { seconds: 0, lives: 3 },
  streak: { seconds: 0, lives: 1 },
}
type Mode = keyof typeof MODES
const mode = computed<Mode>(() => (String(route.query.mode) in MODES ? (route.query.mode as Mode) : 'rush3'))
const rules = computed(() => MODES[mode.value])

const state = ref<'ready' | 'on' | 'over'>('ready')
const score = ref(0)
const lives = ref(3)
const left = ref(0)
const skipped = ref(false)
const record = ref(false)
const missed = ref<Puzzle[]>([])
const failure = ref('')
let list: Puzzle[] = []
let ends = 0
let clock: ReturnType<typeof setInterval> | undefined
let pause: ReturnType<typeof setTimeout> | undefined

const run = usePuzzle({
  fast: true,
  onResult(solved, puzzle) {
    if (state.value !== 'on') return
    if (solved) {
      score.value++
      sound('tick')
    } else {
      lives.value--
      missed.value.push(puzzle)
      study.add({ id: puzzle.id, kind: 'puzzle', rating: puzzle.rating })
    }
    pause = setTimeout(() => (lives.value > 0 ? next() : finish()), solved ? 260 : 700)
  },
})

async function begin() {
  window.scrollTo({ top: 0 })
  failure.value = ''
  try {
    const library = await puzzles()
    // From easy to far beyond the player's strength, so every run has an end.
    const from = Math.max(500, Math.round(Math.min(profile.puzzle.rating - 700, 1300)))
    list = await library.ladder(from, 2900, mode.value === 'streak' ? 70 : 110)
    Object.assign(run.state, { phase: 'idle' })
    score.value = 0
    lives.value = rules.value.lives
    skipped.value = false
    record.value = false
    missed.value = []
    state.value = 'on'
    if (rules.value.seconds) {
      ends = Date.now() + rules.value.seconds * 1000
      left.value = rules.value.seconds
      clock = setInterval(() => {
        left.value = Math.max(0, (ends - Date.now()) / 1000)
        if (left.value <= 0) finish()
      }, 200)
    }
    next()
  } catch (error) {
    failure.value = String(error)
  }
}
function next() {
  const puzzle = list.shift()
  if (puzzle) run.load(puzzle)
  else finish()
}
function skip() {
  skipped.value = true
  next()
}
function finish() {
  if (state.value !== 'on') return
  clearInterval(clock)
  clearTimeout(pause)
  state.value = 'over'
  run.state.phase = 'idle'
  record.value = profile.best(mode.value as Best, score.value)
  profile.record({ puzzles: score.value + missed.value.length, solved: score.value })
  sound(record.value ? 'fanfare' : 'success')
  if (record.value) celebrate()
}
onMounted(() => void puzzles().catch((e) => (failure.value = String(e))))
onBeforeUnmount(() => {
  clearInterval(clock)
  clearTimeout(pause)
})
const time = computed(() => `${Math.floor(left.value / 60)}:${String(Math.floor(left.value % 60)).padStart(2, '0')}`)
</script>

<template>
  <div class="boardroom">
    <PuzzleBoard :run="run" />
    <aside>
      <h1>{{ t(`puzzle.${mode}`) }}</h1>
      <template v-if="state === 'ready'">
        <CoachSays :text="failure ? t('error', { detail: failure }) : t(`puzzle.${mode}Note`)" />
        <button class="btn primary big" @click="begin">{{ t('start') }}</button>
        <p class="muted">{{ t('puzzle.best', { n: profile.bests[mode] }) }}</p>
      </template>
      <template v-else-if="state === 'on'">
        <p v-pop="score" class="score num" aria-live="polite">{{ number(score) }}</p>
        <div class="row between">
          <p class="hearts ltr" role="img" :aria-label="tn('puzzle.lives', lives)"><Heart v-for="i in rules.lives" :key="i" :size="28" :class="{ gone: i > lives }" /></p>
          <time v-if="rules.seconds" class="num ltr" :class="{ low: left < 20 }">{{ time }}</time>
        </div>
        <p class="muted">{{ t(run.state.orientation === 'white' ? 'board.whiteToMove' : 'board.blackToMove') }}</p>
        <button v-if="mode === 'streak'" class="btn" :disabled="skipped || run.state.phase !== 'solve'" @click="skip"><SkipForward :size="19" class="flip" />{{ t('puzzle.skip') }}</button>
      </template>
      <template v-else>
        <CoachSays :mood="record ? 'proud' : 'happy'" :text="record ? t('puzzle.newBest') : t('puzzle.runOver')" />
        <p class="score num"><Trophy v-if="record" v-pop :size="44" /><CountUp :value="score" /></p>
        <button class="btn primary" @click="begin">{{ t('puzzle.again') }}</button>
        <template v-if="missed.length">
          <p class="muted">{{ t('puzzle.missedNote') }}</p>
          <RouterLink to="/puzzles/review" class="btn">{{ tn('puzzle.due', study.duePuzzles.length) }}</RouterLink>
        </template>
      </template>
    </aside>
  </div>
</template>

<style scoped>
h1 { font-size: 26px; }
.score { font: 800 84px/1 var(--display); display: flex; align-items: center; gap: 14px; }
.score svg { color: var(--sun); }
.hearts { display: flex; gap: 6px; }
.hearts svg { color: var(--clay); fill: var(--clay); }
.hearts .gone { color: var(--line-strong); fill: none; }
time { font: 700 34px/1.2 var(--display); }
.low { color: var(--bad); }
[dir='rtl'] .flip { transform: scaleX(-1); }
@media (max-width: 960px) { .score { font-size: 54px; } }
</style>
