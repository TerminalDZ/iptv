// What a person at the board can do: look, tap squares, press buttons.
import { test as base, expect, type Page } from '@playwright/test'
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

  /** The strongest move of the position on the board that has not been tried in vain. */
  async best(depth = 14, tried: string[] = []): Promise<string> {
    this.engine ??= new chess.Engine()
    const found = await this.engine!.search(await this.fen(), { depth, lines: tried.length + 1 })
    return found.map((x) => x.pv.split(' ')[0]!).find((m) => !tried.includes(m))!
  }

  async fits() {
    const wide = await this.page.evaluate(() => {
      const root = document.documentElement
      return root.scrollWidth > root.clientWidth ? `${root.scrollWidth} > ${root.clientWidth}` : ''
    })
    expect(wide, `${this.page.url()} scrolls sideways`).toBe('')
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
