import { info, play, winPercent } from '@/core/chess'
import { engine, type EngineLine } from '@/core/engine'

const chance = (l: Pick<EngineLine, 'cp' | 'mate'>, white: boolean) => {
  const p = l.mate != null ? (l.mate > 0 ? 100 : 0) : winPercent(l.cp ?? 0)
  return white ? p : 100 - p
}

/** Winning chances (0–100) of the side to move after it plays `uci`. */
export async function worth(fen: string, uci: string, signal?: AbortSignal): Promise<number> {
  const white = info(fen).turn === 'white'
  const { ply } = play(fen, uci)
  if (ply.status) return ply.status === 'checkmate' ? 100 : 50
  const [best] = (await engine().search({ fen: ply.fen, movetime: 450, signal })).lines
  return best ? chance(best, white) : 50
}
