import type { Bot } from '@/content/bots'
import { info, loadBook } from '@/core/chess'
import { engine } from '@/core/engine'
import { humanMoves } from '@/core/maia'

function sample<T>(items: T[], weight: (item: T) => number): T | undefined {
  const total = items.reduce((a, x) => a + weight(x), 0)
  let r = Math.random() * total
  return items.find((x) => (r -= weight(x)) <= 0) ?? items.at(-1)
}

/** The move the bot plays in the last of `fens`; the others are the history. */
export async function botMove(bot: Bot, fens: string[], signal: AbortSignal): Promise<string> {
  const fen = fens.at(-1)!
  const position = info(fen)
  const brain = bot.brain
  if (brain.kind === 'maia') {
    const legal = Object.entries(position.dests).flatMap(([from, to]) =>
      to.map((square) => from + square + (position.promotions.includes(from + square) ? 'q' : '')),
    )
    // Newcomers now and then move something without looking.
    if (Math.random() < (brain.blunder ?? 0)) return sample(legal, () => 1)!
    const moves = await humanMoves(brain.net, fens)
    // A low temperature trusts the favourite move, a high one spreads out.
    const move = sample(moves, (m) => m.p ** (1 / brain.temperature))
    return move?.uci ?? legal[0]!
  }
  if (position.fullmoves <= 8) {
    // Without a book the engine would play the same opening every time.
    const book = await loadBook('masters').then((b) => b.moves(fen)).catch(() => [])
    const known = sample(book.filter((m) => m.total >= 20 && m.share > 0.04), (m) => m.total)
    if (known) return known.uci
  }
  const { best } = await engine().search({ fen, elo: brain.elo, movetime: brain.movetime, signal })
  if (!best) throw new Error('no move found')
  return best
}
