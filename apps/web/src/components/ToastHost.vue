<script setup lang="ts">
import { toasts } from '@/lib/toast'
</script>

<template>
  <TransitionGroup tag="div" name="toast" class="toasts" role="status">
    <p v-for="item in toasts" :key="item.id" :class="{ bad: item.bad }">{{ item.text }}</p>
  </TransitionGroup>
</template>

<style scoped>
.toasts { position: fixed; z-index: 200; inset-inline: 0; bottom: calc(var(--tabbar) + 16px); display: grid; justify-items: center; gap: 8px; pointer-events: none; padding: 0 16px; }
p { background: var(--ink); color: var(--bg); padding: 11px 18px; border-radius: 12px; font-weight: 500; box-shadow: var(--shadow); max-width: 560px; }
.toast-enter-active { transition: all 0.38s cubic-bezier(0.25, 1.5, 0.5, 1); }
.toast-leave-active { transition: all 0.2s; }
.toast-enter-from { opacity: 0; transform: translateY(26px) scale(0.92); }
.toast-leave-to { opacity: 0; transform: translateY(8px); }
p.bad { background: var(--bad); color: #2b0502; }
</style>
