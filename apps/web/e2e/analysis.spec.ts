import { expect, START, settle, t, test } from './kit'

const TAKE = '1. e4 e5 2. Nf3 (2. f4 exf4 {the King\'s Gambit}) 2... Nc6 3. Bb5 a6 *'

test('a game is loaded, explored, commented and copied out', async ({ app, page, context, browserName }) => {
  await settle(app)
  await app.open('/analysis')
  await app.button('analysis.load').click()
  await page.locator('dialog textarea').fill(TAKE)
  await app.button('analysis.open').click()
  await expect(page.locator('dialog')).toHaveCount(0)
  await expect(page.locator('aside h1')).toContainText(/Ruy|Spanish|King's Pawn|Lopez/)
  await expect(page.locator('aside')).toContainText("the King's Gambit")

  // The engine writes at least one line with a value.
  await expect(page.locator('aside .card').first()).toContainText(/[+−-]?\d[.,]\d/, { timeout: 30_000 })

  await page.keyboard.press('End')
  await page.keyboard.press('ArrowDown')
  await app.move(await app.best(10))
  await app.button('analysis.comment').click()
  await page.locator('dialog textarea').fill('my note')
  await app.button('save').click()
  await expect(page.locator('aside')).toContainText('my note')

  const saved = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PGN', exact: true }).last().click()
  const stream = await (await saved).createReadStream()
  let pgn = ''
  for await (const part of stream) pgn += part
  expect(pgn).toContain('my note')
  expect(pgn).toContain('2. f4')
  if (browserName === 'chromium') {
    await context.grantPermissions(['clipboard-read', 'clipboard-write'])
    await page.getByRole('button', { name: 'FEN', exact: true }).click()
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(await app.fen())
  }
  await app.button('analysis.remove').click()
  await expect(page.locator('aside')).not.toContainText('my note')
})

test('opening books and the human model answer', async ({ app, page }) => {
  await settle(app)
  await app.open('/analysis')
  await app.button('book.title').click()
  await expect(page.locator('aside')).toContainText(/e4/)
  await page.locator('aside').getByRole('button', { name: /e4/ }).first().click()
  await expect.poll(() => app.fen()).not.toBe(START)
  await app.button('human.title').click()
  await expect(page.locator('aside')).toContainText(/%/, { timeout: 40_000 })
  await app.fits()
})

test('nonsense is refused with a reason', async ({ app, page }) => {
  await settle(app)
  await app.open('/analysis')
  await app.button('analysis.load').click()
  await page.locator('dialog textarea').fill('9/9/hello w - - 0 1')
  await app.button('analysis.open').click()
  await expect(page.locator('dialog [role=alert]')).toBeVisible()
  expect(t('analysis.open')).toBeTruthy()
})
