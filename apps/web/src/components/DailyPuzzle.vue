<script setup lang="ts">
import { Check, Lightbulb } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { puzzles } from '@/core/chess'
import { db } from '@/core/db'
import { t } from '@/i18n'
import { dayKey, dayNumber } from '@/lib/days'
import { usePuzzle } from '@/lib/usePuzzle'
import { useProfile } from '@/stores/profile'
import ChessBoard from './ChessBoard.vue'

const profile = useProfile()
const solved = ref(false)
const failed = ref('')
const run = usePuzzle({
  onFinish: () => {
    if (solved.value) return
    solved.value = true
    void db.put('kv', dayKey(), 'daily')
    profile.record({ puzzles: 1, solved: run.state.failed ? 0 : 1 })
  },
})
const s = run.state

onMounted(async () => {
  try {
    const library = await puzzles()
    solved.value = (await db.get<string>('kv', 'daily')) === dayKey()
    run.load(await library.daily(dayNumber(), 1450))
  } catch (error) {
    failed.value = String(error)
  }
})
const status = computed(() => {
  if (failed.value) return t('error', { detail: failed.value })
  if (s.phase === 'solved' || s.phase === 'shown') return t('home.dailySolved')
  if (s.phase === 'wrong') return t('home.dailyWrong')
  return t(s.orientation === 'white' ? 'home.dailyWhite' : 'home.dailyBlack')
})
</script>

<template>
  <section class="daily" :aria-label="t('home.daily')">
    <header class="row between">
      <h2>{{ t('home.daily') }}</h2>
      <span v-if="solved" class="chip on"><Check :size="16" />{{ t('puzzle.solved') }}</span>
    </header>
    <ChessBoard
      :fen="s.fen || '8/8/8/8/8/8/8/8 w - - 0 1'" :orientation="s.orientation" :last-move="s.last"
      :movable="s.phase === 'solve' ? run.solver.value : null" :marks="run.marks.value" :arrows="run.arrows.value" @move="run.move"
    />
    <footer class="row between">
      <p :class="{ ok: s.phase === 'solved', bad: s.phase === 'wrong' }" aria-live="polite">{{ status }}</p>
      <button v-if="s.phase === 'solve'" class="icon-btn" :aria-label="t('hint')" :title="t('hint')" @click="run.hint"><Lightbulb /></button>
      <RouterLink v-else-if="s.phase === 'solved'" to="/puzzles" class="btn small glaze">{{ t('puzzle.more') }}</RouterLink>
    </footer>
  </section>
</template>

<style scoped>
.daily { background: var(--panel); border-radius: 20px; padding: 14px; display: grid; gap: 10px; }
h2 { font-size: 19px; padding-inline-start: 4px; }
footer { min-height: 44px; padding-inline-start: 4px; }
footer p { font-weight: 500; }
.ok { color: var(--good); }
.bad { color: var(--sun); }
</style>
