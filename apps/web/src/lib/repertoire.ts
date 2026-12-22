import type { OpeningCourse, OpeningLine } from '@/content/library'
import { info, line, loadBook } from '@/core/chess'
import type { Color, Ply } from '@/core/types'
import type { StudyCard } from '@/stores/study'
import { turnOf } from './board'
import { gradeOf, isError } from './grades'

export interface Step {
  /** Index of the ply in its line. */
  index: number
  fen: string
  ply: Ply
  card: Omit<StudyCard, 'card'>
}

const key = (fen: string) => info(fen).epd

/** The moves of a line that the learner has to know, each with its card. */
function own(course: OpeningCourse, item: OpeningLine): Step[] {
  const plies = line(item.fen, item.moves.map((m) => m.uci).join(' '))
  return plies.flatMap((ply, index) => {
    const fen = index ? plies[index - 1]!.fen : item.fen
    const grade = gradeOf(item.moves[index]!.mark)
    // Moves shown as mistakes are there to be understood, not to be learnt.
    if (turnOf(fen) !== course.side || (grade && isError(grade))) return []
    return [{
      index, fen, ply,
      card: { id: `${course.id}:${key(fen)}`, kind: 'opening' as const, fen, answer: ply.uci, deck: course.id, last: plies[index - 1]?.uci },
    }]
  })
}

/** All cards of a course; a position with several good moves accepts each of them. */
export function repertoire(course: OpeningCourse): Step[][] {
  const lines = course.lines.map((l) => own(course, l))
  const answers = new Map<string, Set<string>>()
  for (const s of lines.flat()) answers.set(s.card.id, (answers.get(s.card.id) ?? new Set()).add(s.ply.uci))
  for (const s of lines.flat()) s.card.answer = [...answers.get(s.card.id)!].join(' ')
  return lines
}

/** Whether masters choose the move often enough to call it a real alternative. */
export async function mastersPlay(fen: string, uci: string): Promise<boolean> {
  const moves = (await loadBook('masters')).moves(fen)
  return moves.some((m) => m.uci === uci && m.share >= 0.08)
}

export const cardSide = (card: StudyCard): Color => turnOf(card.fen!)
