<script setup lang="ts">
import { Lightbulb, RotateCcw, Undo2 } from '@lucide/vue'
import { computed } from 'vue'
import { line } from '@/core/chess'
import { t, tn } from '@/i18n'
import type { Playout } from '@/lib/usePlayout'
import CoachSays from './CoachSays.vue'

/** Coach and buttons beside a position that is played out against the engine. */
const props = defineProps<{ playout: Playout; intro: string }>()
const s = props.playout.state
const text = computed(() => {
  if (s.error) return t('error', { detail: s.error })
  if (s.phase === 'slipped') {
    const before = props.playout.beforeSlip()
    const san = s.better && before ? line(before, s.better)[0]!.san : ''
    return t(s.goal === 'draw' ? 'play.slippedDraw' : 'play.slippedWin', { move: san })
  }
  if (s.phase === 'won') return t(s.status === 'checkmate' ? 'play.wonMate' : s.goal === 'draw' ? 'play.held' : 'play.won')
  if (s.phase === 'lost') return t(s.status === 'checkmate' ? 'play.lost' : 'play.drawnOut')
  return props.intro
})
const mood = computed(() => (s.phase === 'won' ? 'proud' : s.phase === 'slipped' || s.phase === 'lost' ? 'worried' : 'think'))
const playing = computed(() => s.phase === 'yours' || s.phase === 'thinking')
</script>

<template>
  <CoachSays :text="text" :mood="mood" />
  <p v-if="playing" class="row between muted">
    <span>{{ t(s.phase === 'thinking' ? 'play.thinking' : 'play.yourMove') }}</span>
    <span v-if="s.goal === 'draw'">{{ tn('play.movesLeft', playout.hold - s.moves) }}</span>
    <span v-else>{{ t(`play.goal.${s.goal}`) }}</span>
  </p>
  <div class="row wrap">
    <button v-if="s.phase === 'slipped'" class="btn primary grow" @click="playout.takeBack"><Undo2 :size="19" />{{ t('play.takeBack') }}</button>
    <button v-if="playing" class="btn" :disabled="s.phase === 'thinking' || !!s.hint" @click="playout.hint"><Lightbulb :size="19" />{{ t('hint') }}</button>
    <button v-if="s.moves || s.phase === 'lost'" class="btn" :class="{ primary: s.phase === 'lost', grow: s.phase === 'lost' }" @click="playout.restart"><RotateCcw :size="19" />{{ t('lesson.startOver') }}</button>
  </div>
</template>
