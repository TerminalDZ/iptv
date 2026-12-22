import { expect, info, settle, test } from './kit'

test('everything works without a network after the first visit', async ({ app, page, context }) => {
  test.setTimeout(150_000)
  await settle(app)
  await app.open('/settings')
  // The service worker takes over and fetches all files. From the next visit on it
  // also adds the isolation headers, so the engine may use several threads.
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: 40_000 }).toBe(true)
  await page.reload()
  await expect.poll(() => page.evaluate(() => crossOriginIsolated).catch(() => false), { timeout: 10_000 }).toBe(true)
  await expect.poll(
    () => page.evaluate(async () => {
      const keys = await (await caches.open('firzan')).keys()
      return keys.filter((k) => /engine|puzzles|maia|lessons|openings/.test(k.url)).length
    }),
    { timeout: 60_000 },
  ).toBeGreaterThan(60)
  await expect.poll(() => page.evaluate(async () => {
    const source = await (await fetch('sw.js')).text()
    const files = Object.keys(JSON.parse(/const FILES = (\{.*\})/.exec(source)![1]!))
    return files.length - (await (await caches.open('firzan')).keys()).length
  }), { timeout: 60_000 }).toBe(0)

  await context.setOffline(true)
  await page.reload()
  for (const path of ['/', '/learn/board', '/openings/italian', '/puzzles/train', '/analysis']) {
    await app.open(path)
    await expect(page.locator('h1, .lesson').first()).toBeVisible()
  }
  await expect(page.locator('aside .card').first()).toContainText(/\d[.,]\d/, { timeout: 30_000 })
  await app.open('/puzzles/train')
  await app.turn()
  expect(Object.keys(info(await app.fen()).dests).length).toBeGreaterThan(0)
})
