<script setup lang="ts">
import { computed } from 'vue'
import { winPercent } from '@/core/chess'
import { formatScore } from '@/core/engine'
import type { Color } from '@/core/types'

const props = defineProps<{ cp?: number | null; mate?: number | null; orientation?: Color }>()
const white = computed(() => {
  if (props.mate != null) return props.mate > 0 ? 100 : props.mate < 0 ? 0 : 50
  return props.cp == null ? 50 : winPercent(props.cp)
})
const label = computed(() => formatScore(props))
</script>

<template>
  <div class="eval" :class="{ flipped: orientation === 'black' }" :role="label ? 'img' : undefined" :aria-label="label || undefined">
    <i :style="{ height: `${white}%` }" />
    <span class="ltr" :class="white >= 50 ? 'w' : 'b'">{{ label.replace(/^[+−]/, '') }}</span>
  </div>
</template>

<style scoped>
.eval { position: relative; width: 26px; flex: none; border-radius: 6px; overflow: hidden; background: #1c3a3f; box-shadow: inset 0 0 0 1px var(--line); }
.eval i { position: absolute; inset-inline: 0; bottom: 0; background: #f7efdf; transition: height 0.55s cubic-bezier(0.3, 1.35, 0.5, 1); }
.flipped i { bottom: auto; top: 0; }
span { position: absolute; inset-inline: 0; text-align: center; font-size: 11px; font-weight: 700; line-height: 20px; }
.w { bottom: 0; color: #14292c; }
.b { top: 0; color: #f7efdf; }
.flipped .w { bottom: auto; top: 0; }
.flipped .b { top: auto; bottom: 0; }
@media (max-width: 960px) { .eval { width: 20px; } span { font-size: 9.5px; } }
</style>
