// Stockfish in a worker, with a promise-based interface and cancellation.
import type { PositionEval } from './types'

export interface EngineLine {
  /** Centipawns or mate distance, from White's side. */
  cp: number | null
  mate: number | null
  pv: string
}

export interface EngineResult {
  best: string | null
  depth: number
  lines: EngineLine[]
  nps: number
}

export interface SearchOptions {
  fen: string
  moves?: string[]
  depth?: number
  movetime?: number
  nodes?: number
  lines?: number
  /** Limits playing strength; Stockfish supports 1320–3190. */
  elo?: number
  onUpdate?: (result: EngineResult) => void
  /** Ends the search early once the result answers the question. */
  until?: (result: EngineResult) => boolean
  signal?: AbortSignal
}

const canUseThreads = () =>
  globalThis.crossOriginIsolated === true &&
  typeof SharedArrayBuffer !== 'undefined' &&
  !/iPhone|iPad|iPod/.test(navigator.userAgent)

export class Aborted extends Error {
  constructor() {
    super('aborted')
    this.name = 'Aborted'
  }
}

export class Engine {
  private worker: Worker | null = null
  private ready: Promise<void> | null = null
  private listener: ((line: string) => void) | null = null
  private queue: Promise<unknown> = Promise.resolve()
  private options = new Map<string, string>()

  constructor(private readonly threads = 1) {}

  private start(): Promise<void> {
    return (this.ready ??= new Promise<void>((resolve, reject) => {
      const multi = this.threads > 1 && canUseThreads()
      const file = multi ? 'stockfish-19-lite.js' : 'stockfish-19-lite-single.js'
      const worker = new Worker(new URL(`${import.meta.env.BASE_URL}engine/${file}`, document.baseURI))
      this.worker = worker
      worker.onmessage = (event: MessageEvent<string>) => {
        if (typeof event.data !== 'string') return
        for (const line of event.data.split('\n')) {
          if (line === 'uciok') {
            if (multi) this.option('Threads', String(this.threads))
            this.option('Hash', '32')
            this.send('isready')
          } else if (line === 'readyok' && !this.listener) resolve()
          else this.listener?.(line)
        }
      }
      worker.onerror = (event) => {
        this.dispose()
        reject(new Error(event.message || 'engine failed to load'))
      }
      this.send('uci')
    }))
  }

  private send(command: string) {
    this.worker?.postMessage(command)
  }

  private option(name: string, value: string) {
    if (this.options.get(name) === value) return
    this.options.set(name, value)
    this.send(`setoption name ${name} value ${value}`)
  }

  /** Searches one position. Calls are served in order. */
  search(options: SearchOptions): Promise<EngineResult> {
    const run = this.queue.then(() => this.run(options))
    this.queue = run.catch(() => {})
    return run
  }

  private async run(o: SearchOptions): Promise<EngineResult> {
    if (o.signal?.aborted) throw new Aborted()
    await this.start()
    if (o.signal?.aborted) throw new Aborted()

    this.option('MultiPV', String(o.lines ?? 1))
    this.option('UCI_LimitStrength', o.elo ? 'true' : 'false')
    if (o.elo) this.option('UCI_Elo', String(Math.round(Math.min(3190, Math.max(1320, o.elo)))))

    const sideToMove = o.fen.split(' ')[1] === 'b' ? -1 : 1
    const sign = (o.moves?.length ?? 0) % 2 === 0 ? sideToMove : -sideToMove
    const result: EngineResult = { best: null, depth: 0, lines: [], nps: 0 }

    return new Promise<EngineResult>((resolve, reject) => {
      const stop = () => this.send('stop')
      o.signal?.addEventListener('abort', stop, { once: true })
      this.listener = (line) => {
        if (line.startsWith('info ') && line.includes(' pv ')) {
          if (line.includes('bound')) return // aspiration window fail: not a real score
          const field = (name: string) => new RegExp(` ${name} (-?\\d+)`).exec(line)?.[1]
          const index = Number(field('multipv') ?? 1) - 1
          const mate = field('score mate')
          const cp = field('score cp')
          result.lines[index] = {
            cp: cp === undefined ? null : Number(cp) * sign,
            mate: mate === undefined ? null : Number(mate) * sign,
            pv: line.slice(line.indexOf(' pv ') + 4).trim(),
          }
          result.depth = Number(field('depth') ?? 0)
          result.nps = Number(field('nps') ?? 0)
          if (index + 1 === result.lines.length) {
            o.onUpdate?.({ ...result, lines: [...result.lines] })
            if (o.until?.(result)) stop()
          }
        } else if (line.startsWith('bestmove')) {
          this.listener = null
          o.signal?.removeEventListener('abort', stop)
          const best = line.split(' ')[1]
          result.best = best && best !== '(none)' ? best : null
          if (o.signal?.aborted) reject(new Aborted())
          else resolve(result)
        }
      }
      this.send(`position fen ${o.fen}${o.moves?.length ? ` moves ${o.moves.join(' ')}` : ''}`)
      const limits = [
        o.depth && `depth ${o.depth}`,
        o.movetime && `movetime ${Math.round(o.movetime)}`,
        o.nodes && `nodes ${o.nodes}`,
      ].filter(Boolean)
      this.send(limits.length ? `go ${limits.join(' ')}` : 'go depth 16')
    })
  }

  newGame() {
    void this.queue.then(() => this.send('ucinewgame'))
  }

  dispose() {
    this.worker?.terminate()
    this.worker = null
    this.ready = null
    this.listener = null
    this.options.clear()
  }
}

let shared: Engine | undefined
/** The engine behind interactive screens. */
export const engine = () =>
  (shared ??= new Engine(Math.min(4, Math.max(1, (navigator.hardwareConcurrency || 2) - 1))))

/**
 * Evaluates many positions, several at a time. Independent searches on
 * separate workers finish a game much sooner than one search on many threads.
 */
export async function evaluateAll(
  fens: string[],
  options: { depth: number; onProgress?: (done: number, total: number) => void; signal?: AbortSignal },
): Promise<PositionEval[]> {
  const cores = navigator.hardwareConcurrency || 2
  const size = Math.min(fens.length, Math.max(1, Math.min(6, cores - 1)))
  const pool = Array.from({ length: size }, () => new Engine(1))
  const results = new Array<PositionEval>(fens.length)
  let next = 0
  let done = 0
  try {
    await Promise.all(
      pool.map(async (worker) => {
        // Neighbouring positions share hash entries, so each worker takes runs.
        while (next < fens.length) {
          const start = next
          next += 4
          for (let i = start; i < Math.min(start + 4, fens.length); i++) {
            const r = await worker.search({
              fen: fens[i]!,
              depth: options.depth,
              lines: 2,
              signal: options.signal,
            })
            const [a, b] = r.lines
            results[i] = { cp: a?.cp, mate: a?.mate, pv: a?.pv ?? '', cp2: b?.cp, mate2: b?.mate }
            options.onProgress?.(++done, fens.length)
          }
        }
      }),
    )
  } finally {
    pool.forEach((worker) => worker.dispose())
  }
  return results
}

export function formatScore(line: { cp?: number | null; mate?: number | null } | undefined): string {
  if (!line) return ''
  if (line.mate != null) return line.mate === 0 ? '#' : `${line.mate > 0 ? '+' : '−'}M${Math.abs(line.mate)}`
  if (line.cp == null) return ''
  const pawns = line.cp / 100
  return `${pawns > 0 ? '+' : pawns < 0 ? '−' : ''}${Math.abs(pawns).toFixed(1)}`
}
