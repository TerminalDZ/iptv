// Turns the output of `forge placement` into the positions of the placement
// test: Stockfish rates every legal move, lopsided positions are dropped, and a
// varied selection of the most telling ones is written.
//   node scripts/pick-placement.mjs <found.json> <output.json> [part/parts] [keep]
import { readFileSync, writeFileSync } from 'node:fs'
import { Engine, info, winPercent } from './lib/chess.mjs'

const [, , input, output, part = '0/1', keep = '48'] = process.argv
const [k, n] = part.split('/').map(Number)
const found = JSON.parse(readFileSync(input, 'utf8')).filter((_, i) => i % n === k)
const engine = new Engine()
const good = []
for (const p of found) {
  const legal = Object.entries(info(p.fen).dests).flatMap(([from, tos]) => tos.map((to) => from + to))
  const [top] = await engine.search(p.fen, { depth: 12, nodes: 120_000 })
  if (top.mate !== null || Math.abs(top.cp) > 250) continue
  const lines = await engine.search(p.fen, { depth: 11, lines: legal.length + 6, nodes: 500_000 })
  const best = Math.max(...lines.map(winPercent)) // limits can leave the list unsorted
  const loss = {}
  for (const l of lines) loss[l.pv.split(' ')[0]] = Math.round((best - winPercent(l)) * 10) / 10
  if (legal.some((m) => loss[m] === undefined && loss[`${m}q`] === undefined)) continue
  good.push({ ...p, loss })
}
engine.quit()
const men = (fen) => fen.split(' ')[0].replace(/[^a-z]/gi, '').length
const phase = (p) => (men(p.fen) > 26 ? 0 : men(p.fen) > 14 ? 1 : 2)
good.sort((a, b) => b.info - a.info)
const quota = [0.3, 0.45, 0.25].map((q) => Math.round(q * keep))
const chosen = good.filter((p) => quota[phase(p)]-- > 0)
const round = (x) => Math.round(x * 1000) / 1000
writeFileSync(output, `[\n${chosen.map((p) => JSON.stringify({ fen: p.fen, last: p.last, info: round(p.info), shares: Object.fromEntries(Object.entries(p.shares).filter(([, s]) => Math.max(...s) >= 0.005).map(([m, s]) => [m, s.map(round)])), loss: p.loss })).join(',\n')}\n]\n`)
console.log(`${found.length} candidates, ${good.length} balanced, ${chosen.length} chosen`)
