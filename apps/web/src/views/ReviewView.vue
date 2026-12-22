<script setup lang="ts">
import { Copy, ExternalLink, GraduationCap, Lightbulb, Microscope, RotateCcw, Undo2 } from '@lucide/vue'
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import { useRoute } from 'vue-router'
import BoardControls from '@/components/BoardControls.vue'
import BoardWithBar from '@/components/BoardWithBar.vue'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import CoachSays from '@/components/CoachSays.vue'
import EnginePanel from '@/components/EnginePanel.vue'
import EvalGraph from '@/components/EvalGraph.vue'
import GradeIcon from '@/components/GradeIcon.vue'
import PlayerStrip from '@/components/PlayerStrip.vue'
import ReviewMoves from '@/components/ReviewMoves.vue'
import ReviewSummary from '@/components/ReviewSummary.vue'
import { winPercent } from '@/core/chess'
import { Aborted, engine, type EngineLine } from '@/core/engine'
import type { Color, Review, ReviewedMove } from '@/core/types'
import { t, tn } from '@/i18n'
import { copyText } from '@/lib/files'
import { boardBadge, isError } from '@/lib/grades'
import { notesText, san } from '@/lib/notes'
import { openingName } from '@/lib/openings'
import { learnFromGames } from '@/lib/diagnosis'
import { SOURCE_NAMES } from '@/lib/import'
import { analyseGame } from '@/lib/review'
import { sound } from '@/lib/sound'
import { toast } from '@/lib/toast'
import { useKeys } from '@/lib/useKeys'
import { useTree } from '@/lib/useTree'
import { useGames, type SavedGame } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useSettings } from '@/stores/settings'
import { useStudy } from '@/stores/study'

const route = useRoute()
const games = useGames()
const profile = useProfile()
const settings = useSettings()
const study = useStudy()

const game = shallowRef<SavedGame>()
const review = shallowRef<Review>()
const missing = ref(false)
const failure = ref('')
const progress = ref(0)
const tree = useTree()
const orientation = ref<Color>('white')
const tab = ref<'summary' | 'moves'>('summary')
let job: AbortController | undefined

onMounted(async () => {
  await games.load()
  const found = games.get(decodeURIComponent(String(route.params.id)))
  if (!found) {
    missing.value = true
    return
  }
  game.value = found
  orientation.value = found.mine ?? 'white'
  tree.reset(found.startFen)
  for (const uci of found.moves) tree.move(uci, true)
  tree.first()
  const saved = await games.review(found.id)
  if (saved) review.value = saved.review
  else await analyse()
  // The diagnosis links to single moves of a game.
  if (Number(route.query.ply) > 0) {
    go(Number(route.query.ply))
    tab.value = 'moves'
  }
})
onBeforeUnmount(() => job?.abort())

async function analyse() {
  if (!game.value) return
  job?.abort()
  job = new AbortController()
  review.value = undefined
  failure.value = ''
  progress.value = 0
  try {
    const first = !game.value.reviewed
    const result = await analyseGame(game.value, {
      depth: settings.reviewDepth,
      signal: job.signal,
      onProgress: (a, b) => (progress.value = a / b),
    })
    review.value = result
    await games.saveReview(game.value, settings.reviewDepth, result)
    if (game.value.mine) learnFromGames()
    if (first && game.value.mine) profile.record({ reviews: 1 }, 'review_game')
    sound('success')
  } catch (error) {
    if (!(error instanceof Aborted)) failure.value = String(error)
  }
}

// Nodes 1…n of the tree are the game itself; anything else is a side line.
const count = computed(() => game.value?.moves.length ?? 0)
const onGame = computed(() => tree.at.value <= count.value)
const ply = computed(() => (onGame.value ? tree.at.value : 0))
const move = computed<ReviewedMove | undefined>(() => review.value?.moves[ply.value - 1])
const go = (n: number) => tree.go(Math.min(count.value, Math.max(0, n)))
function returnToGame() {
  let id = tree.at.value
  while (id > count.value) id = tree.node(id).parent
  tree.go(id)
}

const side = ref<EngineLine[]>([])
const engineOn = ref(true)
const score = computed<{ cp?: number | null; mate?: number | null }>(() =>
  onGame.value ? (move.value ?? { cp: 20 }) : (side.value[0] ?? {}),
)

