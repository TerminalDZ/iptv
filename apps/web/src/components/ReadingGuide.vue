<script setup lang="ts">
import { computed, ref } from 'vue'
import ChessBoard from './ChessBoard.vue'
import GradeIcon from './GradeIcon.vue'
import ModalBox from './ModalBox.vue'
import RichText from './RichText.vue'
import SanText from './SanText.vue'
import { t } from '@/i18n'
import { vRise } from '@/lib/motion'

/** How to read the board, the moves and the engine, one tap away from any board. */
const props = withDefaults(defineProps<{ start?: 'board' | 'moves' | 'engine' }>(), { start: 'board' })
defineEmits<{ close: [] }>()
const tab = ref(props.start)
const TABS = ['board', 'moves', 'engine'] as const

const square = ref('e4')
const marks = computed(() => {
  const out: Record<string, string> = {}
  for (const n of '12345678') out[square.value[0] + n] = 'hl-line'
  for (const f of 'abcdefgh') out[f + square.value[1]] = 'hl-line'
  out[square.value] = 'hl-focus'
  return out
})

const MOVES = [
  ['e4', 'pawn'], ['Nf3', 'piece'], ['Bxc6', 'capture'], ['exd5', 'pawnTakes'], ['Qh5+', 'check'], ['Qxf7#', 'mate'], ['O-O', 'short'], ['O-O-O', 'long'], ['e8=Q', 'promotion'], ['Nbd2', 'which'],
] as const
const SIGNS = [['brilliant', '!!'], ['great', '!'], ['inaccuracy', '?!'], ['mistake', '?'], ['blunder', '??']] as const
const ENGINE = [['+0.4', 'plus'], ['−2.5', 'minus'], ['+M3', 'mate3'], ['7.', 'number'], ['7…', 'dots']] as const
const LESSONS = { board: ['board'], moves: ['notation', 'symbols', 'read-a-game'], engine: ['engine-language'] } as const
</script>

<template>
  <ModalBox :title="t('guide.title')" wide @close="$emit('close')">
    <div class="segmented" role="tablist">
      <button v-for="x in TABS" :key="x" role="tab" :aria-selected="tab === x" :aria-pressed="tab === x" @click="tab = x">{{ t(`guide.${x}`) }}</button>
    </div>

    <div v-if="tab === 'board'" v-rise class="reading">
      <ChessBoard fen="8/8/8/8/8/8/8/8 w - - 0 1" :marks="marks" pick-squares coordinates :label="t('guide.boardLabel')" @square="square = $event" />
      <div class="stack">
        <p class="name ltr" aria-live="polite"><span>{{ square[0] }}</span><span>{{ square[1] }}</span></p>
        <RichText :text="t('guide.boardText', { file: square[0]!, rank: square[1]!, square })" />
        <p class="muted">{{ t('guide.boardTry') }}</p>
      </div>
    </div>

    <div v-else-if="tab === 'moves'" v-rise class="stack">
      <dl>
        <div v-for="[san, key] in MOVES" :key="san"><dt><SanText :san="san" /></dt><dd>{{ t(`guide.${key}`) }}</dd></div>
      </dl>
      <h3>{{ t('guide.signs') }}</h3>
      <ul class="signs"><li v-for="[grade, sign] in SIGNS" :key="grade"><GradeIcon :grade="grade" :size="26" /><b class="ltr">{{ sign }}</b> {{ t(`grade.${grade}`) }}</li></ul>
    </div>

    <div v-else v-rise class="stack">
      <p class="sample ltr card tight" aria-hidden="true"><b>+0.4</b> <small>7.</small><SanText san="Nc3" /> <SanText san="O-O" /> <small>8.</small><SanText san="Bg5" /> <SanText san="h6" /></p>
      <RichText :text="t('guide.engineText')" />
      <dl>
        <div v-for="[code, key] in ENGINE" :key="code"><dt class="ltr">{{ code }}</dt><dd>{{ t(`guide.${key}`) }}</dd></div>
        <div><dt>{{ t('guide.depthName') }}</dt><dd>{{ t('guide.depth') }}</dd></div>
      </dl>
    </div>

    <div class="row wrap">
      <RouterLink v-for="id in LESSONS[tab]" :key="id" :to="`/learn/${id}`" class="btn glaze" @click="$emit('close')">{{ t(`guide.lesson.${id}`) }}</RouterLink>
    </div>
  </ModalBox>
</template>

<style scoped>
.reading { display: grid; grid-template-columns: minmax(0, 320px) minmax(0, 1fr); gap: 24px; align-items: start; }
.name { display: flex; gap: 6px; }
.name span { width: 62px; height: 62px; display: grid; place-items: center; border-radius: 15px; font: 800 34px/1 var(--display); background: var(--clay); color: var(--on-clay); }
.name span + span { background: var(--glaze); color: var(--on-glaze); }
dl { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); gap: 2px 22px; margin: 0; }
dl > div { display: flex; align-items: baseline; gap: 14px; padding: 8px 2px; border-top: 1px solid var(--line); }
dt { flex: none; min-width: 74px; font-weight: 700; font-size: 17px; }
dd { margin: 0; color: var(--ink-2); }
h3 { margin-top: 4px; }
.signs { display: flex; flex-wrap: wrap; gap: 10px 20px; }
.signs li { display: flex; align-items: center; gap: 8px; }
.sample { font-size: 18px; }
.sample b { padding: 2px 8px; border-radius: 6px; background: #f0e6d2; color: #14292c; font-size: 15px; }
.sample small { color: var(--ink-3); font-size: 14px; }
@media (max-width: 620px) { .reading { grid-template-columns: minmax(0, 1fr); gap: 14px; } .reading > :first-child { max-width: 300px; margin-inline: auto; } }
</style>
