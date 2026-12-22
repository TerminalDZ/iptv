<script setup lang="ts">
import { Copy, Eraser, FlipVertical2, Hand, RotateCcw, ScanSearch, Swords, Trash2 } from '@lucide/vue'
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import ChessBoard from '@/components/ChessBoard.vue'
import { info, sanitizeFen, START_FEN } from '@/core/chess'
import type { Color } from '@/core/types'
import { t } from '@/i18n'
import { boardOf, pieces } from '@/lib/board'
import { sound } from '@/lib/sound'
import { toast } from '@/lib/toast'
import { pieceUrl, useSettings } from '@/stores/settings'

const settings = useSettings()
const route = useRoute()
const first = String(route.query.fen ?? START_FEN).split(' ')
const board = ref(pieces(first[0]!))
const turn = ref<Color>(first[1] === 'b' ? 'black' : 'white')
const rights = ref<string[]>([...(first[2] ?? '')].filter((c) => 'KQkq'.includes(c)))
const orientation = ref<Color>('white')
const tool = ref<string>('move')
const lifted = ref('')
const RIGHTS = [['K', 'edit.whiteShort'], ['Q', 'edit.whiteLong'], ['k', 'edit.blackShort'], ['q', 'edit.blackLong']] as const

const placement = computed(() => boardOf(board.value))
const fen = computed(() => {
  try {
    return info(sanitizeFen(placement.value, turn.value[0]!, rights.value.join('') || '-')).fen
  } catch {
    return null
  }
})
const text = computed(() => fen.value ?? `${placement.value} ${turn.value[0]} - - 0 1`)

function tap(square: string) {
  const next = new Map(board.value)
  if (tool.value === 'move') {
    if (lifted.value && lifted.value !== square) {
      next.set(square, next.get(lifted.value)!)
      next.delete(lifted.value)
      lifted.value = ''
      sound('move')
    } else lifted.value = lifted.value ? '' : next.has(square) ? square : ''
  } else if (tool.value === 'erase' || next.get(square) === tool.value) next.delete(square)
  else {
    // A side never has two kings, so the old one moves.
    if (tool.value.toLowerCase() === 'k') for (const [s, p] of next) if (p === tool.value) next.delete(s)
    next.set(square, tool.value)
    sound('move')
  }
  board.value = next
}
function choose(x: string) {
  tool.value = x
  lifted.value = ''
}
function setTo(value: string) {
  const [place, side, castling] = value.trim().split(/\s+/)
  board.value = pieces(place ?? '')
  turn.value = side === 'b' ? 'black' : 'white'
  rights.value = [...(castling ?? '')].filter((c) => 'KQkq'.includes(c))
  lifted.value = ''
}
function typed(event: Event) {
  const value = (event.target as HTMLInputElement).value
  if (/^([1-8KQRBNPkqrbnp]+\/){7}[1-8KQRBNPkqrbnp]+(\s|$)/.test(value.trim())) setTo(value)
  else toast(t('edit.bad'), true)
}
async function copy() {
  await navigator.clipboard.writeText(text.value)
  toast(t('edit.copied'))
}
const marks = computed(() => (lifted.value ? { [lifted.value]: 'hl-focus' } : {}))
const image = (p: string) => pieceUrl((p === p.toUpperCase() ? 'w' : 'b') + p.toUpperCase(), settings.pieces)
</script>

<template>
  <div class="boardroom">
    <div class="work">
      <div class="tray" role="group"><button v-for="p in orientation === 'white' ? 'kqrbnp' : 'KQRBNP'" :key="p" :aria-pressed="tool === p" :aria-label="p" @click="choose(p)"><img :src="image(p)" alt="" /></button></div>
      <ChessBoard :fen="`${placement} w - - 0 1`" :orientation="orientation" :marks="marks" pick-squares @square="tap" />
      <div class="tray" role="group"><button v-for="p in orientation === 'white' ? 'KQRBNP' : 'kqrbnp'" :key="p" :aria-pressed="tool === p" :aria-label="p" @click="choose(p)"><img :src="image(p)" alt="" /></button></div>
    </div>
    <aside>
      <h1>{{ t('tools.editor') }}</h1>
      <p class="muted">{{ t('edit.lead') }}</p>
      <div class="segmented" role="group">
        <button :aria-pressed="tool === 'move'" @click="choose('move')"><Hand :size="18" />{{ t('edit.move') }}</button>
        <button :aria-pressed="tool === 'erase'" @click="choose('erase')"><Eraser :size="18" />{{ t('edit.erase') }}</button>
      </div>
      <div class="row wrap">
        <button class="btn small" @click="setTo(START_FEN)"><RotateCcw :size="17" />{{ t('edit.start') }}</button>
        <button class="btn small" @click="setTo('8/8/8/8/8/8/8/8 w')"><Trash2 :size="17" />{{ t('edit.clear') }}</button>
        <button class="btn small" @click="orientation = orientation === 'white' ? 'black' : 'white'"><FlipVertical2 :size="17" />{{ t('about.key.flip') }}</button>
      </div>
      <div class="field"><span id="turn">{{ t('edit.turn') }}</span>
        <div class="segmented" role="group" aria-labelledby="turn"><button v-for="c in (['white', 'black'] as const)" :key="c" :aria-pressed="turn === c" @click="turn = c">{{ t(c) }}</button></div>
      </div>
      <fieldset><legend>{{ t('edit.castling') }}</legend>
        <label v-for="[k, key] in RIGHTS" :key="k"><input v-model="rights" type="checkbox" :value="k" />{{ t(key) }}</label>
      </fieldset>
      <label class="field"><span>{{ t('edit.fen') }}</span><span class="row"><input class="input" dir="ltr" spellcheck="false" :value="text" @change="typed" /><button class="icon-btn" :aria-label="t('edit.copy')" :title="t('edit.copy')" @click="copy"><Copy :size="20" /></button></span></label>
      <div v-if="fen" class="row wrap">
        <RouterLink class="btn primary grow" :to="{ path: '/analysis', query: { fen } }"><ScanSearch :size="19" />{{ t('edit.analyse') }}</RouterLink>
        <RouterLink class="btn grow" :to="{ path: '/play', query: { fen } }"><Swords :size="19" />{{ t('edit.play') }}</RouterLink>
      </div>
      <p v-else class="card tight muted" role="status">{{ t('edit.bad') }}</p>
    </aside>
  </div>
</template>

<style scoped>
.work { display: grid; gap: 8px; }
.tray { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 6px; direction: ltr; }
.tray button { height: clamp(48px, 8vh, 66px); border-radius: 12px; background: color-mix(in oklab, var(--light), var(--dark) 45%); display: grid; place-items: center; }
.tray button:hover { background: var(--light); }
.tray [aria-pressed='true'] { background: var(--light); box-shadow: 0 0 0 3px var(--bg), 0 0 0 6px var(--clay); }
.tray img { height: 84%; transition: scale 0.25s cubic-bezier(0.3, 1.8, 0.5, 1); }
.tray [aria-pressed='true'] img { scale: 1.12; }
.segmented button { display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
fieldset { border: 0; padding: 0; margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 2px 12px; }
legend { font-size: 14.5px; color: var(--ink-2); padding: 0; margin-bottom: 4px; }
fieldset label { display: flex; align-items: center; gap: 10px; min-height: 44px; cursor: pointer; }
input[type='checkbox'] { width: 22px; height: 22px; accent-color: var(--glaze); }
</style>
