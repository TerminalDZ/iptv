import { computed, onScopeDispose, reactive, shallowRef } from 'vue'
import type { Bot } from '@/content/bots'
import { info, isThreefold, line, play, START_FEN, winPercent } from '@/core/chess'
import { Aborted, engine } from '@/core/engine'
import type { Color, Ply } from '@/core/types'
import { botMove } from './bots'
import { pieces } from './board'
import { moveSound, sound } from './sound'

export type Reason = 'checkmate' | 'stalemate' | 'insufficient_material' | 'threefold' | 'fifty' | 'resign' | 'time' | 'agreed'
export interface Setup {
  bot: Bot
  side: Color
  /** Base seconds and increment, or null for no clock. */
  time: [number, number] | null
  fen: string
}
const other = (c: Color): Color => (c === 'white' ? 'black' : 'white')

/** A game against a bot: moves, clocks, results. */
export function useGame(onOver: () => void) {
  const setup = shallowRef<Setup>()
  const s = reactive({
    phase: 'setup' as 'setup' | 'playing' | 'over',
    start: START_FEN,
    plies: [] as Ply[],
    clocks: [] as (number | null)[],
    left: { white: 0, black: 0 },
    winner: null as Color | null,
    reason: null as Reason | null,
    error: '',
    /** The player used a hint or took a move back: the game is not rated. */
    helped: false,
  })
  let abort = new AbortController()
  let ticking: ReturnType<typeof setInterval> | undefined
  let since = 0

  const fens = computed(() => [s.start, ...s.plies.map((p) => p.fen)])
  const fen = computed(() => fens.value.at(-1)!)
  const turn = computed<Color>(() => info(fen.value).turn)
  const mine = computed(() => s.phase === 'playing' && turn.value === setup.value?.side)

  function begin(next: Setup) {
    stop()
    abort = new AbortController()
    setup.value = next
    const base = next.time?.[0] ?? 0
    Object.assign(s, {
      phase: 'playing', start: info(next.fen).fen, plies: [], clocks: [], left: { white: base, black: base }, winner: null, reason: null, error: '', helped: false,
    })
    engine().newGame()
    since = performance.now()
    if (next.time) ticking = setInterval(tick, 100)
    if (turn.value !== next.side) void reply()
  }

  function stop() {
    abort.abort()
    clearInterval(ticking)
  }
  onScopeDispose(stop)

  function tick() {
    const now = performance.now()
    // The first move of each side is free, as on the well-known sites.
    if (s.plies.length >= 2) s.left[turn.value] = Math.max(0, s.left[turn.value] - (now - since) / 1000)
    since = now
    if (s.left[turn.value] <= 0) {
      const loser = turn.value
      const army = [...pieces(fen.value).values()].filter((p) => (loser === 'white' ? p === p.toLowerCase() : p === p.toUpperCase()))
      finish('time', army.length > 1 ? other(loser) : null)
    }
  }

  function finish(reason: Reason, winner: Color | null) {
    if (s.phase !== 'playing') return
    stop()
    s.phase = 'over'
    s.reason = reason
    s.winner = winner
    sound(winner === setup.value!.side ? 'fanfare' : winner ? 'fail' : 'success')
    onOver()
  }

  function apply(uci: string) {
    const mover = turn.value
    const { ply } = play(fen.value, uci)
    if (setup.value!.time) {
      tick()
      if (s.phase !== 'playing') return
      if (s.plies.length >= 2) s.left[mover] += setup.value!.time[1]
      s.clocks.push(Math.round(s.left[mover] * 10) / 10)
    }
    s.plies.push(ply)
    moveSound(ply)
    if (ply.status === 'checkmate') finish('checkmate', mover)
    else if (ply.status) finish(ply.status, null)
    else if (isThreefold(fens.value)) finish('threefold', null)
    else if (info(ply.fen).halfmoves >= 100) finish('fifty', null)
  }

  async function reply() {
    const { signal } = abort
    const begun = performance.now()
    try {
      const uci = await botMove(setup.value!.bot, fens.value, signal)
      // An instant answer feels like a machine; a hurried bot moves faster.
      const pace = setup.value!.time && s.left[turn.value] < 30 ? 150 : 450 + Math.random() * 700
      await new Promise((r) => setTimeout(r, Math.max(0, pace - (performance.now() - begun))))
      if (!signal.aborted && s.phase === 'playing') apply(uci)
    } catch (error) {
      if (!(error instanceof Aborted) && !signal.aborted) s.error = String(error)
    }
  }

  function move(uci: string) {
    if (!mine.value) return
    apply(uci)
    if (s.phase === 'playing') void reply()
  }

  /** Back to before the player's last move. */
  function takeBack() {
    if (s.phase !== 'playing') return
    abort.abort()
    abort = new AbortController()
    let n = s.plies.length
    do n--
    while (n > 0 && info(fens.value[n]!).turn !== setup.value!.side)
    if (n < 0 || info(fens.value[n]!).turn !== setup.value!.side) return void reply()
    s.plies.splice(n)
    s.clocks.splice(n)
    s.helped = true
  }

  const resign = () => finish('resign', other(setup.value!.side))

  /** The bot agrees when it has nothing better, not out of kindness. */
  async function offerDraw(): Promise<boolean> {
    const { lines } = await engine().search({ fen: fen.value, movetime: 300 })
    const l = lines[0]
    if (!l || s.phase !== 'playing') return false
    const white = l.mate != null ? (l.mate > 0 ? 100 : 0) : winPercent(l.cp ?? 0)
    const bot = setup.value!.side === 'white' ? 100 - white : white
    if (bot > 53 || info(fen.value).fullmoves < 15) return false
    finish('agreed', null)
    return true
  }

  async function hint(): Promise<string | null> {
    s.helped = true
    const { best } = await engine().search({ fen: fen.value, movetime: 500 })
    return best
  }

  const san = (uci: string) => line(fen.value, uci)[0]!.san
  return { setup, state: s, fens, fen, turn, mine, begin, move, takeBack, resign, offerDraw, hint, san, stop }
}
