<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, useTemplateRef } from 'vue'
import ChessBoard from '@/components/ChessBoard.vue'
import CoachSays from '@/components/CoachSays.vue'
import CountUp from '@/components/CountUp.vue'
import ToggleRow from '@/components/ToggleRow.vue'
import { START_FEN } from '@/core/chess'
import type { Color } from '@/core/types'
import { list, t } from '@/i18n'
import { celebrate, pop, vPop } from '@/lib/motion'
import { sound } from '@/lib/sound'
import { useKeys } from '@/lib/useKeys'
import { useProfile, type Best } from '@/stores/profile'

const SECONDS = 30
const profile = useProfile()
const mode = ref<'find' | 'name'>('find')
const side = ref<Color | 'both'>('white')
const edge = ref(false)
const state = ref<'ready' | 'on' | 'over'>('ready')
const orientation = ref<Color>('white')
const target = ref('e4')
const next = ref('d5')
const file = ref('')
const score = ref(0)
const missed = ref<string[]>([])
const left = ref(SECONDS)
const flash = ref<Record<string, string>>({})
const record = ref(false)
const call = useTemplateRef<HTMLElement>('call')
let clock: ReturnType<typeof setInterval> | undefined
let calm: ReturnType<typeof setTimeout> | undefined
onBeforeUnmount(() => {
  clearInterval(clock)
  clearTimeout(calm)
})

const best = computed<Best>(() => (mode.value === 'find' ? 'coordinates' : 'naming'))
const any = (not?: string): string => {
  const s = 'abcdefgh'[Math.floor(Math.random() * 8)]! + (1 + Math.floor(Math.random() * 8))
  return s === not ? any(not) : s
}
function begin() {
  score.value = 0
  missed.value = []
  record.value = false
  orientation.value = side.value === 'both' ? (Math.random() < 0.5 ? 'white' : 'black') : side.value
  target.value = any()
  next.value = any(target.value)
  file.value = ''
  state.value = 'on'
  const end = performance.now() + SECONDS * 1000
  clearInterval(clock)
  clock = setInterval(() => {
    left.value = Math.max(0, (end - performance.now()) / 1000)
    if (!left.value) finish()
  }, 100)
}
function finish() {
  clearInterval(clock)
  state.value = 'over'
  record.value = profile.best(best.value, score.value)
  profile.record({ puzzles: 1, solved: 1 }, 'coordinates')
  sound(record.value ? 'fanfare' : 'success')
  if (record.value) celebrate()
}
function judge(answer: string) {
  if (state.value !== 'on') return
  const ok = answer === target.value
  if (ok) {
    score.value++
    sound('tick')
    flash.value = { [target.value]: 'hl-good' }
    target.value = next.value
    next.value = any(target.value)
    void nextTick(() => call.value && pop(call.value))
  } else {
    sound('fail')
    if (!missed.value.includes(target.value)) missed.value.push(target.value)
    flash.value = { [answer]: 'hl-bad' }
  }
  file.value = ''
  clearTimeout(calm)
  calm = setTimeout(() => (flash.value = {}), 320)
}
function rank(n: string) {
  if (file.value) judge(file.value + n)
}
useKeys(Object.fromEntries([
  ...[...'abcdefgh'].map((f) => [f, () => mode.value === 'name' && (file.value = f)]),
  ...[...'12345678'].map((n) => [n, () => mode.value === 'name' && rank(n)]),
]))
const marks = computed(() => (state.value === 'on' && mode.value === 'name' ? { [target.value]: 'hl-focus', ...flash.value } : flash.value))
const files = computed(() => (orientation.value === 'white' ? [...'abcdefgh'] : [...'hgfedcba']))
const ranks = computed(() => (orientation.value === 'white' ? [...'12345678'] : [...'87654321']))
</script>

<template>
  <div class="boardroom">
    <div class="spot">
      <ChessBoard :key="String(edge || state === 'ready')" :fen="state === 'on' ? '8/8/8/8/8/8/8/8 w - - 0 1' : START_FEN" :orientation="orientation" :coordinates="edge || state === 'ready'" :marks="marks" pick-squares @square="mode === 'find' && judge($event)" />
      <p v-if="state === 'on' && mode === 'find'" ref="call" class="call num" aria-live="assertive"><b>{{ target }}</b><small>{{ next }}</small></p>
    </div>
    <aside>
      <h1 :class="{ playing: state === 'on' }">{{ t('tools.coordinates') }}</h1>
      <template v-if="state === 'on'">
        <div class="row between live"><p v-pop="score" class="points num">{{ score }}</p><p class="num time">{{ Math.ceil(left) }}</p></div>
        <div class="bar"><i :style="{ width: `${(left / SECONDS) * 100}%` }" /></div>
        <div v-if="mode === 'name'" class="keys ltr">
          <button v-for="f in files" :key="f" class="btn" :class="{ glaze: file === f }" @click="file = f">{{ f }}</button>
          <button v-for="n in ranks" :key="n" class="btn" :disabled="!file" @click="rank(n)">{{ n }}</button>
        </div>
      </template>
      <template v-else>
        <CoachSays v-if="state === 'ready'" :text="t('coord.tip')" />
        <template v-else>
          <CoachSays :mood="record ? 'proud' : 'happy'" :text="record ? t('tools.newBest') : t('tools.score', { n: score })" />
          <p class="points num"><CountUp :value="score" /></p>
          <p v-if="missed.length" class="muted">{{ t('tools.missed', { list: list(missed) }) }}</p>
        </template>
        <div class="segmented" role="group"><button v-for="m in (['find', 'name'] as const)" :key="m" :aria-pressed="mode === m" @click="mode = m">{{ t(`coord.${m}`) }}</button></div>
        <p class="muted">{{ t(`coord.${mode}Text`) }}</p>
        <div class="field"><span id="side">{{ t('coord.side') }}</span>
          <div class="segmented" role="group" aria-labelledby="side"><button v-for="s in (['white', 'black', 'both'] as const)" :key="s" :aria-pressed="side === s" @click="side = s">{{ t(s === 'both' ? 'coord.both' : s) }}</button></div>
        </div>
        <ToggleRow v-model="edge" :label="t('coord.show')" />
        <button class="btn primary big" @click="begin">{{ t(state === 'over' ? 'tools.again' : 'start') }}</button>
        <p v-if="profile.bests[best]" class="muted">{{ t('tools.best', { n: profile.bests[best] }) }}</p>
      </template>
    </aside>
  </div>
</template>

<style scoped>
.spot { position: relative; }
.call { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; pointer-events: none; font-family: var(--display); direction: ltr; }
.call b { font-size: clamp(90px, 15vw, 170px); line-height: 1; color: #fff; -webkit-text-stroke: 10px #12302f; paint-order: stroke fill; }
.call small { font-size: 34px; font-weight: 700; color: #fff; opacity: 0.85; -webkit-text-stroke: 6px #12302f; paint-order: stroke fill; }
.points { font: 800 84px/1 var(--display); color: var(--sun); }
.time { font: 700 40px/1 var(--display); }
.keys { display: grid; grid-template-columns: repeat(8, minmax(0, 1fr)); gap: 6px; }
.keys .btn { padding: 0; min-height: 54px; font-size: 19px; }
@media (max-width: 860px) { .playing { display: none; } .points { font-size: 50px; } .keys .btn { min-height: 46px; } }
</style>
