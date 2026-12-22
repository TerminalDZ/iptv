import { type App, expect, settle, t, test } from './kit'

const over = (app: App) => app.button('puzzle.next')
async function solve(app: App, right = true) {
  await expect(app.button('hint')).toBeEnabled()
  if (!right) return app.button('solution').click()
  while (!(await over(app).isVisible())) {
    const before = await app.fen()
    await app.move(await app.best())
    await expect.poll(async () => (await over(app).isVisible()) || ((await app.fen()) !== before && (await app.button('hint').isEnabled()))).toBe(true)
  }
}

test('puzzles move the rating and a missed one comes back', async ({ app, page }) => {
  await settle(app)
  await app.open('/puzzles/train')
  const rating = page.locator('.score b')
  await expect(rating).toHaveText(/\d{3,4}/)
  const start = Number(await rating.innerText())
  await solve(app)
  await expect(page.locator('.dots .ok')).toHaveCount(1)
  await expect.poll(async () => Number(await rating.innerText())).toBeGreaterThan(start)
  const best = Number(await rating.innerText())
  await over(app).click()
  await solve(app, false)
  await expect(over(app)).toBeVisible()
  await expect(page.locator('.dots .no')).toHaveCount(1)
  await expect.poll(async () => Number(await rating.innerText())).toBeLessThan(best)

  await app.open('/puzzles')
  await page.locator('a[href="#/puzzles/review"]').first().click()
  await expect(app.button('hint')).toBeEnabled()
  await expect(page.locator('.boardroom h1')).toHaveText(t('puzzle.review'))
  await app.open('/profile')
  await page.reload()
  await expect(page.locator('main')).toContainText(String(await page.locator('h1').innerText()))
})

test('hints show the piece, then the move', async ({ app, page }) => {
  await settle(app)
  await app.open('/puzzles/train?themes=fork')
  await expect(app.button('hint')).toBeEnabled()
  await app.button('hint').click()
  await expect(app.coach).toHaveText(t('puzzle.hint1'))
  await app.button('hint').click()
  await expect(app.coach).toHaveText(t('puzzle.hint2'))
  await expect(page.locator('.cg-shapes g line').first()).toBeAttached()
})

test('a rush counts points, takes hearts and keeps the record', async ({ app, page }) => {
  await settle(app)
  await app.open('/puzzles/rush?mode=rush3')
  await app.button('start').click()
  const score = page.locator('p.score')
  for (let done = 0; done < 3; ) {
    const before = await app.fen()
    await app.move(await app.best(12))
    await expect.poll(async () => (await app.fen()) !== before).toBe(true)
    await page.waitForTimeout(900)
    done = Number(await score.innerText())
  }
  // Now lose the three hearts on purpose.
  const { info } = await import('./kit')
  while (await page.locator('.hearts').isVisible()) {
    const fen = await app.fen()
    const best = await app.best(12)
    const bad = Object.entries(info(fen).dests).flatMap(([a, l]) => l.map((b) => a + b)).find((m) => !best.startsWith(m) && !/[18]$/.test(m))
    if (!bad) break
    await app.move(bad)
    await page.waitForTimeout(1300)
  }
  await expect(app.button('puzzle.again')).toBeVisible()
  await expect(app.coach).toHaveText(t('puzzle.newBest'))
  await expect(page.locator('a[href="#/puzzles/review"]')).toBeVisible()
})
