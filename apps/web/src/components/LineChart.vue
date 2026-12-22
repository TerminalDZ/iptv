<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import { date, number } from '@/i18n'
import { drawPath } from '@/lib/motion'

// One series over time. Time runs left to right in every language.
const props = defineProps<{ points: { x: number; y: number }[]; label: string }>()
const H = 190
const PAD = { top: 14, right: 12, bottom: 26, left: 44 }
const box = useTemplateRef<HTMLElement>('box')
const line = useTemplateRef<SVGPathElement>('line')
const width = ref(600)
let observer: ResizeObserver | undefined
onMounted(() => {
  void nextTick(() => drawPath(line.value))
  observer = new ResizeObserver(([e]) => (width.value = Math.max(240, e!.contentRect.width)))
  observer.observe(box.value!)
})
onBeforeUnmount(() => observer?.disconnect())

const range = computed(() => {
  const ys = props.points.map((p) => p.y)
  const [min, max] = [Math.min(...ys), Math.max(...ys)]
  const step = [10, 20, 50, 100, 200, 250, 500, 1000].find((s) => (max - min) / s <= 3.5) ?? 1000
  const low = Math.floor((min - step * 0.15) / step) * step
  const high = Math.max(low + step * 2, Math.ceil((max + step * 0.15) / step) * step)
  return { low, high, ticks: Array.from({ length: Math.round((high - low) / step) + 1 }, (_, i) => low + i * step) }
})
const first = computed(() => props.points[0]!.x)
const span = computed(() => Math.max(1, props.points.at(-1)!.x - first.value))
const px = (x: number) => PAD.left + ((x - first.value) / span.value) * (width.value - PAD.left - PAD.right)
const py = (y: number) => PAD.top + (1 - (y - range.value.low) / (range.value.high - range.value.low)) * (H - PAD.top - PAD.bottom)
const path = computed(() => props.points.map((p, i) => `${i ? 'L' : 'M'}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join(''))
const hover = ref<number | null>(null)
const focus = computed(() => props.points[hover.value ?? props.points.length - 1]!)

function locate(event: PointerEvent) {
  const x = event.clientX - (event.currentTarget as Element).getBoundingClientRect().left
  let best = 0
  props.points.forEach((p, i) => Math.abs(px(p.x) - x) < Math.abs(px(props.points[best]!.x) - x) && (best = i))
  hover.value = best
}
</script>

<template>
  <figure ref="box" class="chart" :aria-label="label">
    <svg :width="width" :height="H" role="img" :aria-label="`${label}: ${number(points.at(-1)!.y)}`" @pointermove="locate" @pointerleave="hover = null">
      <g v-for="tick in range.ticks" :key="tick">
        <line :x1="PAD.left" :x2="width - PAD.right" :y1="py(tick)" :y2="py(tick)" stroke="var(--line)" />
        <text :x="PAD.left - 8" :y="py(tick)" dy=".35em" text-anchor="end">{{ number(tick) }}</text>
      </g>
      <text :x="PAD.left" :y="H - 6">{{ date(first, { day: 'numeric', month: 'short' }) }}</text>
      <text :x="width - PAD.right" :y="H - 6" text-anchor="end">{{ date(points.at(-1)!.x, { day: 'numeric', month: 'short' }) }}</text>
      <path ref="line" :d="path" fill="none" stroke="var(--glaze)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
      <line v-if="hover !== null" :x1="px(focus.x)" :x2="px(focus.x)" :y1="PAD.top" :y2="H - PAD.bottom" stroke="var(--line-strong)" />
      <circle :cx="px(focus.x)" :cy="py(focus.y)" r="5" fill="var(--glaze)" stroke="var(--panel)" stroke-width="2" />
    </svg>
    <figcaption :class="{ on: hover !== null }" :style="{ left: `clamp(60px, ${px(focus.x)}px, ${width - 60}px)`, top: `${Math.max(0, py(focus.y) - 58)}px` }">
      <b class="num">{{ number(focus.y) }}</b><br />{{ date(focus.x) }}
    </figcaption>
    <table class="sr"><caption>{{ label }}</caption><tbody><tr v-for="p in points" :key="p.x"><th>{{ date(p.x) }}</th><td>{{ number(p.y) }}</td></tr></tbody></table>
  </figure>
</template>

<style scoped>
.chart { position: relative; margin: 10px 0 0; direction: ltr; touch-action: pan-y; }
text { font-size: 13px; fill: var(--ink-3); font-variant-numeric: tabular-nums; }
figcaption { position: absolute; transform: translateX(-50%); opacity: 0; pointer-events: none; background: var(--ink); color: var(--bg); padding: 5px 11px; border-radius: 9px; font-size: 13px; line-height: 1.4; text-align: center; white-space: nowrap; }
figcaption.on { opacity: 1; }
</style>
