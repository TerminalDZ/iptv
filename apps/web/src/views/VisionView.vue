<script setup lang="ts">
import { ArrowRight } from '@lucide/vue'
import { computed, onBeforeUnmount, reactive, ref } from 'vue'
import ChessBoard from '@/components/ChessBoard.vue'
import CoachFigure from '@/components/CoachFigure.vue'
import CoachSays from '@/components/CoachSays.vue'
import RichText from '@/components/RichText.vue'
import SanText from '@/components/SanText.vue'
import { info, play } from '@/core/chess'
import { t, tn } from '@/i18n'
import { boardOf, pieces } from '@/lib/board'
import { celebrate, vPop, vRise } from '@/lib/motion'
import { sound } from '@/lib/sound'
import { useKeys } from '@/lib/useKeys'
import { useProfile } from '@/stores/profile'
import { pieceUrl, useSettings } from '@/stores/settings'

const profile = useProfile()
const settings = useSettings()
const mode = ref<'blind' | 'squares'>('blind')
const state = ref<'ready' | 'on' | 'over'>('ready')
const score = ref(0)
const lives = ref(3)
const record = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
let clock: ReturnType<typeof setInterval> | undefined
onBeforeUnmount(() => {
  clearTimeout(timer)
  clearInterval(clock)
})
const pick = <T,>(list: T[]): T => list[Math.floor(Math.random() * list.length)]!
const SQUARES = [...'abcdefgh'].flatMap((f) => [...'12345678'].map((r) => f + r))

// --- following moves ----------------------------------------------------------------
interface Task { fen: string; sans: string[]; end: string; piece: string; from: string; answer: string }
const task = ref<Task | null>(null)
const answered = ref('')

/** A quiet position with one piece of a kind on each side, and random legal moves. */
function invent(plies: number): Task {
  for (;;) {
    const map = new Map<string, string>()
    const men = ['K', 'k', pick(['Q', 'R', 'B', 'N']), pick(['r', 'b', 'n']), pick(['N', 'B', 'R']), pick(['n', 'q', 'b'])]
    if (new Set(men).size < 6) continue
    const free = [...SQUARES]
    for (const m of men) map.set(free.splice(Math.floor(Math.random() * free.length), 1)[0]!, m)
    const fen = `${boardOf(map)} w - - 0 1`
    const hero = pick(men.filter((m) => m.toLowerCase() !== 'k'))
    const from = [...map].find(([, p]) => p === hero)![0]
    let at = from
    let moved = 0
    try {
      let now = info(fen)
      if (now.check) continue
      const sans: string[] = []
      while (sans.length < plies) {
        const mine = (now.turn === 'white') === (hero === hero.toUpperCase())
        const all = Object.entries(now.dests).flatMap(([a, to]) => to.map((b) => a + b)).filter((m) => !pieces(now.fen).has(m.slice(2, 4)))
        const own = all.filter((m) => m.startsWith(at))
        const uci = mine && own.length && (Math.random() < 0.7 || !moved) ? pick(own) : pick(all)
        if (!uci) throw new Error('no quiet move')
        const { ply } = play(now.fen, uci)
        if (uci.startsWith(at)) {
          at = uci.slice(2, 4)
          moved++
        }
        sans.push(ply.san)
        now = info(ply.fen)
      }
      if (moved && at !== from) return { fen, sans, end: now.fen, piece: hero, from, answer: at }
    } catch {
      // Kings side by side, or no quiet move left: try another position.
    }
  }
}
const plies = computed(() => 1 + Math.floor(score.value / 2))
function nextTask() {
  answered.value = ''
  task.value = invent(plies.value)
}
function tap(square: string) {
  if (!task.value || answered.value || state.value !== 'on') return
  answered.value = square
  const ok = square === task.value.answer
  sound(ok ? 'success' : 'fail')
  if (ok) score.value++
  else lives.value--
}
function go() {
  if (lives.value > 0) nextTask()
  else finish()
}
const marks = computed(() => (!answered.value || !task.value ? {} : { [answered.value]: 'hl-bad', [task.value.answer]: 'hl-good' }))
const code = computed(() => (task.value ? (task.value.piece === task.value.piece.toUpperCase() ? 'w' : 'b') + task.value.piece.toUpperCase() : 'wN'))

