import { onScopeDispose, reactive } from 'vue'
import { info, isThreefold, line, play, winPercent } from '@/core/chess'
import { Aborted, engine, type EngineLine } from '@/core/engine'
import type { Color, Ply, Status } from '@/core/types'
import { moveSound, sound } from './sound'

export type Goal = 'win' | 'draw' | 'mate'
/** `slipped`: the last move gave the goal away; the learner may take it back. */
export type PlayoutPhase = 'idle' | 'yours' | 'thinking' | 'slipped' | 'won' | 'lost'

/** Moves to survive when the goal is a draw. */
const HOLD = 12

/**
 * Plays a position out against Stockfish at full strength and watches whether
 * the goal is still within reach after every move of the learner.
 */
export function usePlayout(onEnd?: (won: boolean, clean: boolean) => void) {
  const s = reactive({
    phase: 'idle' as PlayoutPhase,
    goal: 'win' as Goal,
    fen: '',
    last: null as string | null,
    side: 'white' as Color,
    moves: 0,
    slips: 0,
    error: '',
    status: null as Status | 'threefold' | null,
    /** What the learner should have played, after a slip. */
    better: null as string | null,
    hint: null as string | null,
  })
  let start = ''
  let fens: string[] = []
  let moves: string[] = []
  let undo: { fen: string; last: string | null }[] = []
  let needMate = false
  let abort = new AbortController()
  let lines: Map<string, EngineLine> = new Map()
  let depth = 0

  const mine = (l: { cp?: number | null; mate?: number | null }) => {
    const white = l.mate != null ? (l.mate > 0 ? 100 : 0) : winPercent(l.cp ?? 0)
    return s.side === 'white' ? white : 100 - white
  }
  const lead = (fen: string) => info(fen).material * (s.side === 'white' ? 1 : -1)

  /**
   * The chance below which a win counts as given away. Against a bare king the
   * engine sees the mate with bishop and knight only late and starts with a
   * modest number, although nothing but losing a piece can spoil the win.
   */
  const enough = (fen: string) => {
    const men = fen.split(' ')[0]!.replace(/[\d/]/g, '')
    const [own, other] = s.side === 'white' ? [/[A-Z]/g, /[a-z]/g] : [/[a-z]/g, /[A-Z]/g]
    return men.match(other)?.length === 1 && !/p/i.test(men.match(own)!.join('')) ? 55 : 72
  }

  function load(fen: string, goal: Goal) {
    abort.abort()
    abort = new AbortController()
    start = fen
    Object.assign(s, {
      phase: 'yours', goal, fen, last: null, side: info(fen).turn, moves: 0, slips: 0, error: '', status: null, better: null, hint: null,
    })
    fens = [fen]
    moves = []
    undo = []
    lines = new Map()
    // With a decisive material lead only mate proves the technique.
    needMate = goal === 'mate' || lead(fen) >= 5
  }

  /**
   * The best move now, or one move earlier. The engine gets the whole way here:
   * it must know which positions have been on the board to avoid repeating them.
   */
  async function best(back = 0): Promise<EngineLine | undefined> {
    const path = back ? moves.slice(0, -back) : [...moves]
    const key = path.join(' ')
    const known = lines.get(key)
    if (known) return known
    const result = await engine().search({ fen: start, moves: path, movetime: 450, depth: 24, signal: abort.signal })
    if (result.lines[0]) lines.set(key, result.lines[0])
    depth = result.depth
    return result.lines[0]
  }

  const holds = (l: EngineLine) => (s.goal === 'draw' ? mine(l) >= 22 : mine(l) >= enough(s.fen))

  /**
   * A short search misses slow wins: a cut-off king, a bad bishop, a waiting
   * game. So nobody hears that a move was wrong before a long second look.
   */
  async function sure(first: EngineLine): Promise<EngineLine> {
    if (holds(first) || (first.mate != null && mine(first) === 0)) return first
    const { lines: found } = await engine().search({
      fen: start, moves: [...moves], movetime: 5000, depth: 40, signal: abort.signal, until: (r) => r.depth > depth && holds(r.lines[0]!),
    })
    if (found[0]) lines.set(moves.join(' '), found[0])
    return found[0] ?? first
  }

  function end(won: boolean) {
    s.phase = won ? 'won' : 'lost'
    sound(won ? 'success' : 'fail')
    onEnd?.(won, won && s.slips === 0)
  }

  /** Ends the exercise if the rules or the goal say so. */
  function over(ply: Ply, byLearner: boolean): boolean {
    s.status = ply.status ?? (isThreefold(fens) ? 'threefold' : null)
    if (!s.status) return false
    if (s.status === 'checkmate') end(byLearner)
    else end(s.goal === 'draw')
    return true
  }

  function apply(ply: Ply) {
    s.fen = ply.fen
    s.last = ply.uci
    fens.push(ply.fen)
    moves.push(ply.uci)
    moveSound(ply)
  }

  async function move(uci: string) {
    if (s.phase !== 'yours') return
    const before = { fen: s.fen, last: s.last }
    s.hint = null
    s.phase = 'thinking'
    s.better = null
    const { ply } = play(s.fen, uci)
    try {
      undo.push(before)
      apply(ply)
      s.moves++
      if (over(ply, true)) return
      const first = await best()
      if (!first) return
      const reply = await sure(first)
      const chance = mine(reply)
      if (!holds(reply)) {
        s.better = (await best(1))?.pv.split(' ')[0] ?? null
        s.slips++
        s.phase = 'slipped'
        sound('fail')
        return
      }
      const answer = line(s.fen, reply.pv.split(' ')[0]!)[0]!
      await new Promise((r) => setTimeout(r, 180))
      if (abort.signal.aborted) return
      apply(answer)
      if (over(answer, false)) return
      if (s.goal === 'draw' && s.moves >= HOLD) return end(true)
      if (s.goal === 'win' && !needMate && lead(s.fen) >= 5 && chance > 96) return end(true)
      s.phase = 'yours'
    } catch (error) {
      if (error instanceof Aborted) return
      s.error = String(error)
      s.phase = 'yours'
    }
  }

  function takeBack() {
    const back = undo.pop()
    if (!back || s.phase === 'thinking') return
    const at = fens.lastIndexOf(back.fen)
    fens = fens.slice(0, at + 1)
    moves = moves.slice(0, at)
    Object.assign(s, back, { phase: 'yours', moves: Math.max(0, s.moves - 1), status: null })
  }

  async function hint() {
    if (s.phase !== 'yours') return
    const fen = s.fen
    const found = await best().catch(() => undefined)
    if (found && s.fen === fen) s.hint = found.pv.split(' ')[0]!
    if (s.slips === 0) s.slips = 1
  }

  const restart = () => load(start, s.goal)
  const beforeSlip = () => undo.at(-1)?.fen
  onScopeDispose(() => abort.abort())
  return { state: s, load, move, takeBack, hint, restart, beforeSlip, hold: HOLD }
}
export type Playout = ReturnType<typeof usePlayout>
