import { describe, expect, it } from 'vitest'
import { defaultSettings, parseBackup, toBackup } from '../src/logic/backup'
import { fatigue, weeklySets } from '../src/logic/body'
import { addDays, dayToDate } from '../src/logic/dates'
import { LIBRARY } from '../src/logic/exercises'
import { allLifts, axis, estimateMax, fmtValue, liftOf, pickMetric, repBests, setsByWeek, sleepEffect, topLifts, weekStart, weekSummary } from '../src/logic/progress'
import { draftForEdit, draftFromSession, finishDraft, prefillSets, setTrend } from '../src/logic/workout'
import type { AppData, Session, SetKind, SleepNight, WorkSet } from '../src/types'

let n = 0
const set = (weight: number | null, reps: number | null, kind?: SetKind, done = true): WorkSet => ({ id: `x${n++}`, weight, reps, done, ...(kind && { kind }) })
const S = (date: string, sets: WorkSet[], exerciseId = 'curl--barbell', hour = 18): Session => {
  const at = dayToDate(date).getTime() + (hour - 12) * 3_600_000
  return { id: `s${n++}`, date, startedAt: at, endedAt: at + 3_600_000, name: 'x', routineId: null, cover: 0, exercises: [{ id: 'e', exerciseId, sets }] }
}
const get = (id: string) => LIBRARY.find((e) => e.id === id)
const night = (date: string, bed = '23:00', wake = '07:00', quality: number | null = null): SleepNight => ({ date, bed, wake, quality })

describe('drop sets and failure', () => {
  it('brings drop marks back next time, but not failure marks', () => {
    const last = [set(100, 8), set(100, 6, 'fail'), set(70, 10, 'drop')]
    expect(prefillSets(3, 10, last).map((s) => s.kind)).toEqual([undefined, undefined, 'drop'])
    expect(draftFromSession(S('2026-12-01', last), 0).exercises[0].sets.map((s) => s.kind)).toEqual([undefined, undefined, 'drop'])
  })
  it('keeps drop sets that came after the planned ones, and does not repeat them for extra sets', () => {
    const last = [set(100, 8), set(100, 8), set(70, 10, 'drop'), set(50, 10, 'drop')]
    expect(prefillSets(2, 10, last).map((s) => s.weight)).toEqual([100, 100, 70, 50])
    expect(prefillSets(5, 10, last).map((s) => s.kind)).toEqual([undefined, undefined, 'drop', 'drop', undefined])
    expect(prefillSets(1, 10, last)).toHaveLength(1)
  })
  it('keeps marks when finishing and editing', () => {
    const d = draftForEdit(S('2026-12-01', [set(100, 8, 'fail'), set(70, 8, 'drop')]), 5)
    expect(finishDraft(d, 9).exercises[0].sets.map((s) => s.kind)).toEqual(['fail', 'drop'])
  })
  it('only compares a drop set with a drop set', () => {
    expect(setTrend(set(70, 8, 'drop'), set(100, 8), 'weight')).toBeNull()
    expect(setTrend(set(70, 8, 'drop'), set(65, 8, 'drop'), 'weight')).toEqual({ dir: 'up', diff: 5 })
    expect(setTrend(set(100, 8, 'fail'), set(95, 8), 'weight')).toEqual({ dir: 'up', diff: 5 })
    expect(setTrend(set(100, 8), undefined, 'weight')).toBeNull()
  })
  it('counts a drop set as half a set for muscles and fatigue', () => {
    const now = dayToDate('2026-12-10').getTime()
    const full = [S('2026-12-09', [set(100, 8)])], half = [S('2026-12-09', [set(100, 8, 'drop')])], fail = [S('2026-12-09', [set(100, 8, 'fail')])]
    expect(weeklySets(full, get, now).biceps).toBe(1)
    expect(weeklySets(half, get, now).biceps).toBe(0.5)
    expect(weeklySets(fail, get, now).biceps).toBe(1)
    expect(fatigue(half, get, [], now, '2026-12-10').biceps).toBeCloseTo(fatigue(full, get, [], now, '2026-12-10').biceps / 2)
  })
  it('survives a backup, refuses unknown marks, and still reads backups from before', () => {
    const data: AppData = { exercises: [], routines: [], sessions: [S('2026-12-01', [set(100, 8, 'drop'), set(100, 8)])], sleep: [], settings: defaultSettings(0), draft: null }
    const text = JSON.stringify(toBackup(data, 0))
    expect(parseBackup(text, 0).data.sessions[0].exercises[0].sets.map((s) => s.kind)).toEqual(['drop', undefined])
    expect(() => parseBackup(text.replace('"drop"', '"super"'), 0)).toThrow(/damaged/)
    const old = JSON.parse(text); delete old.data.settings.recapSeen; delete old.data.sessions[0].exercises[0].sets[0].kind
    expect(parseBackup(JSON.stringify(old), 0).data.settings.recapSeen).toBeNull()
  })
})

