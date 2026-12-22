<script setup lang="ts">
import { animate } from 'animejs'
import { onBeforeUnmount, onMounted, ref, useTemplateRef } from 'vue'
import type { Color } from '@/core/types'
import { moving } from '@/lib/motion'
import { pieceUrl, useSettings } from '@/stores/settings'

/** A small board that plays its moves in a loop while it can be seen. */
const props = withDefaults(defineProps<{ fen: string; moves: string[]; orientation?: Color; pace?: number }>(), { orientation: 'white', pace: 1100 })
const settings = useSettings()
interface Man { id: number; code: string; square: string; home: string; gone: boolean }
const men = ref<Man[]>([])
const last = ref<string[]>([])
const el = useTemplateRef<SVGSVGElement>('el')

const place = (square: string) => {
  const x = square.charCodeAt(0) - 97
  const y = 8 - Number(square[1])
  return props.orientation === 'black' ? [7 - x, 7 - y] : [x, y]
}
function setUp() {
  // New ids give new elements, which forget the tweens of the last round.
  let id = (men.value.at(-1)?.id ?? -1) + 1
  men.value = props.fen.split(' ')[0]!.split('/').flatMap((row, y) => {
    let x = 0
    return [...row].flatMap((c) => {
      if (/\d/.test(c)) return ((x += Number(c)), [])
      const square = 'abcdefgh'[x++]! + (8 - y)
      return [{ id: id++, code: (c === c.toUpperCase() ? 'w' : 'b') + c.toUpperCase(), square, home: square, gone: false }]
    })
  })
  last.value = []
}
setUp()

let timer: ReturnType<typeof setTimeout> | undefined
let at = 0
function slide(from: string, to: string) {
  const man = men.value.find((m) => m.square === from && !m.gone)
  if (!man) return
  const node = el.value?.querySelector(`[data-id="${man.id}"]`)
  const target = men.value.find((m) => m.square === to && !m.gone)
  const [x, y] = place(to)
  man.square = to
  if (node) animate(node, { x, y, duration: 420, ease: 'inOutCubic', onComplete: () => target && (target.gone = true) })
}
function step() {
  if (at === props.moves.length) {
    at = 0
    el.value?.classList.add('fade')
    timer = setTimeout(() => {
      setUp()
      el.value?.classList.remove('fade')
      timer = setTimeout(step, props.pace)
    }, 320)
    return
  }
  const uci = props.moves[at++]!
  const [from, to] = [uci.slice(0, 2), uci.slice(2, 4)]
  const king = men.value.find((m) => m.square === from)?.code[1] === 'K'
  if (king && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) === 2) slide((to[0] === 'g' ? 'h' : 'a') + to[1], (to[0] === 'g' ? 'f' : 'd') + to[1])
  slide(from, to)
  last.value = [from, to]
  timer = setTimeout(step, at === props.moves.length ? props.pace * 2.6 : props.pace)
}
let observer: IntersectionObserver | undefined
onMounted(() => {
  if (!moving()) return
  observer = new IntersectionObserver(([entry]) => {
    clearTimeout(timer)
    if (entry!.isIntersecting) timer = setTimeout(step, 900)
  }, { threshold: 0.5 })
  observer.observe(el.value!)
})
onBeforeUnmount(() => {
  clearTimeout(timer)
  observer?.disconnect()
})
</script>

<template>
  <svg ref="el" class="mini" viewBox="0 0 8 8" aria-hidden="true">
    <rect v-for="sq in last" :key="sq" :x="place(sq)[0]" :y="place(sq)[1]" width="1" height="1" fill="var(--mark)" opacity=".5" />
    <template v-for="m in men" :key="m.id"><image v-show="!m.gone" :data-id="m.id" :x="place(m.home)[0]" :y="place(m.home)[1]" width="1" height="1" :href="pieceUrl(m.code, settings.pieces)" /></template>
  </svg>
</template>

<style scoped>
.mini { width: 100%; aspect-ratio: 1; border-radius: 6px; direction: ltr; transition: opacity 0.3s; background: conic-gradient(var(--dark) 25%, var(--light) 0 50%, var(--dark) 0 75%, var(--light) 0) 0 0 / 25% 25%; }
.fade { opacity: 0.25; }
</style>
