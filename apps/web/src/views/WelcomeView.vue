<script setup lang="ts">
import { ArrowRight, Check, X } from '@lucide/vue'
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import ChessBoard from '@/components/ChessBoard.vue'
import CoachFigure from '@/components/CoachFigure.vue'
import CoachSays from '@/components/CoachSays.vue'
import CountUp from '@/components/CountUp.vue'
import PuzzleBoard from '@/components/PuzzleBoard.vue'
import ZelligeBand from '@/components/ZelligeBand.vue'
import { STAGES } from '@/content/stages'
import { play, puzzles } from '@/core/chess'
import { LOCALE_NAMES, LOCALES, number, pick, t, tn } from '@/i18n'
import { turnOf } from '@/lib/board'
import { ImportError, siteRating } from '@/lib/import'
import { celebrate, vRise } from '@/lib/motion'
import { createPlacement, type PlacementPosition, type PlacementTest } from '@/lib/placement'
import { moveSound, sound } from '@/lib/sound'
import { usePuzzle } from '@/lib/usePuzzle'
import { useProfile } from '@/stores/profile'
import { useSettings } from '@/stores/settings'

const PUZZLES = 10
const MOVES = 8
const route = useRoute()
const router = useRouter()
const profile = useProfile()
const settings = useSettings()

type Step = 'hello' | 'new' | 'ready' | 'puzzles' | 'moves' | 'result'
const step = ref<Step>('hello')
const STARTS = [['never', 300], ['rules', 650], ['casual', 1000], ['regular', 1450], ['strong', 1900]] as const
const chosen = ref<number | null>(null)
const failure = ref('')

onMounted(() => {
  if (route.query.new) choose(300)
  else if (route.query.test) choose(profile.known ? profile.level : profile.stated)
})
function choose(stated: number) {
  chosen.value = stated
  profile.stated = stated
  profile.save()
  step.value = stated <= 300 ? 'new' : 'ready'
}
function onboard() {
  profile.onboarded = true
  profile.save()
}
function begin() {
  onboard()
  void router.push('/learn/board')
}
function skip() {
  onboard()
  void router.push('/')
}

// --- a rating from another site --------------------------------------------------
const site = ref<'chesscom' | 'lichess'>('chesscom')
const busy = ref(false)
const linked = ref<number | null>(null)
async function link() {
  const user = settings[site.value].trim()
  if (!user) return
  busy.value = true
  failure.value = ''
  try {
    linked.value = await siteRating(site.value, user)
    if (linked.value) profile.stated = linked.value
    else failure.value = t('import.error.empty')
  } catch (error) {
    failure.value = error instanceof ImportError ? t(`import.error.${error.code}`) : t('error', { detail: String(error) })
  } finally {
    busy.value = false
  }
}

// --- the test ----------------------------------------------------------------------
let test: PlacementTest
let positions: PlacementPosition[] = []
const at = ref(0)
const results = ref<(boolean | null)[]>([])
const message = ref('')
let timer: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => clearTimeout(timer))

const run = usePuzzle({
  onResult(solved, puzzle) {
    test.puzzle(puzzle.rating, solved)
    results.value.push(solved)
    message.value = t(solved ? 'test.solved' : 'test.missed')
    sound(solved ? 'success' : 'tick')
    void puzzles().then((l) => l.markSeen([puzzle.id]))
    clearTimeout(timer)
    timer = setTimeout(nextPuzzle, 1000)
  },
})
async function start() {
  try {
    const [, found] = await Promise.all([puzzles(), import('@/content/placement.json')])
    const all = found.default as unknown as PlacementPosition[]
    positions = [...all].sort(() => Math.random() - 0.5).slice(0, MOVES)
    test = createPlacement(profile.stated, linked.value ? 220 : 380)
    results.value = []
    at.value = 0
    step.value = 'puzzles'
    await nextPuzzle()
  } catch (error) {
    failure.value = t('error', { detail: String(error) })
  }
}
async function nextPuzzle() {
  message.value = ''
  if (at.value >= PUZZLES) {
    at.value = 0
    step.value = 'moves'
    return showMove()
  }
  at.value++
  const [puzzle] = await (await puzzles()).pick(Math.min(2900, Math.max(450, test.nextPuzzle())), [], 1)
  if (puzzle) run.load(puzzle)
}
function unknown() {
  if (step.value === 'puzzles') {
    if (run.state.phase === 'solve' && !run.state.failed) run.reveal()
  } else if (still.movable) showMove()
}