describe('estimated max and lifts', () => {
  it('uses weight × (1 + reps / 30), the weight itself for one rep, and nothing above 15 reps', () => {
    expect(estimateMax({ weight: 200, reps: 6 })).toBeCloseTo(240)
    expect(estimateMax({ weight: 200, reps: 1 })).toBe(200)
    expect(estimateMax({ weight: 200, reps: 15 })).toBe(300)
    for (const s of [{ weight: 200, reps: 16 }, { weight: null, reps: 5 }, { weight: 0, reps: 5 }, { weight: 100, reps: null }, { weight: 100, reps: 0 }]) expect(estimateMax(s)).toBeNull()
  })
  it('picks what to measure per exercise', () => {
    expect(pickMetric({}, [[set(100, 5)]])).toBe('max')
    expect(pickMetric({}, [[set(100, 20)], [set(100, 25)]])).toBe('weight')
    expect(pickMetric({}, [[set(null, 12)]])).toBe('reps')
    expect(pickMetric({ bw: true }, [[set(null, 12)]])).toBe('reps')
    expect(pickMetric({ bw: true }, [[set(25, 5)], [set(25, 6)], [set(null, 12)]])).toBe('weight')
    expect(pickMetric({ timed: true }, [[set(null, 60)]])).toBe('time')
  })
  it('takes the best checked set of each workout, oldest first', () => {
    const list = [S('2026-12-08', [set(105, 5), set(100, 8)]), S('2026-12-01', [set(100, 5), set(200, 5, undefined, false)])]
    const { points, workouts } = liftOf('curl--barbell', get('curl--barbell'), list)
    expect(workouts).toBe(2)
    expect(points.map((p) => [p.date, Math.round(p.value)])).toEqual([['2026-12-01', 117], ['2026-12-08', 127]])
    expect(points[1].set.reps).toBe(8)
    expect(liftOf('nope', undefined, list)).toMatchObject({ workouts: 0, points: [] })
  })
  it('lists the most done lifts of the window', () => {
    const lifts = allLifts([S('2026-01-01', [set(50, 5)], 'old'), S('2026-12-01', [set(50, 5)], 'a'), S('2026-12-02', [set(50, 5)], 'b'), S('2026-12-05', [set(50, 5)], 'b')], get)
    expect(topLifts(lifts, '2026-11-01').map((l) => l.id)).toEqual(['b', 'a'])
    expect(topLifts(lifts, '2026-11-01', 1)).toHaveLength(1)
  })
  it('keeps the first day a best weight was reached for each rep count', () => {
    const list = [S('2026-12-08', [set(100, 5), set(90, 8), set(200, 3, undefined, false)]), S('2026-12-01', [set(100, 5), set(80, 8), set(null, 12)])]
    expect(repBests('curl--barbell', list)).toEqual([{ reps: 5, weight: 100, date: '2026-12-01' }, { reps: 8, weight: 90, date: '2026-12-08' }])
  })
  it('writes values with their unit', () => {
    expect([fmtValue(182.4, 'max'), fmtValue(52.5, 'weight'), fmtValue(1, 'reps'), fmtValue(12, 'reps'), fmtValue(60, 'time')]).toEqual(['182 lb', '52.5 lb', '1 rep', '12 reps', '60 s'])
  })
})

