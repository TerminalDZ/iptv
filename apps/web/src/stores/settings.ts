import { defineStore } from 'pinia'
import { reactive, toRefs, watch } from 'vue'
import { db } from '@/core/db'
import { LOCALES, setLocale, type Locale } from '@/i18n'
import { setSound } from '@/lib/sound'

export const BOARD_THEMES = {
  glaze: ['#eee4cf', '#4d918c'],
  wood: ['#ecd5ae', '#b27f4f'],
  meadow: ['#ebecd0', '#739552'],
  river: ['#dfe7ee', '#6c90b4'],
  clay: ['#f3ddca', '#c37350'],
  slate: ['#dcdcd6', '#6d767a'],
} as const
export const PIECE_SETS = ['firzan', 'cburnett', 'merida', 'celtic', 'fantasy', 'clay'] as const

const defaults = {
  locale: 'en' as Locale,
  theme: 'dark' as 'dark' | 'light' | 'system',
  board: 'glaze' as keyof typeof BOARD_THEMES,
  pieces: 'firzan' as (typeof PIECE_SETS)[number],
  notation: 'figurine' as 'figurine' | 'letters',
  sound: true,
  animation: true,
  coordinates: true,
  destinations: true,
  autoQueen: false,
  typedMoves: false,
  minutes: 20,
  reviewDepth: 14,
  chesscom: '',
  lichess: '',
}
export type Settings = typeof defaults

function preferredLocale(): Locale {
  const wanted = navigator.languages?.map((l) => l.slice(0, 2)) ?? []
  return (wanted.find((l) => (LOCALES as readonly string[]).includes(l)) as Locale) ?? 'en'
}

export const useSettings = defineStore('settings', () => {
  const state = reactive<Settings>({ ...defaults, locale: preferredLocale() })
  const dark = matchMedia('(prefers-color-scheme: light)')

  function apply() {
    setLocale(state.locale)
    setSound(state.sound)
    const root = document.documentElement
    root.dataset.theme = state.theme === 'system' ? (dark.matches ? 'light' : 'dark') : state.theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', root.dataset.theme === 'light' ? '#f1f5f3' : '#0b1a1c')
    const [light, darkSquare] = BOARD_THEMES[state.board]
    root.style.setProperty('--light', light)
    root.style.setProperty('--dark', darkSquare)
    applyPieces(state.pieces)
    // Read by index.html before the first paint.
    localStorage.setItem('firzan:boot', JSON.stringify({ locale: state.locale, theme: state.theme }))
  }

  async function load() {
    const saved = await db.get<Partial<Settings>>('kv', 'settings').catch(() => undefined)
    if (saved) Object.assign(state, saved)
    if (!(state.board in BOARD_THEMES)) state.board = defaults.board
    if (!PIECE_SETS.includes(state.pieces)) state.pieces = defaults.pieces
    apply()
    dark.addEventListener('change', apply)
    watch(state, () => {
      apply()
      void db.put('kv', { ...state }, 'settings')
    })
  }

  return { ...toRefs(state), load }
})

const ROLES = { k: 'king', q: 'queen', r: 'rook', b: 'bishop', n: 'knight', p: 'pawn' }
// A constructed sheet, since the desktop app's security policy refuses <style>.
let sheet: CSSStyleSheet | undefined
let current = ''

function applyPieces(set: string) {
  if (current === set) return
  current = set
  if (!sheet) document.adoptedStyleSheets.push((sheet = new CSSStyleSheet()))
  const rules = Object.entries(ROLES)
    .flatMap(([letter, role]) =>
      (['white', 'black'] as const).map((color) => {
        const url = pieceUrl(color[0]! + letter.toUpperCase(), set)
        return `.cg-wrap piece.${role}.${color}{background-image:url("${url}")}`
      }),
    )
    .join('\n')
  sheet.replaceSync(rules)
}

export const pieceUrl = (code: string, set: string) =>
  new URL(`${import.meta.env.BASE_URL}pieces/${set}/${code}.svg`, document.baseURI).href
