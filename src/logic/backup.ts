import { CONFIG } from '../config'
import type { AppData, Draft, Exercise, Routine, Session, Settings, SleepNight, WorkSet } from '../types'
import { BODY_PARTS, MUSCLES, ZONES } from '../types'
import { isDay } from './dates'
import { isTime } from './sleep'

/** Version of the data itself (also used as the IndexedDB version). Raise it together with a new migration step. */
export const SCHEMA_VERSION = 1

export interface BackupFile { format: string; schema: number; exportedAt: string; data: AppData }

export function defaultSettings(now: number): Settings {
  return {
    theme: 'auto', unit: 'lb', redGap: CONFIG.redDayGap, mode: 'rotation', scheduleLog: [], nextRoutineId: null,
    restSeconds: CONFIG.restDefault, restAuto: true, restSound: true, keepAwake: true,
    backupReminder: true, lastBackupAt: null, backupSnoozedAt: null, sleepSkipped: null, recapSeen: null,
    welcomed: false, installHintDismissed: false,
    zoneLevels: Object.fromEntries(ZONES.map(([k]) => [k, CONFIG.zoneDefault])) as Settings['zoneLevels'],
    targets: {},
    firstUsedAt: now,
  }
}

export function toBackup(data: AppData, now: number): BackupFile {
  return { format: CONFIG.exportFormat, schema: SCHEMA_VERSION, exportedAt: new Date(now).toISOString(), data }
}

/** migrations[n] turns data of schema n into schema n + 1. */
type Loose = Record<string, any>
export const MIGRATIONS: Record<number, (data: Loose) => Loose> = {}

export function migrate(data: Loose, from: number, steps = MIGRATIONS, to = SCHEMA_VERSION): Loose {
  let d = data
  for (let v = from; v < to; v++) {
    const step = steps[v]
    if (!step) throw new BackupError(`This backup is from version ${v}, which can no longer be read.`)
    d = step(d)
  }
  return d
}

export class BackupError extends Error {}
const bad = (what: string): never => { throw new BackupError(`This file is damaged (${what}). Nothing was changed.`) }

/** Keeps only real muscles with a number the app can show. */
const cleanTargets = (t: unknown): Settings['targets'] => Object.fromEntries(Object.entries(t && typeof t === 'object' ? t : {})
  .filter(([k, n]) => muscleKeys.includes(k) && Number.isInteger(n) && n >= CONFIG.targetMin && n <= CONFIG.targetMax))

/** Reads and checks a backup completely before anything on the phone is touched. */
export function parseBackup(text: string, now: number): { data: AppData; exportedAt: string } {
  let file: Loose
  try { file = JSON.parse(text) } catch { throw new BackupError('This is not a backup file. Nothing was changed.') }
  if (!file || file.format !== CONFIG.exportFormat || typeof file.schema !== 'number' || !file.data)
    throw new BackupError('This is not a Gym Tracker backup. Nothing was changed.')
  if (file.schema > SCHEMA_VERSION) throw new BackupError('This backup comes from a newer version of the app. Update the app first.')
  return { data: check(migrate(file.data, file.schema), now), exportedAt: String(file.exportedAt ?? '') }
}

const isStr = (x: unknown): x is string => typeof x === 'string'
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const numOrNull = (x: unknown) => x === null || isNum(x)
const arr = (x: unknown, what: string): Loose[] => (Array.isArray(x) && x.every((i) => i && typeof i === 'object') ? x : bad(what))
const muscleKeys: string[] = MUSCLES.map(([k]) => k)

function checkExercises(list: unknown, what: string) {
  for (const e of arr(list, what)) {
    if (!isStr(e.id) || !isStr(e.exerciseId)) bad(what)
    for (const s of arr(e.sets, `${what} sets`)) if (!isStr(s.id) || !numOrNull(s.weight) || !numOrNull(s.reps) || typeof (s as WorkSet).done !== 'boolean' || ![undefined, 'drop', 'fail'].includes(s.kind)) bad(`${what} sets`)
  }
}
function checkSession(s: Loose, what: string) {
  if (!isStr(s.id) || !isDay(s.date) || !isNum(s.startedAt) || !isStr(s.name)) bad(what)
  checkExercises(s.exercises, what)
}
function unique(list: Loose[], key: string, what: string) {
  if (new Set(list.map((x) => x[key])).size !== list.length) bad(`${what} appear twice`)
}

function check(d: Loose, now: number): AppData {
  const exercises = arr(d.exercises, 'exercises')
  for (const e of exercises) {
    if (!isStr(e.id) || !isStr(e.name) || !isStr(e.equipment) || !BODY_PARTS.includes(e.bodyPart)) bad('exercises')
    for (const list of [e.primary, e.secondary]) if (!Array.isArray(list) || list.some((m) => !muscleKeys.includes(m))) bad('exercise muscles')
  }
  const routines = arr(d.routines, 'routines')
  for (const r of routines) {
    if (!isStr(r.id) || !isStr(r.name) || !isNum(r.order) || !Array.isArray(r.days) || r.days.some((x: unknown) => !isNum(x))) bad('routines')
    for (const it of arr(r.items, 'routine exercises')) if (!isStr(it.id) || !isStr(it.exerciseId) || !isNum(it.sets) || !isNum(it.reps)) bad('routine exercises')
  }
  const sessions = arr(d.sessions, 'workouts')
  for (const s of sessions) { checkSession(s, 'workouts'); if (!isNum(s.endedAt)) bad('workouts') }
  const sleep = arr(d.sleep, 'sleep')
  for (const n of sleep) if (!isDay(n.date) || !isTime(n.bed) || !isTime(n.wake) || !(n.quality === null || [1, 2, 3, 4, 5].includes(n.quality))) bad('sleep')
  if (d.draft) checkSession(d.draft, 'unfinished workout')
  if (!d.settings || typeof d.settings !== 'object') bad('settings')
  unique(exercises, 'id', 'exercises'); unique(routines, 'id', 'routines'); unique(sessions, 'id', 'workouts'); unique(sleep, 'date', 'sleep nights')
  const base = defaultSettings(now)
  return {
    exercises: exercises as Exercise[], routines: routines as Routine[], sessions: sessions as Session[], sleep: sleep as SleepNight[],
    draft: (d.draft as Draft) ?? null,
    settings: { ...base, ...d.settings, zoneLevels: { ...base.zoneLevels, ...d.settings.zoneLevels }, targets: cleanTargets(d.settings.targets) },
  }
}

/** Weekly reminder, only once there is something worth saving. */
export function backupDue(s: Settings, sessions: number, nights: number, now: number): boolean {
  if (!s.backupReminder || sessions + nights === 0) return false
  const day = 86_400_000
  if (s.backupSnoozedAt && now - s.backupSnoozedAt < CONFIG.backupSnoozeDays * day) return false
  return now - (s.lastBackupAt ?? s.firstUsedAt) >= CONFIG.backupEveryDays * day
}
