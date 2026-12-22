// Translations without a library: every message is one [en, fr, ar] triple, so
// a missing language is a type error rather than a surprise at run time.
import { computed, ref } from 'vue'
import { app } from './app'
import { coach } from './coach'
import { features } from './features'
import { growth } from './growth'
import { library } from './library'
import { study } from './study'
import { toolbox } from './toolbox'

export const LOCALES = ['en', 'fr', 'ar'] as const
export type Locale = (typeof LOCALES)[number]
export type Triple = readonly [en: string, fr: string, ar: string]
/** Text authored per language, as in the lesson files. */
export type Localized = Record<Locale, string>

const messages = { ...app, ...features, ...study, ...library, ...growth, ...toolbox, ...coach }
export type MessageKey = keyof typeof messages
export type Params = Record<string, string | number>

export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', fr: 'Français', ar: 'العربية' }
/** Algerian Arabic formatting: Western digits, day-month-year dates. */
const TAGS: Record<Locale, string> = { en: 'en-GB', fr: 'fr-FR', ar: 'ar-DZ' }

export const locale = ref<Locale>('en')
export const tag = computed(() => TAGS[locale.value])
export const isRtl = computed(() => locale.value === 'ar')

export function setLocale(next: Locale) {
  locale.value = next
  if (typeof document === 'undefined') return
  document.documentElement.lang = next
  document.documentElement.dir = next === 'ar' ? 'rtl' : 'ltr'
}

export const has = (key: string): key is MessageKey => key in messages

function template(key: MessageKey): string {
  const triple = messages[key] as Triple | undefined
  return triple?.[LOCALES.indexOf(locale.value)] ?? key
}

const fill = (text: string, params: Params) =>
  text.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name]
    return typeof value === 'number' ? number(value) : (value ?? `{${name}}`)
  })

export function t(key: MessageKey, params: Params = {}): string {
  return polish(fill(template(key), params))
}

const FORMS: Record<Locale, Intl.LDMLPluralRule[]> = {
  en: ['one', 'other'],
  fr: ['one', 'other'],
  ar: ['zero', 'one', 'two', 'few', 'many', 'other'],
}

/** Plural message: forms separated by `|` in the order of {@link FORMS}. */
export function tn(key: MessageKey, n: number, params: Params = {}): string {
  const forms = template(key).split('|')
  const rule = new Intl.PluralRules(tag.value).select(n)
  const index = Math.max(0, FORMS[locale.value].indexOf(rule))
  return polish(fill((forms[index] ?? forms.at(-1)!).trim(), { n, ...params }))
}

/** Moves inside Arabic text keep their own direction, else `1.e4` turns round. */
const isolate = (text: string) =>
  text.replace(/[0-9A-Za-z][0-9A-Za-z.+#=\-…!? ]*[0-9A-Za-z+#=!?]/g, (run) => (/[A-Za-z]/.test(run) && /\d\.|\s/.test(run) ? `\u2066${run}\u2069` : run))

export const pick = (text: Localized) =>
  locale.value === 'ar' ? isolate(text.ar || text.en) : text[locale.value] || text.en

const PIECES: Record<string, Triple> = {
  K: ['the king', 'le roi', 'الملك'],
  Q: ['the queen', 'la dame', 'الوزير'],
  R: ['the rook', 'la tour', 'الرخ'],
  B: ['the bishop', 'le fou', 'الفيل'],
  N: ['the knight', 'le cavalier', 'الحصان'],
  P: ['the pawn', 'le pion', 'البيدق'],
}
export const pieceName = (letter: string) =>
  PIECES[letter.toUpperCase()]?.[LOCALES.indexOf(locale.value)] ?? letter

/** Joins list items the way the language does. */
export const list = (items: string[]) =>
  new Intl.ListFormat(tag.value, { type: 'conjunction' }).format(items)

/** Grammar that a template cannot know in advance: contractions. */
function polish(text: string): string {
  if (locale.value === 'fr') {
    return text
      .replace(/\b([Dd])e le /g, '$1u ')
      .replace(/\b([Dd])e les /g, '$1es ')
      .replace(/(^|[\s(])à le /g, '$1au ')
      .replace(/(^|[\s(])À le /g, '$1Au ')
      .replace(/(^|[\s(])à les /g, '$1aux ')
  }
  if (locale.value === 'ar') return text.replace(/(^|\s)ل ال/g, '$1لل')
  return text
}

export const number = (n: number, digits = 0) =>
  new Intl.NumberFormat(tag.value, { maximumFractionDigits: digits, useGrouping: Math.abs(n) >= 10000 }).format(n)
export const percent = (n: number, digits = 0) =>
  new Intl.NumberFormat(tag.value, { style: 'percent', maximumFractionDigits: digits }).format(n / 100)
export const date = (ms: number, options: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }) =>
  new Intl.DateTimeFormat(tag.value, options).format(ms)
export const relativeDay = (days: number) =>
  new Intl.RelativeTimeFormat(tag.value, { numeric: 'auto' }).format(days, 'day')
