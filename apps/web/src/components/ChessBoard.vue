<script setup lang="ts">
import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, useTemplateRef, watch } from 'vue'
import { info } from '@/core/chess'
import type { Color, PositionInfo } from '@/core/types'
import { t } from '@/i18n'
import { burst, moving, shake } from '@/lib/motion'
import { pieceUrl, useSettings } from '@/stores/settings'
import MoveInput from './MoveInput.vue'

export interface Arrow {
  from: string
  to?: string
  brush?: 'green' | 'red' | 'blue' | 'yellow' | 'pale'
}

const props = withDefaults(
  defineProps<{
    fen: string
    orientation?: Color
    /** Who may move: a colour, both, or nobody. */
    movable?: Color | 'both' | null
    lastMove?: string | null
    arrows?: Arrow[]
    /** Square → highlight class, see board.css. */
    marks?: Record<string, string>
    /** Badge drawn on the corner of a square, as in game review. */
    badge?: { square: string; svg: string } | null
    /** Emits every clicked square instead of moving pieces. */
    pickSquares?: boolean
    /** Moves by square for boards without kings, instead of the legal ones. */
    free?: Record<string, string[]>
    premoves?: boolean
    coordinates?: boolean
    /** Position text for screen readers; defaults to a generic label. */
    label?: string
  }>(),
  { orientation: 'white', movable: null, coordinates: undefined },
)
const emit = defineEmits<{ move: [uci: string]; square: [square: string] }>()

const settings = useSettings()
const el = useTemplateRef<HTMLElement>('el')
const api = shallowRef<Api>()
const promoting = ref<{ from: string; to: string } | null>(null)

const position = computed<PositionInfo | null>(() => {
  try {
    return info(props.fen)
  } catch {
    return null // free setups without kings have no legal moves to offer
  }
})

const brushes = {
  green: { key: 'g', color: '#2fa36b', opacity: 0.9, lineWidth: 11 },
  red: { key: 'r', color: '#e2513f', opacity: 0.9, lineWidth: 11 },
  blue: { key: 'b', color: '#2f7fd6', opacity: 0.9, lineWidth: 11 },
  yellow: { key: 'y', color: '#e8a020', opacity: 0.9, lineWidth: 11 },
  pale: { key: 'p', color: '#2f7fd6', opacity: 0.45, lineWidth: 11 },
}

const shapes = computed<DrawShape[]>(() => {
  const list: DrawShape[] = (props.arrows ?? []).map((a) => ({
    orig: a.from as Key,
    dest: a.to as Key | undefined,
    brush: a.brush ?? 'green',
  }))
  if (props.badge) list.push({ orig: props.badge.square as Key, customSvg: { html: props.badge.svg } })
  return list
})

function sync() {
  const p = position.value
  const mine = p && props.movable && !props.pickSquares && (props.movable === 'both' || props.movable === p.turn)
  const last = props.lastMove
  api.value?.set({
    fen: props.fen,
    orientation: props.orientation,
    turnColor: p?.turn ?? 'white',
    check: p?.check ?? false,
    lastMove: last ? [last.slice(0, 2) as Key, last.slice(2, 4) as Key] : [],
    coordinates: props.coordinates ?? settings.coordinates,
    animation: { enabled: settings.animation, duration: 180 },
    highlight: { custom: new Map(Object.entries(props.marks ?? {})) as Map<Key, string> },
    movable: {
      free: false,
      color: props.pickSquares ? undefined : (props.movable ?? undefined),
      dests: new Map(Object.entries(props.free ?? (mine ? p.dests : {})) as [Key, Key[]][]),
      showDests: settings.destinations,
    },
    premovable: { enabled: !!props.premoves },
    drawable: { autoShapes: shapes.value },
  })
}

// --- effects: they decorate what has just happened and never block a move ----
const box = useTemplateRef<HTMLElement>('box')
function centre(square: string): [number, number] {
  const size = box.value!.clientWidth / 8
  const [x, y] = [square.charCodeAt(0) - 97, Number(square[1]) - 1]
  return props.orientation === 'white' ? [(x + 0.5) * size, (7.5 - y) * size] : [(7.5 - x) * size, (y + 0.5) * size]
}
const men = (fen: string) => fen.split(' ')[0]!.replace(/[\d/]/g, '').length

/** The pieces of a new board spring up, from the middle outwards. */
function assemble() {
  if (!moving() || !el.value) return
  const middle = box.value!.clientWidth / 2
  for (const piece of el.value.querySelectorAll<HTMLElement & { cgKey?: string }>('piece')) {
    if (!piece.cgKey) continue
    const [x, y] = centre(piece.cgKey)
    const delay = (Math.hypot(x - middle, y - middle) / middle) * 170
    piece.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, delay, fill: 'backwards' })
    // Added to the transform with which chessground places the piece.
    piece.animate([{ transform: 'scale(0.2)' }, { transform: 'scale(1.12)', offset: 0.65 }, { transform: 'scale(1)' }], { duration: 360, delay, composite: 'add', easing: 'ease-out', fill: 'backwards' })
  }
}

