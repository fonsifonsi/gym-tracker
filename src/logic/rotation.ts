import type { Routine, ScheduleEntry, ScheduleMode } from '../types'
import { addDays, weekday } from './dates'

export const inOrder = (routines: Routine[]) => [...routines].sort((a, b) => a.order - b.order)

/** The routine that is up. A missing pointer (deleted routine) falls back to the first one. */
export function nextInRotation(routines: Routine[], pointer: string | null): Routine | null {
  const list = inOrder(routines)
  return list.find((r) => r.id === pointer) ?? list[0] ?? null
}

/** After finishing a routine the pointer moves to the one behind it, also when it was picked out of order. */
export function pointerAfter(routines: Routine[], finishedId: string | null, pointer: string | null): string | null {
  const list = inOrder(routines)
  const i = list.findIndex((r) => r.id === finishedId)
  if (i < 0) return nextInRotation(routines, pointer)?.id ?? null
  return list[(i + 1) % list.length].id
}

/** Deleting the routine that is up hands the turn to the one behind it. */
export function pointerAfterDelete(routines: Routine[], deletedId: string, pointer: string | null): string | null {
  const left = routines.filter((r) => r.id !== deletedId)
  if (!left.length) return null
  if (pointer !== deletedId) return nextInRotation(left, pointer)!.id
  return pointerAfter(routines, deletedId, pointer)
}

export interface UpNext { routine: Routine; reason: 'rotation' | 'today' | 'later'; day?: string }

/** What the big button on Today offers. */
export function upNext(
  routines: Routine[], mode: ScheduleMode, pointer: string | null, today: string, doneTodayIds: (string | null)[],
): UpNext | null {
  if (mode === 'rotation') {
    const routine = nextInRotation(routines, pointer)
    return routine && { routine, reason: 'rotation' }
  }
  const list = inOrder(routines)
  for (let i = 0; i <= 7; i++) {
    const day = addDays(today, i)
    const routine = list.find((r) => r.days.includes(weekday(day)) && !(i === 0 && doneTodayIds.includes(r.id)))
    if (routine) return { routine, reason: i === 0 ? 'today' : 'later', day }
  }
  return null
}

export const plannedDays = (routines: Routine[]) => [...new Set(routines.flatMap((r) => r.days))].sort()

/** Adds today's schedule to the log. One entry per day, and none when nothing changed. */
export function logSchedule(log: ScheduleEntry[], mode: ScheduleMode, routines: Routine[], today: string): ScheduleEntry[] {
  const days = mode === 'weekdays' ? plannedDays(routines) : []
  const before = log.filter((e) => e.from < today)
  const last = before.at(-1)
  if (last && last.mode === mode && last.days.join() === days.join()) return before
  return [...before, { from: today, mode, days }]
}
