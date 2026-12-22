import { type App, expect, settle, t, test } from './kit'

const LOST = `[Event "Club"]
[Site "?"]
[Date "2026.03.14"]
[White "Sami"]
[Black "Nadia"]
[WhiteElo "1020"]
[BlackElo "1055"]
[Result "0-1"]
[TimeControl "600+5"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Nd4 4. Nxe5 Qg5 5. Nxf7 Qxg2 6. Rf1 Qxe4+ 7. Be2 Nf3# 0-1`

/** The sites' answers in the shape their documentation gives. */
async function sites(app: App) {
  const pgn = `[Event "Live Chess"]\n[Site "Chess.com"]\n[Date "2026.03.02"]\n[White "SamiDZ"]\n[Black "other"]\n[Result "1-0"]\n[WhiteElo "912"]\n[BlackElo "905"]\n[TimeControl "600"]\n[UTCDate "2026.03.02"]\n[UTCTime "18:01:12"]\n[Link "https://www.chess.com/game/live/123456"]\n\n1. e4 {[%clk 0:09:58.1]} 1... e5 {[%clk 0:09:57]} 2. Qh5 {[%clk 0:09:50]} 2... Ke7 {[%clk 0:09:40]} 3. Qxe5# {[%clk 0:09:45]} 1-0`
  const player = (username: string, rating: number) => ({ username, rating, result: 'win', '@id': '' })
  const game = { url: 'https://www.chess.com/game/live/123456', uuid: 'aaaa-bbbb', pgn, end_time: 1772474400, time_class: 'rapid', time_control: '600', rules: 'chess', rated: true, white: player('SamiDZ', 912), black: player('other', 905) }
  await app.page.route('https://api.chess.com/**', (route) => {
    const url = route.request().url()
    const json = url.endsWith('/games/archives') ? { archives: ['https://api.chess.com/pub/player/samidz/games/2026/02', 'https://api.chess.com/pub/player/samidz/games/2026/03'] }
      : url.endsWith('/2026/03') ? { games: [{ ...game, uuid: 'x', rules: 'chess960' }, game] }
      : url.endsWith('/2026/02') ? { games: [] }
      : url.endsWith('/stats') ? { chess_rapid: { last: { rating: 912, date: 1, rd: 40 }, record: { win: 30, loss: 28, draw: 2 } }, fide: 0 } : null
    return json ? route.fulfill({ json, headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } }) : route.fulfill({ status: 404, json: {} })
  })
  await app.page.route('https://lichess.org/api/**', (route) => {
    const headers = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' }
    if (route.request().url().includes('/api/user/')) return route.fulfill({ headers, json: { id: 'sami', perfs: { blitz: { games: 210, rating: 1404, rd: 50 }, puzzle: { games: 900, rating: 1900 } } } })
    const one = { id: 'q7ZvsdUF', rated: true, variant: 'standard', speed: 'blitz', perf: 'blitz', createdAt: 1772400000000, status: 'resign', winner: 'black', players: { white: { user: { name: 'someone', id: 'someone' }, rating: 1420 }, black: { user: { name: 'Sami', id: 'sami' }, rating: 1404 } }, opening: { eco: 'B01', name: 'Scandinavian Defense', ply: 2 }, moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5 Nf3 Nf6', clock: { initial: 180, increment: 2, totalTime: 260 }, clocks: [18003, 18003, 18100, 18100, 18000, 18000, 17000, 17500] }
    return route.fulfill({ headers, contentType: 'application/x-ndjson', body: `${JSON.stringify(one)}\n${JSON.stringify({ ...one, id: 'aaaaaaaa', variant: 'atomic' })}\n` })
  })
}

