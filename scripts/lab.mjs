#!/usr/bin/env node
// A workbench for authors: look at positions, check lines, find puzzles.
//   node scripts/lab.mjs show "<fen>" [depth]
//   node scripts/lab.mjs line "<fen|start>" "e4 e5 Nf3" [depth]
//   node scripts/lab.mjs puzzles <theme,theme> <rating> [count]
//   node scripts/lab.mjs opening "e4 e5 Nf3"
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Engine, info, line, play, root, san, show, START, wasm } from './lib/chess.mjs'

const [command, ...args] = process.argv.slice(2)
const data = join(root, 'apps/web/public/data')
const fenOf = (s) => (s === 'start' ? START : s)
const board = (fen) =>
  fen.split(' ')[0].split('/').map((row, i) => `${8 - i}  ${[...row.replace(/\d/g, (n) => '.'.repeat(n))].join(' ')}`).join('\n') + '\n   a b c d e f g h'

if (command === 'show') {
  const fen = fenOf(args[0])
  const position = info(fen)
  console.log(board(fen), `\n${position.turn} to move${position.check ? ', in check' : ''}${position.status ? `, ${position.status}` : ''}`)
  if (!position.status) {
    const engine = new Engine()
    for (const l of await engine.search(fen, { depth: Number(args[1] ?? 18), lines: 4 })) console.log(show(l).padStart(7), san(fen, l.pv).slice(0, 10).join(' '))
    console.log('(scores for the side to move)')
    engine.quit()
  }
} else if (command === 'line') {
  const engine = new Engine()
  let fen = fenOf(args[0])
  for (const ply of line(fen, args[1])) {
    const [best] = await engine.search(fen, { depth: Number(args[2] ?? 14) })
    const after = ply.status ? null : (await engine.search(ply.fen, { depth: Number(args[2] ?? 14) }))[0]
    const score = after ? show({ cp: after.cp === null ? null : -after.cp, mate: after.mate === null ? null : -after.mate }) : ply.status
    console.log(`${ply.color.padEnd(5)} ${ply.san.padEnd(8)} ${String(score).padStart(7)}   best: ${san(fen, best.pv.split(' ')[0])[0]} ${show(best)}   ${ply.fen}`)
    fen = ply.fen
  }
  console.log(board(fen))
  engine.quit()
} else if (command === 'puzzles') {
  const [themes, rating, count = 6] = args
  const bands = [800, 1000, 1200, 1400, 1600, 1800, 2000, 2200, 2500, 4000]
  const library = new wasm.Puzzles()
  const at = bands.findIndex((b) => Number(rating) < b)
  for (const i of [at - 1, at, at + 1]) if (i >= 0 && i < 10) library.add(readFileSync(join(data, `puzzles/puzzles-${i}.bin`)))
  const list = JSON.parse(library.pick(Number(rating), JSON.stringify(themes.split(',')), Number(count), Math.floor(Math.random() * 1e9)))
  for (const p of list) {
    const first = play(p.fen, p.moves[0])
    console.log(`fen: ${first.fen}\nsolution: ${san(first.fen, p.moves.slice(1).join(' ')).join(' ')}\n# ${p.rating} ${p.themes.join(' ')} (opponent just played ${first.san})\n`)
  }
} else if (command === 'opening') {
  const plies = args[0] ? line(START, args[0]) : []
  const table = new wasm.Openings(readFileSync(join(data, 'openings.tsv'), 'utf8'))
  console.log(JSON.parse(table.identify(JSON.stringify(plies.map((p) => p.uci)))))
  const fen = plies.at(-1)?.fen ?? START
  console.log(fen)
  for (const name of ['masters', 'club']) {
    const book = new wasm.Book(readFileSync(join(data, `book-${name}.bin`)))
    console.log(name, JSON.parse(book.moves(fen)).slice(0, 8).map((m) => JSON.stringify(m)).join('\n  '))
  }
} else {
  console.error(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 6).join('\n'))
  process.exit(1)
}
