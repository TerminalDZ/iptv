<script setup lang="ts">
import { toasts } from '@/lib/toast'
</script>

<template>
  <TransitionGroup tag="div" name="fade" class="toasts" role="status">
    <p v-for="item in toasts" :key="item.id" :class="{ bad: item.bad }">{{ item.text }}</p>
  </TransitionGroup>
</template>

<style scoped>
.toasts { position: fixed; z-index: 200; inset-inline: 0; bottom: calc(var(--tabbar) + 16px); display: grid; justify-items: center; gap: 8px; pointer-events: none; padding: 0 16px; }
p { background: var(--ink); color: var(--bg); padding: 11px 18px; border-radius: 12px; font-weight: 500; box-shadow: var(--shadow); max-width: 560px; }
p.bad { background: var(--bad); color: #2b0502; }
</style>
