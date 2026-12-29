import { computed, signal } from '@preact/signals'
import * as db from './db'
import { CONFIG } from './config'
import { samplePlan } from './data/sample'
import { defaultSettings, parseBackup, toBackup } from './logic/backup'
import { toDay } from './logic/dates'
import { LIBRARY } from './logic/exercises'
import { inOrder, logSchedule, nextInRotation, pointerAfter, pointerAfterDelete } from './logic/rotation'
import { allLifts } from './logic/progress'
import { finishDraft, uid } from './logic/workout'
import type { AppData, Draft, Exercise, Muscle, Routine, RoutineItem, Session, Settings, SleepNight } from './types'

export const status = signal<'loading' | 'ready' | 'error'>('loading')
export const custom = signal<Exercise[]>([])
export const routines = signal<Routine[]>([])
export const sessions = signal<Session[]>([])
export const sleep = signal<SleepNight[]>([])
export const settings = signal<Settings>(defaultSettings(0))
export const draft = signal<Draft | null>(null)
/** Changes at midnight and when the app comes back to the front. */
export const today = signal(toDay(Date.now()))

export const orderedRoutines = computed(() => inOrder(routines.value))
export const recentSessions = computed(() => [...sessions.value].sort((a, b) => b.startedAt - a.startedAt))
export const trainedDays = computed(() => new Set(sessions.value.map((s) => s.date)))
export const allExercises = computed(() => [...custom.value, ...LIBRARY])
const byId = computed(() => new Map(allExercises.value.map((e) => [e.id, e])))
const UNKNOWN: Exercise = { id: '', name: 'Unknown exercise', equipment: 'Unknown', bodyPart: 'Core', primary: [], secondary: [] }
export const exerciseById = (id: string): Exercise => byId.value.get(id) ?? { ...UNKNOWN, id }
export const findExercise = (id: string) => byId.value.get(id)

/** Weekly set target per muscle: your own number, or the starting one. */
export const targets = computed<Record<Muscle, number>>(() => ({ ...CONFIG.weeklyTargets, ...settings.value.targets }))

/** Every exercise done so far, with one point per workout. */
export const lifts = computed(() => allLifts(sessions.value, findExercise))

export async function init() {
  try {
    await db.open()
    const d = await db.load()
    if (d.settings) {
      apply(d as AppData)
      // The instant copy wins if the app was closed before the last theme change was stored.
      const theme = localStorage.getItem('gym-tracker.theme') as Settings['theme'] | null
      if (theme && ['auto', 'light', 'dark'].includes(theme) && theme !== d.settings.theme) patchSettings({ theme })
    } else await firstRun()
    status.value = 'ready'
  } catch (e) {
    console.error(e)
    status.value = 'error'
  }
}
function apply(d: AppData) {
  custom.value = d.exercises
  routines.value = d.routines
  sessions.value = d.sessions
  sleep.value = d.sleep
  settings.value = d.settings
  draft.value = d.draft
}
async function firstRun() {
  const now = Date.now()
  const plan = samplePlan()
  const s = { ...defaultSettings(now), nextRoutineId: plan[0].id, scheduleLog: logSchedule([], 'rotation', plan, toDay(now)) }
  apply({ exercises: [], routines: plan, sessions: [], sleep: [], settings: s, draft: null })
  await db.replaceAll(snapshot())
}
const snapshot = (): AppData => ({
  exercises: custom.value, routines: routines.value, sessions: sessions.value, sleep: sleep.value, settings: settings.value, draft: draft.value,
})

export function patchSettings(p: Partial<Settings>) {
  settings.value = { ...settings.value, ...p }
  db.saveSettings(settings.value)
}