/** A mated king topples. */
let fallen: Animation | undefined
function topple() {
  fallen?.cancel()
  fallen = undefined
  const p = position.value
  if (p?.status !== 'checkmate' || !moving()) return
  fallen = el.value!.querySelector(`piece.king.${p.turn}`)?.animate(
    [{ transform: 'rotate(0)' }, { transform: 'rotate(-9deg)', offset: 0.2 }, { transform: 'rotate(98deg)', offset: 0.7 }, { transform: 'rotate(86deg)', offset: 0.85 }, { transform: 'rotate(90deg)' }],
    { duration: 720, delay: 260, composite: 'add', easing: 'ease-in', fill: 'forwards' },
  )
}
watch(() => props.fen, (fen, before) => {
  const last = props.lastMove
  if (last && men(before) - men(fen) === 1) burst(box.value!, ...centre(last.slice(2, 4)), 7, box.value!.clientWidth / 11)
  if (!men(before)) requestAnimationFrame(assemble)
  requestAnimationFrame(topple)
}, { flush: 'post' })
watch(() => Object.entries(props.marks ?? {}).filter(([, c]) => /hl-(good|bad|star)/.test(c)).map((x) => x.join()), (now, before) => {
  const fresh = now.filter((m) => !before.includes(m))
  if (fresh.some((m) => m.includes('hl-bad'))) shake(box.value)
  const good = [...fresh.filter((m) => m.includes('hl-good')), ...before.filter((m) => m.includes('hl-star') && !now.includes(m))]
  if (good.length < 3) for (const m of good) burst(box.value!, ...centre(m.slice(0, 2)), 10, box.value!.clientWidth / 9)
})

function moved(from: string, to: string) {
  if (position.value?.promotions.includes(from + to)) {
    if (!settings.autoQueen) {
      promoting.value = { from, to }
      return
    }
    done(from + to + 'q')
  } else done(from + to)
}

/** The parent answers by changing `fen`; if it does not, the piece goes back. */
function done(uci: string) {
  promoting.value = null
  emit('move', uci)
  void nextTick(sync)
}

function cancelPromotion() {
  promoting.value = null
  sync()
}

const choices = computed(() => {
  const p = promoting.value
  if (!p) return []
  const color = p.to[1] === '8' ? 'white' : 'black'
  const file = p.to.charCodeAt(0) - 97
  const column = props.orientation === 'white' ? file : 7 - file
  const top = props.orientation === color
  return ['q', 'n', 'r', 'b'].map((role, i) => ({
    role,
    image: pieceUrl(color[0] + role.toUpperCase(), settings.pieces),
    style: { left: `${column * 12.5}%`, top: `${(top ? i : 7 - i) * 12.5}%` },
  }))
})

onMounted(() => {
  api.value = Chessground(el.value!, {
    fen: props.fen,
    orientation: props.orientation,
    disableContextMenu: true,
    movable: { events: { after: moved } },
    draggable: { showGhost: true },
    drawable: { brushes },
    events: { select: (key) => props.pickSquares && emit('square', key) },
  })
  sync()
  // The library draws in the next frame; run right after it.
  requestAnimationFrame(assemble)
  requestAnimationFrame(topple)
})
onBeforeUnmount(() => api.value?.destroy())

watch(
  () => [props.fen, props.orientation, props.movable, props.lastMove, props.marks, props.pickSquares, props.coordinates, props.free,
    settings.coordinates, settings.animation, settings.destinations],
  () => {
    promoting.value = null
    sync()
    if (props.movable && !props.pickSquares) api.value?.playPremove()
  },
  { deep: true },
)
watch(shapes, (s) => api.value?.setAutoShapes(s))
</script>

<!-- The library remembers where the board is. When text above it grows, the board
     moves without a scroll or a resize, and a tap would count for another square. -->
<template>
  <div ref="box" class="board-box" :class="{ still: !movable && !pickSquares }" @pointerdown.capture="api?.state.dom.bounds.clear()">
    <div ref="el" class="cg-wrap" role="img" :aria-label="label ?? t('board.label', { fen })" />
    <div v-if="promoting" class="promo" role="dialog" :aria-label="t('board.promotion')" @click.self="cancelPromotion" @keydown.esc="cancelPromotion">
      <button v-for="(c, i) in choices" :key="c.role" :style="c.style" :autofocus="i === 0" :aria-label="t(`piece.${c.role}` as 'piece.q')" @click="done(promoting.from + promoting.to + c.role)">
        <img :src="c.image" alt="" />
      </button>
    </div>
  </div>
  <MoveInput v-if="settings.typedMoves && movable && !pickSquares" :fen="fen" @move="done" />
</template>

<style scoped>
.board-box { position: relative; width: 100%; aspect-ratio: 1; container-type: inline-size; touch-action: none; }
/* A board nobody may move on lets a finger scroll the page. The library's own
   view-only mode cannot be switched off once its events are bound. */
.still { touch-action: auto; pointer-events: none; }
.promo { position: absolute; inset: 0; z-index: 20; background: rgb(7 18 20 / 0.6); direction: ltr; border-radius: 6px; }
.promo button { position: absolute; width: 12.5%; height: 12.5%; background: var(--ink); border-radius: 50%; padding: 1%; box-shadow: 0 2px 8px rgb(0 0 0 / 0.5); }
[data-theme='light'] .promo button { background: #fff; }
.promo button:is(:hover, :focus-visible) { background: var(--clay); border-radius: 20%; }
</style>
