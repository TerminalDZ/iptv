<script setup lang="ts">
import { computed, ref } from 'vue'
import { formatScore } from '@/core/engine'
import type { ReviewedMove } from '@/core/types'
import { t } from '@/i18n'
import { isError } from '@/lib/grades'
import SanText from './SanText.vue'

// Winning chances over the game: the ivory area is White's share.
const props = defineProps<{ moves: ReviewedMove[]; at: number; middlegame?: number | null; endgame?: number | null }>()
const emit = defineEmits<{ go: [ply: number] }>()

const W = 600
const H = 120
const n = computed(() => Math.max(1, props.moves.length))
const x = (ply: number) => (ply / n.value) * W
const y = (win: number) => H - (win / 100) * H
const points = computed(() => [{ ply: 0, win: 52 }, ...props.moves.map((m) => ({ ply: m.ply, win: m.win }))])
const path = computed(() => points.value.map((p, i) => `${i ? 'L' : 'M'}${x(p.ply).toFixed(1)} ${y(p.win).toFixed(1)}`).join(''))
const dots = computed(() => props.moves.filter((m) => (isError(m.grade) && m.grade !== 'inaccuracy') || m.grade === 'brilliant' || m.grade === 'great'))

const phases = computed(() => [props.middlegame, props.endgame].filter((p): p is number => !!p))

const hover = ref<number | null>(null)
const tip = computed(() => (hover.value ? props.moves[hover.value - 1] : undefined))
function locate(event: PointerEvent): number {
  const box = (event.currentTarget as HTMLElement).getBoundingClientRect()
  return Math.min(n.value, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * n.value)))
}
</script>

<template>
  <div
    class="graph" role="slider" tabindex="0" :aria-label="t('review.graph')" aria-valuemin="0" :aria-valuemax="n" :aria-valuenow="at"
    @pointermove="hover = locate($event)" @pointerleave="hover = null" @pointerdown="emit('go', locate($event))"
  >
    <svg class="unroll" :viewBox="`0 0 ${W} ${H}`" preserveAspectRatio="none" aria-hidden="true">
      <rect :width="W" :height="H" fill="#1c3a3f" />
      <path :d="`${path}L${W} ${H}L0 ${H}Z`" fill="#f0e6d2" />
      <line x1="0" :x2="W" :y1="H / 2" :y2="H / 2" stroke="#86a19d" stroke-width="1" vector-effect="non-scaling-stroke" opacity=".6" />
      <line v-for="p in phases" :key="p" :x1="x(p)" :x2="x(p)" y1="0" :y2="H" stroke="#86a19d" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" />
      <line v-if="hover" :x1="x(hover)" :x2="x(hover)" y1="0" :y2="H" stroke="#86a19d" vector-effect="non-scaling-stroke" />
      <line :x1="x(at)" :x2="x(at)" y1="0" :y2="H" stroke="var(--clay)" stroke-width="2.5" vector-effect="non-scaling-stroke" />
    </svg>
    <i v-for="d in dots" :key="d.ply" :style="{ left: `${(d.ply / n) * 100}%`, top: `${100 - d.win}%`, background: `var(--g-${d.grade})` }" />
    <div v-if="tip" class="tip" :style="{ left: `clamp(64px, ${(tip.ply / n) * 100}%, calc(100% - 64px))` }">
      {{ Math.ceil(tip.ply / 2) }}{{ tip.color === 'white' ? '.' : '…' }} <SanText :san="tip.san" /> <b>{{ formatScore(tip) }}</b><br />{{ t(`grade.${tip.grade}`) }}
    </div>
  </div>
</template>

<style scoped>
.graph { position: relative; height: 92px; border-radius: 10px; cursor: pointer; direction: ltr; touch-action: pan-y; }
svg { width: 100%; height: 100%; border-radius: 10px; }
.unroll { animation: unroll 0.9s cubic-bezier(0.65, 0, 0.2, 1) backwards; }
@keyframes unroll { from { clip-path: inset(0 100% 0 0); } to { clip-path: inset(0); } }
i { animation: dot 0.35s 0.75s backwards; }
@keyframes dot { from { scale: 0; } }
i { position: absolute; width: 11px; height: 11px; border-radius: 50%; transform: translate(-50%, -50%); box-shadow: 0 0 0 2px #1c3a3f; pointer-events: none; }
.tip { position: absolute; bottom: calc(100% + 6px); transform: translateX(-50%); background: var(--ink); color: var(--bg); font-size: 13px; line-height: 1.4; padding: 6px 10px; border-radius: 8px; white-space: nowrap; pointer-events: none; z-index: 5; text-align: center; }
</style>
