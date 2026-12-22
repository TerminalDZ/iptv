import type { Note } from '@/core/types'
import { has, list, pieceName, t } from '@/i18n'

/** Marks notation inside running text; the Rich component renders it. */
export const san = (move: string) => `[[${move}]]`

/** Turns a note from the Rust core into a sentence. */
export function noteText(note: Note): string {
  if (!has(note.key)) return ''
  const raw = note.params ?? {}
  const params: Record<string, string | number> = {}
  for (const [name, value] of Object.entries(raw)) {
    if (name === 'pieces') params[name] = list([...value].map(pieceName))
    else if (name.startsWith('piece')) params[name] = pieceName(value)
    else if (name === 'n') params[name] = Number(value)
    else if (name === 'why') params[name] = noteText({ key: value, params: { ...raw, move: raw.move ?? '' } })
    else params[name] = san(value)
  }
  return t(note.key, params)
}

export const notesText = (notes: Note[], limit = 3) =>
  notes.map(noteText).filter(Boolean).slice(0, limit).join(' ')
