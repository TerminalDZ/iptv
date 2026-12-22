import type { Triple } from './index'

// Puzzles, play, analysis, games, openings, endgames and tools.
export const features = {
  'puzzle.solved': ['Solved', 'Résolu', 'محلول'],
  'puzzle.more': ['More puzzles', "D'autres problèmes", 'ألغاز أخرى'],
} as const satisfies Record<string, Triple>