// --- squares by heart ---------------------------------------------------------------
const SECONDS = 60
const left = ref(SECONDS)
const q = reactive({ kind: 'colour' as 'colour' | 'knight' | 'bishop', a: 'e4', b: 'f6', yes: true })
const flash = ref<'ok' | 'no' | ''>('')
const xy = (s: string) => [s.charCodeAt(0) - 97, Number(s[1]) - 1] as const
const far = (a: string, b: string) => [Math.abs(xy(a)[0] - xy(b)[0]), Math.abs(xy(a)[1] - xy(b)[1])] as const
const knight = (a: string, b: string) => far(a, b)[0] * far(a, b)[1] === 2
const diagonal = (a: string, b: string) => a !== b && far(a, b)[0] === far(a, b)[1]
function nextQuestion() {
  q.kind = pick(['colour', 'colour', 'knight', 'bishop'])
  q.a = pick(SQUARES.filter((s) => s !== q.a))
  if (q.kind === 'colour') q.yes = (xy(q.a)[0] + xy(q.a)[1]) % 2 === 1
  else {
    const fits = q.kind === 'knight' ? knight : diagonal
    q.yes = Math.random() < 0.5
    // Wrong answers lie close by, so that a glance is not enough.
    q.b = pick(SQUARES.filter((s) => s !== q.a && fits(q.a, s) === q.yes && Math.max(...far(q.a, s)) <= (q.kind === 'knight' ? 3 : 5)))
  }
}
function say(yes: boolean) {
  if (state.value !== 'on' || mode.value !== 'squares') return
  const ok = yes === q.yes
  flash.value = ok ? 'ok' : 'no'
  sound(ok ? 'tick' : 'fail')
  if (ok) score.value++
  else if (--lives.value <= 0) return finish()
  clearTimeout(timer)
  timer = setTimeout(() => (flash.value = ''), 260)
  nextQuestion()
}
useKeys({ ArrowLeft: () => say(document.dir !== 'rtl'), ArrowRight: () => say(document.dir === 'rtl'), Enter: () => state.value === 'on' && answered.value && go() })

function begin() {
  score.value = 0
  lives.value = 3
  record.value = false
  state.value = 'on'
  if (mode.value === 'blind') return nextTask()
  nextQuestion()
  const end = performance.now() + SECONDS * 1000
  clearInterval(clock)
  clock = setInterval(() => {
    left.value = Math.max(0, (end - performance.now()) / 1000)
    if (!left.value) finish()
  }, 100)
}
function finish() {
  clearInterval(clock)
  state.value = 'over'
  task.value = null
  record.value = profile.best(mode.value === 'blind' ? 'vision' : 'squares', score.value)
  profile.record({ puzzles: 1, solved: 1 }, 'coordinates')
  sound(record.value ? 'fanfare' : 'success')
  if (record.value) celebrate()
}
const best = computed(() => profile.bests[mode.value === 'blind' ? 'vision' : 'squares'])
</script>

