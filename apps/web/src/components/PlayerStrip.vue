<script setup lang="ts">
import { computed } from 'vue'
import type { Color } from '@/core/types'
import { number } from '@/i18n'
import { pieceUrl, useSettings } from '@/stores/settings'

const props = defineProps<{ name: string; elo?: number | null; color: Color; fen?: string; clock?: number | null; active?: boolean }>()
const settings = useSettings()

const VALUES: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9 }
const FULL: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 }
/** Pieces this player has taken, and the material lead they give. */
const taken = computed(() => {
  if (!props.fen) return { pieces: [] as string[], lead: 0 }
  const board = props.fen.split(' ')[0]!
  const count = (c: string) => board.split(c).length - 1
  const enemy = (r: string) => (props.color === 'white' ? r : r.toUpperCase())
  const own = (r: string) => (props.color === 'white' ? r.toUpperCase() : r)
  const pieces = Object.keys(VALUES).flatMap((r) => Array<string>(Math.max(0, FULL[r]! - count(enemy(r)))).fill(r))
  const sum = (f: (r: string) => string) => Object.keys(VALUES).reduce((a, r) => a + VALUES[r]! * count(f(r)), 0)
  return { pieces, lead: sum(own) - sum(enemy) }
})
const time = computed(() => {
  if (props.clock == null) return ''
  const s = Math.max(0, props.clock)
  const two = (n: number) => String(n).padStart(2, '0')
  if (s < 20) return `0:${two(Math.floor(s))}.${Math.floor((s * 10) % 10)}`
  const h = Math.floor(s / 3600)
  return `${h ? `${h}:` : ''}${h ? two(Math.floor((s % 3600) / 60)) : Math.floor(s / 60)}:${two(Math.floor(s % 60))}`
})
</script>

<template>
  <div class="strip" :class="{ active }">
    <i :class="color" aria-hidden="true" />
    <bdi class="name">{{ name }}</bdi>
    <span v-if="elo" class="faint num">{{ number(elo) }}</span>
    <span v-if="taken.pieces.length" class="taken ltr" aria-hidden="true">
      <img v-for="(p, i) in taken.pieces" :key="i" :src="pieceUrl((color === 'white' ? 'b' : 'w') + p.toUpperCase(), settings.pieces)" alt="" :class="{ same: taken.pieces[i - 1] === p }" />
      <b v-if="taken.lead > 0">+{{ taken.lead }}</b>
    </span>
    <slot />
    <time v-if="time" class="num ltr" :class="{ low: clock! < 20 }">{{ time }}</time>
  </div>
</template>

<style scoped>
.strip { display: flex; align-items: center; gap: 9px; min-height: 34px; }
i { width: 13px; height: 13px; border-radius: 4px; flex: none; box-shadow: 0 0 0 1.5px var(--line-strong); }
i.white { background: #f7efdf; }
i.black { background: #14292c; }
.name { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.taken { display: flex; align-items: center; height: 20px; overflow: hidden; flex-shrink: 2; }
.taken img { width: 18px; }
.taken img.same { margin-left: -9px; }
.taken b { font-size: 13px; color: var(--ink-2); margin-left: 5px; }
time { margin-inline-start: auto; padding: 3px 11px; border-radius: 8px; background: var(--panel); font-size: 19px; font-weight: 600; }
.active time { background: var(--ink); color: var(--bg); }
.active time.low { background: var(--bad); color: #2b0502; }
</style>
