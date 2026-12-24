import { CONFIG } from '../config'
import type { Exercise, Muscle, Session, SleepNight } from '../types'
import { MUSCLES } from '../types'
import { addDays } from './dates'
import { gradeNight } from './sleep'

export type ByMuscle = Record<Muscle, number>
export const zero = () => Object.fromEntries(MUSCLES.map(([k]) => [k, 0])) as ByMuscle

/** Every checked set, once per muscle it trains, with how much of a set it counts for. */
export function eachSet(sessions: Session[], get: (id: string) => Exercise | undefined, use: (m: Muscle, share: number, at: number, s: Session) => void) {
  for (const s of sessions)
    for (const e of s.exercises) {
      const ex = get(e.exerciseId)
      if (!ex) continue
      for (const set of e.sets) {
        if (!set.done) continue
        const at = set.doneAt ?? s.endedAt
        const k = set.kind === 'drop' ? CONFIG.dropSetShare : 1
        ex.primary.forEach((m) => use(m, k, at, s))
        ex.secondary.forEach((m) => use(m, k * CONFIG.secondaryMuscleShare, at, s))
      }
    }
}

/** Sets per muscle in the last 7 days. A helper muscle counts for half a set. */
export function weeklySets(sessions: Session[], get: (id: string) => Exercise | undefined, now: number): ByMuscle {
  const out = zero()
  const from = now - CONFIG.setsWindowDays * 86_400_000
  eachSet(sessions, get, (m, share, at) => { if (at >= from && at <= now) out[m] += share })
  return out
}

/** How much last night (and a little of the night before) raises fatigue. 1 = no change. */
export function sleepFactor(nights: SleepNight[], today: string): number {
  const f = CONFIG.fatigue
  const factor = (day: string) => {
    const n = nights.find((x) => x.date === day)
    if (!n) return 1
    return { good: 1, okay: f.sleepOkay, bad: f.sleepBad, 'very bad': f.sleepVeryBad }[gradeNight(n)]
  }
  return factor(today) + (factor(addDays(today, -1)) - 1) * f.previousNightShare
}

/** 0 = fresh, 1 = beat up. Sleep only changes muscles that were trained. */
export function fatigue(sessions: Session[], get: (id: string) => Exercise | undefined, nights: SleepNight[], now: number, today: string): ByMuscle {
  const load = zero()
  const f = CONFIG.fatigue
  eachSet(sessions, get, (m, share, at) => {
    const hours = (now - at) / 3_600_000
    if (hours >= 0 && hours < f.fadeHours) load[m] += share * (1 - hours / f.fadeHours)
  })
  const k = sleepFactor(nights, today)
  for (const [m] of MUSCLES) load[m] = Math.min(1, (load[m] / f.fullSets) * k)
  return load
}