test('a pasted game is reviewed, its mistakes practised, then deleted', async ({ app, page }) => {
  test.setTimeout(150_000)
  await settle(app)
  await app.open('/games')
  await app.button('import.other').click()
  await page.locator('textarea').fill(LOST)
  await page.locator('textarea').locator('xpath=ancestor::form').getByRole('button').click()
  const row = page.locator('.list li')
  await expect(row).toHaveCount(1)
  await expect(row).toContainText('Nadia')
  await row.locator('a').first().click()
  if (await page.getByText(t('review.whoAreYou')).isVisible()) await page.locator('.chip', { hasText: 'Sami' }).click()
  const graph = page.locator('.graph')
  await expect(graph).toBeVisible({ timeout: 80_000 })
  await expect(graph.locator('i').first()).toBeAttached()

  // The losing capture has its explanation.
  await app.button('review.moves').click()
  await page.getByRole('button', { name: /xf7/ }).click()
  await expect(page.locator('.graded')).toContainText(new RegExp([t('grade.mistake'), t('grade.blunder')].join('|')))
  await expect(app.coach).not.toBeEmpty()

  await page.locator('aside .btn.primary').first().click()
  await app.move(await app.best(12))
  await expect(app.button('next')).toBeVisible({ timeout: 20_000 })
  await app.button('next').click()
  await app.button('review.retryStop').click()
  await app.fits()

  await app.open('/games')
  await expect(row.locator('.acc b')).toHaveText(/\d/)
  await row.getByRole('button', { name: t('delete') }).click()
  await page.locator('dialog .btn.danger').click()
  await expect(row).toHaveCount(0)
})

test('games come in from Chess.com and Lichess', async ({ app, page }) => {
  await settle(app)
  await sites(app)
  await app.open('/games')
  await page.locator('form input').first().fill('SamiDZ')
  await page.locator('form .btn.primary').click()
  const rows = page.locator('.list li')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('SamiDZ')
  await expect(rows.first()).toContainText(t('win'))
  await expect(rows.first()).toContainText('Chess.com')

  await app.button('import.title').click()
  await page.getByRole('button', { name: 'Lichess', exact: true }).click()
  await page.locator('form input').first().fill('sami')
  await page.locator('form .btn.primary').click()
  await expect(rows).toHaveCount(2)
  await expect(page.locator('.list')).toContainText('Lichess')
  await expect(page.locator('.list .win')).toHaveCount(2)
  // The diagnosis reads them once they have been reviewed.
  await app.open('/insights')
  await page.locator('main .btn').first().click()
  await expect(page.locator('main')).toContainText(/%/, { timeout: 80_000 })
  await app.fits()
})

test('a Lichess address works in both fields', async ({ app, page }) => {
  await settle(app)
  await sites(app)
  await app.open('/games')
  await app.button('import.other').click()
  await page.locator('textarea').fill(' https://lichess.org/q7ZvsdUF/black#12 ')
  await page.locator('textarea').locator('xpath=ancestor::form').getByRole('button').click()
  const rows = page.locator('.list li')
  await expect(rows).toHaveCount(1)
  await expect(rows.first()).toContainText('someone')

  await app.button('import.title').click()
  await app.button('import.other').click()
  const link = page.locator('input[inputmode=url]')
  await link.fill('https://www.chess.com/game/live/123456')
  await link.press('Enter')
  await expect(page.getByRole('alert')).toHaveText(t('import.error.link'))
  await link.fill('lichess.org/q7ZvsdUF')
  await link.press('Enter')
  await expect(page.getByRole('alert')).toHaveCount(0)
  // The same game is not kept twice.
  await expect(rows).toHaveCount(1)
})

test('an unknown player gets a clear answer', async ({ app, page }) => {
  await settle(app)
  await page.route('https://api.chess.com/**', (route) => route.fulfill({ status: 404, json: {}, headers: { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin' } }))
  await app.open('/games')
  await page.locator('form input').first().fill('nobody-here')
  await page.locator('form .btn.primary').click()
  await expect(page.getByRole('alert')).toHaveText(t('import.error.user'))
  // The browser itself reports the failed request.
  app.problems.length = 0
})

test('a rating from another site starts the test', async ({ app, page }) => {
  await sites(app)
  await app.open('/welcome')
  await page.locator('.choices button').nth(2).click()
  await page.locator('.site input').fill('SamiDZ')
  await page.locator('.site form .btn, .site .btn').last().click()
  await expect(page.locator('.good')).toHaveText(/1,?1\d\d|1198/)
})
