import { samplePlan } from '../src/data/sample'
import { defaultSettings, toBackup } from '../src/logic/backup'
import { addDays, dayToDate, toDay, weekday } from '../src/logic/dates'
import type { AppData, Session } from '../src/types'

/** A few weeks of believable data, relative to `now`. */
export function seed(now: number, opts: { gapAt?: number; days?: number } = {}): AppData {
  const routines = samplePlan().map((r) => ({ ...r, sample: false }))
  const sessions: Session[] = []
  const today = toDay(now)
  const base: Record<string, number> = { 'bench-press--barbell': 135, 'squat--barbell': 185, 'romanian-deadlift--barbell': 155, 'bent-over-row--barbell': 115, 'leg-press--machine': 270 }
  const days = opts.days ?? 40
  /** Slower gains with ups and downs for the long version. */
  const gain = (i: number, k: number) => (days > 60 ? Math.round(((days - i) / days) * 14 + Math.sin(i / 11 + k) * 2 - 6) * 5 : Math.floor((40 - i) / 7) * 5)
  let turn = 0
  for (let i = days; i >= 1; i--) {
    const day = addDays(today, -i)
    const wd = weekday(day)
    if (wd === 0 || wd === 3 || (i > 15 && i < 21) || (opts.gapAt && i < opts.gapAt)) continue
    const r = routines[turn % 3]
    const start = dayToDate(day).getTime() + 5.5 * 3_600_000
    sessions.push({
      id: `s${i}`, date: day, startedAt: start, endedAt: start + (48 + (i % 4) * 7) * 60_000, name: r.name, routineId: r.id, cover: r.cover,
      note: i === 1 ? 'Felt strong. Shoulder was fine.' : undefined,
      exercises: r.items.map((it, k) => ({
        id: `s${i}e${k}`, exerciseId: it.exerciseId,
        sets: Array.from({ length: it.sets }, (_, n) => ({ id: `s${i}e${k}n${n}`, weight: (base[it.exerciseId] ?? 40 + k * 10) + gain(i, k), reps: it.reps - (n === 2 ? 1 : 0) - (days > 60 ? (i + k) % 3 : 0), done: true, ...(days > 60 && n === 2 && k === 1 ? { kind: 'drop' as const } : {}), doneAt: start + (k * 9 + n * 3) * 60_000 })),
      })),
    })
    turn++
  }
  const beds = ['23:10', '23:45', '00:20', '22:50', '01:30', '23:30'], wakes = ['07:05', '07:00', '07:40', '06:45', '06:20', '08:00']
  const sleep = Array.from({ length: days - 2 }, (_, i) => i).filter((i) => i > 0 && i % 9 !== 4).map((i) => ({ date: addDays(today, -i), bed: beds[i % 6], wake: wakes[i % 6], quality: [4, 3, 3, 5, 2, 4][i % 6] }))
  return {
    exercises: [{ id: 'custom-1', name: 'Belt Squat', equipment: 'Machine', bodyPart: 'Legs', primary: ['quads', 'glutes'], secondary: [], custom: true }],
    routines, sessions, sleep, draft: null,
    settings: { ...defaultSettings(now - 41 * 86_400_000), nextRoutineId: routines[turn % 3].id, welcomed: true, lastBackupAt: now - 2 * 86_400_000, scheduleLog: [{ from: addDays(today, -41), mode: 'rotation', days: [] }] },
  }
}
export const seedFile = (now: number, o = {}) => JSON.stringify(toBackup(seed(now, o), now))
