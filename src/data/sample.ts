import { uid } from '../logic/workout'
import type { Routine } from '../types'

const PLAN: [string, number, [string, number, number][]][] = [
  ['Push', 0, [
    ['bench-press--barbell', 3, 8], ['incline-bench-press--dumbbell', 3, 10], ['shoulder-press--dumbbell', 3, 10],
    ['lateral-raise--dumbbell', 3, 12], ['triceps-pushdown--cable-rope', 3, 12],
  ]],
  ['Pull', 1, [
    ['lat-pulldown--cable', 3, 10], ['bent-over-row--barbell', 3, 8], ['seated-row--cable', 3, 10],
    ['face-pull--cable', 3, 15], ['curl--dumbbell', 3, 12],
  ]],
  ['Legs', 2, [
    ['squat--barbell', 3, 8], ['romanian-deadlift--barbell', 3, 10], ['leg-press--machine', 3, 12],
    ['lying-leg-curl--machine', 3, 12], ['standing-calf-raise--machine', 4, 12],
  ]],
]
export const samplePlan = (): Routine[] => PLAN.map(([name, cover, items], order) => ({
  id: uid(), name, cover, order, days: [], sample: true,
  items: items.map(([exerciseId, sets, reps]) => ({ id: uid(), exerciseId, sets, reps })),
}))
