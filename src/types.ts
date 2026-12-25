export const MUSCLES = [
  ['chest', 'Chest'], ['front_delts', 'Front delts'], ['side_delts', 'Side delts'], ['rear_delts', 'Rear delts'], ['traps', 'Traps'],
  ['upper_back', 'Upper back'], ['lats', 'Lats'], ['lower_back', 'Lower back'],
  ['biceps', 'Biceps'], ['triceps', 'Triceps'], ['forearms', 'Forearms'],
  ['abs', 'Abs'], ['obliques', 'Obliques'],
  ['glutes', 'Glutes'], ['quads', 'Quads'], ['hamstrings', 'Hamstrings'], ['adductors', 'Adductors'], ['calves', 'Calves'],
] as const
export type Muscle = (typeof MUSCLES)[number][0]
export const MUSCLE_NAME = Object.fromEntries(MUSCLES) as Record<Muscle, string>

export const BODY_PARTS = ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs', 'Glutes', 'Core'] as const
export type BodyPart = (typeof BODY_PARTS)[number]

export interface Exercise {
  id: string
  name: string
  equipment: string
  bodyPart: BodyPart
  primary: Muscle[]
  secondary: Muscle[]
  /** exerciseId of the form GIF, when there is one */
  gif?: string
  /** body-weight move: the weight box is optional and means "added weight" */
  bw?: boolean
  /** counted in seconds instead of reps */
  timed?: boolean
  custom?: boolean
  /** deleted by the user but still used by old workouts */
  archived?: boolean
}

export interface RoutineItem { id: string; exerciseId: string; sets: number; reps: number }
export interface Routine {
  id: string
  name: string
  cover: number
  order: number
  /** weekdays 0 = Sunday .. 6 = Saturday, only used in fixed-days mode */
  days: number[]
  items: RoutineItem[]
  sample?: boolean
}

/** No kind = a normal set. */
export type SetKind = 'drop' | 'fail'
export interface WorkSet { id: string; weight: number | null; reps: number | null; done: boolean; doneAt?: number; kind?: SetKind }
export interface SessionExercise { id: string; exerciseId: string; sets: WorkSet[]; note?: string }
export interface Session {
  id: string
  /** local calendar day the workout started, YYYY-MM-DD */
  date: string
  startedAt: number
  endedAt: number
  name: string
  routineId: string | null
  cover: number
  exercises: SessionExercise[]
  note?: string
}
/** The workout on screen right now. */
export interface Draft extends Omit<Session, 'endedAt'> {
  updatedAt: number
  rest?: { endAt: number; total: number } | null
  /** set when correcting an already finished workout */
  editing?: { endedAt: number }
}

export interface SleepNight { date: string; bed: string; wake: string; quality: number | null }

export type ScheduleMode = 'rotation' | 'weekdays'
/** What the schedule was from a given day on, so old calendar days keep their meaning. */
export interface ScheduleEntry { from: string; mode: ScheduleMode; days: number[] }

export const ZONES = [
  ['sh', 'Shoulders', 'Front, side and rear delts, traps'], ['ch', 'Chest and back', 'Chest, upper back, lats'],
  ['wa', 'Waist', 'Abs, obliques, lower back'], ['hip', 'Hips', 'Glutes'], ['ua', 'Upper arms', 'Biceps, triceps'],
  ['fa', 'Forearms', 'Forearms'], ['th', 'Thighs', 'Quads, hamstrings, adductors'], ['ca', 'Calves', 'Calves'],
] as const
export type Zone = (typeof ZONES)[number][0]
export type ZoneLevels = Record<Zone, number>

export interface Settings {
  theme: 'auto' | 'light' | 'dark'
  unit: 'lb'
  redGap: number
  mode: ScheduleMode
  scheduleLog: ScheduleEntry[]
  /** rotation pointer: the routine that is up next */
  nextRoutineId: string | null
  restSeconds: number
  restAuto: boolean
  restSound: boolean
  keepAwake: boolean
  backupReminder: boolean
  lastBackupAt: number | null
  backupSnoozedAt: number | null
  sleepSkipped: string | null
  /** first day of the last week whose recap was opened or dismissed */
  recapSeen: string | null
  welcomed: boolean
  installHintDismissed: boolean
  zoneLevels: ZoneLevels
  /** weekly set targets the user changed; the rest come from CONFIG.weeklyTargets */
  targets?: Partial<Record<Muscle, number>>
  firstUsedAt: number
}

export interface AppData {
  exercises: Exercise[]
  routines: Routine[]
  sessions: Session[]
  sleep: SleepNight[]
  settings: Settings
  draft: Draft | null
}
