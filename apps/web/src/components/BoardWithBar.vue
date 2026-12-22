<script setup lang="ts">
import type { Color } from '@/core/types'
import EvalBar from './EvalBar.vue'

// Board, optional evaluation bar and the strips above and below, sized as one.
defineProps<{ bar?: boolean; cp?: number | null; mate?: number | null; orientation?: Color }>()
</script>

<template>
  <div class="frame">
    <slot name="top" />
    <div class="line">
      <EvalBar v-if="bar" :cp="cp" :mate="mate" :orientation="orientation" />
      <div class="board"><slot /></div>
    </div>
    <slot name="bottom" />
  </div>
</template>

<style scoped>
.frame { display: grid; gap: 8px; }
.line { display: flex; gap: 8px; direction: ltr; }
.board { flex: 1; min-width: 0; }
</style>