const still = reactive({ fen: '', last: null as string | null, side: 'white' as 'white' | 'black', movable: false })
function showMove() {
  message.value = ''
  const next = positions[at.value]
  if (!next) return finish()
  at.value++
  Object.assign(still, { fen: next.fen, last: next.last, side: turnOf(next.fen), movable: true })
}
function answer(uci: string) {
  const position = positions[at.value - 1]!
  const { ply } = play(still.fen, uci)
  // Under-promotions are not part of the statistics.
  test.move(position, position.loss[uci] === undefined ? `${uci.slice(0, 4)}q` : uci)
  Object.assign(still, { fen: ply.fen, last: uci, movable: false })
  moveSound(ply)
  results.value.push(null)
  message.value = t('test.noted')
  timer = setTimeout(showMove, 700)
}

const result = ref<ReturnType<PlacementTest['result']> | null>(null)
const stage = computed(() => STAGES[profile.stage]!)
function finish() {
  result.value = test.result()
  profile.place({ date: Date.now(), ...result.value, margin: Math.max(90, result.value.margin) })
  profile.record({ reviews: 1 })
  step.value = 'result'
  sound('fanfare')
  void nextTick(celebrate)
}
const done = computed(() => (step.value === 'moves' ? PUZZLES : 0) + at.value)
watch(step, () => scrollTo({ top: 0 }))
</script>

