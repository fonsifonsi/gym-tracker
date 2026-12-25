import { describe, expect, it } from 'vitest'
import { CONFIG } from '../src/config'
import { backupDue, defaultSettings, migrate, parseBackup, toBackup } from '../src/logic/backup'
import { fatigue, sleepFactor, weeklySets } from '../src/logic/body'
import { dayColor, restDays } from '../src/logic/calendar'
import { addDays, daysBetween, monthGrid, toDay } from '../src/logic/dates'
import { LIBRARY, recentExerciseIds, searchGroups } from '../src/logic/exercises'
import { logSchedule, nextInRotation, pointerAfter, pointerAfterDelete, upNext } from '../src/logic/rotation'
import { averageSleep, fmtDuration, fmtTime, gradeNight, sleepMinutes, sleepPrefill } from '../src/logic/sleep'
import { draftForEdit, draftFromRoutine, draftFromSession, finishDraft, fmtClock, fmtSet, lastSets, moveItem, parseNumber, prefillSets, stepWeight, trend, volume } from '../src/logic/workout'
import type { AppData, Routine, Session, WorkSet } from '../src/types'
import { MUSCLES } from '../src/types'

const R = (id: string, order: number, days: number[] = []): Routine => ({ id, name: id, cover: 0, order, days, items: [{ id: 'i' + id, exerciseId: 'curl--barbell', sets: 3, reps: 10 }] })
const ppl = [R('legs', 2), R('push', 0), R('pull', 1)]
const set = (weight: number | null, reps: number | null, done = true): WorkSet => ({ id: Math.random() + '', weight, reps, done })
const S = (id: string, startedAt: number, sets: WorkSet[], exerciseId = 'curl--barbell'): Session =>
  ({ id, date: toDay(startedAt), startedAt, endedAt: startedAt + 3_600_000, name: id, routineId: null, cover: 0, exercises: [{ id: 'e', exerciseId, sets }] })

describe('rotation pointer', () => {
  it('follows the saved order, wraps, and falls back to the first', () => {
    expect(nextInRotation(ppl, 'pull')!.id).toBe('pull')
    expect(nextInRotation(ppl, null)!.id).toBe('push')
    expect(nextInRotation(ppl, 'gone')!.id).toBe('push')
    expect(nextInRotation([], 'x')).toBeNull()
    expect(pointerAfter(ppl, 'push', 'push')).toBe('pull')
    expect(pointerAfter(ppl, 'legs', 'legs')).toBe('push')
  })
  it('continues from a routine picked out of order, and ignores workouts without a routine', () => {
    expect(pointerAfter(ppl, 'legs', 'pull')).toBe('push')
    expect(pointerAfter(ppl, null, 'pull')).toBe('pull')
    expect(pointerAfter(ppl, 'deleted', 'legs')).toBe('legs')
  })
  it('survives deleting the routine that is up', () => {
    expect(pointerAfterDelete(ppl, 'pull', 'pull')).toBe('legs')
    expect(pointerAfterDelete(ppl, 'legs', 'legs')).toBe('push')
    expect(pointerAfterDelete(ppl, 'push', 'pull')).toBe('pull')
    expect(pointerAfterDelete([R('a', 0)], 'a', 'a')).toBeNull()
  })
  it('fixed days: today first, otherwise the next planned day', () => {
    const w = [R('push', 0, [1]), R('pull', 1, [3])] // Monday, Wednesday
    expect(upNext(w, 'weekdays', null, '2026-12-21', [])).toMatchObject({ reason: 'today', routine: { id: 'push' } })
    expect(upNext(w, 'weekdays', null, '2026-12-21', ['push'])).toMatchObject({ reason: 'later', day: '2026-12-23', routine: { id: 'pull' } })
    expect(upNext(w, 'weekdays', null, '2026-12-24', [])).toMatchObject({ day: '2026-12-28', routine: { id: 'push' } })
    expect(upNext([R('a', 0)], 'weekdays', null, '2026-12-24', [])).toBeNull()
  })
  it('logs schedule changes once per day', () => {
    const a = logSchedule([], 'rotation', ppl, '2026-12-01')
    expect(logSchedule(a, 'rotation', ppl, '2026-12-05')).toEqual(a)
    const w = [R('push', 0, [3, 1])]
    const b = logSchedule(a, 'weekdays', w, '2026-12-05')
    expect(b).toEqual([a[0], { from: '2026-12-05', mode: 'weekdays', days: [1, 3] }])
    expect(logSchedule(b, 'rotation', w, '2026-12-05')).toEqual(a)
  })
})