// Practice: go back to each mistake and find something better.
const retry = ref<{ list: ReviewedMove[]; index: number; state: 'ask' | 'checking' | 'wrong' | 'right' | 'shown'; hint: boolean; tries: number; found: number } | null>(null)
const mySide = computed<Color>(() => game.value?.mine ?? orientation.value)
const mistakes = computed(() => {
  const own = review.value?.moves.filter((m) => m.color === mySide.value && isError(m.grade) && m.best_uci) ?? []
  const serious = own.filter((m) => m.grade !== 'inaccuracy')
  return serious.length ? serious : own
})
const task = computed(() => retry.value?.list[retry.value.index])
function startRetry() {
  retry.value = { list: mistakes.value, index: -1, state: 'ask', hint: false, tries: 0, found: 0 }
  orientation.value = mySide.value
  nextMistake()
}
function nextMistake() {
  const r = retry.value!
  if (r.index + 1 >= r.list.length) {
    retry.value = null
    profile.record({}, 'review_game')
    toast(t('review.retryDone', { found: r.found, total: r.list.length }))
    return
  }
  Object.assign(r, { index: r.index + 1, state: 'ask', hint: false, tries: 0 })
  tree.at.value = task.value!.ply - 1
}

/** Mistakes with one clear answer come back later as puzzles. */
function remember(m: ReviewedMove) {
  const clear = m.notes.some((n) => /^bad\.(misses_mate|missed_)/.test(n.key))
  if (!clear || m.ply < 2 || !game.value) return
  const id = `own:${game.value.id}:${m.ply}`
  const from = tree.node(m.ply - 2).fen
  study.add({
    id, kind: 'puzzle', rating: profile.level,
    own: { id, rating: profile.level, themes: [], fen: from, moves: [game.value.moves[m.ply - 2]!, m.best_uci!] },
  })
}

async function attempt(uci: string) {
  const m = task.value!
  const r = retry.value!
  if (r.state === 'checking' || r.state === 'right' || r.state === 'shown') return
  if (uci === m.uci) {
    r.state = 'wrong'
    r.tries++
    return
  }
  tree.move(uci)
  if (uci !== m.best_uci) {
    r.state = 'checking'
    const before = review.value!.moves[m.ply - 2]?.win ?? 52
    try {
      const { lines } = await engine().search({ fen: tree.current.value.fen, depth: 14 })
      const status = tree.position.value.status
      const l = lines[0]
      const win = status === 'checkmate' ? (m.color === 'white' ? 100 : 0) : status ? 50 : l?.mate != null ? (l.mate > 0 ? 100 : 0) : winPercent(l?.cp ?? 0)
      const loss = m.color === 'white' ? before - win : win - before
      if (loss > 5) {
        r.state = 'wrong'
        r.tries++
        remember(m)
        sound('fail')
        setTimeout(() => {
          if (retry.value === r && task.value === m && r.state === 'wrong') tree.at.value = m.ply - 1
        }, 900)
        return
      }
    } catch (error) {
      if (!(error instanceof Aborted)) failure.value = String(error)
      return
    }
  }
  if (!r.tries) r.found++
  r.state = 'right'
  sound('success')
}
function show() {
  const m = task.value!
  remember(m)
  tree.at.value = m.ply - 1
  tree.move(m.best_uci!)
  retry.value!.state = 'shown'
}

function moved(uci: string) {
  if (retry.value) void attempt(uci)
  else tree.move(uci)
}

const arrows = computed<Arrow[]>(() => {
  if (retry.value) {
    const best = task.value?.best_uci
    return retry.value.hint && retry.value.state === 'ask' && best ? [{ from: best.slice(0, 2), brush: 'yellow' }] : []
  }
  if (!onGame.value) {
    const pv = side.value[0]?.pv.split(' ')[0]
    return pv ? [{ from: pv.slice(0, 2), to: pv.slice(2, 4), brush: 'blue' }] : []
  }
  const m = move.value
  return m && isError(m.grade) && m.best_uci ? [{ from: m.best_uci.slice(0, 2), to: m.best_uci.slice(2, 4), brush: 'green' }] : []
})
const badge = computed(() => {
  const m = move.value
  return m && !retry.value ? { square: m.uci.slice(2, 4), svg: boardBadge(m.grade) } : null
})

