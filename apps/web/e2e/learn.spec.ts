import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Lesson, LessonStep } from '../src/content/lessons'
import { type App, expect, line, settle, t, test } from './kit'

const dir = join(import.meta.dirname, '../dist/data/content/lessons')
const lessons = readdirSync(dir).filter((f) => f.endsWith('.json')).map((f) => JSON.parse(readFileSync(join(dir, f), 'utf8')) as Lesson)

// Enough lessons to meet every kind of step; `LESSONS=all` plays each one.
function sample(): Lesson[] {
  if (process.env.LESSONS === 'all') return lessons
  if (process.env.LESSONS) return lessons.filter((l) => process.env.LESSONS!.split(',').includes(l.id))
  const kinds = new Set(lessons.flatMap((l) => l.steps.map((s) => s.type)))
  const chosen = new Set<Lesson>()
  for (const kind of kinds) {
    if (![...chosen].some((l) => l.steps.some((s) => s.type === kind))) chosen.add([...lessons].sort((a, b) => a.steps.length - b.steps.length).find((l) => l.steps.some((s) => s.type === kind))!)
  }
  return [...chosen]
}

const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]] as const
const LINES = { R: [[1, 0], [-1, 0], [0, 1], [0, -1]], B: [[1, 1], [1, -1], [-1, 1], [-1, -1]] } as const

/** The shortest walk over all stars, found the way a learner would: by trying. */
function walk(step: Extract<LessonStep, { type: 'collect' }>): string[] {
  const men = new Map<string, string>()
  step.fen.split(' ')[0]!.split('/').forEach((row, y) => {
    let x = 0
    for (const c of row) {
      if (/\d/.test(c)) x += Number(c)
      else men.set('abcdefgh'[x++]! + (8 - y), c)
    }
  })
  const kind = men.get(step.piece)!.toUpperCase()
  men.delete(step.piece)
  const at = (x: number, y: number) => (x < 0 || y < 0 || x > 7 || y > 7 ? '' : 'abcdefgh'[x]! + (y + 1))
  const reach = (from: string) => {
    const [x, y] = ['abcdefgh'.indexOf(from[0]!), Number(from[1]) - 1]
    const out: string[] = []
    const add = (to: string) => (to && !men.has(to) ? out.push(to) : 0)
    if (kind === 'N') for (const [a, b] of KNIGHT) add(at(x + a, y + b))
    if (kind === 'K') for (const [a, b] of [...LINES.R, ...LINES.B]) add(at(x + a, y + b))
    if (kind === 'P') {
      if (add(at(x, y + 1)) && y === 1) add(at(x, y + 2))
    }
    for (const [a, b] of [...(kind === 'R' || kind === 'Q' ? LINES.R : []), ...(kind === 'B' || kind === 'Q' ? LINES.B : [])]) {
      for (let i = 1; i < 8 && add(at(x + a * i, y + b * i)); i++);
    }
    return out
  }
  const queue: [string, string[], string[]][] = [[step.piece, [], []]]
  const seen = new Set<string>()
  for (const [from, got, way] of queue) {
    if (got.length === step.targets.length) return way
    for (const to of reach(from)) {
      const next = step.targets.includes(to) && !got.includes(to) ? [...got, to].sort() : got
      if (seen.has(to + next)) continue
      seen.add(to + next)
      queue.push([to, next, [...way, from + to]])
    }
  }
  throw new Error('no way over all stars')
}

const next = (app: App) => app.button('continue')

