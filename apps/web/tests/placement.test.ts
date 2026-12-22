import { describe, expect, it } from 'vitest'
import found from '@/content/placement.json'
import { info } from '@/core/chess'
import { createPlacement, moveChance, PUZZLE_OFFSET, solveChance, type PlacementPosition } from '@/lib/placement'

const positions = found as unknown as PlacementPosition[]

/** Small and seeded, so that every run sees the same players. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** One whole test taken by a player of a known strength. */
function take(rating: number, stated: number, rnd: () => number) {
  const test = createPlacement(stated)
  for (let i = 0; i < 10; i++) {
    const puzzle = Math.min(2900, Math.max(450, test.nextPuzzle())) + Math.round((rnd() - 0.5) * 80)
    test.puzzle(puzzle, rnd() < solveChance(rating, puzzle))
  }
  const pool = [...positions].sort(() => rnd() - 0.5).slice(0, 8)
  for (const p of pool) {
    const moves = Object.keys(p.loss)
    const chances = moves.map((m) => moveChance(rating, p, m))
    let left = rnd() * chances.reduce((a, b) => a + b, 0)
    test.move(p, moves[chances.findIndex((c) => (left -= c) <= 0)] ?? moves[0]!)
  }
  return test.result()
}

describe('placement test', () => {
  it('ships varied, legal positions', () => {
    expect(positions.length).toBeGreaterThanOrEqual(40)
    for (const p of positions) {
      const legal = Object.entries(info(p.fen).dests).flatMap(([from, to]) => to.map((x) => from + x))
      expect(legal.length, p.fen).toBeGreaterThan(1)
      for (const m of legal) expect(p.loss[m] ?? p.loss[`${m}q`], `${p.fen} ${m}`).toBeGreaterThanOrEqual(0)
      for (const m of Object.keys(p.shares)) expect(legal, p.fen).toContain(m.slice(0, 4))
    }
  })

  it('gives every move a chance at every level', () => {
    for (const p of positions.slice(0, 10)) {
      for (const rating of [400, 1100, 1500, 1900, 2600]) {
        const all = Object.keys(p.loss).map((m) => moveChance(rating, p, m))
        expect(Math.min(...all)).toBeGreaterThan(0)
        expect(all.reduce((a, b) => a + b, 0)).toBeGreaterThan(0.7)
        expect(all.reduce((a, b) => a + b, 0)).toBeLessThan(1.7)
      }
    }
  })

  it('asks for puzzles at the estimated strength', () => {
    expect(Math.abs(createPlacement(1200).nextPuzzle() - 1200 - PUZZLE_OFFSET)).toBeLessThan(25)
  })

  it.each([600, 1000, 1400, 1800, 2200])('finds a player of %i even when the first guess is off', (rating) => {
    const rnd = random(rating)
    const runs = Array.from({ length: 300 }, (_, i) => take(rating, rating + [-300, 0, 300][i % 3]!, rnd))
    const errors = runs.map((r) => r.rating - rating)
    const bias = errors.reduce((a, b) => a + b, 0) / errors.length
    const spread = Math.sqrt(errors.reduce((a, b) => a + b * b, 0) / errors.length)
    const inside = runs.filter((r) => Math.abs(r.rating - rating) <= r.margin).length / runs.length
    console.log(rating, { bias: Math.round(bias), spread: Math.round(spread), inside, margin: Math.round(runs.reduce((a, r) => a + r.margin, 0) / runs.length) })
    expect(Math.abs(bias)).toBeLessThan(70)
    expect(spread).toBeLessThan(220)
    expect(inside).toBeGreaterThan(0.88)
  })
})
