<script setup lang="ts">
import { nextTick, useTemplateRef, watch } from 'vue'
import type { Replay } from '@/lib/useReplay'
import SanText from './SanText.vue'

/** The moves of one line in a scrolling box; `upto` hides what comes later. */
const props = defineProps<{ replay: Replay; upto?: number }>()
const box = useTemplateRef<HTMLElement>('box')
const { plies, moves, at, start } = props.replay
const first = Number(start.split(' ')[5] ?? 1)
const offset = start.split(' ')[1] === 'b' ? 1 : 0
const label = (i: number) => {
  const n = first + Math.floor((i + offset) / 2)
  return (i + offset) % 2 ? (i ? '' : `${n}…`) : `${n}.`
}
watch(at, () => void nextTick(() => {
  const el = box.value?.querySelector<HTMLElement>('.on')
  if (el && box.value) box.value.scrollTo({ top: el.offsetTop - box.value.clientHeight / 2 + 16, behavior: 'smooth' })
}))
</script>

<template>
  <div ref="box" class="line-moves ltr card tight">
    <button v-for="(p, i) in plies.slice(0, upto ?? plies.length)" :key="i" :class="{ on: at === i + 1, note: moves[i]!.note }" @click="replay.go(i + 1)">
      <span v-if="label(i)" class="n">{{ label(i) }}</span><SanText :san="p.san" />{{ moves[i]!.mark }}
    </button>
  </div>
</template>

<style scoped>
.line-moves { position: relative; max-height: 230px; overflow-y: auto; }
button { display: inline-flex; align-items: baseline; min-height: 34px; padding: 5px 7px; border-radius: 7px; font-size: 15.5px; color: var(--ink-2); }
.note { color: var(--ink); }
.note::after { content: ''; width: 5px; height: 5px; margin-left: 3px; border-radius: 50%; align-self: start; background: var(--glaze); }
button:hover { background: var(--panel-2); }
.on { background: var(--clay); color: var(--on-clay); }
.on::after { background: var(--on-clay) !important; }
.n { color: var(--ink-3); margin-right: 4px; font-size: 14px; }
.on .n { color: inherit; }
@media (max-width: 960px) { .line-moves { max-height: 130px; } }
</style>
