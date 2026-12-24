import { CONFIG } from '../config'
import type { Exercise, Muscle, Session, SleepNight, WorkSet } from '../types'
import { type ByMuscle, eachSet, zero } from './body'
import { addDays, weekday } from './dates'
import { gradeNight, nightMinutes } from './sleep'
import { countSets, fmtNum, minutesOf } from './workout'

const P = CONFIG.progress
type Get = (id: string) => Exercise | undefined

/** Weeks run Sunday to Saturday, like the calendar. */
export const weekStart = (day: string) => addDays(day, -weekday(day))

/** Epley: weight × (1 + reps / 30). One rep is the weight itself. null = this set says nothing about it. */
export function estimateMax(s: Pick<WorkSet, 'weight' | 'reps'>): number | null {
  if (!s.weight || !s.reps || s.reps > P.estimateMaxReps) return null
  return s.reps === 1 ? s.weight : s.weight * (1 + s.reps / 30)
}

/** What "stronger" means for an exercise. */
export type Metric = 'max' | 'weight' | 'reps' | 'time'
const value: Record<Metric, (s: WorkSet) => number | null> = {
  max: estimateMax,
  weight: (s) => s.weight || null,
  reps: (s) => s.reps || null,
  time: (s) => s.reps || null,
}
export interface Point { date: string; at: number; sessionId: string; value: number; set: WorkSet }
export interface Lift { metric: Metric; workouts: number; points: Point[] }

/** The metric that fits most workouts with this exercise. Body-weight moves never get an estimate: the lifted body is unknown. */
export function pickMetric(ex: Pick<Exercise, 'bw' | 'timed'> | undefined, workouts: WorkSet[][]): Metric {
  if (ex?.timed) return 'time'
  const most = (fits: (s: WorkSet) => boolean) => workouts.filter((w) => w.some(fits)).length * 2 >= workouts.length
  if (!ex?.bw && most((s) => estimateMax(s) !== null)) return 'max'
  return most((s) => !!s.weight) ? 'weight' : 'reps'
}

/** One point per workout, the best set of that day, oldest first. */
export function liftOf(id: string, ex: Pick<Exercise, 'bw' | 'timed'> | undefined, sessions: Session[]): Lift {
  const rows = sessions
    .map((s) => ({ s, sets: s.exercises.filter((e) => e.exerciseId === id).flatMap((e) => e.sets).filter((x) => x.done) }))
    .filter((r) => r.sets.length)
    .sort((a, b) => a.s.startedAt - b.s.startedAt)
  const metric = pickMetric(ex, rows.map((r) => r.sets))
  const points: Point[] = []
  for (const { s, sets } of rows) {
    let best: Point | null = null
    for (const set of sets) {
      const v = value[metric](set)
      if (v !== null && (!best || v > best.value)) best = { date: s.date, at: s.startedAt, sessionId: s.id, value: v, set }
    }
    if (best) points.push(best)
  }
  return { metric, workouts: rows.length, points }
}

/** Every exercise ever done. */
export function allLifts(sessions: Session[], get: Get): Map<string, Lift> {
  const by = new Map<string, Session[]>()
  for (const s of sessions) for (const id of new Set(s.exercises.map((e) => e.exerciseId))) by.set(id, [...(by.get(id) ?? []), s])
  return new Map([...by].map(([id, list]) => [id, liftOf(id, get(id), list)]))
}

export function fmtValue(v: number, metric: Metric): string {
  if (metric === 'time') return `${Math.round(v)} s`
  if (metric === 'reps') return `${Math.round(v)} ${Math.round(v) === 1 ? 'rep' : 'reps'}`
  return `${metric === 'max' ? Math.round(v) : fmtNum(v)} lb`
}

/** The exercises done in most workouts since `from`, with their points from then on. */
export function topLifts(lifts: Map<string, Lift>, from: string, count: number = P.topLifts): { id: string; metric: Metric; points: Point[] }[] {
  return [...lifts]
    .map(([id, l]) => ({ id, metric: l.metric, points: l.points.filter((p) => p.date >= from) }))
    .filter((l) => l.points.length)
    .sort((a, b) => b.points.length - a.points.length || b.points.at(-1)!.at - a.points.at(-1)!.at)
    .slice(0, count)
}

