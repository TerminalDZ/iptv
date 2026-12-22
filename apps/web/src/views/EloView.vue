<script setup lang="ts">
import { computed, ref } from 'vue'
import CountUp from '@/components/CountUp.vue'
import { number, t } from '@/i18n'
import { useProfile } from '@/stores/profile'

const mine = ref(useProfile().level)
const theirs = ref(1600)
const k = ref(20)
const chance = (gap: number) => 1 / (1 + 10 ** (gap / 400))
const expected = computed(() => chance(theirs.value - mine.value))
const gain = (score: number) => k.value * (score - expected.value)
const signed = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${number(Math.abs(n), 1)}`

// The whole curve, so that one sees what a rating difference means.
const W = 560
const H = 200
const x = (gap: number) => ((gap + 800) / 1600) * W
const y = (p: number) => H - 14 - p * (H - 34)
const curve = Array.from({ length: 81 }, (_, i) => -800 + i * 20).map((g, i) => `${i ? 'L' : 'M'}${x(g).toFixed(1)} ${y(chance(-g)).toFixed(1)}`).join('')
const here = computed(() => Math.max(-800, Math.min(800, mine.value - theirs.value)))
</script>

<template>
  <div class="page narrow">
    <header class="page-head"><div><h1>{{ t('tools.elo') }}</h1><p>{{ t('tools.eloText') }}</p></div></header>
    <div class="cols">
      <section class="card stack">
        <label class="field"><span>{{ t('elo.mine') }}</span><input v-model.number="mine" class="input num" type="number" min="100" max="3500" inputmode="numeric" dir="ltr" /><input v-model.number="mine" type="range" min="400" max="2900" step="10" :aria-label="t('elo.mine')" /></label>
        <label class="field"><span>{{ t('elo.theirs') }}</span><input v-model.number="theirs" class="input num" type="number" min="100" max="3500" inputmode="numeric" dir="ltr" /><input v-model.number="theirs" type="range" min="400" max="2900" step="10" :aria-label="t('elo.theirs')" /></label>
        <label class="field"><span>{{ t('elo.k') }}</span><select v-model.number="k" class="input"><option v-for="n in [40, 20, 10]" :key="n" :value="n">{{ t(`elo.k${n}` as 'elo.k20') }}</option></select></label>
      </section>
      <section class="card">
        <p class="muted">{{ t('elo.expect') }}</p>
        <p class="big num"><CountUp :value="expected * 100" :format="(n) => number(n / 100, 2)" /></p>
        <svg :viewBox="`0 0 ${W} ${H}`" role="img" :aria-label="`${t('elo.expect')}: ${number(expected, 2)}`">
          <g v-for="p in [0, 0.5, 1]" :key="p"><line x1="0" :x2="W" :y1="y(p)" :y2="y(p)" /><text x="2" :y="y(p) - 5">{{ number(p, 1) }}</text></g>
          <path :d="curve" />
          <circle :cx="x(here)" :cy="y(chance(-here))" r="8" />
        </svg>
        <dl>
          <div v-for="[key, score] in ([['win', 1], ['draw', 0.5], ['loss', 0]] as const)" :key="key"><dt>{{ t(`elo.${key}`) }}</dt><dd class="num ltr" :class="gain(score) >= 0 ? 'up' : 'down'">{{ signed(gain(score)) }}</dd></div>
        </dl>
      </section>
    </div>
    <p class="muted">{{ t('elo.note') }}</p>
  </div>
</template>

<style scoped>
.narrow { max-width: 1000px; display: grid; gap: 18px; }
.cols { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 330px), 1fr)); gap: 16px; }
input[type='range'] { width: 100%; height: 36px; accent-color: var(--clay); direction: ltr; }
.input.num { font-size: 22px; font-weight: 600; }
.big { font: 800 72px/1.1 var(--display); color: var(--sun); }
svg { width: 100%; direction: ltr; margin-block: 8px 14px; }
line { stroke: var(--line); } text { fill: var(--ink-3); font-size: 14px; }
path { fill: none; stroke: var(--glaze); stroke-width: 3; }
circle { fill: var(--clay); stroke: var(--panel); stroke-width: 3; transition: cx 0.3s, cy 0.3s; }
dl { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; margin: 0; }
dt { font-size: 14px; color: var(--ink-3); } dd { margin: 0; font: 700 26px var(--display); text-align: start; }
[dir='rtl'] dd { text-align: right; }
.up { color: var(--good); } .down { color: var(--bad); }
</style>
