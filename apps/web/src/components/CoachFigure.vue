<script setup lang="ts">
// The coach: a firzan as carved for medieval shatranj sets, a domed abstract
// counsellor in turquoise glaze with a band of fired clay.
export type Mood = 'calm' | 'happy' | 'think' | 'worried' | 'proud'
withDefaults(defineProps<{ mood?: Mood; size?: number }>(), { mood: 'calm', size: 88 })
</script>

<template>
  <svg class="coach" :class="mood" :width="size" :height="size" viewBox="0 0 120 124" aria-hidden="true">
    <g class="body">
      <!-- Finial, collar, body, belt and the two steps of the base. -->
      <circle cx="60" cy="11" r="9" fill="#ff8552" /><path d="M54.5 7.5a6.5 6.5 0 0 1 5-2.5" fill="none" stroke="#ffd2bb" stroke-width="2.4" stroke-linecap="round" />
      <path d="M49 20h22q3 0 3 3.5T71 27H49q-3 0-3-3.5T49 20Z" fill="#fff0dc" />
      <path d="M20 100C22 58 34 27 60 27s38 31 40 73Z" fill="#35b9ac" />
      <path d="M20 100c1-23 5-43 13-57 1 22 7 43 24 57Z" fill="#259489" />
      <path d="M83 43c7 10 11 22 13 36" fill="none" stroke="#a6eee4" stroke-width="4.5" stroke-linecap="round" opacity=".75" />
      <path d="M16 94h88q5 0 5 5v4H11v-4q0-5 5-5Z" fill="#ff8552" />
      <path d="M8 103h104q5 0 5 6v5q0 6-6 6H9q-6 0-6-6v-5q0-6 5-6Z" fill="#1d7c74" />
      <path d="m22 111.5 5-4 5 4-5 4Zm17 0 5-4 5 4-5 4Zm17 0 5-4 5 4-5 4Zm17 0 5-4 5 4-5 4Zm17 0 5-4 5 4-5 4Z" fill="#fff0dc" transform="translate(-1 0)" />
      <g class="eyes" transform="translate(0 -1)">
        <ellipse cx="46" cy="62" rx="9" ry="10.5" fill="#fffaf0" /><ellipse cx="76" cy="62" rx="9" ry="10.5" fill="#fffaf0" />
        <g class="pupils" fill="#0c2426"><circle cx="47.5" cy="63.5" r="5" /><circle cx="77.5" cy="63.5" r="5" /></g>
        <g fill="#fff"><circle cx="49.5" cy="61.5" r="1.6" /><circle cx="79.5" cy="61.5" r="1.6" /></g>
      </g>
      <g class="brows" fill="none" stroke="#0c2426" stroke-width="3.2" stroke-linecap="round">
        <path v-if="mood === 'worried'" d="m37 47 13-4M85 47l-13-4" />
        <path v-else-if="mood === 'think'" d="m37 45 14 2M71 43l14 1" />
        <path v-else d="M38 47q7-5 14-2M70 45q7-3 14 2" />
      </g>
      <g fill="none" stroke="#0c2426" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round">
        <path v-if="mood === 'happy' || mood === 'proud'" d="M51 77q10 10 20 0Z" fill="#0c2426" />
        <path v-else-if="mood === 'worried'" d="M54 81q7-5 14 0" />
        <path v-else-if="mood === 'think'" d="M55 79h11" />
        <path v-else d="M53 77q8 6 16 0" />
      </g>
    </g>
  </svg>
</template>

<style scoped>
.coach { flex: none; }
.eyes { animation: blink 5.2s infinite; transform-origin: 60px 62px; }
.think .pupils { transform: translate(2px, -4px); }
.happy .body, .proud .body { animation: hop 0.5s ease-out; transform-origin: 60px 116px; }
@keyframes blink { 0%, 95%, 100% { transform: scaleY(1); } 97.5% { transform: scaleY(0.08); } }
@keyframes hop { 0% { transform: scale(1.06, 0.9); } 40% { transform: translateY(-7px) scale(0.97, 1.05); } 100% { transform: none; } }
</style>
