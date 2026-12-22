import type { Triple } from './index'

// Lessons, the placement test, the plan, the diagnosis and progress.
export const study = {
  'plan.puzzles': ['Puzzles for your weak spot: {skill}', 'Problèmes pour votre point faible : {skill}', 'ألغاز لنقطة ضعفك: {skill}'],
  'plan.review_puzzles': ['{n} puzzle to revisit|{n} puzzles to revisit', '{n} problème à revoir|{n} problèmes à revoir', '{n} لغز للمراجعة|لغز واحد للمراجعة|لغزان للمراجعة|{n} ألغاز للمراجعة|{n} لغزًا للمراجعة|{n} لغز للمراجعة'],
  'plan.review_openings': ['{n} opening move to recall|{n} opening moves to recall', '{n} coup d’ouverture à réviser|{n} coups d’ouverture à réviser', '{n} نقلة افتتاحية للتذكر|نقلة افتتاحية للتذكر|نقلتان افتتاحيتان للتذكر|{n} نقلات افتتاحية للتذكر|{n} نقلة افتتاحية للتذكر|{n} نقلة افتتاحية للتذكر'],
  'plan.review_game': ['Review one of your games', 'Analysez une de vos parties', 'راجع إحدى مبارياتك'],
  'plan.endgame': ['Win an endgame', 'Gagnez une finale', 'اكسب نهاية'],
  'plan.coordinates': ['Learn the squares', 'Apprenez les cases', 'احفظ المربعات'],
  'plan.play': ['Play a game', 'Jouez une partie', 'العب مباراة'],
} as const satisfies Record<string, Triple>