const speech = computed(() => {
  const g = game.value
  if (failure.value) return t('error', { detail: failure.value })
  if (!g || !review.value) return t('review.working')
  const r = retry.value
  if (r) {
    const m = task.value!
    if (r.state === 'right') return `${t('review.retryRight')} ${notesText(m.notes.filter((n) => n.key.startsWith('bad.miss') || n.key.startsWith('bad.better')), 1)}`
    if (r.state === 'shown') return t('review.retryShown', { move: san(m.best_san!) })
    if (r.state === 'checking') return t('review.retryChecking')
    if (r.state === 'wrong') return t('review.retryWrong')
    return t('review.retryAsk', { move: san(m.san) })
  }
  if (!onGame.value) return t('review.sideLine')
  const m = move.value
  if (!m) {
    const mine = mySide.value === 'white' ? review.value.white : review.value.black
    const errors = (mine.grades.blunder ?? 0) + (mine.grades.mistake ?? 0) + (mine.grades.miss ?? 0)
    return `${t(mine.accuracy >= 85 ? 'review.great' : mine.accuracy >= 70 ? 'review.fair' : 'review.rough')} ${errors ? tn('review.errors', errors) : t('review.clean')}`
  }
  const comments = notesText(m.notes, isError(m.grade) ? 3 : 2)
  return comments || t(m.grade === 'book' ? 'review.book' : m.grade === 'forced' ? 'review.forced' : 'review.solid')
})
const mood = computed(() => {
  const r = retry.value
  if (r) return r.state === 'right' ? 'happy' : r.state === 'wrong' ? 'worried' : 'think'
  if (!review.value) return 'think'
  const m = move.value
  if (!m) return 'calm'
  return isError(m.grade) ? 'worried' : m.grade === 'brilliant' || m.grade === 'great' ? 'proud' : 'calm'
})

const players = computed(() => {
  const g = game.value!
  const last = (parity: number) => {
    for (let i = ply.value - 1; i >= 0; i--) if (i % 2 === parity && g.clocks[i] != null) return g.clocks[i]
    return g.clocks.length ? (g.time?.[0] ?? null) : null
  }
  const starts = g.startFen.split(' ')[1] === 'w' ? 0 : 1
  return {
    white: { name: g.white || t('white'), elo: g.whiteElo, color: 'white' as const, clock: last(starts) },
    black: { name: g.black || t('black'), elo: g.blackElo, color: 'black' as const, clock: last(1 - starts) },
  }
})
const other = computed<Color>(() => (orientation.value === 'white' ? 'black' : 'white'))

async function claim(color: Color) {
  game.value = await games.claim(game.value!, color)
  orientation.value = color
  if (game.value.reviewed) profile.record({ reviews: 1 }, 'review_game')
}

async function copyPgn() {
  if (await copyText(tree.pgn())) toast(t('copied'))
}
/** Jumps to the next mistake or notable move. */
function nextKey() {
  const m = review.value?.moves.find((x) => x.ply > ply.value && (isError(x.grade) || x.grade === 'brilliant' || x.grade === 'great'))
  if (m) go(m.ply)
}
useKeys({
  ArrowLeft: () => !retry.value && tree.back(),
  ArrowRight: () => !retry.value && tree.forward(),
  ArrowUp: () => !retry.value && tree.first(),
  ArrowDown: () => !retry.value && tree.last(),
  f: () => (orientation.value = other.value),
  n: () => !retry.value && nextKey(),
})
</script>