<template>
  <div v-if="state !== 'on'" class="page narrow">
    <header class="page-head"><div><h1>{{ t('tools.vision') }}</h1><p>{{ t('tools.visionText') }}</p></div></header>
    <CoachSays v-if="state === 'over'" :mood="record ? 'proud' : 'happy'" :text="record ? t('tools.newBest') : t('tools.score', { n: score })" />
    <div class="modes" role="group">
      <button v-for="m in (['blind', 'squares'] as const)" :key="m" class="card" :aria-pressed="mode === m" @click="mode = m"><b>{{ t(`see.${m}`) }}</b><span>{{ t(`see.${m}Text`) }}</span></button>
    </div>
    <div class="row wrap"><button class="btn primary big" @click="begin">{{ t(state === 'over' ? 'tools.again' : 'start') }}</button><span v-if="best" class="muted">{{ t('tools.best', { n: best }) }}</span></div>
  </div>

  <div v-else-if="mode === 'blind' && task" class="boardroom">
    <ChessBoard :key="answered ? 'end' : 'start'" :fen="answered ? task.end : task.fen" :marks="marks" pick-squares @square="tap" />
    <aside>
      <div class="row between"><p v-pop="score" class="points num">{{ score }}</p><p class="muted">{{ t('see.lives', { n: lives }) }}</p></div>
      <p class="muted">{{ tn('see.moves', task.sans.length) }}</p>
      <ol v-rise="task.fen" class="line ltr"><li v-for="(s, i) in task.sans" :key="i"><span v-if="i % 2 === 0" class="faint">{{ i / 2 + 1 }}.</span><SanText :san="s" /></li></ol>
      <div class="ask"><img :src="pieceUrl(code, settings.pieces)" alt="" /><p>{{ t('see.where') }}</p></div>
      <template v-if="answered">
        <CoachSays v-if="answered === task.answer" mood="happy" :text="t('see.right')" />
        <p v-else class="card"><RichText :text="t('see.wrong', { square: `[[${task.answer}]]` })" /></p>
        <button class="btn primary big" @click="go">{{ t('next') }}<ArrowRight :size="20" class="flip" /></button>
      </template>
    </aside>
  </div>

  <div v-else class="quick" :class="flash">
    <div class="bar"><i :style="{ width: `${(left / SECONDS) * 100}%` }" /></div>
    <div class="row between"><p v-pop="score" class="points num">{{ score }}</p><p class="muted">{{ t('see.lives', { n: lives }) }}</p></div>
    <CoachFigure :size="110" mood="think" />
    <p :key="q.kind + q.a + q.b" class="question" aria-live="polite">{{ t(`see.${q.kind}`, { a: `⁨${q.a}⁩`, b: `⁨${q.b}⁩` }) }}</p>
    <div class="answers">
      <button class="btn big" @click="say(true)">{{ t(q.kind === 'colour' ? 'see.light' : 'see.yes') }}</button>
      <button class="btn big" @click="say(false)">{{ t(q.kind === 'colour' ? 'see.dark' : 'see.no') }}</button>
    </div>
  </div>
</template>

<style scoped>
.narrow { max-width: 860px; display: grid; gap: 18px; }
.modes { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 300px), 1fr)); gap: 12px; }
.modes .card { text-align: start; display: grid; gap: 6px; align-content: start; }
.modes b { font: 700 22px var(--display); }
.modes span { color: var(--ink-2); }
.modes [aria-pressed='true'] { background: var(--panel-3); box-shadow: inset 0 0 0 3px var(--clay); }
.points { font: 800 64px/1 var(--display); color: var(--sun); }
.line { display: flex; flex-wrap: wrap; gap: 6px 14px; font: 700 27px/1.4 var(--display); padding: 14px 18px; background: var(--panel); border-radius: 16px; }
.line li { display: flex; gap: 6px; align-items: baseline; }
.ask { display: flex; align-items: center; gap: 14px; font-size: 19px; font-weight: 600; }
.ask img { width: 68px; height: 68px; padding: 5px; border-radius: 14px; background: color-mix(in oklab, var(--light), var(--dark) 45%); }
.quick { min-height: calc(100dvh - var(--tabbar, 0px)); max-width: 640px; margin-inline: auto; padding: 24px 18px; display: grid; gap: 20px; align-content: center; justify-items: center; }
.quick > .bar, .quick > .row { width: 100%; }
.question { font: 700 clamp(27px, 5vw, 42px)/1.35 var(--display); text-align: center; min-height: 3.6em; display: grid; place-items: center; animation: enter 0.25s cubic-bezier(0.2, 0.9, 0.3, 1); }
@keyframes enter { from { translate: 0 14px; opacity: 0; } }
.answers { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; width: 100%; }
.answers .btn { min-height: 84px; font-size: 23px; }
.quick.ok .points { color: var(--good); }
.quick.no .question { animation: no 0.26s; }
@keyframes no { 25% { translate: -9px 0; } 75% { translate: 9px 0; } }
[dir='rtl'] .flip { transform: scaleX(-1); }
</style>
