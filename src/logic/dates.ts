/** Calendar days are plain "YYYY-MM-DD" strings in the phone's own time zone. */
const pad = (n: number) => String(n).padStart(2, '0')

export function toDay(t: number | Date): string {
  const d = new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
/** Noon avoids every daylight-saving edge. */
export function dayToDate(day: string): Date {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export function addDays(day: string, n: number): string {
  const d = dayToDate(day)
  d.setDate(d.getDate() + n)
  return toDay(d)
}
export function daysBetween(a: string, b: string): number {
  return Math.round((dayToDate(b).getTime() - dayToDate(a).getTime()) / 86_400_000)
}
export const weekday = (day: string) => dayToDate(day).getDay()

/** Six or fewer weeks, Sunday first; null = cell outside the month. month is 0-based. */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(year, month, 1, 12)
  const total = new Date(year, month + 1, 0, 12).getDate()
  const cells: (string | null)[] = Array(first.getDay()).fill(null)
  for (let d = 1; d <= total; d++) cells.push(`${year}-${pad(month + 1)}-${pad(d)}`)
  while (cells.length % 7) cells.push(null)
  return cells
}

export function isDay(s: unknown): s is string {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && toDay(dayToDate(s)) === s
}

const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-US', o)
const F = {
  short: fmt({ weekday: 'short', month: 'short', day: 'numeric' }),
  long: fmt({ weekday: 'long', month: 'long', day: 'numeric' }),
  month: fmt({ month: 'long', year: 'numeric' }),
  day: fmt({ month: 'short', day: 'numeric' }),
  monthYear: fmt({ month: 'short', year: 'numeric' }),
  withYear: fmt({ month: 'short', day: 'numeric', year: 'numeric' }),
}
export const fmtShort = (day: string) => F.short.format(dayToDate(day))
export const fmtLong = (day: string) => F.long.format(dayToDate(day))
export const fmtMonth = (y: number, m: number) => F.month.format(new Date(y, m, 1, 12))
export const fmtDay = (day: string) => F.day.format(dayToDate(day))
export const fmtMonthYear = (day: string) => F.monthYear.format(dayToDate(day))
/** "Dec 13 – 19" or "Dec 27 – Jan 2" */
export function fmtWeek(start: string): string {
  const end = addDays(start, 6)
  return `${fmtDay(start)} – ${start.slice(0, 7) === end.slice(0, 7) ? Number(end.slice(8)) : fmtDay(end)}`
}
export const fmtYear = (day: string) => F.withYear.format(dayToDate(day))
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export function fmtRelative(day: string, today: string): string {
  const n = daysBetween(day, today)
  if (n === 0) return 'Today'
  if (n === 1) return 'Yesterday'
  if (n > 1 && n < 7) return `${n} days ago`
  return n < 300 && n > 0 ? fmtShort(day) : fmtYear(day)
}
