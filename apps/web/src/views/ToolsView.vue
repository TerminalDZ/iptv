<script setup lang="ts">
import { BookA, BookOpenCheck, Calculator, Crosshair, EyeOff, SquarePen, Timer } from '@lucide/vue'
import { ref } from 'vue'
import LiveBoard from '@/components/LiveBoard.vue'
import ReadingGuide from '@/components/ReadingGuide.vue'
import { t } from '@/i18n'
import { vRise } from '@/lib/motion'
import { useProfile } from '@/stores/profile'

const profile = useProfile()
const guide = ref(false)
const small = [
  { to: '/tools/editor', key: 'editor', icon: SquarePen },
  { to: '/tools/clock', key: 'clock', icon: Timer },
  { to: '/tools/elo', key: 'elo', icon: Calculator },
  { to: '/tools/glossary', key: 'glossary', icon: BookA },
] as const
</script>

<template>
  <div class="page">
    <header class="page-head"><div><h1>{{ t('nav.tools') }}</h1><p>{{ t('tools.lead') }}</p></div></header>
    <div v-rise class="grid">
      <RouterLink to="/tools/coordinates" class="card big">
        <div class="names" aria-hidden="true"><b v-for="(s, i) in ['e4', 'c6', 'h1', 'b7', 'g5']" :key="s" :style="{ '--i': i }">{{ s }}</b></div>
        <h2><Crosshair :size="24" />{{ t('tools.coordinates') }}</h2><p>{{ t('tools.coordinatesText') }}</p>
        <span v-if="profile.bests.coordinates" class="chip">{{ t('tools.best', { n: profile.bests.coordinates }) }}</span>
      </RouterLink>
      <RouterLink to="/tools/vision" class="card big">
        <LiveBoard class="mist" fen="8/2k5/8/3n4/8/2B5/4K3/8 w - - 0 1" :moves="['c3g7', 'd5e3', 'g7h6', 'e3g4', 'h6g5', 'g4h2']" />
        <h2><EyeOff :size="24" />{{ t('tools.vision') }}</h2><p>{{ t('tools.visionText') }}</p>
        <span v-if="profile.bests.vision" class="chip">{{ t('tools.best', { n: profile.bests.vision }) }}</span>
      </RouterLink>
      <RouterLink v-for="x in small" :key="x.key" :to="x.to" class="card"><component :is="x.icon" :size="28" /><h2>{{ t(`tools.${x.key}`) }}</h2><p>{{ t(`tools.${x.key}Text`) }}</p></RouterLink>
      <button class="card read" @click="guide = true"><BookOpenCheck :size="28" /><h2>{{ t('tools.reading') }}</h2><p>{{ t('tools.readingText') }}</p></button>
    </div>
    <ReadingGuide v-if="guide" @close="guide = false" />
  </div>
</template>

<style scoped>
.grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
.card { display: grid; align-content: end; gap: 4px; text-align: start; }
.card h2 { font-size: 21px; display: flex; align-items: center; gap: 9px; }
.card p { color: var(--ink-2); }
.card > svg { color: var(--glaze); margin-bottom: 14px; }
.big { grid-column: span 2; min-height: 290px; position: relative; overflow: hidden; }
.big h2 { font-size: 27px; }
.big h2 svg { color: var(--clay); }
.big .chip { justify-self: start; margin-top: 8px; }
.names { position: absolute; inset: 24px 24px auto; display: flex; justify-content: space-between; direction: ltr; }
.names b { font: 800 clamp(26px, 4vw, 46px)/1 var(--display); color: var(--glaze); animation: call 5s calc(var(--i) * 1s) infinite both; }
@keyframes call { 0%, 24%, 100% { color: var(--panel-3); translate: 0 0; } 8%, 16% { color: var(--sun); translate: 0 14px; } }
.mist { position: absolute; width: 190px; inset-inline-end: 22px; top: 22px; mask-image: linear-gradient(to bottom, #000 45%, transparent); }
.read { grid-column: 1 / -1; background: var(--glaze-soft); }
@media (max-width: 1100px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
@media (max-width: 560px) { .grid { grid-template-columns: minmax(0, 1fr); } .big { grid-column: auto; min-height: 250px; } .mist { width: 150px; } }
</style>
