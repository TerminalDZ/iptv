import { expect, settle, t, test } from './kit'

test('coordinates count hits and misses', async ({ app, page }) => {
  await settle(app)
  await app.open('/tools/coordinates')
  await page.locator('aside .btn.primary').click()
  const points = page.locator('.points')
  for (let i = 0; i < 4; i++) {
    await app.square((await page.locator('.call b').innerText()).trim())
    await expect(points).toHaveText(String(i + 1))
  }
  await app.fits()
})

test('the editor builds a position and hands it on', async ({ app, page }) => {
  await settle(app)
  await app.open('/tools/editor')
  await app.button('edit.clear').click()
  for (const [piece, square] of [['K', 'e1'], ['k', 'e8'], ['P', 'e2'], ['q', 'd8']] as const) {
    await page.locator(`.tray button[aria-label="${piece}"]`).click()
    await app.square(square)
  }
  await expect(page.locator('input.input').first()).toHaveValue(/^3qk3\/8\/8\/8\/8\/8\/4P3\/4K3 w/)
  await page.locator('aside a.btn.primary').click()
  await expect(page).toHaveURL(/#\/analysis/)
  await expect.poll(() => app.fen()).toContain('3qk3/8/8/8/8/8/4P3/4K3 w')
})

test('the clock hands over, pauses and resumes', async ({ app, page }) => {
  await settle(app)
  await app.open('/tools/clock')
  await page.locator('.presets button').first().click()
  await page.locator('.btn.primary').click()
  const times = () => page.locator('.time').allInnerTexts()
  await page.locator('.half').first().dispatchEvent('pointerdown')
  await expect.poll(async () => (await times())[1]).toBe('0:58')
  expect((await times())[0]).toBe('1:00')
  await page.locator('.middle .btn').first().click()
  const still = await times()
  await page.waitForTimeout(1300)
  expect(await times()).toEqual(still)
})

test('the calculator and the dictionary answer', async ({ app, page }) => {
  await settle(app)
  await app.open('/tools/elo')
  await page.locator('input[type=number], .input').nth(0).fill('1500')
  await page.locator('input[type=number], .input').nth(1).fill('1500')
  await expect(page.locator('main')).toContainText(/0[.,]5/)
  await app.open('/tools/glossary')
  await page.locator('.page-head input').fill('zugzwang')
  await expect(page.locator('dt')).toHaveCount(1)
  expect(t('tools.glossary')).toBeTruthy()
})

test('moves are followed without seeing them', async ({ app, page }) => {
  await settle(app)
  await app.open('/tools/vision')
  await page.locator('.btn.primary').first().click()
  await expect(page.locator('.ask')).toBeVisible()
  await app.square('a1')
  await expect(page.locator('aside .btn.primary')).toBeVisible()
  await page.locator('aside .btn.primary').click()
  await expect(page.locator('.ask')).toBeVisible()
})

test('a tap counts for the right square after the board has moved', async ({ app, page }) => {
  await settle(app)
  await app.open('/analysis')
  await app.turn()
  await app.move('e2e4')
  await expect.poll(() => app.fen()).toContain('4P3')
  // Text above the board grows: no scroll, no resize, but every square lies lower.
  await page.locator('.board-box').first().evaluate((e) => void (e.style.marginTop = '70px'))
  await app.move('e7e5')
  await expect.poll(() => app.fen()).toContain('4p3/4P3')
})