<template>
  <div v-if="missing" class="page"><h1>{{ t('nav.games') }}</h1><CoachSays mood="worried" :text="t('review.missing')" /><RouterLink class="btn" to="/games">{{ t('nav.games') }}</RouterLink></div>
  <div v-else-if="game" class="boardroom">
    <BoardWithBar bar :cp="score.cp" :mate="score.mate" :orientation="orientation">
      <template #top><PlayerStrip v-bind="players[other]" :fen="tree.current.value.fen" /></template>
      <ChessBoard
        :fen="tree.current.value.fen" :last-move="tree.current.value.ply?.uci" :orientation="orientation"
        :movable="retry ? (retry.state === 'ask' || retry.state === 'wrong' ? mySide : null) : 'both'" :arrows="arrows" :badge="badge" @move="moved"
      />
      <template #bottom>
        <PlayerStrip v-bind="players[orientation]" :fen="tree.current.value.fen" />
        <BoardControls v-if="!retry" :at-start="!tree.at.value" :at-end="!tree.current.value.children.length" @first="tree.first" @back="tree.back" @forward="tree.forward" @last="tree.last" @flip="orientation = other" />
      </template>
    </BoardWithBar>

    <aside>
      <header>
        <h1>{{ game.opening ? openingName(game.opening) : t('games.custom') }}</h1>
      </header>
      <CoachSays :mood="mood" :text="speech" small>
        <p v-if="review && onGame && move && !retry" class="graded"><GradeIcon :grade="move.grade" :size="20" /> <b>{{ t(`grade.${move.grade}`) }}</b></p>
        <div v-if="!review && !failure" class="bar" role="progressbar" :aria-valuenow="Math.round(progress * 100)" aria-valuemin="0" aria-valuemax="100"><i :style="{ width: `${progress * 100}%` }" /></div>
      </CoachSays>

      <div v-if="!game.mine" class="row wrap">
        <span class="muted">{{ t('review.whoAreYou') }}</span>
        <button v-for="c in (['white', 'black'] as const)" :key="c" class="chip" @click="claim(c)"><bdi>{{ players[c].name }}</bdi></button>
      </div>

      <template v-if="retry">
        <p class="muted">{{ t('review.retryCount', { n: retry.index + 1, total: retry.list.length }) }}</p>
        <div class="row wrap">
          <template v-if="retry.state === 'right' || retry.state === 'shown'"><button class="btn primary" @click="nextMistake">{{ t('next') }}</button></template>
          <template v-else>
            <button class="btn" :disabled="retry.hint" @click="retry.hint = true"><Lightbulb :size="19" />{{ t('hint') }}</button>
            <button class="btn" @click="show">{{ t('solution') }}</button>
          </template>
          <button class="btn ghost" @click="retry = null">{{ t('review.retryStop') }}</button>
        </div>
      </template>

      <template v-else-if="review">
        <EvalGraph :moves="review.moves" :at="ply" :middlegame="review.middlegame_ply" :endgame="review.endgame_ply" @go="go" />
        <div v-if="!onGame" class="card tight stack">
          <button class="btn small glaze" @click="returnToGame"><Undo2 :size="18" />{{ t('review.backToGame') }}</button>
          <EnginePanel v-model="engineOn" :fen="tree.current.value.fen" :lines="2" :finished="!!tree.position.value.status" @update="side = $event" @play="tree.move($event)" />
        </div>
        <button v-if="mistakes.length" class="btn primary" @click="startRetry"><GraduationCap :size="20" />{{ tn('review.retry', mistakes.length) }}</button>
        <section class="card tight">
          <div class="segmented" role="group">
            <button :aria-pressed="tab === 'summary'" @click="tab = 'summary'">{{ t('review.summary') }}</button>
            <button :aria-pressed="tab === 'moves'" @click="tab = 'moves'">{{ t('review.moves') }}</button>
          </div>
          <ReviewSummary v-if="tab === 'summary'" :review="review" :white="players.white.name" :black="players.black.name" />
          <ReviewMoves v-else :moves="review.moves" :at="ply" :black-starts="game.startFen.split(' ')[1] === 'b'" :first-number="Number(game.startFen.split(' ')[5] ?? 1)" @go="go" />
        </section>
        <div class="row wrap">
          <RouterLink class="btn small" :to="{ path: '/analysis', query: { game: game.id, ply } }"><Microscope :size="18" />{{ t('nav.analysis') }}</RouterLink>
          <button class="btn small" @click="copyPgn"><Copy :size="18" />PGN</button>
          <button class="btn small" @click="analyse"><RotateCcw :size="18" />{{ t('review.again') }}</button>
          <a v-if="game.url" class="btn small" :href="game.url" target="_blank" rel="noopener"><ExternalLink :size="18" />{{ t('games.open', { site: SOURCE_NAMES[game.source] }) }}</a>
        </div>
      </template>
      <button v-else-if="failure" class="btn" @click="analyse">{{ t('retry') }}</button>
    </aside>
  </div>
</template>

<style scoped>
h1 { font-size: 20px; }
.graded { display: flex; align-items: center; gap: 7px; margin-top: 6px; }
.bar { margin-top: 10px; }
.segmented { margin-bottom: 8px; }
</style>
