import type { Grade } from '@/core/types'

/** Order used in summaries, best to worst. */
export const GRADES: Grade[] = [
  'brilliant', 'great', 'best', 'excellent', 'good', 'book', 'forced', 'inaccuracy', 'mistake', 'miss', 'blunder',
]
export const isError = (g: Grade) => g === 'inaccuracy' || g === 'mistake' || g === 'miss' || g === 'blunder'

const text = (s: string, size = 58) =>
  `<text x="50" y="50" dy=".36em" text-anchor="middle" font-family="Kufam Variable,sans-serif" font-weight="800" font-size="${size}" fill="#fff">${s}</text>`
const path = (d: string, extra = 'fill="#fff"') => `<path d="${d}" ${extra}/>`
const STROKE = 'fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"'

const GLYPHS: Record<Grade, string> = {
  brilliant: text('!!'),
  great: text('!', 64),
  best: path('m50 21 8.8 19.5 21.2 2.3-15.9 14.2 4.5 20.9L50 67.2 31.4 77.9l4.5-20.9L20 42.8l21.2-2.3z'),
  excellent: path('M42 77H29V46h13m0 31h24c6 0 8-4 9-9l3-14c1-6-2-9-7-9H58l2-13c1-7-3-10-8-9L42 46z'),
  good: path('m28 52 15 15 30-33', STROKE),
  book: path('M49 34c-8-6-17-7-26-6v41c9-1 18 0 26 6 8-6 17-7 26-6V28c-9-1-18 0-26 6v41', STROKE.replace('10', '7')),
  forced: path('M25 50h46M54 32l18 18-18 18', STROKE),
  inaccuracy: text('?!', 54),
  mistake: text('?', 62),
  miss: path('m32 32 36 36m0-36L32 68', STROKE),
  blunder: text('??', 54),
}

/** The grade behind a sign such as `?!` in annotated moves. */
export const gradeOf = (mark?: string): Grade | undefined =>
  ({ '!!': 'brilliant', '!': 'great', '?!': 'inaccuracy', '?': 'mistake', '??': 'blunder' } as Record<string, Grade>)[mark ?? '']

/** A round badge; also drawn on the board next to the piece that moved. */
export const gradeSvg = (grade: Grade) =>
  `<circle cx="50" cy="50" r="46" fill="var(--g-${grade})"/>${GLYPHS[grade]}`
export const boardBadge = (grade: Grade) =>
  `<g transform="translate(66 -14) scale(.46)"><circle cx="50" cy="54" r="46" fill="#000" opacity=".25"/>${gradeSvg(grade)}</g>`
