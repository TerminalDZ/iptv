<script setup lang="ts">
import type { RouteLocationRaw } from 'vue-router'
import type { Color } from '@/core/types'
import MiniBoard from './MiniBoard.vue'

/** A link with a small board: an endgame, an opening, a game. */
defineProps<{ to: RouteLocationRaw; fen: string; orientation?: Color; title: string }>()
</script>

<template>
  <RouterLink :to="to" class="pos">
    <MiniBoard :fen="fen" :orientation="orientation" />
    <span class="body"><b>{{ title }}</b><slot /></span>
  </RouterLink>
</template>

<style scoped>
.pos { display: flex; gap: 16px; padding: 14px; border-radius: 18px; background: var(--panel); text-decoration: none; height: 100%; transition: background 0.15s; }
.pos:hover { background: var(--panel-2); }
.pos > .mini { width: 124px; height: 124px; flex: none; transition: transform 0.35s cubic-bezier(0.3, 1.7, 0.5, 1); }
.pos:hover > .mini { transform: scale(1.045) rotate(-1deg); }
.body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
b { font: 700 18.5px/1.3 var(--display); }
@media (max-width: 480px) { .pos { gap: 13px; padding: 12px; } .pos > .mini { width: 96px; height: 96px; } b { font-size: 17px; } }
</style>
