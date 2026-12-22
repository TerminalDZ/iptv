// The chess core and Stockfish for scripts that run in Node.
import { spawn } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

export const root = join(dirname(fileURLToPath(import.meta.url)), '../..')
const web = join(root, 'apps/web')
if (!existsSync(join(web, 'src/wasm/firzan.js'))) throw new Error('run `npm run wasm` first')
export const wasm = await import(join(web, 'src/wasm/firzan.js'))
wasm.initSync({ module: readFileSync(join(web, 'src/wasm/firzan_bg.wasm')) })

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
const call = (json) => JSON.parse(json)
export const info = (fen) => call(wasm.position_info(fen))
export const line = (fen, moves) => call(wasm.line(fen, moves))
export const play = (fen, move) => line(fen, move)[0]
export const winPercent = (score) =>
  score.mate !== null ? (score.mate > 0 ? 100 : 0) : wasm.win_percent(score.cp)

/** One Stockfish process; scores are from the side to move. */
export class Engine {
  constructor() {
    const dir = join(root, 'target/lab')
    const file = join(dir, 'stockfish-19-lite-single.cjs')
    if (!existsSync(file)) {
      mkdirSync(dir, { recursive: true })
      copyFileSync(join(web, 'public/engine/stockfish-19-lite-single.wasm'), join(dir, 'stockfish-19-lite-single.wasm'))
      copyFileSync(join(web, 'public/engine/stockfish-19-lite-single.js'), file)
    }
    this.child = spawn(process.execPath, [file], { stdio: ['pipe', 'pipe', 'ignore'] })
    let rest = ''
    this.child.stdout.on('data', (data) => {
      const lines = (rest + data).split('\n')
      rest = lines.pop()
      for (const l of lines) this.listener?.(l)
    })
    this.child.stdin.write('uci\nsetoption name Hash value 64\n')
  }

  search(fen, { depth = 16, lines = 1, nodes } = {}) {
    return new Promise((resolve) => {
      const found = []
      this.listener = (l) => {
        const m = / multipv (\d+) .*?score (cp|mate) (-?\d+)(?! \w*bound).* pv (.+)/.exec(l)
        if (m) found[m[1] - 1] = { cp: m[2] === 'cp' ? +m[3] : null, mate: m[2] === 'mate' ? +m[3] : null, pv: m[4].trim() }
        if (l.startsWith('bestmove')) {
          this.listener = null
          resolve(found)
        }
      }
      this.child.stdin.write(`setoption name MultiPV value ${lines}\nposition fen ${fen}\ngo depth ${depth}${nodes ? ` nodes ${nodes}` : ''}\n`)
    })
  }

  /** Forgets what earlier positions taught, so that results can be repeated. */
  forget() {
    this.child.stdin.write('ucinewgame\n')
  }

  quit() {
    this.child.stdin.end('quit\n')
  }
}

export const show = (score) => (score.mate !== null ? `#${score.mate}` : (score.cp / 100).toFixed(2))
export const san = (fen, moves) => line(fen, moves).map((p) => p.san)
