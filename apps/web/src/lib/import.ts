// Brings games in from Chess.com, Lichess and PGN files. The browser talks to
// the public interfaces of those sites directly; there is no server between.
import { loadOpenings, parsePgn, START_FEN } from '@/core/chess'
import type { Color, GameNode, ParsedGame } from '@/core/types'
import type { SavedGame, Source } from '@/stores/games'

export type Speed = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily' | ''
export interface ImportOptions {
  max: number
  speeds: Speed[]
  onProgress?: (found: number) => void
  signal?: AbortSignal
}

/** `code` is a message key under `import.error.`. */
export class ImportError extends Error {
  constructor(readonly code: 'user' | 'limit' | 'network' | 'empty' | 'link' | 'private') {
    super(code)
  }
}

async function request(url: string, init: RequestInit = {}, retries = 2): Promise<Response> {
  let response: Response
  try {
    response = await fetch(url, init)
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    // Rate-limited answers may lack CORS headers and then look like this too.
    if (retries > 0 && navigator.onLine) {
      await new Promise((r) => setTimeout(r, 1500))
      return request(url, init, retries - 1)
    }
    throw new ImportError('network')
  }
  if (response.status === 429 && retries > 0) {
    await new Promise((r) => setTimeout(r, 61_000 / retries))
    return request(url, init, retries - 1)
  }
  if (response.status === 429) throw new ImportError('limit')
  if (response.status === 404 || response.status === 410) throw new ImportError('user')
  if (response.status === 401 || response.status === 403) throw new ImportError('private')
  if (!response.ok) throw new ImportError('network')
  return response
}

/** Time class by expected length of the game, as Lichess defines it. */
export function speedOf(time: [number, number] | null): Speed {
  if (!time) return ''
  const seconds = time[0] + 40 * time[1]
  if (seconds >= 86_400) return 'daily'
  return seconds < 180 ? 'bullet' : seconds < 480 ? 'blitz' : seconds < 1500 ? 'rapid' : 'classical'
}

/** Reads the PGN TimeControl tag: `180+2`, `600`, `1/86400`, `40/7200:3600`. */
export function parseTimeControl(tag?: string): [number, number] | null {
  if (!tag || tag === '-' || tag === '?') return null
  const first = tag.split(':')[0]!
  const daily = /^1\/(\d+)$/.exec(first)
  if (daily) return [Number(daily[1]), 0]
  const m = /^(?:\d+\/)?(\d+)(?:\+(\d+))?$/.exec(first)
  return m ? [Number(m[1]), Number(m[2] ?? 0)] : null
}

function mainline(game: ParsedGame): GameNode[] {
  const out: GameNode[] = []
  for (let level = game.moves; level[0]; level = level[0].children) out.push(level[0])
  return out
}

function parseDate(h: Record<string, string>): number {
  const date = (h.UTCDate ?? h.Date ?? '').replaceAll('.', '-')
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) return /^\d{4}/.test(date) ? Date.UTC(Number(date.slice(0, 4)), 0) : 0
  return Date.parse(`${date}T${/^\d\d:\d\d:\d\d$/.test(h.UTCTime ?? '') ? h.UTCTime : '12:00:00'}Z`) || 0
}

function hash(text: string): string {
  let h = 0xcbf29ce484222325n
  for (let i = 0; i < text.length; i++) h = BigInt.asUintN(64, (h ^ BigInt(text.charCodeAt(i))) * 0x100000001b3n)
  return h.toString(36)
}

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase()
const sideOf = (user: string, white: string, black: string): Color | null =>
  user && same(user, white) ? 'white' : user && same(user, black) ? 'black' : null

export async function fromParsed(game: ParsedGame, user: string, extra: Partial<SavedGame> = {}): Promise<SavedGame> {
  const h = game.headers
  const nodes = mainline(game)
  const moves = nodes.map((n) => n.uci)
  const time = parseTimeControl(h.TimeControl)
  const white = h.White && h.White !== '?' ? h.White : ''
  const black = h.Black && h.Black !== '?' ? h.Black : ''
  const table = await loadOpenings()
  const elo = (x?: string) => (Number(x) > 0 ? Number(x) : null)
  return {
    id: `pgn:${hash([white, black, h.Date, h.Round, moves.join(' ')].join('|'))}`,
    source: 'pgn',
    url: /^https?:/.test(h.Link ?? h.Site ?? '') ? (h.Link ?? h.Site) : undefined,
    date: parseDate(h),
    white, black,
    whiteElo: elo(h.WhiteElo),
    blackElo: elo(h.BlackElo),
    result: (['1-0', '0-1', '1/2-1/2'].includes(game.result) ? game.result : '*') as SavedGame['result'],
    mine: sideOf(user, white, black),
    speed: speedOf(time),
    time,
    opening: game.start_fen === START_FEN ? (table.identify(moves)?.name ?? '') : '',
    startFen: game.start_fen,
    moves,
    clocks: nodes.some((n) => n.clock != null) ? nodes.map((n) => n.clock ?? null) : [],
    reviewed: false,
    ...extra,
  }
}