describe('pre-filling from last time', () => {
  const old = S('old', 1000, [set(90, 10), set(95, 9)])
  const last = S('last', 2000, [set(100, 8), set(105, 6), set(110, 5, false)])
  it('uses the newest workout and only checked sets', () => {
    expect(lastSets([last, old], 'curl--barbell')!.map((s) => s.weight)).toEqual([100, 105])
    expect(lastSets([last, old], 'curl--barbell', 2000)!.map((s) => s.weight)).toEqual([90, 95])
    expect(lastSets([last], 'nope')).toBeNull()
  })
  it('skips a newer workout where nothing was checked', () => {
    expect(lastSets([last, S('empty', 3000, [set(1, 1, false)])], 'curl--barbell')![0].weight).toBe(100)
  })
  it('copies set by set, repeats the last one, and starts empty the first time', () => {
    const d = draftFromRoutine(R('push', 0), [old, last], 5000)
    expect(d.exercises[0].sets.map((s) => [s.weight, s.reps, s.done])).toEqual([[100, 8, false], [105, 6, false], [105, 6, false]])
    expect(prefillSets(2, 12, null).map((s) => [s.weight, s.reps])).toEqual([[null, 12], [null, 12]])
  })
  it('repeat copies that workout unchecked', () => {
    const d = draftFromSession(old, 9000)
    expect(d.exercises[0].sets.map((s) => [s.weight, s.reps, s.done])).toEqual([[90, 10, false], [95, 9, false]])
    expect(d.id).not.toBe('old')
  })
})

describe('arrows versus last time', () => {
  it('up, down, same, nothing', () => {
    expect(trend(105, 100)).toEqual({ dir: 'up', diff: 5 })
    expect(trend(97.5, 100)).toEqual({ dir: 'down', diff: 2.5 })
    expect(trend(100, 100)).toEqual({ dir: 'same', diff: 0 })
    expect(trend(100, null)).toBeNull()
    expect(trend(null, 100)).toBeNull()
    expect(trend(0.3, 0.1)).toEqual({ dir: 'up', diff: 0.2 })
  })
})

describe('finishing', () => {
  it('keeps only checked sets and drops empty exercises', () => {
    const d = draftFromRoutine({ ...R('p', 0), items: [{ id: '1', exerciseId: 'a', sets: 2, reps: 5 }, { id: '2', exerciseId: 'b', sets: 1, reps: 5 }] }, [], 0)
    d.exercises[0].sets[0].done = true
    const s = finishDraft(d, 60_000)
    expect(s.exercises).toHaveLength(1)
    expect(s.exercises[0].sets).toHaveLength(1)
    expect(s.endedAt).toBe(60_000)
    expect(s).not.toHaveProperty('rest')
  })
  it('a workout left open overnight ends with its last checked set', () => {
    const d = draftFromRoutine(R('p', 0), [], 0)
    Object.assign(d.exercises[0].sets[0], { done: true, doneAt: 3_000_000 })
    expect(finishDraft(d, 12 * 3_600_000).endedAt).toBe(3_000_000)
  })
  it('correcting an old workout keeps its id, day and end time', () => {
    const s = S('x', 1_000_000, [set(1, 1)])
    const again = finishDraft(draftForEdit(s, 9e9), 9.1e9)
    expect(again).toEqual(s)
  })
})

describe('numbers', () => {
  it('parses what people type', () => {
    expect(parseNumber('135')).toBe(135)
    expect(parseNumber('22,5')).toBe(22.5)
    expect(parseNumber('')).toBeNull()
    expect(parseNumber('abc')).toBeUndefined()
    expect(parseNumber('.')).toBeUndefined()
    expect(parseNumber('-5')).toBeUndefined()
    expect(parseNumber('8.6', true)).toBe(9)
  })
  it('steps, volume, clock, move', () => {
    expect(stepWeight(null, 5)).toBe(5)
    expect(stepWeight(2.5, -5)).toBe(0)
    expect(volume([{ id: 'e', exerciseId: 'a', sets: [set(100, 5), set(100, 5, false), set(null, 10)] }], () => false)).toBe(500)
    expect(fmtClock(65)).toBe('1:05')
    expect(fmtClock(3661)).toBe('1:01:01')
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1])
    expect(fmtSet({ weight: 135, reps: 8 })).toBe('135 × 8')
    expect(fmtSet({ weight: null, reps: 12 }, { bw: true })).toBe('12 reps')
    expect(fmtSet({ weight: null, reps: 45 }, { bw: true, timed: true })).toBe('45s')
    expect(fmtSet({ weight: 25, reps: 8 }, { bw: true })).toBe('+25 × 8')
  })
})