describe('weeks', () => {
  it('starts on Sunday, also across clock changes and new year', () => {
    expect(weekStart('2026-12-20')).toBe('2026-12-20')
    expect(weekStart('2026-12-26')).toBe('2026-12-20')
    expect(weekStart('2026-03-14')).toBe('2026-03-08') // clocks change on March 8
    expect(weekStart('2026-11-07')).toBe('2026-11-01') // and on November 1
    expect(weekStart('2027-01-01')).toBe('2026-12-27')
  })
  it('puts Saturday and Sunday workouts in different weeks', () => {
    const w = setsByWeek([S('2026-11-07', [set(50, 5), set(50, 5)], undefined, 23), S('2026-11-08', [set(50, 5)], undefined, 0)], get, '2026-11-10', 3)
    expect(w.map((x) => [x.start, x.sets.biceps])).toEqual([['2026-10-25', 0], ['2026-11-01', 2], ['2026-11-08', 1]])
  })
  it('sums a week and finds new bests, but not for a first time', () => {
    const list = [S('2026-12-14', [set(100, 5)]), S('2026-12-21', [set(105, 5), set(100, 5)]), S('2026-12-22', [set(110, 5)]), S('2026-12-22', [set(50, 5)], 'bench-press--barbell')]
    const w = weekSummary('2026-12-20', list, [night('2026-12-20'), night('2026-12-26', '01:00'), night('2026-12-27')], allLifts(list, get))
    expect(w).toMatchObject({ workouts: 3, sets: 4, minutes: 180, nights: 2, sleep: 420 })
    expect(w.bests).toHaveLength(1)
    expect(w.bests[0]).toMatchObject({ id: 'curl--barbell', date: '2026-12-22' })
    expect(weekSummary('2026-12-27', list, [], allLifts(list, get))).toMatchObject({ workouts: 0, sets: 0, minutes: 0, sleep: null, bests: [] })
  })
  it('does not call the same weight again a new best', () => {
    const list = [S('2026-12-14', [set(100, 5)]), S('2026-12-21', [set(100, 5)])]
    expect(weekSummary('2026-12-20', list, [], allLifts(list, get)).bests).toEqual([])
  })
})

describe('sleep and lifting', () => {
  const days = (count: number) => Array.from({ length: count }, (_, i) => addDays('2026-11-01', i))
  it('says how much is missing', () => {
    const list = days(6).map((d) => S(d, [set(100, 5)]))
    const e = sleepEffect(list, days(6).map((d) => night(d)), allLifts(list, get))
    expect(e.good.workouts).toBe(3) // the first three times have nothing to compare with
    expect(e.missing).toEqual([1, 4])
    expect(sleepEffect([], [], new Map())).toEqual({ good: { workouts: 0, change: null }, other: { workouts: 0, change: null }, missing: [4, 4] })
  })
  it('compares each workout with your usual, split by the night before', () => {
    const list = days(23).map((d, i) => S(d, [set(i < 3 || i % 4 ? 100 : 110, 1)]))
    // Every fourth workout is 10% up and follows a good night; the others follow a short or poor one.
    const nights = days(23).map((d, i) => (i % 4 ? (i % 2 ? night(d, '01:30') : night(d, '23:00', '07:00', 2)) : night(d)))
    const e = sleepEffect(list, nights, allLifts(list, get))
    expect(e.missing).toEqual([0, 0])
    expect(e.good.change!).toBeCloseTo(10)
    expect(e.other.change!).toBeLessThan(0)
  })
  it('leaves out workouts without a logged night', () => {
    const list = days(8).map((d) => S(d, [set(100, 5)]))
    expect(sleepEffect(list, [], allLifts(list, get)).good.workouts).toBe(0)
  })
})

describe('axis', () => {
  it('gives clean steps that cover the values', () => {
    expect(axis(117, 183)).toEqual({ lo: 100, hi: 200, ticks: [100, 150, 200] })
    for (const [a, b] of [[0, 1], [99, 101], [135, 135], [3, 12], [1200, 4800], [0.5, 0.6]]) {
      const x = axis(a, b)
      expect(x.lo).toBeLessThanOrEqual(a); expect(x.hi).toBeGreaterThanOrEqual(b)
      expect(x.ticks.length).toBeGreaterThan(1); expect(x.ticks.length).toBeLessThan(7)
    }
  })
})
