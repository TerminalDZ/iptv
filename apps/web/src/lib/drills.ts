import type { EndgameDrill } from '@/content/library'

/**
 * The next endgame to train: the easiest one that is not mastered, as long as
 * it is not trivial for the learner; `done` holds 1 for helped, 2 for clean.
 */
export function nextDrill(drills: EndgameDrill[], done: Record<string, number>, level: number): EndgameDrill | undefined {
  const open = drills.filter((d) => (done[d.id] ?? 0) < 2).sort((a, b) => a.rating - b.rating)
  return open.find((d) => d.rating >= level - 400) ?? open.at(-1)
}
