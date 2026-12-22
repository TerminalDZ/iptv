import type { HumanMove } from './types'
import type { MaiaRequest } from './maia.worker'

/** Rating levels for which a network ships with the app. */
export const MAIA_RATINGS = [1100, 1300, 1500, 1700, 1900] as const

export const nearestMaia = (rating: number) =>
  MAIA_RATINGS.reduce((a, b) => (Math.abs(b - rating) < Math.abs(a - rating) ? b : a))

let worker: Worker | undefined
let counter = 0
const pending = new Map<number, { resolve: (v: never) => void; reject: (e: Error) => void }>()

function ask<T>(request: Record<string, unknown>): Promise<T> {
  if (!worker) {
    worker = new Worker(new URL('./maia.worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (event: MessageEvent<{ id: number; value?: never; error?: string }>) => {
      const job = pending.get(event.data.id)
      pending.delete(event.data.id)
      if (event.data.error) job?.reject(new Error(event.data.error))
      else job?.resolve(event.data.value as never)
    }
  }
  const id = ++counter
  const base = new URL(import.meta.env.BASE_URL, document.baseURI).href
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: never) => void, reject })
    worker!.postMessage({ ...request, id, base } as MaiaRequest)
  })
}

/** What players of this rating play here; `fens` ends with the current position. */
export const humanMoves = (rating: number, fens: string[]) =>
  ask<HumanMove[]>({ kind: 'predict', rating: nearestMaia(rating), fens: fens.slice(-12) })

export const likelihood = (rating: number, fens: string[], move: string) =>
  ask<number>({ kind: 'likelihood', rating, fens: fens.slice(-12), move })