/* ---------- routines ---------- */
function setRoutines(next: Routine[], changed: Routine[]) {
  routines.value = next
  db.putAll('routines', changed)
  syncSchedule()
}
function syncSchedule() {
  const s = settings.value
  const nextRoutineId = nextInRotation(routines.value, s.nextRoutineId)?.id ?? null
  const scheduleLog = logSchedule(s.scheduleLog, s.mode, routines.value, today.value)
  if (nextRoutineId !== s.nextRoutineId || JSON.stringify(scheduleLog) !== JSON.stringify(s.scheduleLog)) patchSettings({ nextRoutineId, scheduleLog })
}
export function createRoutine(name: string, items: RoutineItem[] = []): Routine {
  const order = Math.max(-1, ...routines.value.map((r) => r.order)) + 1
  const r: Routine = { id: uid(), name, cover: order % 8, order, days: [], items }
  setRoutines([...routines.value, r], [r])
  return r
}
/** Any edit turns a sample routine into your own. */
export function updateRoutine(id: string, p: Partial<Routine>) {
  const old = routines.value.find((r) => r.id === id)
  if (!old) return
  const r = { ...old, sample: false, ...p }
  setRoutines(routines.value.map((x) => (x.id === id ? r : x)), [r])
}
export function deleteRoutines(ids: string[]) {
  let pointer = settings.value.nextRoutineId
  let left = routines.value
  for (const id of ids) {
    pointer = pointerAfterDelete(left, id, pointer)
    left = left.filter((r) => r.id !== id)
    db.remove('routines', id)
  }
  routines.value = left
  patchSettings({ nextRoutineId: pointer })
  syncSchedule()
}
export function duplicateRoutine(r: Routine): Routine {
  const copy = createRoutine(`${r.name} copy`, r.items.map((it) => ({ ...it, id: uid() })))
  updateRoutine(copy.id, { cover: r.cover })
  return copy
}
export function reorderRoutines(ids: string[]) {
  const next = routines.value.map((r) => ({ ...r, order: ids.indexOf(r.id) }))
  setRoutines(next, next)
}
export function setMode(mode: Settings['mode']) {
  patchSettings({ mode })
  syncSchedule()
}
export const newItem = (exerciseId: string): RoutineItem => ({
  id: uid(), exerciseId, sets: CONFIG.defaultSets, reps: exerciseById(exerciseId).timed ? CONFIG.defaultSeconds : CONFIG.defaultReps,
})

/* ---------- workout ---------- */
export function setDraft(d: Draft | null) {
  draft.value = d && { ...d, updatedAt: Date.now() }
  db.saveDraft(draft.value)
}
/** Also saves one that was finished on the Lock Screen earlier. Doing that twice changes nothing. */
export async function finishWorkout(d = draft.value, at = Date.now()): Promise<Session | null> {
  if (!d) return null
  const s = finishDraft(d, at)
  const next = d.editing ? settings.value : { ...settings.value, nextRoutineId: pointerAfter(routines.value, d.routineId, settings.value.nextRoutineId) }
  if (!(await db.finish(s, next))) return null
  sessions.value = [...sessions.value.filter((x) => x.id !== s.id), s]
  settings.value = next
  draft.value = null
  return s
}
export function deleteSession(id: string) {
  sessions.value = sessions.value.filter((s) => s.id !== id)
  db.remove('sessions', id)
}

/* ---------- sleep ---------- */
export function saveNight(n: SleepNight) {
  sleep.value = [...sleep.value.filter((x) => x.date !== n.date), n]
  db.put('sleep', n)
}
export function deleteNight(date: string) {
  sleep.value = sleep.value.filter((x) => x.date !== date)
  db.remove('sleep', date)
}

/* ---------- own exercises ---------- */
export function saveExercise(e: Exercise) {
  custom.value = [...custom.value.filter((x) => x.id !== e.id), e]
  db.put('exercises', e)
}
/** Old workouts keep the name: a used exercise is only hidden. */
export function deleteExercise(e: Exercise) {
  const used = sessions.value.some((s) => s.exercises.some((x) => x.exerciseId === e.id)) || !!draft.value?.exercises.some((x) => x.exerciseId === e.id)
  for (const r of routines.value) if (r.items.some((i) => i.exerciseId === e.id)) updateRoutine(r.id, { items: r.items.filter((i) => i.exerciseId !== e.id) })
  if (used) return saveExercise({ ...e, archived: true })
  custom.value = custom.value.filter((x) => x.id !== e.id)
  db.remove('exercises', e.id)
}

/* ---------- backup ---------- */
export const exportText = () => JSON.stringify(toBackup(snapshot(), Date.now()), null, 1)
export const readBackup = (text: string) => parseBackup(text, Date.now())
export async function restore(data: AppData): Promise<boolean> {
  // Today's file is fresh by definition: no reminder right after an import.
  const d = { ...data, settings: { ...data.settings, welcomed: true, lastBackupAt: Date.now() } }
  if (!(await db.replaceAll(d))) return false
  apply(d)
  syncSchedule()
  return true
}
export async function clearAll() {
  if (await db.replaceAll(null)) await firstRun()
}
