import { setLocale } from '../src/i18n'
import { expect, info, settle, t, test } from './kit'

test('somebody new starts with the first lesson', async ({ app, page }) => {
  await app.open('/')
  await app.link('home.beginner').click()
  await app.button('hi.firstLesson').click()
  await expect(page).toHaveURL(/#\/learn\/board/)
  await expect(page.locator('.lesson')).toBeVisible()
})

test('the level test ends with a rating and a plan', async ({ app, page }) => {
  test.setTimeout(150_000)
  await app.open('/welcome')
  await page.locator('input').first().fill('Sami')
  await page.locator('.choices button').nth(2).click()
  await app.button('hi.testStart').click()
  const steps = page.locator('.test [role=progressbar]')
  for (let done = 1; done <= 18; done++) {
    await expect(steps).toHaveAttribute('aria-valuenow', String(done), { timeout: 15_000 })
    await expect(app.button('test.unknown')).toBeEnabled()
    if (done % 4 === 3) {
      await app.button('test.unknown').click()
      continue
    }
    while ((await steps.getAttribute('aria-valuenow')) === String(done) && (await app.button('test.unknown').isEnabled())) {
      await app.turn()
      const fen = await app.fen()
      const uci = done > 10 ? await app.best(6) : await app.best(12)
      expect(Object.keys(info(fen).dests)).toContain(uci.slice(0, 2))
      await app.move(uci)
      await expect.poll(() => app.fen()).not.toBe(fen)
      await page.waitForTimeout(500)
    }
  }
  const rating = page.locator('.rating')
  await expect(rating).toHaveText(/^\D*\d[\d.,\s]{2,}\D*$/)
  await page.locator('a.btn.primary').click()
  await expect(page.locator('.plan li').first()).toBeVisible()
  await expect(page.locator('.plan')).toContainText('Sami')
  await page.locator('.plan a.btn.primary').click()
  await expect(page.locator('.boardroom, .lesson, main h1').first()).toBeVisible()
})

test('settings change the board and survive a restart', async ({ app, page }) => {
  await settle(app)
  await app.open('/settings')
  await page.locator('.segmented [lang=fr]').click()
  setLocale('fr')
  await app.button('settings.theme.light').click()
  await page.locator('.swatches button').nth(2).click()
  await page.locator('.sets button').nth(1).click()
  await app.button('settings.notation.letters').click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
  await expect(app.button('settings.theme.light')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.sets button').nth(1)).toHaveAttribute('aria-pressed', 'true')
  await expect(app.button('settings.notation.letters')).toHaveAttribute('aria-pressed', 'true')
  await app.open('/learn')
  await app.fits()
})

test('a backup carries everything to an empty device', async ({ app, page }) => {
  await settle(app, 1700)
  await app.open('/settings')
  const saved = page.waitForEvent('download')
  await app.button('settings.export').click()
  const file = await (await saved).path()
  await app.button('settings.erase').click()
  await page.locator('dialog .btn.danger').click()
  await expect(page.locator('.hero h1')).toHaveText(t('home.title'))
  await app.open('/settings')
  await page.locator('input[type=file]').setInputFiles(file)
  await page.locator('dialog .btn.primary').click()
  await expect(page.locator('input[autocomplete=nickname]')).toHaveValue('Sami')
  await expect(page.getByText(t('settings.imported'))).toBeVisible()
  await app.open('/')
  await expect(page.locator('.plan')).toContainText('Sami')
})
