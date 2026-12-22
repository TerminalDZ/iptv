<script setup lang="ts">
import { ref, watch } from 'vue'
import { humanMoves, MAIA_RATINGS, nearestMaia } from '@/core/maia'
import type { HumanMove } from '@/core/types'
import { number, percent, t } from '@/i18n'
import { useProfile } from '@/stores/profile'
import SanText from './SanText.vue'

const props = defineProps<{ fens: string[]; finished?: boolean }>()
const emit = defineEmits<{ play: [uci: string] }>()
const rating = ref<number>(nearestMaia(useProfile().level))
const moves = ref<HumanMove[]>([])
const failed = ref('')

watch(
  () => [props.fens.at(-1), rating.value],
  async () => {
    const fen = props.fens.at(-1)
    if (props.finished) {
      moves.value = []
      return
    }
    try {
      const found = await humanMoves(rating.value, props.fens)
      if (props.fens.at(-1) === fen) moves.value = found.slice(0, 6)
      failed.value = ''
    } catch (error) {
      failed.value = String(error)
    }
  },
  { immediate: true },
)
</script>

<template>
  <section class="human">
    <p class="muted small">{{ t('human.note') }}</p>
    <div class="segmented" role="group" :aria-label="t('rating')">
      <button v-for="r in MAIA_RATINGS" :key="r" :aria-pressed="rating === r" class="num" @click="rating = r">{{ number(r) }}</button>
    </div>
    <p v-if="failed" role="alert" class="small">{{ t('error', { detail: failed }) }}</p>
    <ul>
      <li v-for="m in moves" :key="m.uci">
        <button @click="emit('play', m.uci)">
          <SanText :san="m.san" />
          <span class="bar"><i :style="{ width: `${m.p * 100}%` }" /></span>
          <span class="num">{{ percent(m.p * 100) }}</span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.human { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
.segmented button { padding-inline: 2px; }
li button { display: grid; grid-template-columns: 74px 1fr 48px; align-items: center; gap: 10px; width: 100%; min-height: 40px; }
li button:hover { background: var(--panel-2); }
li button > :last-child { text-align: end; }
</style>
