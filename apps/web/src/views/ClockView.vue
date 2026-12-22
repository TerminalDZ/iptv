<script setup lang="ts">
import { Pause, Play, RotateCcw, X } from '@lucide/vue'
import { onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { number, t } from '@/i18n'
import { sound } from '@/lib/sound'

const PRESETS = [[1, 0], [3, 2], [5, 3], [10, 0], [10, 5], [15, 10], [30, 0], [60, 30]] as const
const base = ref(10)
const plus = ref(5)
const screen = ref<'set' | 'run'>('set')
const s = reactive({ left: [0, 0] as [number, number], moves: [0, 0] as [number, number], on: null as 0 | 1 | null, paused: false, lost: null as 0 | 1 | null })
let frame = 0
let since = 0
let lock: WakeLockSentinel | undefined

function reset() {
  cancelAnimationFrame(frame)
  Object.assign(s, { left: [base.value * 60_000, base.value * 60_000], moves: [0, 0], on: null, paused: false, lost: null })
}
async function open() {
  reset()
  screen.value = 'run'
  lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
}
function close() {
  cancelAnimationFrame(frame)
  s.on = null
  void lock?.release()
  screen.value = 'set'
}
function tick(now: number) {
  if (s.on === null || s.paused) return
  const before = s.left[s.on]
  s.left[s.on] = Math.max(0, before - (now - since))
  since = now
  if (before > 10_000 && s.left[s.on] <= 10_000) sound('check')
  if (!s.left[s.on]) {
    s.lost = s.on
    s.on = null
    sound('fail')
    return
  }
  frame = requestAnimationFrame(tick)
}
/** Whoever has just moved presses the own side, which starts the other clock. */
function press(side: 0 | 1) {
  if (s.lost !== null || s.paused || (s.on !== null && s.on !== side)) return
  if (s.on !== null) {
    s.left[side] += plus.value * 1000
    s.moves[side]++
  }
  s.on = side === 0 ? 1 : 0
  sound('tick')
  since = performance.now()
  cancelAnimationFrame(frame)
  frame = requestAnimationFrame(tick)
}
function pause() {
  s.paused = !s.paused
  since = performance.now()
  if (!s.paused) frame = requestAnimationFrame(tick)
}
function show(ms: number) {
  const total = ms < 20_000 ? ms / 1000 : Math.ceil(ms / 1000)
  const [h, m, sec] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60]
  const two = (n: number) => String(Math.floor(n)).padStart(2, '0')
  return h ? `${h}:${two(m)}:${two(sec)}` : ms < 20_000 ? `0:${sec < 10 ? '0' : ''}${sec.toFixed(1)}` : `${m}:${two(sec)}`
}
const key = (e: KeyboardEvent) => {
  if (screen.value !== 'run' || (e.key !== ' ' && e.key !== 'Enter')) return
  e.preventDefault()
  press(s.on ?? 1)
}
const back = async () => {
  if (document.visibilityState === 'visible' && screen.value === 'run') lock = await navigator.wakeLock?.request('screen').catch(() => undefined)
}
onMounted(() => {
  addEventListener('keydown', key)
  document.addEventListener('visibilitychange', back)
})
onBeforeUnmount(() => {
  close()
  removeEventListener('keydown', key)
  document.removeEventListener('visibilitychange', back)
})
</script>

<template>
  <div v-if="screen === 'set'" class="page narrow">
    <header class="page-head"><div><h1>{{ t('tools.clock') }}</h1><p>{{ t('tools.clockText') }}</p></div></header>
    <div class="presets"><button v-for="[m, p] in PRESETS" :key="`${m}+${p}`" class="num" :aria-pressed="base === m && plus === p" @click="base = m; plus = p"><b class="ltr">{{ m }} + {{ p }}</b></button></div>
    <label class="field"><span>{{ t('clock.base') }}: <b class="num">{{ number(base) }}</b></span><input v-model.number="base" type="range" min="1" max="180" /></label>
    <label class="field"><span>{{ t('clock.increment') }}: <b class="num">{{ number(plus) }}</b></span><input v-model.number="plus" type="range" min="0" max="60" /></label>
    <button class="btn primary big" @click="open">{{ t('clock.start') }}</button>
  </div>
  <Teleport v-else to="body">
    <div class="clock">
      <button v-for="side in ([1, 0] as const)" :key="side" class="half" :class="{ on: s.on === side, lost: s.lost === side, low: s.left[side] < 20_000, far: side === 1 }" :aria-label="t('clock.whose', { n: side + 1 })" @pointerdown.prevent="press(side)">
        <span class="time num ltr">{{ show(s.left[side]) }}</span>
        <span>{{ s.lost === side ? t('clock.flag') : s.on === null && s.lost === null ? t('clock.tap') : number(s.moves[side]) }}</span>
      </button>
      <div class="middle">
        <button class="btn" @click="s.on !== null ? pause() : close()"><component :is="s.paused ? Play : s.on !== null ? Pause : X" :size="20" />{{ t(s.on === null ? 'close' : s.paused ? 'clock.resume' : 'clock.pause') }}</button>
        <button v-if="s.paused || s.lost !== null" class="btn" @click="reset"><RotateCcw :size="20" />{{ t('clock.reset') }}</button>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.narrow { max-width: 620px; display: grid; gap: 20px; }
.presets { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
.presets button { display: grid; place-items: center; min-height: 68px; border-radius: 15px; background: var(--panel); font-size: 19px; }
.presets button:hover { background: var(--panel-2); }
.presets [aria-pressed='true'] { background: var(--glaze); color: var(--on-glaze); }
input[type='range'] { width: 100%; height: 44px; accent-color: var(--clay); }
.clock { position: fixed; inset: 0; z-index: 50; background: var(--bg-deep); display: grid; grid-template-rows: 1fr auto 1fr; gap: 10px; padding: calc(10px + env(safe-area-inset-top)) 10px calc(10px + env(safe-area-inset-bottom)); touch-action: none; user-select: none; }
.half { border-radius: 26px; background: var(--panel); display: grid; place-content: center; justify-items: center; gap: 6px; color: var(--ink-2); font-size: 17px; transition: background 0.18s; }
.half.far { rotate: 180deg; }
.middle { grid-row: 2; display: flex; justify-content: center; gap: 10px; }
.time { font: 800 clamp(84px, 26vmin, 230px)/1 var(--display); color: var(--ink); }
.half.on { background: var(--clay); color: var(--on-clay); }
.half.on .time { color: var(--on-clay); }
.half.on.low { animation: hurry 1s ease-in-out infinite; }
.half.lost { background: var(--bad); color: #2a0703; } .half.lost .time { color: #2a0703; }
@keyframes hurry { 50% { background: var(--sun); } }
@media (orientation: landscape) and (max-height: 560px) { .clock { grid-template: 1fr auto / 1fr 1fr; } .half.far { rotate: none; } .middle { grid-row: 2; grid-column: 1 / -1; } }
</style>
