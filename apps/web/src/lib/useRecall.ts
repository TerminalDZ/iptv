import { onScopeDispose, reactive } from 'vue'
import { line, play } from '@/core/chess'
import { mastersPlay } from './repertoire'
import { moveSound, sound } from './sound'

/** Asks for one known move in a position and explains a wrong answer. */
export function useRecall(onAnswer: (firstTry: boolean) => void) {
  const s = reactive({
    phase: 'idle' as 'idle' | 'yours' | 'wrong' | 'told' | 'right',
    fen: '',
    last: null as string | null,
    /** SAN of the expected move, and of another good one that was tried. */
    expected: '',
    other: '',
    uci: '',
    bad: '',
  })
  let accepted: string[] = []
  let missed = false
  let timer: ReturnType<typeof setTimeout> | undefined
  onScopeDispose(() => clearTimeout(timer))

  function ask(fen: string, answers: string[], last: string | null) {
    clearTimeout(timer)
    accepted = answers
    missed = false
    Object.assign(s, { phase: 'yours', fen, last, uci: answers[0], expected: line(fen, answers[0]!)[0]!.san, other: '', bad: '' })
  }

  async function answer(uci: string) {
    if (s.phase !== 'yours' && s.phase !== 'told') return
    const { ply } = play(s.fen, uci)
    if (accepted.includes(uci)) {
      moveSound(ply)
      Object.assign(s, { phase: 'right', fen: ply.fen, last: uci, bad: '' })
      onAnswer(!missed)
      return
    }
    const [fen, last] = [s.fen, s.last]
    // The wrong move is shown for a moment, then the position comes back.
    Object.assign(s, { phase: 'wrong', fen: ply.fen, last: uci, bad: uci.slice(2, 4), other: '' })
    const known = await mastersPlay(fen, uci).catch(() => false)
    if ((s.phase as string) !== 'wrong') return
    if (known) s.other = ply.san
    else {
      missed = true
      sound('fail')
    }
    timer = setTimeout(() => Object.assign(s, { phase: 'told', fen, last, bad: '' }), 650)
  }
  /** Gives up: shows the move. */
  function tell() {
    if (s.phase !== 'yours') return
    missed = true
    s.phase = 'told'
  }
  return { state: s, ask, answer, tell }
}
export type Recall = ReturnType<typeof useRecall>