/** The name that appears in most games of a collection: usually its owner. */
export function likelyOwner(games: ParsedGame[]): string {
  if (games.length < 2) return ''
  const counts = new Map<string, number>()
  for (const g of games) {
    for (const name of [g.headers.White, g.headers.Black]) {
      if (name && name !== '?') counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  const [name, n] = [...counts].sort((a, b) => b[1] - a[1])[0] ?? ['', 0]
  return n > games.length * 0.6 ? name : ''
}

/** `users` are the names the user goes by on the different sites. */
export async function importPgn(text: string, users: string[]): Promise<SavedGame[]> {
  const games = parsePgn(text).filter((g) => g.moves.length > 0)
  if (!games.length) throw new ImportError('empty')
  const appears = (user: string) => games.some((g) => sideOf(user, g.headers.White ?? '', g.headers.Black ?? ''))
  const owner = users.find(appears) ?? likelyOwner(games)
  return Promise.all(games.map((g) => fromParsed(g, owner)))
}

interface ChessComGame {
  url: string
  uuid: string
  pgn?: string
  end_time: number
  time_class: string
  time_control: string
  rules: string
  white: { username: string; rating: number }
  black: { username: string; rating: number }
}

export async function importChessCom(user: string, o: ImportOptions): Promise<SavedGame[]> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(user.trim().toLowerCase())}/games/archives`
  const { archives } = (await (await request(base, { signal: o.signal })).json()) as { archives: string[] }
  const found: SavedGame[] = []
  // The service allows only one request at a time.
  for (const url of archives.reverse()) {
    const month = (await (await request(url, { signal: o.signal })).json()) as { games: ChessComGame[] }
    for (const g of month.games.reverse()) {
      if (g.rules !== 'chess' || !g.pgn) continue
      if (o.speeds.length && !o.speeds.includes(g.time_class as Speed)) continue
      const [parsed] = parsePgn(g.pgn)
      if (!parsed?.moves.length) continue
      found.push(
        await fromParsed(parsed, user, {
          id: `chesscom:${g.uuid || g.url.split('/').at(-1)}`,
          source: 'chesscom',
          url: g.url,
          date: g.end_time * 1000,
          whiteElo: g.white.rating,
          blackElo: g.black.rating,
          speed: g.time_class,
        }),
      )
      if (found.length >= o.max) return found
    }
    o.onProgress?.(found.length)
  }
  if (!found.length) throw new ImportError('empty')
  return found
}

export interface LichessGame {
  id: string
  variant: string
  speed: string
  createdAt: number
  winner?: Color
  status: string
  players: Record<Color, { user?: { name: string }; rating?: number; aiLevel?: number }>
  opening?: { eco: string; name: string }
  moves: string
  clocks?: number[]
  clock?: { initial: number; increment: number }
  initialFen?: string
}

export async function fromLichess(g: LichessGame, user: string): Promise<SavedGame | null> {
  if (!['standard', 'fromPosition'].includes(g.variant) || !g.moves) return null
  const name = (p: LichessGame['players']['white']) => p.user?.name ?? (p.aiLevel ? `Stockfish ${p.aiLevel}` : '')
  const [white, black] = [name(g.players.white), name(g.players.black)]
  const header = g.initialFen ? `[FEN "${g.initialFen}"]\n[SetUp "1"]\n\n` : ''
  const [parsed] = parsePgn(`${header}${g.moves}`)
  if (!parsed?.moves.length) return null
  const unfinished = ['created', 'started', 'aborted', 'noStart', 'unknownFinish'].includes(g.status)
  return fromParsed(parsed, user, {
    id: `lichess:${g.id}`,
    source: 'lichess',
    url: `https://lichess.org/${g.id}`,
    date: g.createdAt,
    white, black,
    whiteElo: g.players.white.rating ?? null,
    blackElo: g.players.black.rating ?? null,
    result: g.winner === 'white' ? '1-0' : g.winner === 'black' ? '0-1' : unfinished ? '*' : '1/2-1/2',
    mine: sideOf(user, white, black),
    speed: g.speed === 'ultraBullet' ? 'bullet' : g.speed === 'correspondence' ? 'daily' : g.speed,
    time: g.clock ? [g.clock.initial, g.clock.increment] : null,
    clocks: g.clocks?.slice(0, g.moves.split(' ').length).map((c) => c / 100) ?? [],
  })
}

