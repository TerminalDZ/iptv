// Runs the Maia networks off the main thread.
import init, { Maia } from '@/wasm/firzan.js'

const ready = init()
const nets = new Map<number, Promise<Maia>>()

function net(rating: number, base: string): Promise<Maia> {
  let pending = nets.get(rating)
  if (!pending) {
    pending = (async () => {
      await ready
      const response = await fetch(`${base}data/maia/maia-${rating}.bin`)
      if (!response.ok) throw new Error(`maia-${rating}: ${response.status}`)
      return new Maia(new Uint8Array(await response.arrayBuffer()))
    })()
    pending.catch(() => nets.delete(rating))
    nets.set(rating, pending)
  }
  return pending
}

export type MaiaRequest =
  | { id: number; kind: 'predict'; rating: number; fens: string[]; base: string }
  | { id: number; kind: 'likelihood'; rating: number; fens: string[]; move: string; base: string }

self.onmessage = async (event: MessageEvent<MaiaRequest>) => {
  const r = event.data
  try {
    const maia = await net(r.rating, r.base)
    const fens = JSON.stringify(r.fens)
    const value =
      r.kind === 'predict' ? JSON.parse(maia.predict(fens)) : maia.likelihood(fens, r.move)
    self.postMessage({ id: r.id, value })
  } catch (error) {
    self.postMessage({ id: r.id, error: String(error) })
  }
}
