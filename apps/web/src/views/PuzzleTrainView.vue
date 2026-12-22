<script setup lang="ts">
import { ArrowRight, ExternalLink, Eye, Lightbulb, Microscope } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import CoachSays from '@/components/CoachSays.vue'
import CountUp from '@/components/CountUp.vue'
import PuzzleBoard from '@/components/PuzzleBoard.vue'
import { isTheme, themeAbout, themeName, THEME_GROUPS } from '@/content/themes'
import { describe, puzzles } from '@/core/chess'
import type { Puzzle } from '@/core/types'
import { locale, number, t, tn } from '@/i18n'
import { celebrate, vPop } from '@/lib/motion'
import { notesText } from '@/lib/notes'
import { skillsOf } from '@/lib/skills'
import { useKeys } from '@/lib/useKeys'
import { usePuzzle } from '@/lib/usePuzzle'
import { useProfile } from '@/stores/profile'
import { useStudy } from '@/stores/study'

/** Adaptive rated training; also serves reviews of earlier failures. */
const props = defineProps<{ review?: boolean }>()
const route = useRoute()
const profile = useProfile()
const study = useStudy()

const themes = computed(() => String(route.query.themes ?? '').split(',').filter(isTheme))
const goal = computed(() => Number(route.query.count ?? 0))
const failure = ref('')
const change = ref<number | null>(null)
const done = ref<boolean[]>([])
const finished = ref(false)
const empty = ref(false)
const NAMED = [
  ...Object.keys(THEME_GROUPS.find((g) => g.id === 'matePatterns')!.themes),
  'zugzwang', 'interference', 'intermezzo', 'clearance', 'xRayAttack', 'deflection', 'attraction', 'capturingDefender', 'quietMove', 'defensiveMove', 'underPromotion',
]
let started = 0
let queue: Puzzle[] = []
let cardId = ''

const run = usePuzzle({
  onResult(solved, puzzle) {
    done.value.push(solved)
    if (props.review) {
      const quick = Date.now() - started < 12_000
      study.review(cardId, solved ? (quick ? 'easy' : 'good') : 'again')
      profile.record({ puzzles: 1, solved: solved ? 1 : 0 })
      return
    }
    const before = profile.puzzle.rating
    profile.puzzleResult(puzzle.rating, solved, skillsOf(puzzle.themes))
    change.value = Math.round(profile.puzzle.rating) - Math.round(before)
    profile.record({ puzzles: 1, solved: solved ? 1 : 0 })
    if (!solved) study.add({ id: puzzle.id, kind: 'puzzle', rating: puzzle.rating })
    void puzzles().then((l) => l.markSeen([puzzle.id]))
  },
  onFinish() {
    if (goal.value && done.value.length >= goal.value) complete()
  },
})
const s = run.state

function complete() {
  finished.value = true
  if (done.value.filter(Boolean).length * 2 >= done.value.length) celebrate()
  profile.record({}, props.review ? 'review_puzzles' : route.query.plan ? 'puzzles' : undefined)
}

async function next() {
  change.value = null
  window.scrollTo({ top: 0 })
  try {
    const library = await puzzles()
    if (props.review) {
      const card = study.duePuzzles[0]
      if (!card) {
        if (done.value.length) complete()
        empty.value = true
        return
      }
      cardId = card.id
      run.load(card.own ?? (await library.get(card.id, card.rating ?? 1500)))
    } else {
      library.markSeen(Object.keys(study.cards))
      if (!queue.length) {
        // Slightly below the rating: success builds patterns, failure teaches limits.
        queue = await library.pick(profile.puzzle.rating - 40, themes.value, 3)
      }
      const puzzle = queue.shift()
      if (!puzzle) {
        empty.value = true
        return
      }
      run.load(puzzle)
    }
    started = Date.now()
  } catch (error) {
    failure.value = String(error)
  }
}
onMounted(next)
watch(() => route.query.themes, () => {
  queue = []
  done.value = []
  void next()
})

const over = computed(() => s.phase === 'solved' || s.phase === 'shown')
/** Explains the idea once the puzzle is over. */
const lesson = computed(() => {
  if (!over.value || !s.puzzle) return ''
  const solution = run.solution()
  const texts = solution.flatMap((ply, i) => (i % 2 === 1 ? [notesText(describe(solution[i - 1]!.fen, ply.uci).filter((n) => !/develops|center|attacks$|smothered|back_rank/.test(n.key)), 1)] : []))
  // A named pattern sticks better than its moves.
  const name = NAMED.find((id) => s.puzzle!.themes.includes(id))
  if (name) texts.unshift(`${themeName(name)}: ${themeAbout(name)}`.replace(': ', locale.value === 'fr' ? ' : ' : ': '))
  return [...new Set(texts.filter(Boolean))].slice(0, 2).join(' ')
})
const speech = computed(() => {
  if (failure.value) return t('error', { detail: failure.value })
  if (empty.value) return props.review ? t(done.value.length ? 'puzzle.reviewDone' : 'puzzle.nothingDue') : t('puzzle.noneLeft')
  if (finished.value) return `${t('puzzle.setDone', { solved: done.value.filter(Boolean).length, n: done.value.length })} ${lesson.value}`
  if (s.phase === 'solved') return `${t(s.failed ? 'puzzle.gotThere' : 'puzzle.right')} ${lesson.value}`
  if (s.phase === 'shown') return `${t('puzzle.shown')} ${lesson.value}`
  if (s.phase === 'wrong') return t('puzzle.wrong')
  if (s.hint === 1) return t('puzzle.hint1')
  if (s.hint === 2) return t('puzzle.hint2')
  return t(s.orientation === 'white' ? 'puzzle.findWhite' : 'puzzle.findBlack')
})
const mood = computed(() => (s.phase === 'solved' ? (s.failed ? 'calm' : 'happy') : s.phase === 'wrong' ? 'worried' : over.value || empty.value ? 'calm' : 'think'))
const own = computed(() => s.puzzle?.id.startsWith('own:'))
useKeys({ Enter: () => over.value && void next(), h: run.hint })
</script>