/** The heaviest set for each rep count that was really done, fewest reps first. The earliest day wins a tie. */
export function repBests(id: string, sessions: Session[]): { reps: number; weight: number; date: string }[] {
  const best = new Map<number, { reps: number; weight: number; date: string }>()
  for (const s of [...sessions].sort((a, b) => a.startedAt - b.startedAt))
    for (const e of s.exercises) if (e.exerciseId === id)
      for (const { done, weight, reps } of e.sets)
        if (done && weight && reps && weight > (best.get(reps)?.weight ?? 0)) best.set(reps, { reps, weight, date: s.date })
  return [...best.values()].sort((a, b) => a.reps - b.reps)
}

/** Sets per muscle for the last weeks, oldest first. The last one is the week of `today`. */
export function setsByWeek(sessions: Session[], get: Get, today: string, weeks: number = P.weeks): { start: string; sets: ByMuscle }[] {
  const out = Array.from({ length: weeks }, (_, i) => ({ start: addDays(weekStart(today), (i - weeks + 1) * 7), sets: zero() }))
  const at = new Map(out.map((w) => [w.start, w.sets]))
  eachSet(sessions, get, (m: Muscle, share, _at, s) => { const w = at.get(weekStart(s.date)); if (w) w[m] += share })
  return out
}

export interface Best { id: string; metric: Metric; value: number; before: number; date: string }
export interface Week { start: string; workouts: number; sets: number; minutes: number; sleep: number | null; nights: number; bests: Best[] }
export function weekSummary(start: string, sessions: Session[], nights: SleepNight[], lifts: Map<string, Lift>): Week {
  const inside = (day: string) => day >= start && day < addDays(start, 7)
  const list = sessions.filter((s) => inside(s.date))
  const slept = nights.filter((n) => inside(n.date))
  const bests: Best[] = []
  for (const [id, { metric, points }] of lifts) {
    const before = points.filter((p) => p.date < start), now = points.filter((p) => inside(p.date))
    // The first time ever is a start, not a new best.
    if (!before.length || !now.length) continue
    const old = Math.max(...before.map((p) => p.value))
    const top = now.reduce((a, b) => (b.value > a.value ? b : a))
    if (top.value > old + 1e-9) bests.push({ id, metric, value: top.value, before: old, date: top.date })
  }
  return {
    start, workouts: list.length,
    sets: list.reduce((n, s) => n + countSets(s.exercises).done, 0),
    minutes: list.reduce((n, s) => n + minutesOf(s), 0),
    sleep: slept.length ? slept.reduce((n, x) => n + nightMinutes(x), 0) / slept.length : null,
    nights: slept.length,
    bests: bests.sort((a, b) => b.value / b.before - a.value / a.before),
  }
}

export interface SleepEffect {
  good: { workouts: number; change: number | null }
  other: { workouts: number; change: number | null }
  /** workouts still needed after good and after other nights */
  missing: [number, number]
}
/** Each lift against your own last few times of it, averaged per workout, then split by the night before. In percent. */
export function sleepEffect(sessions: Session[], nights: SleepNight[], lifts: Map<string, Lift>): SleepEffect {
  const night = new Map(nights.map((n) => [n.date, n]))
  const perSession = new Map<string, number[]>()
  for (const { points } of lifts.values())
    points.forEach((p, i) => {
      if (i < P.compareWith) return
      const usual = points.slice(i - P.compareWith, i).reduce((n, x) => n + x.value, 0) / P.compareWith
      perSession.set(p.sessionId, [...(perSession.get(p.sessionId) ?? []), (p.value / usual - 1) * 100])
    })
  const groups: Record<'good' | 'other', number[]> = { good: [], other: [] }
  for (const s of sessions) {
    const n = night.get(s.date), diffs = perSession.get(s.id)
    if (n && diffs) groups[gradeNight(n) === 'good' ? 'good' : 'other'].push(mean(diffs))
  }
  const side = (l: number[]) => ({ workouts: l.length, change: l.length ? mean(l) : null })
  const need = (l: number[]) => Math.max(0, P.minWorkoutsEach - l.length)
  return { good: side(groups.good), other: side(groups.other), missing: [need(groups.good), need(groups.other)] }
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

/** Round axis steps that cover the values, so the labels are clean numbers. */
export function axis(min: number, max: number, want = 3): { lo: number; hi: number; ticks: number[] } {
  if (max - min < 1e-9) { const pad = Math.max(1, Math.abs(max) * 0.05); min -= pad; max += pad }
  const raw = (max - min) / want
  const base = 10 ** Math.floor(Math.log10(raw))
  const step = Math.max(1, base * [1, 2, 5, 10].find((k) => k * base >= raw - 1e-9)!)
  const lo = Math.max(0, Math.floor(min / step) * step), hi = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100)
  return { lo, hi: ticks.at(-1)!, ticks }
}