describe('calendar colors', () => {
  const rot = { scheduleLog: [{ from: '2026-01-01', mode: 'rotation' as const, days: [] }], redGap: 3, today: '2026-12-20' }
  it('red from the 3rd day in a row without training', () => {
    const input = { ...rot, trained: new Set(['2026-12-10']) }
    expect(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14'].map((d) => dayColor(d, input))).toEqual([null, 'green', null, null, 'red', 'red'])
  })
  it('N can be changed; today and later are never red; nothing is red before the first workout', () => {
    const trained = new Set(['2026-12-10'])
    expect(dayColor('2026-12-12', { ...rot, trained, redGap: 2 })).toBe('red')
    expect(dayColor('2026-12-13', { ...rot, trained, redGap: 5 })).toBeNull()
    expect(dayColor('2026-12-20', { ...rot, trained })).toBeNull()
    expect(dayColor('2026-12-25', { ...rot, trained })).toBeNull()
    expect(dayColor('2026-12-01', { ...rot, trained })).toBeNull()
    expect(dayColor('2026-12-01', { ...rot, trained: new Set() })).toBeNull()
  })
  it('works across months and a daylight-saving change', () => {
    const input = { ...rot, today: '2026-12-20', trained: new Set(['2026-10-30']) }
    expect(dayColor('2026-11-01', input)).toBeNull()
    expect(dayColor('2026-11-02', input)).toBe('red')
  })
  it('fixed days: only skipped planned days are red, and only since that schedule began', () => {
    const input = { trained: new Set(['2026-12-07']), redGap: 3, today: '2026-12-20', scheduleLog: [...rot.scheduleLog, { from: '2026-12-08', mode: 'weekdays' as const, days: [1, 3] }] }
    expect(dayColor('2026-12-09', input)).toBe('red') // Wednesday
    expect(dayColor('2026-12-10', input)).toBeNull()
    expect(dayColor('2026-12-14', input)).toBe('red') // Monday
    expect(dayColor('2026-12-13', input)).toBeNull()
  })
  it('counts rest days', () => {
    expect(restDays(new Set(['2026-12-20']), '2026-12-20')).toBe(0)
    expect(restDays(new Set(['2026-12-17']), '2026-12-20')).toBe(2)
    expect(restDays(new Set(), '2026-12-20')).toBeNull()
  })
})

describe('dates', () => {
  it('adds and counts days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2026-03-01', '2026-03-31')).toBe(30)
    const g = monthGrid(2026, 11)
    expect(g[0]).toBeNull(); expect(g[2]).toBe('2026-12-01'); expect(g.length % 7).toBe(0)
  })
})

describe('sleep', () => {
  it('crosses midnight', () => {
    expect(sleepMinutes('23:30', '07:10')).toBe(460)
    expect(sleepMinutes('00:30', '08:00')).toBe(450)
    expect(sleepMinutes('22:00', '22:00')).toBe(0)
    expect(sleepMinutes('23:59', '00:00')).toBe(1)
    expect(fmtDuration(460)).toBe('7h 40m')
    expect(fmtDuration(480)).toBe('8h')
    expect(fmtTime('00:05')).toBe('12:05 AM')
    expect(fmtTime('13:00')).toBe('1:00 PM')
  })
  const n = (date: string, bed: string, wake: string, quality: number | null = 3) => ({ date, bed, wake, quality })
  const nights = [n('2026-12-20', '23:00', '07:00'), n('2026-12-18', '00:00', '06:00'), n('2026-12-01', '20:00', '08:00')]
  it('averages logged nights only, within 7 days', () => {
    expect(averageSleep(nights, '2026-12-20')).toEqual({ minutes: 420, nights: 2 })
    expect(averageSleep([], '2026-12-20')).toBeNull()
  })
  it('prefills from the night before that day', () => {
    expect(sleepPrefill(nights, '2026-12-20')).toEqual({ bed: '00:00', wake: '06:00' })
    expect(sleepPrefill([], '2026-12-20')).toEqual({ bed: '23:00', wake: '07:00' })
  })
  it('grades', () => {
    expect(gradeNight(n('2026-12-20', '23:00', '07:00', 4))).toBe('good')
    expect(gradeNight(n('2026-12-20', '23:00', '07:00', 2))).toBe('bad')
    expect(gradeNight(n('2026-12-20', '23:00', '06:00', null))).toBe('okay')
    expect(gradeNight(n('2026-12-20', '03:00', '07:00', 5))).toBe('very bad')
  })
})