const NDJSON = { Accept: 'application/x-ndjson' }

async function* ndjson<T>(response: Response): AsyncGenerator<T> {
  const reader = response.body!.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ''
  for (;;) {
    const { done, value } = await reader.read()
    rest += value ?? ''
    const lines = rest.split('\n')
    rest = done ? '' : lines.pop()!
    for (const line of lines) if (line.trim()) yield JSON.parse(line) as T
    if (done) return
  }
}

export async function importLichess(user: string, o: ImportOptions): Promise<SavedGame[]> {
  const query = new URLSearchParams({ max: String(o.max), clocks: 'true', opening: 'true' })
  const perf = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid', classical: 'classical', daily: 'correspondence', '': '' }
  if (o.speeds.length) query.set('perfType', o.speeds.map((s) => perf[s]).join(','))
  const url = `https://lichess.org/api/games/user/${encodeURIComponent(user.trim())}?${query}`
  const response = await request(url, { headers: NDJSON, signal: o.signal })
  const found: SavedGame[] = []
  for await (const g of ndjson<LichessGame>(response)) {
    const game = await fromLichess(g, user)
    if (game) found.push(game)
    o.onProgress?.(found.length)
  }
  if (!found.length) throw new ImportError('empty')
  return found
}

/** A Lichess game, study or study chapter from its address. */
export async function importLink(link: string, user: string): Promise<SavedGame[]> {
  const path = /^(?:https?:\/\/)?(?:www\.)?lichess\.org\/([^?#]+)/.exec(link.trim())?.[1]
  if (!path) throw new ImportError('link')
  const parts = path.split('/').filter(Boolean)
  if (parts[0] === 'study' && parts[1]) {
    const study = parts.slice(1, 3).join('/')
    const pgn = await (await request(`https://lichess.org/api/study/${study}.pgn`)).text()
    return importPgn(pgn, [user])
  }
  const id = parts.find((p) => /^\w{8}(\w{4})?$/.test(p))?.slice(0, 8)
  if (!id) throw new ImportError('link')
  const response = await request('https://lichess.org/api/games/export/_ids?clocks=true&opening=true', {
    method: 'POST', headers: NDJSON, body: id,
  })
  for await (const g of ndjson<LichessGame>(response)) {
    const game = await fromLichess(g, user)
    if (game) return [game]
  }
  throw new ImportError('empty')
}

export const SOURCE_NAMES: Record<Source, string> = {
  chesscom: 'Chess.com', lichess: 'Lichess', pgn: 'PGN', firzan: 'Firzan',
}

/**
 * Puts a rating on the Lichess scale. Chess.com numbers run lower for the same
 * strength, most of all for beginners and in rapid; near 2500 the two agree.
 * Published comparisons scatter by about 135 points around such a line.
 */
export function onLichessScale(source: Source, speed: string, rating: number): number {
  if (source !== 'chesscom') return rating
  const gap = speed === 'rapid' || speed === 'daily' ? 450 : 330
  return Math.round(rating + Math.max(0, gap * (1 - rating / 2500)))
}

/** The player's rating on another site, taken from the time control they play most. */
export async function siteRating(site: 'chesscom' | 'lichess', user: string): Promise<number | null> {
  const name = encodeURIComponent(user.trim())
  const top = <T extends { games: number }>(list: T[]) => list.filter((p) => p.games >= 5).sort((a, b) => b.games - a.games)[0]
  if (site === 'lichess') {
    const data = (await (await request(`https://lichess.org/api/user/${name}`)).json()) as { perfs?: Record<string, { games: number; rating: number }> }
    return top(['rapid', 'blitz', 'classical', 'bullet'].flatMap((k) => data.perfs?.[k] ?? []))?.rating ?? null
  }
  type Stats = Record<string, { last?: { rating: number }; record?: { win: number; loss: number; draw: number } } | undefined>
  const data = (await (await request(`https://api.chess.com/pub/player/${name.toLowerCase()}/stats`)).json()) as Stats
  const best = top(['rapid', 'blitz', 'bullet', 'daily'].flatMap((speed) => {
    const p = data[`chess_${speed}`]
    return p?.last && p.record ? [{ speed, rating: p.last.rating, games: p.record.win + p.record.loss + p.record.draw }] : []
  }))
  return best ? onLichessScale('chesscom', best.speed, best.rating) : null
}
