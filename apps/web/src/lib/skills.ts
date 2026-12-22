import { skillThemes } from '@/core/chess'
import type { Skill } from '@/core/types'

let byTheme: Map<string, Skill[]> | undefined

/** Skills a puzzle trains, judged by its themes. */
export function skillsOf(themes: string[]): Skill[] {
  if (!byTheme) {
    byTheme = new Map()
    for (const [skill, list] of Object.entries(skillThemes()) as [Skill, string[]][]) {
      // These two are measured in games, not in puzzles.
      if (skill === 'time_management' || skill === 'conversion') continue
      for (const theme of list) byTheme.set(theme, [...(byTheme.get(theme) ?? []), skill])
    }
  }
  return [...new Set(themes.flatMap((x) => byTheme!.get(x) ?? []))]
}
