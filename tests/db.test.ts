// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { beforeEach, expect, it } from 'vitest'
import * as db from '../src/db'
import { defaultSettings } from '../src/logic/backup'
import { draftFromRoutine, finishDraft } from '../src/logic/workout'
import { samplePlan } from '../src/data/sample'
import { findExercise } from '../src/store'

let n = 0
let name = ''
beforeEach(async () => { localStorage.clear(); name = `t${n++}`; await db.open(name) })
const base = () => ({ exercises: [], routines: samplePlan(), sessions: [], sleep: [], settings: defaultSettings(1), draft: null })

it('sample plan only uses exercises that exist', () => {
  for (const r of samplePlan()) for (const i of r.items) expect(findExercise(i.exerciseId), i.exerciseId).toBeTruthy()
})
it('starts empty, then keeps everything', async () => {
  expect((await db.load()).settings).toBeNull()
  const d = base()
  await db.replaceAll(d)
  db.close(); await db.open(name)
  const back = await db.load()
  expect(back.routines.sort((a, b) => a.order - b.order)).toEqual(d.routines)
})
it('restores the draft from the instant copy when IndexedDB was too slow', async () => {
  const d = base()
  await db.replaceAll(d)
  const draft = { ...draftFromRoutine(d.routines[0], [], 5), updatedAt: 10 }
  await db.saveDraft(draft)
  localStorage.setItem('gym-tracker.draft', JSON.stringify({ ...draft, note: 'newer', updatedAt: 11 }))
  expect((await db.load()).draft?.note).toBe('newer')
  localStorage.removeItem('gym-tracker.draft')
  expect((await db.load()).draft?.id).toBe(draft.id)
})
it('finishing stores the workout and clears the draft together; a stale copy does not come back', async () => {
  const d = base()
  await db.replaceAll(d)
  const draft = draftFromRoutine(d.routines[0], [], 5)
  draft.exercises[0].sets[0].done = true
  await db.saveDraft(draft)
  const stale = localStorage.getItem('gym-tracker.draft')!
  expect(await db.finish(finishDraft(draft, 100), d.settings)).toBe(true)
  localStorage.setItem('gym-tracker.draft', stale)
  const back = await db.load()
  expect(back.draft).toBeNull()
  expect(back.sessions).toHaveLength(1)
})
it('upgrades existing data with the migration steps', async () => {
  await db.replaceAll(base())
  db.close()
  await db.open(name, 2, (data) => ({ ...data, settings: { ...data.settings, redGap: 7 }, routines: data.routines.slice(0, 1) }))
  const back = await db.load()
  expect(back.settings?.redGap).toBe(7)
  expect(back.routines).toHaveLength(1)
})