<template>
  <div v-if="step === 'puzzles' || step === 'moves'" class="test">
    <header class="row">
      <button class="icon-btn" :aria-label="t('test.quit')" :title="t('test.quit')" @click="skip"><X :size="22" /></button>
      <div class="steps" role="progressbar" :aria-label="t('me.test')" :aria-valuenow="done" aria-valuemin="0" :aria-valuemax="PUZZLES + MOVES">
        <i v-for="i in PUZZLES + MOVES" :key="i" :class="{ now: i === done, ok: results[i - 1] === true, no: results[i - 1] === false, past: i < done && results[i - 1] === null, gap: i === PUZZLES + 1 }" />
      </div>
    </header>
    <div class="boardroom">
      <PuzzleBoard v-if="step === 'puzzles'" :run="run" />
      <ChessBoard v-else :fen="still.fen" :orientation="still.side" :last-move="still.last" :movable="still.movable ? still.side : null" @move="answer" />
      <aside>
        <h1>{{ step === 'puzzles' ? t('test.puzzle', { n: at, total: PUZZLES }) : t('test.move', { n: at, total: MOVES }) }}</h1>
        <CoachSays :text="message || t(step === 'puzzles' ? 'test.find' : 'test.play')" :mood="message && results.at(-1) ? 'happy' : 'think'" />
        <p class="muted">{{ t((step === 'puzzles' ? run.state.orientation : still.side) === 'white' ? 'board.whiteToMove' : 'board.blackToMove') }}</p>
        <button class="btn" :disabled="!!message || (step === 'puzzles' && run.state.phase !== 'solve')" @click="unknown">{{ t('test.unknown') }}</button>
      </aside>
    </div>
  </div>

  <div v-else class="welcome">
    <ZelligeBand />
    <section :key="step" v-rise class="sheet">
      <template v-if="step === 'hello'">
        <div class="langs"><button v-for="l in LOCALES" :key="l" :lang="l" :class="{ on: settings.locale === l }" @click="settings.locale = l">{{ LOCALE_NAMES[l] }}</button></div>
        <CoachFigure :size="150" mood="happy" class="big" />
        <h1>{{ t('hi.title') }}</h1>
        <p class="lead">{{ t('hi.text') }}</p>
        <label class="field"><span>{{ t('hi.name') }}</span><input v-model.trim="profile.name" class="input" maxlength="40" autocomplete="nickname" @change="profile.save()" /></label>
        <div class="field">
          <span id="howmuch">{{ t('hi.level') }}</span>
          <div class="choices" role="group" aria-labelledby="howmuch">
            <button v-for="([key, elo], i) in STARTS" :key="key" @click="choose(elo)"><i aria-hidden="true"><b v-for="n in 5" :key="n" :class="{ lit: n <= i + 1 }" /></i>{{ t(`hi.${key}`) }}<ArrowRight :size="19" class="flip" /></button>
          </div>
        </div>
      </template>

      <template v-else-if="step === 'new'">
        <CoachFigure :size="150" mood="proud" class="big" />
        <h1>{{ profile.name ? t('home.welcomeBack', { name: profile.name }) : t('hi.title') }}</h1>
        <p class="lead">{{ t('hi.newText') }}</p>
        <button class="btn primary big" @click="begin">{{ t('hi.firstLesson') }}<ArrowRight :size="20" class="flip" /></button>
        <button class="btn ghost" @click="step = 'hello'">{{ t('previous') }}</button>
      </template>

      <template v-else-if="step === 'ready'">
        <CoachFigure :size="130" mood="think" class="big" />
        <h1>{{ t('hi.testTitle') }}</h1>
        <p class="lead">{{ t('hi.testText', { puzzles: PUZZLES, moves: MOVES }) }}</p>
        <form class="card stack site" @submit.prevent="link">
          <p>{{ t('hi.account') }}</p>
          <div class="segmented" role="group"><button type="button" :aria-pressed="site === 'chesscom'" @click="site = 'chesscom'">Chess.com</button><button type="button" :aria-pressed="site === 'lichess'" @click="site = 'lichess'">Lichess</button></div>
          <div class="row"><input v-model="settings[site]" class="input" :dir="settings[site] ? 'ltr' : undefined" autocapitalize="off" autocomplete="off" spellcheck="false" :aria-label="t('import.username', { site: site === 'chesscom' ? 'Chess.com' : 'Lichess' })" :placeholder="t('import.username', { site: site === 'chesscom' ? 'Chess.com' : 'Lichess' })" /><button class="btn" :disabled="busy || !settings[site].trim()">{{ t('hi.continue') }}</button></div>
          <p v-if="linked" class="good"><Check :size="18" :stroke-width="3" />{{ t('hi.linked', { n: linked }) }}</p>
        </form>
        <p v-if="failure" role="alert" class="bad">{{ failure }}</p>
        <button class="btn primary big" @click="start">{{ t('hi.testStart') }}<ArrowRight :size="20" class="flip" /></button>
        <button class="btn ghost" @click="skip">{{ t('hi.skip') }}</button>
      </template>

      <template v-else-if="result">
        <CoachFigure :size="120" mood="proud" class="big" />
        <h1 class="small-title">{{ t('test.result') }}</h1>
        <p class="rating"><CountUp :value="result.rating" /></p>
        <p class="muted">{{ t('test.margin', { low: number(result.rating - Math.max(90, result.margin)), high: number(result.rating + Math.max(90, result.margin)) }) }}</p>
        <dl>
          <div><dt>{{ t('test.tactics') }}</dt><dd><CountUp :value="result.tactics" /></dd></div>
          <div v-if="result.play"><dt>{{ t('test.moves') }}</dt><dd><CountUp :value="result.play" /></dd></div>
          <div><dt>{{ t('test.stage') }}</dt><dd>{{ pick(stage.name) }}</dd></div>
        </dl>
        <div class="field">
          <span id="daily">{{ t('test.minutes') }}</span>
          <div class="segmented" role="group" aria-labelledby="daily"><button v-for="n in [10, 20, 30, 45, 60]" :key="n" :aria-pressed="settings.minutes === n" :aria-label="tn('minutes', n)" @click="settings.minutes = n">{{ number(n) }}</button></div>
        </div>
        <RouterLink to="/" class="btn primary big">{{ t('test.toPlan') }}<ArrowRight :size="20" class="flip" /></RouterLink>
      </template>
    </section>
  </div>
