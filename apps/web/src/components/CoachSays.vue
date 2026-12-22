<script setup lang="ts">
import CoachFigure, { type Mood } from './CoachFigure.vue'
import RichText from './RichText.vue'

defineProps<{ text?: string; mood?: Mood; small?: boolean }>()
</script>

<template>
  <div class="says" :class="{ small }">
    <CoachFigure :mood="mood" :size="small ? 58 : 84" />
    <div class="bubble" aria-live="polite">
      <RichText v-if="text" :text="text" />
      <slot />
    </div>
  </div>
</template>

<style scoped>
.says { display: flex; align-items: flex-end; gap: 14px; }
.bubble { position: relative; flex: 1; min-width: 0; background: var(--panel-2); border-radius: 16px; padding: 13px 17px; min-height: 54px; margin-bottom: 10px; }
.bubble::before { content: ''; position: absolute; bottom: 14px; inset-inline-start: -9px; width: 20px; height: 18px; background: inherit; clip-path: polygon(0 100%, 100% 0, 100% 100%); }
[dir='rtl'] .bubble::before { transform: scaleX(-1); }
.small .bubble { font-size: 15px; padding: 10px 14px; }
</style>