describe('export and import', () => {
  const now = Date.UTC(2026, 11, 20)
  const data: AppData = {
    exercises: [{ id: 'c1', name: 'Zercher Çarry', equipment: 'Barbell', bodyPart: 'Core', primary: ['abs'], secondary: [], custom: true }],
    routines: ppl, sessions: [S('a', now - 5000, [set(100, 5), set(null, 12)])],
    sleep: [{ date: '2026-12-20', bed: '23:00', wake: '07:00', quality: null }],
    settings: { ...defaultSettings(now), theme: 'dark', redGap: 4 }, draft: draftFromRoutine(ppl[0], [], now),
  }
  const text = () => JSON.stringify(toBackup(data, now))
  it('keeps your own targets and drops broken ones', () => {
    const f = JSON.parse(text())
    f.data.settings.targets = { chest: 15, side_delts: 10, wings: 9, lats: 0, abs: 'x', quads: 2.5 }
    expect(parseBackup(JSON.stringify(f), now).data.settings.targets).toEqual({ chest: 15, side_delts: 10 })
    delete f.data.settings.targets
    expect(parseBackup(JSON.stringify(f), now).data.settings.targets).toEqual({})
  })
  it('round trip is identical', () => { expect(parseBackup(text(), now).data).toEqual(data) })
  it('fills in settings an older file does not have', () => {
    const f = JSON.parse(text()); delete f.data.settings.restSeconds
    expect(parseBackup(JSON.stringify(f), now).data.settings.restSeconds).toBe(CONFIG.restDefault)
  })
  it('refuses other files, damaged files and newer versions', () => {
    expect(() => parseBackup('hello', now)).toThrow(/not a backup/)
    expect(() => parseBackup('{"a":1}', now)).toThrow(/not a Gym Tracker/)
    const broken = (fn: (d: any) => void) => { const f = JSON.parse(text()); fn(f); return () => parseBackup(JSON.stringify(f), now) }
    expect(broken((f) => { f.schema = 99 })).toThrow(/newer version/)
    expect(broken((f) => { f.data.sessions[0].exercises[0].sets[0].weight = 'x' })).toThrow(/damaged/)
    expect(broken((f) => { f.data.sleep.push(f.data.sleep[0]) })).toThrow(/damaged/)
    expect(broken((f) => { delete f.data.routines })).toThrow(/damaged/)
    expect(broken((f) => { f.data.exercises[0].primary = ['neck'] })).toThrow(/damaged/)
  })
  it('runs migration steps in order', () => {
    const steps = { 1: (d: any) => ({ ...d, a: 1 }), 2: (d: any) => ({ ...d, b: d.a + 1 }) }
    expect(migrate({}, 1, steps, 3)).toEqual({ a: 1, b: 2 })
    expect(() => migrate({}, 0, steps, 3)).toThrow(/version 0/)
  })
  it('weekly reminder', () => {
    const day = 86_400_000
    const s = defaultSettings(now)
    expect(backupDue(s, 0, 0, now + 30 * day)).toBe(false)
    expect(backupDue(s, 1, 0, now + 6 * day)).toBe(false)
    expect(backupDue(s, 1, 0, now + 7 * day)).toBe(true)
    expect(backupDue({ ...s, lastBackupAt: now + 5 * day }, 1, 0, now + 7 * day)).toBe(false)
    expect(backupDue({ ...s, backupSnoozedAt: now + 7 * day }, 1, 0, now + 7.5 * day)).toBe(false)
    expect(backupDue({ ...s, backupReminder: false }, 1, 0, now + 70 * day)).toBe(false)
  })
})

