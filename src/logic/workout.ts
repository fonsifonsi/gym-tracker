import { CONFIG } from '../config'
import type { Draft, Exercise, Routine, Session, SessionExercise, WorkSet } from '../types'
import { toDay } from './dates'

export const uid = () => (globalThis.crypto?.randomUUID?.() ?? `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`)

/** The checked sets of the most recent finished workout that has this exercise. */
export function lastSets(sessions: Session[], exerciseId: string, before = Infinity): WorkSet[] | null {
  let best: { at: number; sets: WorkSet[] } | null = null
  for (const s of sessions) {
    if (s.startedAt >= before || (best && s.startedAt <= best.at)) continue
    const sets = s.exercises.filter((e) => e.exerciseId === exerciseId).flatMap((e) => e.sets).filter((x) => x.done)
    if (sets.length) best = { at: s.startedAt, sets }
  }
  return best?.sets ?? null
}

/** Drop sets come back next time. "To failure" does not: that is how a set went, not a plan. */
const keepKind = (s: WorkSet | undefined): Pick<WorkSet, 'kind'> => (s?.kind === 'drop' ? { kind: 'drop' } : {})

/** Set i starts from set i of last time. Extra sets copy the last one, and drop sets that followed the last set come along. Never done before: empty weight, target reps. */
export function prefillSets(count: number, targetReps: number, last: WorkSet[] | null): WorkSet[] {
  let n = count
  while (n > 0 && n < CONFIG.maxSets && last?.[n]?.kind === 'drop') n++
  return Array.from({ length: n }, (_, i) => {
    const from = last?.[Math.min(i, last.length - 1)]
    return { id: uid(), weight: from?.weight ?? null, reps: from?.reps ?? targetReps, done: false, ...keepKind(last?.[i]) }
  })
}

export function draftFromRoutine(r: Routine, sessions: Session[], now: number): Draft {
  return {
    ...blank(now, r.name, r.id, r.cover),
    exercises: r.items.map((it) => ({
      id: uid(), exerciseId: it.exerciseId, sets: prefillSets(it.sets, it.reps, lastSets(sessions, it.exerciseId)),
    })),
  }
}
/** Repeat: the same exercises, sets and numbers as that workout, all unchecked. */
export function draftFromSession(s: Session, now: number): Draft {
  return {
    ...blank(now, s.name, s.routineId, s.cover),
    exercises: s.exercises.map((e) => ({
      id: uid(), exerciseId: e.exerciseId,
      sets: e.sets.map((x) => ({ id: uid(), weight: x.weight, reps: x.reps, done: false, ...keepKind(x) })),
    })),
  }
}
export function blank(now: number, name = 'Workout', routineId: string | null = null, cover = 0): Draft {
  return { id: uid(), date: toDay(now), startedAt: now, updatedAt: now, name, routineId, cover, exercises: [], rest: null }
}
/** Open a finished workout again to correct it. */
export function draftForEdit(s: Session, now: number): Draft {
  const { endedAt, ...rest } = structuredClone(s)
  return { ...rest, updatedAt: now, rest: null, editing: { endedAt } }
}

/** Unchecked sets are dropped, and so are exercises left without any set. */
export function finishDraft(d: Draft, now: number): Session {
  const { updatedAt: _u, rest: _r, editing, ...base } = d
  const exercises = d.exercises.map((e) => ({ ...e, sets: e.sets.filter((s) => s.done) })).filter((e) => e.sets.length)
  return { ...base, exercises, endedAt: editing ? editing.endedAt : endTime(d, now) }
}
/** A workout left open for hours ended with its last checked set. */
function endTime(d: Draft, now: number): number {
  if (now - d.startedAt < CONFIG.staleWorkoutHours * 3_600_000) return now
  const last = Math.max(0, ...d.exercises.flatMap((e) => e.sets.map((s) => (s.done && s.doneAt) || 0)))
  return last || now
}

export function countSets(ex: SessionExercise[]): { done: number; total: number } {
  const sets = ex.flatMap((e) => e.sets)
  return { done: sets.filter((s) => s.done).length, total: sets.length }
}

export type Trend = { dir: 'up' | 'down' | 'same'; diff: number } | null
/** Compare one number with the same set last time. null = nothing to compare with. */
export function trend(now: number | null, before: number | null | undefined): Trend {
  if (now === null || before === null || before === undefined) return null
  const diff = Math.round((now - before) * 100) / 100
  return { dir: diff > 0 ? 'up' : diff < 0 ? 'down' : 'same', diff: Math.abs(diff) }
}

/** Same set last time. A drop set is only compared with a drop set. */
export function setTrend(s: WorkSet, before: WorkSet | undefined, field: 'weight' | 'reps'): Trend {
  if (!before || (s.kind === 'drop') !== (before.kind === 'drop')) return null
  return trend(s[field], before[field])
}

/** "135.5", "1,25" or "" typed by the user. Returns undefined when it is not a usable number. */
export function parseNumber(text: string, whole = false): number | null | undefined {
  const t = text.trim().replace(',', '.')
  if (t === '') return null
  if (!/^\d*\.?\d*$/.test(t) || t === '.') return undefined
  const n = Number(t)
  if (!Number.isFinite(n) || n > 9999) return undefined
  return whole ? Math.round(n) : Math.round(n * 100) / 100
}
export const fmtNum = (n: number) => String(Math.round(n * 100) / 100)
export function stepWeight(weight: number | null, step: number): number {
  return Math.max(0, Math.round(((weight ?? 0) + step) * 100) / 100)
}

export function fmtSet(s: Pick<WorkSet, 'weight' | 'reps'>, ex?: Pick<Exercise, 'bw' | 'timed'>): string {
  const reps = s.reps === null ? '–' : ex?.timed ? `${s.reps}s` : String(s.reps)
  if (!s.weight) return ex?.bw || s.weight === null ? (ex?.timed ? reps : `${reps} reps`) : `0 × ${reps}`
  return ex?.bw ? `+${fmtNum(s.weight)} × ${reps}` : `${fmtNum(s.weight)} × ${reps}`
}

export const KIND_TEXT = { drop: 'drop', fail: 'failure' } as const

/** Total weight moved in lb. Timed sets have no reps, so they are left out. */
export function volume(ex: SessionExercise[], isTimed: (id: string) => boolean): number {
  return ex.reduce((sum, e) => isTimed(e.exerciseId) ? sum : sum + e.sets.reduce((t, s) => t + (s.done ? (s.weight ?? 0) * (s.reps ?? 0) : 0), 0), 0)
}

export function fmtClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds))
  const h = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(mm).padStart(2, '0')}:${ss}` : `${mm}:${ss}`
}
export const minutesOf = (s: Session) => Math.max(1, Math.round((s.endedAt - s.startedAt) / 60_000))

export function moveItem<T>(list: T[], from: number, to: number): T[] {
  const out = [...list]
  const [x] = out.splice(from, 1)
  out.splice(Math.max(0, Math.min(out.length, to)), 0, x)
  return out
}
