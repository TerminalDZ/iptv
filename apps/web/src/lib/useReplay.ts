import { computed, ref } from 'vue'
import type { LineMove } from '@/content/library'
import { describe, line } from '@/core/chess'
import { pick } from '@/i18n'
import { arrow } from './board'
import { boardBadge, gradeOf } from './grades'
import { notesText } from './notes'
import { moveSound } from './sound'

/** Steps through a fixed line with comments. */
export function useReplay(start: string, moves: LineMove[]) {
  const plies = line(start, moves.map((m) => m.uci).join(' '))
  const at = ref(0)
  const ply = computed(() => (at.value ? plies[at.value - 1]! : null))
  const fen = computed(() => ply.value?.fen ?? start)
  const before = (i: number) => (i > 1 ? plies[i - 2]!.fen : start)

  /** The written note, or what the core sees in the move. */
  function comment(i: number): string {
    const move = moves[i - 1]
    if (!move) return ''
    return move.note ? pick(move.note) : notesText(describe(before(i), move.uci), 1)
  }
  const arrows = computed(() => (at.value ? (moves[at.value - 1]!.arrows ?? []) : []).map(arrow))
  const badge = computed(() => {
    const grade = at.value ? gradeOf(moves[at.value - 1]!.mark) : undefined
    return grade ? { square: ply.value!.to, svg: boardBadge(grade) } : null
  })

  function go(i: number) {
    const to = Math.min(plies.length, Math.max(0, i))
    if (to === at.value) return
    if (to === at.value + 1) moveSound(plies[to - 1]!)
    at.value = to
  }
  const forward = () => go(at.value + 1)
  const back = () => go(at.value - 1)
  return { plies, moves, start, at, ply, fen, comment, arrows, badge, go, forward, back, before }
}
export type Replay = ReturnType<typeof useReplay>
