import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, info, settle, t, test } from './kit'

const data = (path: string) => JSON.parse(readFileSync(join(import.meta.dirname, '../dist/data/content', path), 'utf8'))

test('an opening line is watched, played from memory and kept for review', async ({ app, page }) => {
  await settle(app)
  const course = data('openings/italian.json') as { side: 'white' | 'black'; lines: { moves: { uci: string }[] }[] }
  await app.open('/openings/italian')
  await app.button('open.linesTab').click()
  const next = app.button('lesson.nextMove')
  for (let i = 0; i < 100 && (await next.isVisible()); i++) await next.click()
  await app.button('open.practise').click()
  const over = app.button('open.nextLine')
  const hint = app.button('hint')
  let slipped = false
  for (let i = 0; i < 60 && !(await over.isVisible()); i++) {
    if (!(await app.can('hint'))) {
      await page.waitForTimeout(120)
      continue
    }
    const fen = await app.fen()
    if (i > 3 && !slipped) {
      slipped = true
      await hint.click()
    }
    const at = await page.locator('.cg-wrap piece').count()
    expect(at).toBeGreaterThan(10)
    const uci = await expected(fen, course.lines[0]!.moves.map((m) => m.uci))
    await app.move(uci)
    await expect.poll(async () => (await over.isVisible()) || (await app.fen()) !== fen).toBe(true)
  }
  await expect(over).toBeVisible()
  await app.open('/openings')
  await expect(page.locator('a[href="#/openings/italian"]').first()).toBeVisible()
  await page.locator('.search input').fill('najdorf')
  await expect(page.locator('main')).toContainText('Najdorf')
})

async function expected(fen: string, moves: string[]) {
  const { line, START } = await import('./kit')
  const plies = line(START, moves.join(' '))
  const at = [START, ...plies.map((p) => p.fen)].findIndex((f) => f.split(' ').slice(0, 2).join() === fen.split(' ').slice(0, 2).join())
  expect(at, `${fen} belongs to the line`).toBeGreaterThanOrEqual(0)
  return moves[at]!
}

// `DRILLS=all` plays every endgame, `DRILLS=id,id` some of them.
const drills = (data('index.json') as { endgames: { drills: { id: string }[] }[] }).endgames.flatMap((set) => set.drills.map((d) => d.id))
const chosen = process.env.DRILLS === 'all' ? drills : (process.env.DRILLS ?? 'mate-queen').split(',')
for (const id of chosen) {
  test(`endgame ${id} is played out against the engine`, async ({ app, page }) => {
    test.setTimeout(240_000)
    await settle(app)
    await app.open(`/endgames/${id}`)
    const verdict = page.locator('.verdict')
    const yours = page.getByText(t('play.yourMove'))
    const back = app.button('play.takeBack')
    const tried: Record<string, string[]> = {}
    let last = ''
    for (let i = 0; i < 90 && !(await verdict.isVisible()); i++) {
      await expect(yours.or(verdict).or(back).first()).toBeVisible()
      if (await back.isVisible()) {
        await back.click()
        await expect(yours).toBeVisible()
        const fen = await app.fen()
        ;(tried[fen] ??= []).push(last)
        test.info().annotations.push({ type: 'slip', description: `${last} in ${fen}` })
      }
      if (await yours.isVisible()) {
        const fen = await app.fen()
        last = await app.best(16, tried[fen])
        await app.move(last)
        await expect.poll(async () => (await app.fen()) !== fen).toBe(true)
      }
    }
    await expect(verdict).toBeVisible()
    expect(test.info().annotations.length, 'best moves judged as slips').toBeLessThan(3)
  })
}

test('a great game is read and guessed', async ({ app, page }) => {
  await settle(app)
  const game = data('games/opera.json') as { side: string; moves: { uci: string }[] }
  await app.open('/models/opera')
  await expect(app.button('model.guess')).toBeVisible()
  for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight')
  await expect.poll(() => app.fen()).not.toMatch(/^rnbqkbnr\/pppppppp/)
  await app.button('model.guess').click()
  const total = page.locator('.total')
  for (let i = 0; i < 60 && !(await total.isVisible()); i++) {
    if (await app.button('continue').isVisible()) {
      await app.button('continue').click()
      continue
    }
    if (await app.can('model.show')) {
      const fen = await app.fen()
      await app.move(await expected(fen, game.moves.map((m) => m.uci)))
      await expect(app.button('continue').or(total).first()).toBeVisible({ timeout: 20_000 })
    } else await page.waitForTimeout(120)
  }
  await expect(total).toHaveText(/100/)
  expect(info(await app.fen()).status).toBe('checkmate')
})
