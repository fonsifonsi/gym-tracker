import { expect, it } from 'vitest'
import { samplePlan } from '../src/data/sample'
import { nativeQueue } from '../src/logic/native'
import type { Session } from '../src/types'

const plan = samplePlan()
const names = (q: ReturnType<typeof nativeQueue>) => q.map((x) => [x.day, x.draft.name])

it('rotation: starts with the next one and goes around', () => {
  const q = nativeQueue(plan, [], { mode: 'rotation', nextRoutineId: plan[1].id }, '2026-12-28', 5)
  expect(names(q)).toEqual([[null, 'Pull'], [null, 'Legs'], [null, 'Push']])
})
it('fixed days: every planned day of the next two weeks, without what is done today', () => {
  const days = plan.map((r, i) => ({ ...r, days: [i + 1] })) // Mon, Tue, Wed
  const s = { mode: 'weekdays' as const, nextRoutineId: null }
  expect(names(nativeQueue(days, [], s, '2026-12-28', 5)).slice(0, 4)).toEqual([['2026-12-28', 'Push'], ['2026-12-29', 'Pull'], ['2026-12-30', 'Legs'], ['2027-01-04', 'Push']])
  const done = [{ id: 'x', routineId: plan[0].id, date: '2026-12-28', exercises: [] } as unknown as Session]
  expect(names(nativeQueue(days, done, s, '2026-12-28', 5))[0]).toEqual(['2026-12-29', 'Pull'])
})
it('nothing planned gives an empty list', () => {
  expect(nativeQueue([], [], { mode: 'rotation', nextRoutineId: null }, '2026-12-28', 5)).toEqual([])
})
