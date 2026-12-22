/** Local calendar days: `key` for storage, `number` for arithmetic. */
export const DAY = 86_400_000

export function dayKey(ms = Date.now()): string {
  const d = new Date(ms)
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`
}

export function dayNumber(ms = Date.now()): number {
  const d = new Date(ms)
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY)
}

/** Time in fractional days, the unit of the spaced-repetition scheduler. */
export const nowDays = () => Date.now() / DAY
