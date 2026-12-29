import type { Draft, Routine, Session, Settings } from '../types'
import { addDays, weekday } from './dates'
import { inOrder, nextInRotation } from './rotation'
import { draftFromRoutine } from './workout'

/** Ready-made workouts for the widgets, in the order they come up, so they can start one while this app is closed. */
export function nativeQueue(routines: Routine[], sessions: Session[], s: Pick<Settings, 'mode' | 'nextRoutineId'>, today: string, now: number): { day: string | null; draft: Draft }[] {
  const list = inOrder(routines)
  const make = (r: Routine) => draftFromRoutine(r, sessions, now)
  if (s.mode === 'rotation') {
    const i = Math.max(0, list.findIndex((r) => r.id === nextInRotation(routines, s.nextRoutineId)?.id))
    return [...list.slice(i), ...list.slice(0, i)].map((r) => ({ day: null, draft: make(r) }))
  }
  const done = sessions.filter((x) => x.date === today).map((x) => x.routineId)
  return Array.from({ length: 14 }, (_, i) => addDays(today, i)).flatMap((day, i) =>
    list.filter((r) => r.days.includes(weekday(day)) && !(i === 0 && done.includes(r.id))).map((r) => ({ day, draft: make(r) })))
}