<template>
  <div class="boardroom">
    <PuzzleBoard :run="run" />
    <aside>
      <header class="row between">
        <div>
          <h1>{{ review ? t('puzzle.review') : themes.length === 1 ? themeName(themes[0]!) : t('puzzle.train') }}</h1>
          <p v-if="themes.length > 1" class="muted small">{{ themes.map(themeName).join(' · ') }}</p>
        </div>
        <p v-if="!review" class="score"><b><CountUp :value="profile.puzzle.rating" :from="profile.puzzle.rating" /></b><span v-if="change !== null" v-pop class="num ltr" :class="change >= 0 ? 'up' : 'down'">{{ change >= 0 ? '+' : '−' }}{{ Math.abs(change) }}</span></p>
        <p v-else-if="study.duePuzzles.length" class="muted">{{ tn('puzzle.due', study.duePuzzles.length) }}</p>
      </header>

      <CoachSays :text="speech" :mood="mood" />

      <div v-if="!empty" class="row wrap">
        <template v-if="over">
          <button v-if="!finished" class="btn primary grow" autofocus @click="next">{{ t('puzzle.next') }}<ArrowRight :size="19" class="flip" /></button>
          <RouterLink v-else to="/" class="btn primary grow">{{ t('puzzle.backToPlan') }}</RouterLink>
          <button v-if="finished" class="btn" @click="finished = false; next()">{{ t('puzzle.keepGoing') }}</button>
        </template>
        <template v-else>
          <button class="btn" :disabled="s.phase !== 'solve' || s.hint === 2" @click="run.hint"><Lightbulb :size="19" />{{ t('hint') }}</button>
          <button class="btn" :disabled="s.phase !== 'solve'" @click="run.reveal"><Eye :size="19" />{{ t('solution') }}</button>
        </template>
      </div>
      <RouterLink v-else to="/puzzles" class="btn primary">{{ t('puzzle.more') }}</RouterLink>

      <ol v-if="done.length" class="dots ltr" :aria-label="t('puzzle.solvedOf', { solved: done.filter(Boolean).length, tried: done.length })">
        <li v-for="(ok, i) in done.slice(-24)" :key="i" v-pop :class="ok ? 'ok' : 'no'" />
        <li v-for="i in Math.max(0, goal - done.length)" :key="`t${i}`" />
      </ol>

      <section v-if="over && s.puzzle && !own" class="card tight about">
        <p class="row between"><span class="muted">{{ t('puzzle.difficulty') }}</span><b class="num">{{ number(s.puzzle.rating) }}</b></p>
        <div class="row wrap">
          <RouterLink v-for="x in s.puzzle.themes.filter(isTheme)" :key="x" class="chip" :to="{ path: '/puzzles/train', query: { themes: x } }">{{ themeName(x) }}</RouterLink>
        </div>
      </section>
      <div v-if="over && s.puzzle" class="row wrap">
        <RouterLink class="btn small" :to="{ path: '/analysis', query: { fen: s.puzzle.fen, moves: s.puzzle.moves.join(' '), color: s.orientation } }"><Microscope :size="18" />{{ t('analyse') }}</RouterLink>
        <a v-if="!own" class="btn small ghost" :href="`https://lichess.org/training/${s.puzzle.id}`" target="_blank" rel="noopener"><ExternalLink :size="17" />Lichess</a>
      </div>
    </aside>
  </div>
</template>

<style scoped>
h1 { font-size: 24px; }
.score { display: flex; align-items: baseline; gap: 10px; }
.score b { font: 800 30px var(--display); }
.up { color: var(--good); font-weight: 600; }
.down { color: var(--bad); font-weight: 600; }
.dots { display: flex; flex-wrap: wrap; gap: 5px; }
.dots li { width: 20px; height: 9px; border-radius: 4px; background: var(--panel-3); }
.dots .ok { background: var(--good); }
.dots .no { background: var(--bad); }
.about { display: grid; gap: 10px; }
.about .chip { text-decoration: none; padding-block: 6px; }
.about .row.wrap { gap: 7px; }
[dir='rtl'] .flip { transform: scaleX(-1); }
@media (max-width: 560px) { .score b { font-size: 22px; } }
</style>
