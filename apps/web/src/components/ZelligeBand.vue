<script setup lang="ts">
import { useId } from 'vue'

// Eight-pointed stars and crosses, the basic pattern of Maghrebi tilework.
const id = useId()
</script>

<template>
  <svg class="zellige" aria-hidden="true">
    <defs>
      <pattern :id="id" width="64" height="64" patternUnits="userSpaceOnUse">
        <path d="m32 6 7.6 7.6h10.8v10.8L58 32l-7.6 7.6v10.8H39.6L32 58l-7.6-7.6H13.6V39.6L6 32l7.6-7.6V13.6h10.8z" fill="none" stroke="currentColor" stroke-width="1.5" />
        <path d="m32 21 3.2 3.2h4.6v4.6L43 32l-3.2 3.2v4.6h-4.6L32 43l-3.2-3.2h-4.6v-4.6L21 32l3.2-3.2v-4.6h4.6z" fill="currentColor" />
        <path d="M32 6V0m0 58v6M6 32H0m58 0h6M13.6 13.6 0 0m50.4 13.6L64 0M13.6 50.4 0 64m50.4-13.6L64 64" stroke="currentColor" stroke-width="1.5" />
      </pattern>
    </defs>
    <rect class="drift" x="-64" y="-64" width="calc(100% + 128px)" height="calc(100% + 128px)" :fill="`url(#${id})`" />
  </svg>
</template>

<style scoped>
.zellige { position: absolute; inset: 0; width: 100%; height: 100%; color: var(--glaze); opacity: 0.13; pointer-events: none; }
.drift { animation: drift 26s linear infinite; will-change: transform; }
@keyframes drift { to { transform: translate(64px, 64px); } }
</style>
