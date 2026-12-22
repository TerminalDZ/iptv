#!/usr/bin/env node
// Asks Stockfish whether the solutions of the lessons are right:
//   node scripts/verify-content.mjs [folder] [filter] [depth]
// The filter is part of a lesson, opening, game or endgame id.
// - "move" steps: the solution must be as good as the best move, and no other
//   move may be nearly as good unless it is listed in `alts`;
// - "demo" steps: moves without `?` must not throw the game away;
// - "play" steps and endgame drills: the goal must be within reach;
// - openings: like demos, but stricter for the learner's side;
// - model games: only the marks `!` and `?` are checked.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'
import { join } from 'node:path'
import { Engine, info, line, root, san, show, winPercent } from './lib/chess.mjs'

const [folder = join(root, 'apps/web/public/data/content'), filter = '', depth = '16'] = process.argv.slice(2)
const jobs = []
const problems = []
const read = (part) => {
  const dir = join(folder, part)
  return existsSync(dir) ? readdirSync(dir).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8'))) : []
}
const wanted = (...names) => !filter || names.some((n) => n.includes(filter))
for (const lesson of read('lessons').filter((l) => wanted(l.id, `${l.stage}/${l.id}`))) {
  lesson.steps.forEach((step, i) => jobs.push({ name: `${lesson.stage}/${lesson.id} step ${i + 1} (${step.type})`, step }))
}
for (const o of read('openings').filter((o) => wanted(o.id))) {
  o.lines.forEach((l) => jobs.push({ name: `opening ${o.id}: ${l.title.en}`, step: { ...l, type: 'demo', learner: o.side } }))
}
for (const g of read('games').filter((g) => wanted(g.id))) jobs.push({ name: `game ${g.id}`, step: { ...g, type: 'demo', history: true } })
for (const g of JSON.parse(readFileSync(join(folder, 'index.json'), 'utf8')).endgames ?? []) {
  for (const d of g.drills.filter((d) => wanted(g.id, d.id))) jobs.push({ name: `endgame ${g.id}/${d.id}`, step: { ...d, type: 'play' } })
}
const say = (job, text) => problems.push(`${job.name}: ${text}`)

async function check(engine, job) {
  const { step } = job
  const best = (fen, lines = 1) => engine.search(fen, { depth: Number(depth), lines })
  if (step.type === 'move' && !step.told) {
    const plies = line(step.fen, step.solution.join(' '))
    let fen = step.fen
    for (const [i, ply] of plies.entries()) {
      if (i % 2 === 0 && ply.status !== 'checkmate') {
        const found = await best(fen, 4)
        const top = winPercent(found[0])
        const mine = found.find((l) => l.pv.split(' ')[0] === ply.uci)
        const allowed = i === 0 ? (step.alts ?? []) : []
        if (!mine || top - winPercent(mine) > 4) say(job, `${ply.san} is not best: ${san(fen, found[0].pv).slice(0, 5).join(' ')} (${show(found[0])}${mine ? ` against ${show(mine)}` : ''})`)
        else {
          const rivals = found.filter((l) => l !== mine && !allowed.includes(l.pv.split(' ')[0]) && winPercent(mine) - winPercent(l) < 5 && !(mine.mate > 0 && !(l.mate > 0 && l.mate <= mine.mate)))
          for (const l of rivals) say(job, `${san(fen, l.pv.split(' ')[0])[0]} (${show(l)}) is as good as ${ply.san} (${show(mine)}): list it in alts or change the position`)
        }
      } else if (i % 2 === 1) {
        // Replies should be sensible, though not necessarily the longest defence.
        const [top] = await best(fen)
        const [after] = ply.status ? [null] : await best(ply.fen)
        if (after && winPercent(top) - (100 - winPercent(after)) > 25) say(job, `the reply ${ply.san} is a blunder; ${san(fen, top.pv.split(' ')[0])[0]} is better`)
      }
      fen = ply.fen
    }
    for (const alt of step.alts ?? []) {
      const found = await best(step.fen, 5)
      const other = found.find((l) => l.pv.split(' ')[0] === alt)
      if (!other || winPercent(found[0]) - winPercent(other) > 8) say(job, `the alternative ${san(step.fen, alt)[0]} is clearly worse than ${san(step.fen, found[0].pv.split(' ')[0])[0]}`)
    }
  } else if (step.type === 'demo') {
    let fen = step.fen
    let before = null
    for (const [i, ply] of line(step.fen, step.moves.map((m) => m.uci).join(' ')).entries()) {
      before ??= (await best(fen))[0]
      const after = ply.status ? null : (await best(ply.fen))[0]
      const loss = after ? winPercent(before) - (100 - winPercent(after)) : ply.status === 'checkmate' ? 0 : winPercent(before) - 50
      const marked = (step.moves[i].mark ?? '').includes('?')
      const own = step.learner === (i % 2 ? 'black' : 'white')
      const good = /^!/.test(step.moves[i].mark ?? '')
      if (loss > (good ? 8 : own ? 7 : 14) && !marked && !(step.history && !good)) say(job, `${ply.san} loses ${loss.toFixed(0)}% without a ? (best ${san(fen, before.pv.split(' ')[0])[0]} ${show(before)})`)
      if (loss < 5 && /^\?\??$/.test(step.moves[i].mark ?? '')) say(job, `${ply.san} is marked ${step.moves[i].mark} but loses only ${loss.toFixed(0)}%`)
      before = after
      fen = ply.fen
    }
  } else if (step.type === 'play') {
    const learner = step.side ?? info(step.fen).turn
    const [top] = await best(step.fen)
    const score = learner === info(step.fen).turn ? winPercent(top) : 100 - winPercent(top)
    if (step.goal === 'draw' ? score < 30 || score > 70 : score < 80) say(job, `goal ${step.goal}, but the evaluation is ${show(top)} for the side to move`)
  }
}

const queue = [...jobs]
await Promise.all(
  Array.from({ length: Number(process.env.JOBS) || Math.min(4, availableParallelism()) }, async () => {
    const engine = new Engine()
    for (let job; (job = queue.shift()); ) {
      engine.forget()
      await check(engine, job).catch((e) => say(job, `failed: ${e}`))
    }
    engine.quit()
  }),
)
problems.sort().forEach((p) => console.log(p))
console.log(`${jobs.length} items checked, ${problems.length} problems`)
process.exit(problems.length ? 1 : 0)