</template>

<style scoped>
.welcome { position: relative; min-height: 100dvh; display: grid; place-items: center; padding: 28px 16px 60px; overflow: hidden; isolation: isolate; }
.sheet { position: relative; width: min(100%, 560px); display: grid; gap: 18px; justify-items: stretch; text-align: center; }
.sheet > .big { margin-inline: auto; }
.sheet h1 { font-size: clamp(30px, 5vw, 42px); }
.sheet .small-title { font-size: 24px; color: var(--ink-2); }
.lead { font-size: 18px; color: var(--ink-2); text-wrap: pretty; }
.field { text-align: start; }
.langs { display: flex; justify-content: center; gap: 6px; }
.langs button { min-height: 44px; padding: 4px 14px; border-radius: 10px; color: var(--ink-3); font-weight: 500; }
.langs .on { color: var(--ink); box-shadow: inset 0 -3px var(--clay); border-radius: 0; }
.choices { display: grid; gap: 8px; }
.choices button { display: flex; align-items: center; gap: 16px; min-height: 58px; padding: 10px 18px; border-radius: 15px; background: var(--panel); text-align: start; font-weight: 500; font-size: 17px; transition: background 0.15s, translate 0.25s cubic-bezier(0.3, 1.7, 0.5, 1); }
.choices button:hover { background: var(--panel-3); translate: 6px 0; }
[dir='rtl'] .choices button:hover { translate: -6px 0; }
.choices svg { margin-inline-start: auto; color: var(--ink-3); }
.choices i { display: flex; align-items: end; gap: 3px; direction: ltr; }
.choices i b { width: 6px; border-radius: 2px; background: var(--line-strong); }
.choices i b:nth-child(1) { height: 8px; } .choices i b:nth-child(2) { height: 12px; } .choices i b:nth-child(3) { height: 16px; } .choices i b:nth-child(4) { height: 20px; } .choices i b:nth-child(5) { height: 24px; }
.choices .lit { background: var(--clay); }
.site { text-align: start; }
.site .input { flex: 1; min-width: 0; }
.good { display: flex; align-items: center; gap: 8px; color: var(--good); font-weight: 500; }
.bad { color: var(--bad); font-weight: 500; }
.rating { font: 800 clamp(84px, 20vw, 128px)/1 var(--display); color: var(--sun); }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 10px; margin: 0; }
dl > div { background: var(--panel); border-radius: 15px; padding: 13px; }
dt { font-size: 14px; color: var(--ink-3); }
dd { margin: 0; font: 700 22px/1.3 var(--display); }
.test > header { gap: 14px; max-width: 1240px; margin-inline: auto; padding: 14px clamp(12px, 2vw, 28px) 0; }
.steps { display: flex; gap: 5px; flex: 1; }
.steps i { flex: 1; height: 9px; border-radius: 5px; background: var(--panel-3); transition: background 0.35s, scale 0.35s cubic-bezier(0.3, 1.8, 0.5, 1); }
.steps .now { background: var(--clay); scale: 1 1.45; }
.steps .past, .steps .ok { background: var(--glaze); }
.steps .no { background: color-mix(in oklab, var(--bad), var(--panel-3) 35%); }
.steps .gap { margin-inline-start: 10px; }
[dir='rtl'] .flip { transform: scaleX(-1); }
@media (max-width: 560px) { .sheet > .big { width: 96px; height: auto; } .sheet { gap: 14px; } .lead { font-size: 16.5px; } }
</style>