describe('library', () => {
  it('has 100 to 150 clean, unique exercises', () => {
    expect(LIBRARY.length).toBeGreaterThanOrEqual(100)
    expect(LIBRARY.length).toBeLessThanOrEqual(150)
    expect(new Set(LIBRARY.map((e) => e.id)).size).toBe(LIBRARY.length)
    expect(new Set(LIBRARY.map((e) => e.gif)).size).toBe(LIBRARY.length)
    const keys = MUSCLES.map(([k]) => k as string)
    for (const e of LIBRARY) {
      expect(e.primary.length, e.name).toBeGreaterThan(0)
      for (const m of [...e.primary, ...e.secondary]) expect(keys, e.name).toContain(m)
      expect(e.gif).toMatch(/^[A-Za-z0-9]{7}$/)
    }
    for (const k of keys) expect(LIBRARY.some((e) => (e.primary as string[]).includes(k)), k).toBe(true)
  })
  it('groups variants and searches by words, muscle and nickname', () => {
    const curl = searchGroups(LIBRARY, 'curl', 'All')[0]
    expect(curl.name).toBe('Curl')
    expect(curl.variants.map((v) => v.equipment)).toEqual(['Barbell', 'Dumbbell', 'EZ Bar', 'Cable', 'Machine'])
    expect(searchGroups(LIBRARY, 'db curl', 'All')[0].variants).toHaveLength(1)
    expect(searchGroups(LIBRARY, 'bench press', 'All')[0].name).toBe('Bench Press')
    expect(searchGroups(LIBRARY, 'rdl', 'All')[0].name).toBe('Romanian Deadlift')
    expect(searchGroups(LIBRARY, 'pull up', 'All')[0].name).toBe('Pull-Up')
    expect(searchGroups(LIBRARY, 'zzz', 'All')).toEqual([])
    expect(searchGroups(LIBRARY, '', 'Core').every((g) => g.bodyPart === 'Core')).toBe(true)
  })
  it('recent exercises, newest first, no repeats', () => {
    expect(recentExerciseIds([S('a', 1, [set(1, 1)], 'x'), S('b', 2, [set(1, 1)], 'y'), S('c', 3, [set(1, 1)], 'x')], 5)).toEqual(['x', 'y'])
  })
})

describe('body colors', () => {
  const get = (id: string) => LIBRARY.find((e) => e.id === id)
  const now = new Date(2026, 11, 20, 12).getTime()
  const work = S('w', now - 3_600_000, Array.from({ length: 6 }, () => set(100, 8)))
  it('counts main muscles fully and helpers half, for 7 days', () => {
    const w = weeklySets([work], get, now)
    expect(w.biceps).toBe(6); expect(w.forearms).toBe(3); expect(w.chest).toBe(0)
    expect(weeklySets([S('o', now - 9 * 86_400_000, [set(1, 1)])], get, now).biceps).toBe(0)
  })
  it('lateral raises train side delts, not front delts', () => {
    const s = { ...work, exercises: work.exercises.map((e) => ({ ...e, exerciseId: 'lateral-raise--dumbbell' })) }
    const w = weeklySets([s], get, now)
    expect(w.side_delts).toBe(6); expect(w.front_delts).toBe(0); expect(w.traps).toBe(3)
  })
  it('fades over 3 days; bad sleep adds only to trained muscles and is capped', () => {
    const f = (nights: any[], at = now) => fatigue([work], get, nights, at, toDay(at))
    const bad = [{ date: toDay(now), bed: '02:00', wake: '06:00', quality: 1 }]
    expect(f([]).biceps).toBeCloseTo(0.5, 2)
    expect(f([], now + 36 * 3_600_000).biceps).toBeCloseTo(0.25, 2)
    expect(f([], now + 80 * 3_600_000).biceps).toBe(0)
    expect(f(bad).biceps).toBeGreaterThan(f([]).biceps)
    expect(f(bad).chest).toBe(0)
    expect(sleepFactor(bad, toDay(now))).toBe(CONFIG.fatigue.sleepVeryBad)
    expect(sleepFactor([], toDay(now))).toBe(1)
  })
})
