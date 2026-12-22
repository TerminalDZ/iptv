import { animate, createTimeline, spring, stagger } from 'animejs'
import type { Directive } from 'vue'
import { useSettings } from '@/stores/settings'

// Every movement in the app goes through this file. The rules: it never delays
// what the learner wants to do next, it lasts under half a second unless it
// celebrates something, and it stays off for people who asked for less motion.

const calm = matchMedia('(prefers-reduced-motion: reduce)')
export const moving = () => !calm.matches && useSettings().animation

export const springy = (bounce = 0.35, duration = 420) => spring({ bounce, duration })

const onScreen = (el: Element) => {
  const r = el.getBoundingClientRect()
  return r.top < innerHeight && r.bottom > 0 && r.width > 0
}
/** Leaves no inline styles behind, so that hover effects and layout keep working. */
const clean = (list: Element[]) => () => {
  for (const el of list as HTMLElement[]) {
    el.style.removeProperty('opacity')
    el.style.removeProperty('transform')
    el.style.removeProperty('translate')
    el.style.removeProperty('scale')
  }
}

/** Lets elements rise into place one after the other. */
export function rise(targets: Iterable<Element>, { step = 38, distance = 16, delay = 0 } = {}) {
  const list = [...targets].slice(0, 24)
  if (!list.length || !moving()) return
  animate(list, {
    opacity: [0, 1], translateY: [distance, 0], duration: 460, delay: stagger(step, { start: delay }), ease: 'outExpo', onComplete: clean(list),
  })
}

let watcher: IntersectionObserver | undefined
const waiting = new WeakSet<Element>()
/** Hidden below the fold now, rises when it is scrolled into view. */
function later(el: HTMLElement) {
  watcher ??= new IntersectionObserver(
    (entries) => {
      const seen = entries.filter((e) => e.isIntersecting && waiting.has(e.target)).map((e) => e.target)
      seen.forEach((el) => {
        waiting.delete(el)
        watcher!.unobserve(el)
      })
      rise(seen, { step: 55, distance: 26 })
    },
    { rootMargin: '0px 0px -6% 0px' },
  )
  el.style.opacity = '0'
  waiting.add(el)
  watcher.observe(el)
}

const BLOCKS = '.page-head > *, .page > :not(.page-head, .bento, .faq, .stages, .setup, .grid), .bento > *, .faq > *, .stages > li, .grid > *, .setup > *, .setup .bots > button, .boardroom > aside > *, .hero .intro > *, .end > *'
/** The entrance of a page. */
export function enterPage(root: ParentNode) {
  if (!moving()) return
  const blocks = [...root.querySelectorAll<HTMLElement>(BLOCKS)]
  rise(blocks.filter(onScreen))
  blocks.filter((b) => b.getBoundingClientRect().top >= innerHeight).forEach(later)
}

/** `v-rise`: the children rise when the element appears or its key changes. */
export const vRise: Directive<HTMLElement, unknown> = {
  mounted: (el) => rise(el.children, { step: 45, distance: 12 }),
  updated: (el, { value, oldValue }) => void (value !== oldValue && rise(el.children, { step: 45, distance: 12 })),
}

/** `v-pop`: springs in, for things the learner has just earned. */
export const vPop: Directive<HTMLElement, unknown> = {
  mounted: (el) => pop(el),
  updated: (el, { value, oldValue }) => void (value !== oldValue && pop(el)),
}
export function pop(el: Element, from = 0.4) {
  if (moving()) animate(el, { scale: [from, 1], opacity: [0, 1], ease: springy(0.5, 480), onComplete: clean([el]) })
}

/** A short shake for a wrong answer. */
export function shake(el: Element | null | undefined) {
  if (el && moving()) animate(el, { translateX: [0, -7, 6, -4, 3, 0], duration: 340, ease: 'outQuad', onComplete: clean([el]) })
}

/** Draws a line chart from left to right. */
export function drawPath(path: SVGGeometryElement | null | undefined, duration = 900) {
  if (!path || !moving()) return
  const length = path.getTotalLength()
  path.style.strokeDasharray = String(length)
  animate(path, {
    strokeDashoffset: [length, 0], duration, ease: 'inOutQuart',
    onComplete: () => {
      path.style.removeProperty('stroke-dasharray')
      path.style.removeProperty('stroke-dashoffset')
    },
  })
}

/** Counts a number up (or down); calls back with every value on the way. */
export function count(from: number, to: number, set: (n: number) => void, duration = 800) {
  if (!moving() || from === to) return set(to)
  const state = { n: from }
  animate(state, { n: to, duration, ease: 'outExpo', onUpdate: () => set(state.n), onComplete: () => set(to) })
}

