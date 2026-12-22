// What a person at the board can do: look, tap squares, press buttons.
import { test as base, expect, type Locator, type Page } from '@playwright/test'
import { setLocale, t, type Locale } from '../src/i18n'

export { expect, t }
// @ts-expect-error plain JavaScript shared with the maintenance scripts
const chess = await import('../../../scripts/lib/chess.mjs')
export const START: string = chess.START
export const info = chess.info as (fen: string) => { turn: 'white' | 'black'; status: string | null; dests: Record<string, string[]> }
export const line = chess.line as (fen: string, moves: string) => { uci: string; san: string; fen: string }[]

interface Fixtures {
  app: App
}

export class App {
  private engine: { search(fen: string, o: { depth: number; lines?: number }): Promise<{ pv: string; cp: number | null; mate: number | null }[]>; quit(): void } | undefined
  readonly problems: string[] = []
  constructor(readonly page: Page) {
    page.on('pageerror', (e) => this.problems.push(`${e.name}: ${e.message}\n${e.stack}`))
    page.on('console', (m) => {
      if (['error', 'warning'].includes(m.type())) this.problems.push(`${m.text()} (${m.type()}, ${m.location().url}:${m.location().lineNumber})`)
    })
  }

  /** Opens a page of the app; `#/` routes need no reload in between. */
  async open(path: string) {
    const here = () => this.page.url().split('#')[1]?.split('?')[0]
    const old = here()
    if (old) await this.page.locator('main > :not([role=status])').first().evaluate((e) => e.setAttribute('data-old', ''), null, { timeout: 5000 }).catch(() => {})
    await this.page.goto(`./#${path}`)
    // The next page has replaced the last one.
    if (old && old !== here()) await expect(this.page.locator('[data-old]')).toHaveCount(0)
    await expect(this.page.locator('main, .welcome, .test').first()).toBeVisible()
  }

  button = (key: Parameters<typeof t>[0], params = {}) => this.page.getByRole('button', { name: t(key, params), exact: true })
  link = (key: Parameters<typeof t>[0], params = {}) => this.page.getByRole('link', { name: t(key, params), exact: true })
  /** Whether a button is there and can be pressed right now. */
  can = async (key: Parameters<typeof t>[0]) =>
    this.button(key).first().isEnabled({ timeout: 300 }).catch(() => false)
  get coach() {
    return this.page.locator('.bubble').first()
  }
  /** The button that leads on, in every exercise. */
  get onward() {
    return this.page.locator('aside .btn.primary').first()
  }

  private get board() {
    return this.page.locator('.boardroom .cg-wrap, .welcome .cg-wrap, .test .cg-wrap').first()
  }
  async fen(): Promise<string> {
    const label = await this.board.getAttribute('aria-label')
    return /\S+\/\S+ [wb] \S+ \S+ \d+ \d+/.exec(label ?? '')?.[0] ?? ''
  }
  async side(): Promise<'white' | 'black'> {
    return (await this.board.evaluate((e) => e.classList.contains('orientation-black'))) ? 'black' : 'white'
  }

  /** Waits until the board accepts a move. */
  async turn() {
    await expect(this.page.locator('.board-box:not(.still)').first()).toBeVisible()
  }

  async square(name: string) {
    const board = this.board.locator('cg-board')
    // Phones keep the board on top; scrolling would move it under the finger.
    await this.page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }))
    const box = (await board.boundingBox())!
    const size = box.width / 8
    let x = 'abcdefgh'.indexOf(name[0]!)
    let y = 8 - Number(name[1])
    if ((await this.side()) === 'black') [x, y] = [7 - x, 7 - y]
    await this.page.mouse.click(box.x + (x + 0.5) * size, box.y + (y + 0.5) * size)
  }
  async move(uci: string) {
    await this.square(uci.slice(0, 2))
    await this.square(uci.slice(2, 4))
    if (uci[4]) await this.page.locator('.promo button').nth('qnrb'.indexOf(uci[4])).click({ timeout: 5000 })
  }

  /**
   * The strongest move of the position on the board that has not been tried in vain.
   * `way` is the position with the moves that led to it, for exercises where a
   * third repetition counts.
   */
  async best(depth = 14, tried: string[] = [], way?: string): Promise<string> {
    this.engine ??= new chess.Engine()
    const found = await this.engine!.search(way ?? (await this.fen()), { depth, lines: tried.length + 1 })
    return found.map((x) => x.pv.split(' ')[0]!).find((m) => !tried.includes(m))!
  }

  /** Plays an exercise against the engine until `done` shows; returns the best moves that were refused. */
  async playOut(done: Locator, depth = 16): Promise<string[]> {
    const yours = this.page.getByText(t('play.yourMove'), { exact: true })
    const back = this.button('play.takeBack')
    const start = await this.fen()
    const way: string[] = []
    const tried: Record<string, string[]> = {}
    const slips: string[] = []
    let now = start
    for (let i = 0; i < 90 && !(await done.isVisible()); i++) {
      await expect(yours.or(done).or(back).first()).toBeVisible()
      if (await back.isVisible()) {
        await back.click()
        await expect(yours).toBeVisible()
        now = await this.fen()
        const last = way.pop()!
        ;(tried[now] ??= []).push(last)
        slips.push(`${last} in ${now}`)
      }
      if (!(await yours.isVisible())) continue
      const fen = await this.fen()
      if (fen !== now) {
        const replies = Object.entries(info(now).dests).flatMap(([from, to]) => to.flatMap((x) => [`${from}${x}`, ...'qnrb'.split('').map((p) => `${from}${x}${p}`)]))
        way.push(replies.find((uci) => {
          try {
            return line(now, uci)[0]?.fen === fen
          } catch {
            return false
          }
        })!)
      }
      const move = await this.best(depth, tried[fen], `${start} moves ${way.join(' ')}`)
      await this.move(move)
      way.push(move)
      now = line(fen, move)[0]!.fen
      await expect.poll(() => this.fen()).not.toBe(fen)
    }
    return slips
  }

  async fits() {
    // Something may slide in for a moment; what counts is that it all fits then.
    await expect.poll(() => this.page.evaluate(() => {
      const root = document.documentElement
      return Math.max(0, root.scrollWidth - root.clientWidth)
    }), `${this.page.url()} scrolls sideways`).toBe(0)
  }
  close() {
    this.engine?.quit()
  }
}

export const test = base.extend<Fixtures>({
  app: async ({ page, locale }, use) => {
    setLocale((locale ?? 'en').slice(0, 2) as Locale)
    const app = new App(page)
    await use(app)
    app.close()
    expect(app.problems).toEqual([])
  },
})

/** Opens the app as somebody who has been here before. */
export async function settle(app: App, stated = 1000) {
  await app.open('/')
  await app.page.evaluate(async (stated) => {
    const request = indexedDB.open('firzan')
    const db = await new Promise<IDBDatabase>((resolve) => (request.onsuccess = () => resolve(request.result)))
    const change = db.transaction('kv', 'readwrite')
    change.objectStore('kv').put({ onboarded: true, stated, name: 'Sami' }, 'profile')
    await new Promise((resolve) => (change.oncomplete = resolve))
    db.close()
  }, stated)
  await app.page.reload()
  await expect(app.page.locator('.plan h1')).toBeVisible()
}
