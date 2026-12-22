import { computed, onScopeDispose, reactive } from 'vue'
import { info, line, play } from '@/core/chess'
import type { Color, Ply, Puzzle } from '@/core/types'
import type { Arrow } from '@/components/ChessBoard.vue'
import { moveSound, sound } from './sound'

export type PuzzlePhase = 'idle' | 'intro' | 'solve' | 'wrong' | 'solved' | 'shown'

/**
 * Runs one puzzle: plays the opponent's introductory move, checks each answer
 * and plays the replies. Any checkmate is accepted, as several may exist.
 */
export function usePuzzle(options: {
  /** Called once, at the first mistake or at the end of a clean solution. */
  onResult?: (solved: boolean, puzzle: Puzzle) => void
  onFinish?: (puzzle: Puzzle) => void
  /** Quiet and quick, for timed modes. */
  fast?: boolean
} = {}) {
  const s = reactive({
    puzzle: null as Puzzle | null,
    phase: 'idle' as PuzzlePhase,
    /** Index of the next expected move of the solution. */
    at: 0,
    fen: '',
    last: null as string | null,
    orientation: 'white' as Color,
    failed: false,
    hint: 0,
    wrongMove: null as string | null,
  })
  let solution: Ply[] = []
  let timer: ReturnType<typeof setTimeout> | undefined
  const later = (ms: number, fn: () => void) => {
    clearTimeout(timer)
    timer = setTimeout(fn, options.fast ? ms / 2 : ms)
  }
  onScopeDispose(() => clearTimeout(timer))

  function load(puzzle: Puzzle) {
    clearTimeout(timer)
    solution = line(puzzle.fen, puzzle.moves.join(' '))
    const turn = info(puzzle.fen).turn
    Object.assign(s, {
      puzzle, phase: 'intro', at: 0, fen: puzzle.fen, last: null, failed: false, hint: 0, wrongMove: null,
      orientation: turn === 'white' ? 'black' : 'white',
    })
    later(650, () => {
      advance()
      s.phase = 'solve'
    })
  }

  function advance() {
    const ply = solution[s.at]!
    s.fen = ply.fen
    s.last = ply.uci
    s.at++
    moveSound(ply)
  }

  function result(solved: boolean) {
    if (s.failed || !s.puzzle) return
    if (!solved) s.failed = true
    options.onResult?.(solved, s.puzzle)
  }

  function finish() {
    s.phase = 'solved'
    if (!options.fast) sound('success')
    if (!s.failed) result(true)
    options.onFinish?.(s.puzzle!)
  }

  function move(uci: string) {
    if (s.phase !== 'solve') return
    const expected = solution[s.at]!
    const played = play(s.fen, uci).ply
    if (uci !== expected.uci && played.status !== 'checkmate') {
      moveSound(played)
      sound('fail')
      s.wrongMove = uci
      s.phase = 'wrong'
      const before = { fen: s.fen, last: s.last }
      s.fen = played.fen
      s.last = uci
      result(false)
      if (options.fast) return
      later(900, () => Object.assign(s, before, { phase: 'solve', wrongMove: null }))
      return
    }
    s.hint = 0
    s.fen = played.fen
    s.last = uci
    s.at++
    moveSound(played)
    if (played.status === 'checkmate' || s.at >= solution.length) finish()
    else {
      s.phase = 'intro'
      later(420, () => {
        advance()
        s.phase = s.at >= solution.length ? 'solved' : 'solve'
        if (s.phase === 'solved') finish()
      })
    }
  }

  /** First hint: the piece. Second hint: the move. */
  function hint() {
    if (s.phase !== 'solve') return
    s.hint = Math.min(2, s.hint + 1)
    result(false)
  }

  function reveal() {
    if (!s.puzzle || s.phase === 'solved') return
    result(false)
    s.phase = 'shown'
    const step = () => {
      if (s.at >= solution.length) {
        options.onFinish?.(s.puzzle!)
        return
      }
      advance()
      later(800, step)
    }
    if (s.wrongMove) {
      s.fen = solution[s.at - 1]!.fen
      s.wrongMove = null
    }
    later(200, step)
  }

  const solver = computed<Color>(() => s.orientation)
  const expected = computed(() => (s.phase === 'solve' ? solution[s.at] : undefined))
  const arrows = computed<Arrow[]>(() =>
    s.hint === 2 && expected.value ? [{ from: expected.value.from, to: expected.value.to, brush: 'yellow' }] : [],
  )
  const marks = computed<Record<string, string>>(() => {
    if (s.wrongMove) return { [s.wrongMove.slice(2, 4)]: 'hl-bad' }
    if (s.phase === 'solved' && s.last) return { [s.last.slice(2, 4)]: 'hl-good' }
    return s.hint && expected.value ? { [expected.value.from]: 'hl-focus' } : {}
  })
  /** Moves of the solution played so far, for the move list. */
  const shown = computed(() => solution.slice(0, s.at))

  return { state: s, load, move, hint, reveal, solver, arrows, marks, shown, solution: () => solution }
}
export type PuzzleRun = ReturnType<typeof usePuzzle>
