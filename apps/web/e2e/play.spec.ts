import { expect, settle, t, test } from './kit'

test('a game: moves, hint, take-back, resignation and review', async ({ app, page }) => {
  await settle(app)
  await app.open('/play')
  await page.getByRole('radio').first().click()
  await app.button('white').click()
  await app.button('play.start').click()
  const plies = page.locator('.moves button')
  for (let i = 0; i < 6; i++) {
    await expect(app.button('hint')).toBeEnabled()
    await app.move(await app.best(8))
    await expect(plies).toHaveCount(i * 2 + 2, { timeout: 20_000 })
  }
  await app.button('hint').click()
  await expect(page.locator('.cg-shapes g').first()).toBeAttached()
  await app.button('play.takeBack').click()
  await expect(plies).toHaveCount(10)
  await app.button('play.resign').click()
  await page.locator('dialog .btn.danger').click()
  await app.link('play.review').click()

  await expect(page.locator('.graph, svg[role=img]').first()).toBeVisible({ timeout: 60_000 })
  await app.button('review.moves').click()
  await page.locator('aside').getByRole('button').filter({ hasText: /1|e4|d4/ }).first().click()
  await page.locator('aside').getByRole('link', { name: t('nav.analysis') }).click()
  await expect(page).toHaveURL(/#\/analysis\?game=/)
})

test('a human-like bot answers and the clock runs', async ({ app, page }) => {
  await settle(app)
  await app.open('/play')
  await page.getByRole('radio').nth(5).click()
  await app.button('white').click()
  await page.locator('.chip.num').nth(1).click()
  await app.button('play.start').click()
  await app.move('e2e4')
  await expect(page.locator('.moves button')).toHaveCount(2, { timeout: 30_000 })
  await expect(page.locator('.boardroom time, .boardroom .clock').first()).toHaveText(/\d:\d\d/)
})

test('the board plays from any position and promotes', async ({ app, page }) => {
  await settle(app)
  await app.open(`/play?fen=${encodeURIComponent('8/P6k/8/8/8/8/7K/8 w - - 0 1')}`)
  await app.button('white').click()
  await app.button('play.start').click()
  await app.move('a7a8q')
  await expect(page.locator('.moves button').first()).toContainText('a8=')
  expect(await app.fen()).toMatch(/^Q/)
  expect(t('play.start')).toBeTruthy()
})
