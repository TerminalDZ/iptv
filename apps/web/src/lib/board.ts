import type { Arrow } from '@/components/ChessBoard.vue'

/** Pieces by square, read from the first field of a FEN. */
export function pieces(fen: string): Map<string, string> {
  const map = new Map<string, string>()
  fen.split(' ')[0]!.split('/').forEach((row, i) => {
    let file = 0
    for (const c of row) {
      if (/\d/.test(c)) file += Number(c)
      else map.set('abcdefgh'[file++]! + (8 - i), c)
    }
  })
  return map
}

/** The inverse of `pieces`: the first field of a FEN. */
export function boardOf(map: Map<string, string>): string {
  return [8, 7, 6, 5, 4, 3, 2, 1]
    .map((rank) => [...'abcdefgh'].map((file) => map.get(file + rank) ?? '1').join('').replace(/1+/g, (ones) => String(ones.length)))
    .join('/')
}

const BRUSHES = { g: 'green', r: 'red', b: 'blue', y: 'yellow' } as const
/** `e2e4` or `r:e2e4`, as written in the lesson files. */
export function arrow(text: string): Arrow {
  const [, brush, from, to] = /^(?:([grby]):)?(..)(..)$/.exec(text) ?? []
  return { from: from!, to, brush: BRUSHES[(brush ?? 'g') as keyof typeof BRUSHES] }
}

export const turnOf = (fen: string) => (fen.split(' ')[1] === 'b' ? 'black' : 'white')