const solve: { [K in LessonStep['type']]: (app: App, step: Extract<LessonStep, { type: K }>) => Promise<void> } = {
  async text() {},
  async demo(app) {
    const more = app.button('lesson.nextMove')
    while (!(await next(app).isVisible())) {
      if (await more.isVisible()) await more.click({ timeout: 1500 }).catch(() => {})
      await app.page.waitForTimeout(150)
    }
  },
  async move(app, step) {
    const plies = line(step.fen, step.solution.join(' '))
    for (let i = 0; i < plies.length; i += 2) {
      await app.move(plies[i]!.uci)
      const shown = plies[Math.min(i + 1, plies.length - 1)]!.fen
      await expect.poll(() => app.fen(), { message: 'the move and its answer are on the board' }).toBe(shown)
    }
  },
  async quiz(app, step) {
    const { locale, pick } = await import('../src/i18n')
    const plain = (s: string) => s.replace(/\*\*|\[\[|\]\]/g, '').trim()
    // Options are shuffled; those without moves in them can be found by text.
    const right = plain(pick(step.options.find((o) => o.correct)!.text))
    const options = app.page.locator('.options button')
    expect(locale.value).toBeTruthy()
    const n = await options.count()
    for (let i = 0; i < n && !(await next(app).isVisible()); i++) {
      const button = options.nth(i)
      if (n === step.options.length && !/\[\[/.test(JSON.stringify(step.options)) && (await button.innerText()).trim() !== right) continue
      await button.click()
      await app.page.waitForTimeout(60)
    }
  },
  async squares(app, step) {
    for (const s of step.answer) await app.square(s)
  },
  async collect(app, step) {
    const way = walk(step)
    expect(way.length).toBe(step.par)
    for (const m of way) await app.move(m)
  },
  async practice(app, step) {
    for (let i = 0; i < step.count; i++) await puzzle(app)
  },
  async play(app) {
    for (let i = 0; i < 80 && !(await next(app).isVisible()); i++) {
      const back = app.button('play.takeBack')
      if (await back.isVisible()) {
        await back.click()
        continue
      }
      await expect(app.page.getByText(t('play.yourMove')).or(next(app)).or(back).first()).toBeVisible()
      if (!(await app.page.getByText(t('play.yourMove')).isVisible())) continue
      const before = await app.fen()
      await app.move(await app.best(15))
      await expect.poll(() => app.fen()).not.toBe(before)
    }
  },
}

async function puzzle(app: App) {
  const over = app.button('puzzle.next').or(next(app))
  const hint = app.button('hint')
  await expect(hint).toBeEnabled()
  const tried: Record<string, string[]> = {}
  while (!(await over.isVisible())) {
    const before = await app.fen()
    const best = await app.best(14, (tried[before] ??= []))
    tried[before]!.push(best)
    await app.move(best)
    // The board answers or takes the move back; either way it asks again.
    await expect.poll(() => app.fen()).not.toBe(before)
    await expect.poll(async () => (await over.isVisible()) || (await app.can('hint')), { timeout: 8000 }).toBe(true)
  }
  if (await app.button('puzzle.next').isVisible()) await app.button('puzzle.next').click()
}

for (const lesson of sample()) {
  test(`lesson ${lesson.id}`, async ({ app, page }) => {
    test.setTimeout(240_000)
    await app.open(`/learn/${lesson.id}`)
    for (const [i, step] of lesson.steps.entries()) {
      await test.step(`${i + 1} ${step.type}`, async () => {
        await expect(page.locator('.lesson .steps')).toHaveAttribute('aria-label', t('lesson.stepOf', { n: i + 1, total: lesson.steps.length }))
        await app.fits()
        await solve[step.type](app, step as never)
        await expect(next(app)).toBeVisible()
        await next(app).click()
      })
    }
    await expect(page.locator('.end h1')).toHaveText(t('lesson.done'))
    await app.open('/learn')
    await expect(page.locator(`a[href="#/learn/${lesson.id}"]`).first()).toBeAttached()
  })
}

test('a wrong move is explained and can be taken back', async ({ app, page }) => {
  const lesson = lessons.find((l) => l.steps[0]!.type !== 'play' && l.steps.some((s) => s.type === 'move' && !s.told && s.solution.length === 1 && l.steps.indexOf(s) < 3))!
  const at = lesson.steps.findIndex((s) => s.type === 'move')
  const step = lesson.steps[at] as Extract<LessonStep, { type: 'move' }>
  await app.open(`/learn/${lesson.id}`)
  for (let i = 0; i < at; i++) {
    await solve[lesson.steps[i]!.type](app, lesson.steps[i] as never)
    await next(app).click()
  }
  const { info } = await import('./kit')
  const wrong = Object.entries(info(step.fen).dests).flatMap(([a, l]) => l.map((b) => a + b)).find((m) => {
    const good = [step.solution[0], ...(step.alts ?? [])].some((s) => s!.startsWith(m))
    return !good && info(line(step.fen, m)[0]!.fen).status !== 'checkmate' && !/[18]$/.test(m)
  })!
  await app.move(wrong)
  await app.button('lesson.tryAgain').click()
  await expect.poll(() => app.fen()).toBe(step.fen)
  await app.button('hint').click()
  await app.move(step.solution[0]!)
  await expect(next(app)).toBeVisible()
  expect(app.problems).toEqual([])
  await page.reload()
  await expect(page.locator('.lesson .steps')).toHaveAttribute('aria-label', t('lesson.stepOf', { n: at + 1, total: lesson.steps.length }))
})

test('the academy opens the next lesson and finds others', async ({ app, page }) => {
  await settle(app)
  await app.open('/learn')
  await page.locator('input[type=search], .search input').first().fill('zzzz')
  await expect(page.locator('a[href^="#/learn/"]')).toHaveCount(0)
  await page.locator('input[type=search], .search input').first().fill('')
  await page.locator('a[href^="#/learn/"]:visible').first().click()
  await expect(page.locator('.lesson')).toBeVisible()
})
