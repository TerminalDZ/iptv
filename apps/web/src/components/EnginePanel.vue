<script setup lang="ts">
import { CircleHelp } from '@lucide/vue'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { line } from '@/core/chess'
import { Aborted, engine, formatScore, type EngineLine } from '@/core/engine'
import type { Ply } from '@/core/types'
import { t } from '@/i18n'
import ReadingGuide from './ReadingGuide.vue'
import SanText from './SanText.vue'

/** Live engine output for a position. */
const props = withDefaults(defineProps<{ fen: string; lines?: number; finished?: boolean }>(), { lines: 3 })
const on = defineModel<boolean>({ required: true })
const emit = defineEmits<{ update: [lines: EngineLine[]]; play: [uci: string] }>()

const output = ref<(EngineLine & { plies: Ply[] })[]>([])
const depth = ref(0)
const failed = ref('')
const guide = ref(false)
let running: AbortController | undefined

function stop() {
  running?.abort()
  running = undefined
}

async function run() {
  stop()
  output.value = []
  depth.value = 0
  emit('update', [])
  if (!on.value || props.finished) return
  const job = (running = new AbortController())
  const fen = props.fen
  const show = (result: { lines: EngineLine[]; depth: number }) => {
    if (job.signal.aborted) return
    output.value = result.lines.filter(Boolean).map((l) => ({ ...l, plies: line(fen, l.pv).slice(0, 14) }))
    depth.value = result.depth
    emit('update', result.lines)
  }
  try {
    show(await engine().search({ fen, depth: 24, movetime: 20_000, lines: props.lines, signal: job.signal, onUpdate: show }))
    failed.value = ''
  } catch (error) {
    if (!(error instanceof Aborted)) failed.value = String(error)
  }
}
watch(() => [props.fen, props.lines, props.finished, on.value], run, { immediate: true })
onBeforeUnmount(stop)

const isBlackBetter = (l: EngineLine) => (l.mate ?? l.cp ?? 0) < 0
const turn = computed(() => props.fen.split(' ')[1])
const fullmove = computed(() => Number(props.fen.split(' ')[5]))
const prefix = (i: number): string => {
  const black = turn.value === 'b'
  const ply = i + (black ? 1 : 0)
  if (ply % 2 === 0) return `${fullmove.value + ply / 2}.`
  return i === 0 ? `${fullmove.value}…` : ''
}
</script>

<template>
  <section class="engine">
    <header class="row">
      <label class="row grow">
        <input v-model="on" type="checkbox" role="switch" :aria-label="t('analysis.engine')" />
        <b>Stockfish 19</b><span v-if="on && depth" class="faint small num">{{ t('analysis.depth', { n: depth }) }}</span>
      </label>
      <slot />
      <button class="icon-btn" :aria-label="t('guide.engineHelp')" :title="t('guide.engineHelp')" @click="guide = true"><CircleHelp :size="20" /></button>
    </header>
    <ReadingGuide v-if="guide" start="engine" @close="guide = false" />
    <p v-if="failed" role="alert" class="small">{{ t('error', { detail: failed }) }}</p>
    <ul v-if="on" :style="{ minHeight: finished ? 0 : `${lines * 38}px` }" class="ltr">
      <li v-for="(l, i) in output" :key="i">
        <button :disabled="!l.plies[0]" @click="emit('play', l.plies[0]!.uci)">
          <b class="num" :class="{ dark: isBlackBetter(l) }">{{ formatScore(l) }}</b>
          <span><template v-for="(p, j) in l.plies" :key="j">{{ ' ' }}<small>{{ prefix(Number(j)) }}</small><SanText :san="p.san" /></template></span>
        </button>
      </li>
    </ul>
    <p v-if="finished" class="small muted">{{ t('analysis.over') }}</p>
  </section>
</template>

<style scoped>
.engine { display: grid; grid-template-columns: minmax(0, 1fr); gap: 6px; }
label { cursor: pointer; min-height: 38px; gap: 10px; }
input { appearance: none; width: 42px; height: 25px; border-radius: 99px; background: var(--panel-3); position: relative; cursor: pointer; flex: none; margin: 0; }
input::after { content: ''; position: absolute; top: 3px; inset-inline-start: 3px; width: 19px; height: 19px; border-radius: 50%; background: var(--ink-2); transition: inset-inline-start 0.15s; }
input:checked { background: var(--glaze); }
input:checked::after { inset-inline-start: 20px; background: var(--on-glaze); }
li + li { border-top: 1px solid var(--line); }
li button { display: flex; gap: 10px; align-items: baseline; width: 100%; min-height: 38px; padding: 6px 2px; overflow: hidden; }
li button:hover:not(:disabled) { background: var(--panel-2); }
li b { min-width: 52px; text-align: center; padding: 1px 6px; border-radius: 6px; background: #f0e6d2; color: #14292c; font-size: 14px; flex: none; }
li b.dark { background: #1c3a3f; color: #f0e6d2; box-shadow: inset 0 0 0 1px var(--line-strong); }
li span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 14.5px; color: var(--ink-2); }
small { color: var(--ink-3); font-size: 13px; }
</style>