const COLORS = ['var(--clay)', 'var(--glaze)', 'var(--sun)', 'var(--ink)']
// The eight-pointed star of the tiles, and the cross that fills the gaps.
const TILES = [
  'polygon(50% 0, 62% 21%, 85% 15%, 79% 38%, 100% 50%, 79% 62%, 85% 85%, 62% 79%, 50% 100%, 38% 79%, 15% 85%, 21% 62%, 0 50%, 21% 38%, 15% 15%, 38% 21%)',
  'polygon(50% 0, 66% 34%, 100% 50%, 66% 66%, 50% 100%, 34% 66%, 0 50%, 34% 34%)',
  'polygon(50% 0, 100% 50%, 50% 100%, 0 50%)',
]

function tiles(host: HTMLElement, n: number, size: [number, number]): HTMLElement[] {
  return Array.from({ length: n }, (_, i) => {
    const el = document.createElement('i')
    const s = size[0] + Math.random() * (size[1] - size[0])
    Object.assign(el.style, {
      position: 'absolute', left: '0', top: '0', width: `${s}px`, height: `${s}px`, margin: `${-s / 2}px`, pointerEvents: 'none',
      background: COLORS[i % COLORS.length]!, clipPath: TILES[i % TILES.length]!,
    })
    return host.appendChild(el)
  })
}

/** A handful of tile chips fly off a point; `host` must be positioned. */
export function burst(host: HTMLElement, x: number, y: number, n = 9, reach = 46) {
  if (!moving()) return
  const chips = tiles(host, n, [5, 11])
  const turn = Math.random() * 6
  animate(chips, {
    translateX: (_: unknown, i?: number) => [x, x + Math.cos(turn + (i! * 6.283) / n) * reach * (0.7 + Math.random() * 0.6)],
    translateY: (_: unknown, i?: number) => [y, y + Math.sin(turn + (i! * 6.283) / n) * reach * (0.7 + Math.random() * 0.6)],
    rotate: () => Math.random() * 260 - 130,
    scale: [1, 0],
    duration: 560,
    ease: 'outCubic',
    onComplete: () => chips.forEach((c) => c.remove()),
  })
}

/** Tiles rain from the top: a lesson finished, a game won, a record beaten. */
export function celebrate() {
  if (!moving()) return
  const host = document.body.appendChild(document.createElement('div'))
  host.setAttribute('aria-hidden', 'true')
  Object.assign(host.style, { position: 'fixed', inset: '0', overflow: 'hidden', pointerEvents: 'none', zIndex: '190', direction: 'ltr' })
  const chips = tiles(host, innerWidth < 600 ? 44 : 80, [9, 22])
  const from = innerWidth / 2
  createTimeline({ onComplete: () => host.remove() })
    .add(chips, {
      translateX: () => [from, from + (Math.random() - 0.5) * innerWidth * 1.05],
      translateY: () => [innerHeight * 0.46, innerHeight * (0.02 + Math.random() * 0.4)],
      rotate: () => Math.random() * 540 - 270,
      scale: [0, 1],
      duration: 620,
      ease: 'outQuint',
    })
    .add(chips, {
      translateY: () => innerHeight * 1.08,
      rotate: () => Math.random() * 900 - 450,
      opacity: [{ to: 1, duration: 900 }, { to: 0, duration: 500 }],
      duration: () => 1100 + Math.random() * 900,
      ease: 'inQuad',
    }, '-=80')
}

/** The coach greets, nods or droops, depending on the mood. */
export function gesture(el: SVGElement | null | undefined, mood: string) {
  if (!el || !moving()) return
  const body = el.querySelector('.body')
  const finial = el.querySelector('.finial')
  if (!body || !finial) return
  if (mood === 'happy' || mood === 'proud') {
    createTimeline()
      .add(body, { scaleX: [1, 1.09, 0.95, 1.03, 1], scaleY: [1, 0.87, 1.08, 0.97, 1], translateY: [0, 0, -11, 0, 0], duration: 640, ease: 'outQuad' })
      .add(finial, { translateY: [0, -9, 0, -3, 0], duration: 620, ease: 'outQuad' }, 110)
  } else if (mood === 'worried') {
    animate(body, { rotate: [0, -4, 3.5, -2, 0], duration: 520, ease: 'outQuad' })
  } else if (mood === 'think') {
    animate(body, { rotate: [0, 3.5, 3.5, 0], duration: 900, ease: 'inOutQuad' })
  }
}
