import { describe, expect, it } from 'vitest'

const files = import.meta.glob<Record<string, Record<string, readonly string[]>>>('../src/i18n/*.ts', { eager: true })
const messages = Object.entries(files)
  .filter(([path]) => !path.endsWith('/index.ts'))
  .flatMap(([path, module]) => Object.values(module).flatMap((group) => Object.entries(group).map(([key, texts]) => ({ key: `${path.split('/').pop()} ${key}`, texts }))))

const placeholders = (s: string) => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join()

describe('every message', () => {
  it('is found', () => expect(messages.length).toBeGreaterThan(600))

  it('exists in English, French and Arabic', () => {
    expect(messages.filter(({ texts }) => texts.length !== 3 || texts.some((x) => !x.trim())).map((m) => m.key)).toEqual([])
  })

  it('is written in its own script', () => {
    // Names such as "Stockfish 19" and pure placeholders stay as they are.
    const wrong = messages.filter(({ texts: [en, fr, ar] }) => /[؀-ۿ]/.test(en! + fr!) || (!/[؀-ۿ]/.test(ar!) && ar !== en))
    expect(wrong.map((m) => m.key)).toEqual([])
  })

  it('keeps its values in each language', () => {
    // Arabic has words of its own for one and two, so {n} may be missing there.
    const strip = (s: string) => placeholders(s).split(',').filter((x) => x !== '{n}').join()
    expect(messages.filter(({ texts }) => new Set(texts.map(strip)).size > 1).map((m) => `${m.key}: ${m.texts.map(placeholders).join(' | ')}`)).toEqual([])
  })
})
