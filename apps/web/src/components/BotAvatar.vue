<script setup lang="ts">
import { computed } from 'vue'
import { BOTS, type Bot } from '@/content/bots'

// The bots are the coach's cousins: abstract pieces of medieval shatranj sets,
// each with the outline of its rank and its own glaze.
const props = withDefaults(defineProps<{ bot: Bot; size?: number }>(), { size: 64 })
const SHAPES = [
  // pawn: a small cone; firzan: a dome; horse: a dome with a beak;
  'M32 100c2-30 12-50 28-50s26 20 28 50Z',
  'M22 100c2-42 14-70 38-70s36 28 38 70Z',
  'M22 100c2-42 13-68 34-70 4-10 16-14 24-9l10 13c6 14 8 38 8 66Z',
  // elephant: two tusks; rook: a notched slab; king: a wide throne.
  'M22 100c1-40 8-60 18-66l-3-17q9-3 13 5l3 7h14l3-7q4-8 13-5l-3 17c10 6 17 26 18 66Z',
  'M22 100V34l15-13 13 15h20l13-15 15 13v66Z',
  'M16 100V46q0-22 22-26l22-4 22 4q22 4 22 26v54Z',
]
const at = computed(() => BOTS.findIndex((b) => b.id === props.bot.id))
const shape = computed(() => SHAPES[at.value === BOTS.length - 1 ? 5 : [0, 1, 1, 1, 0, 2, 1, 3, 4, 1, 2, 3][at.value]!]!)
const stern = computed(() => props.bot.elo >= 1700)
const low = computed(() => (shape.value === SHAPES[0] ? 10 : 0))
</script>

<template>
  <svg class="bot" :width="size" :height="size" viewBox="0 0 120 124" aria-hidden="true">
    <path :d="shape" :fill="bot.color" />
    <path d="M22 100c2-42 13-68 34-70-14 10-20 36-18 70Z" fill="#000" opacity=".12" />
    <path d="M14 95h92q5 0 5 5v14q0 6-6 6H15q-6 0-6-6v-14q0-5 5-5Z" fill="#17383b" />
    <path d="M9 104h102" :stroke="bot.color" stroke-width="3" stroke-dasharray="5 5" opacity=".8" />
    <g :transform="`translate(0 ${low})`">
      <ellipse cx="47" cy="64" rx="8.5" ry="10" fill="#fffaf0" /><ellipse cx="75" cy="64" rx="8.5" ry="10" fill="#fffaf0" />
      <circle cx="49" cy="66" r="4.7" fill="#0c2426" /><circle cx="77" cy="66" r="4.7" fill="#0c2426" />
      <path :d="stern ? 'm37 52 15 4M85 52l-15 4' : 'M39 50q7-4 13-1M69 49q7-3 13 1'" fill="none" stroke="#0c2426" stroke-width="3.4" stroke-linecap="round" />
      <path :d="stern ? 'M53 83h15' : 'M52 80q9 7 18 0'" fill="none" stroke="#0c2426" stroke-width="3.2" stroke-linecap="round" />
    </g>
  </svg>
</template>

<style scoped>.bot { flex: none; }</style>
