<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import type { ReviewedMove } from '@/core/types'
import GradeIcon from './GradeIcon.vue'
import SanText from './SanText.vue'

const props = defineProps<{ moves: ReviewedMove[]; at: number; blackStarts?: boolean; firstNumber: number }>()
const emit = defineEmits<{ go: [ply: number] }>()
const box = useTemplateRef<HTMLElement>('box')

const rows = computed(() => {
  const cells: (ReviewedMove | null)[] = props.blackStarts ? [null, ...props.moves] : [...props.moves]
  return Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => ({ n: props.firstNumber + i, pair: [cells[i * 2], cells[i * 2 + 1]] }))
})
const quiet = (m: ReviewedMove) => ['excellent', 'good', 'forced'].includes(m.grade)

watch(() => props.at, () => void nextTick(() => {
  const el = box.value?.querySelector<HTMLElement>('.on')
  if (el && box.value) box.value.scrollTop = el.offsetTop - box.value.clientHeight / 2
}), { immediate: true })
</script>

<template>
  <div ref="box" class="moves ltr">
    <div v-for="row in rows" :key="row.n" class="line">
      <span class="faint num">{{ row.n }}.</span>
      <template v-for="(m, i) in row.pair" :key="i">
        <button v-if="m" :class="{ on: at === m.ply }" @click="emit('go', m.ply)"><SanText :san="m.san" /><GradeIcon v-if="!quiet(m)" :grade="m.grade" :size="18" /></button>
        <span v-else>{{ i === 0 ? '…' : '' }}</span>
      </template>
    </div>
  </div>
</template>

<style scoped>
.moves { position: relative; max-height: 270px; overflow-y: auto; }
.line { display: grid; grid-template-columns: 40px 1fr 1fr; align-items: center; }
.line > span { padding-inline-start: 6px; font-size: 14px; }
button { display: flex; justify-content: space-between; align-items: center; min-height: 34px; padding: 4px 10px; border-radius: 8px; }
button:hover { background: var(--panel-2); }
button.on { background: var(--panel-3); box-shadow: inset 0 0 0 2px var(--clay); }
</style>
