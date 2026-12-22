import { LOCALES, setLocale, t } from '../src/i18n'
import { expect, settle, test } from './kit'

const PAGES = [
  '/', '/learn', '/learn/board', '/puzzles', '/puzzles/train', '/puzzles/review', '/puzzles/rush?mode=rush3', '/play', '/games', '/analysis',
  '/insights', '/profile', '/openings', '/openings/italian', '/openings/review', '/endgames', '/endgames/mate-queen', '/models', '/models/opera',
  '/tools', '/tools/coordinates', '/tools/vision', '/tools/editor', '/tools/clock', '/tools/elo', '/tools/glossary', '/about', '/settings', '/welcome', '/nowhere',
]

for (const lang of LOCALES) {
  test(`every page opens in ${lang}`, async ({ app, page }) => {
    await settle(app)
    await app.open('/settings')
    await page.locator(`.segmented [lang="${lang}"]`).click()
    setLocale(lang)
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.locator('html')).toHaveAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr')
    for (const path of PAGES) {
      await test.step(path, async () => {
        await app.open(path)
        const h1 = page.locator('h1').first()
        await expect.soft(h1, path).toBeVisible({ timeout: 7000 })
        await app.fits()
        const text = await page.locator('#app').innerText()
        // A key instead of its translation, a hole or a value that is not one.
        expect(text, path).not.toMatch(/\b(nav|home|puzzle|play|lesson|open|end|model|tools|dia|me|award|hi|test|settings|plan|skill|grade)\.[a-z]\w*\b|\{\w+\}|\bundefined\b|\bNaN\b|\[object/)
      })
    }
  })
}

test('the menu leads to every section', async ({ app, page, isMobile }) => {
  await settle(app)
  const links = ['/learn', '/puzzles', '/play', '/games', '/insights', '/openings', '/endgames', '/models', '/analysis', '/tools', '/profile', '/settings', '/about']
  for (const to of links) {
    if (isMobile && !['/learn', '/puzzles', '/play'].includes(to)) await page.locator('.tabs button').click()
    await page.locator(`a[href="#${to}"]:visible`).last().click()
    await expect(page).toHaveURL(new RegExp(`#${to}$`))
    await expect(page.locator('h1').first()).toBeVisible()
  }
})

test('the reading guide explains the board, moves and engine', async ({ app, page }) => {
  await settle(app)
  await app.open('/tools')
  await page.locator('.read').click()
  const dialog = page.locator('dialog[open]')
  await expect(dialog).toBeVisible()
  for (const tab of await dialog.locator('.segmented button').all()) {
    await tab.click()
    await expect(dialog.locator('.stack').first()).not.toBeEmpty()
  }
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
})

test('an unknown address offers a way back', async ({ app, page }) => {
  await app.open('/nowhere')
  await page.locator('main a.btn').first().click()
  await expect(page).toHaveURL(/#\/$/)
  await expect(page.locator('h1').first()).toHaveText(t('home.title'))
})
