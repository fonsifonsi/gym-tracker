import type { ScheduleEntry } from '../types'
import { daysBetween, weekday } from './dates'

export type DayColor = 'green' | 'red' | null

export interface CalendarInput {
  trained: Set<string>
  scheduleLog: ScheduleEntry[]
  redGap: number
  today: string
}

/**
 * green: trained that day.
 * red, rotation: the redGap-th day in a row without training, and every day after it until the next workout.
 *   Days before the very first workout never count.
 * red, fixed days: a planned day that was skipped.
 * Today is never red: there is still time to train.
 */
export function dayColor(day: string, input: CalendarInput): DayColor {
  const { trained, scheduleLog, redGap, today } = input
  if (trained.has(day)) return 'green'
  if (day >= today) return null
  const entry = scheduleLog.filter((e) => e.from <= day).at(-1)
  if (entry?.mode === 'weekdays') return entry.days.includes(weekday(day)) ? 'red' : null
  const last = lastTrainedBefore(day, trained)
  return last && daysBetween(last, day) >= redGap ? 'red' : null
}

function lastTrainedBefore(day: string, trained: Set<string>): string | null {
  let best: string | null = null
  for (const t of trained) if (t < day && (!best || t > best)) best = t
  return best
}

/** Full rest days between the last workout and today (0 when trained today or yesterday). */
export function restDays(trained: Set<string>, today: string): number | null {
  if (trained.has(today)) return 0
  const last = lastTrainedBefore(today, trained)
  return last ? daysBetween(last, today) - 1 : null
}

export function monthColors(days: string[], input: CalendarInput): Record<string, DayColor> {
  return Object.fromEntries(days.map((d) => [d, dayColor(d, input)]))
}
