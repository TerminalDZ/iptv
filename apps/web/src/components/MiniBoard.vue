<script setup lang="ts">
import { computed } from 'vue'
import type { Color } from '@/core/types'
import { pieceUrl, useSettings } from '@/stores/settings'

// A still picture of a position, cheap enough to show many at once.
const props = withDefaults(defineProps<{ fen: string; orientation?: Color; last?: string | null }>(), { orientation: 'white' })
const settings = useSettings()

const pieces = computed(() => {
  const out: { x: number; y: number; url: string }[] = []
  const flip = props.orientation === 'black'
  props.fen.split(' ')[0]!.split('/').forEach((row, y) => {
    let x = 0
    for (const c of row) {
      if (/\d/.test(c)) x += Number(c)
      else {
        const code = (c === c.toUpperCase() ? 'w' : 'b') + c.toUpperCase()
        out.push({ x: flip ? 7 - x : x, y: flip ? 7 - y : y, url: pieceUrl(code, settings.pieces) })
        x++
      }
    }
  })
  return out
})
const marks = computed(() => {
  if (!props.last) return []
  return [props.last.slice(0, 2), props.last.slice(2, 4)].map((sq) => {
    const x = sq.charCodeAt(0) - 97
    const y = 8 - Number(sq[1])
    return props.orientation === 'black' ? { x: 7 - x, y: 7 - y } : { x, y }
  })
})
</script>

<template>
  <svg class="mini" viewBox="0 0 8 8" aria-hidden="true">
    <rect v-for="(m, i) in marks" :key="`m${i}`" :x="m.x" :y="m.y" width="1" height="1" fill="var(--mark)" opacity=".5" />
    <image v-for="(p, i) in pieces" :key="i" :x="p.x" :y="p.y" width="1" height="1" :href="p.url" />
  </svg>
</template>

<style scoped>
.mini { width: 100%; aspect-ratio: 1; border-radius: 6px; direction: ltr; background: conic-gradient(var(--dark) 25%, var(--light) 0 50%, var(--dark) 0 75%, var(--light) 0) 0 0 / 25% 25%; }
</style>
