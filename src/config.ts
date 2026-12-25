/** Every number worth tuning lives here. */
export const CONFIG = {
  appName: 'Gym Tracker',

  /** Data */
  exportFormat: 'gym-tracker-backup',
  gifBase: 'https://static.exercisedb.dev/media/',

  /** Workouts */
  defaultSets: 3,
  defaultReps: 10,
  defaultSeconds: 30,
  weightSteps: [2.5, 5],
  maxSets: 30,
  /** Reopening the app jumps straight back into an unfinished workout if it is younger than this. */
  autoResumeHours: 6,
  /** A session longer than this is assumed to have been left open; the shown duration is capped by the last checked set. */
  staleWorkoutHours: 6,

  /** Rest timer, in seconds */
  restDefault: 90,
  restChoices: [30, 45, 60, 90, 120, 150, 180, 240],
  restNudge: 15,

  /** Calendar: a day is red from the Nth day in a row without training. */
  redDayGap: 3,
  redDayGapMin: 2,
  redDayGapMax: 10,

  /** Sleep */
  sleepDefaultBed: '23:00',
  sleepDefaultWake: '07:00',
  sleepAverageDays: 7,
  /** Used for the marker on the calendar. */
  sleepShortMinutes: 6 * 60,
  sleepGoodMinutes: 7.5 * 60,
  sleepVeryShortMinutes: 5 * 60,

  /** Backup reminder */
  backupEveryDays: 7,
  backupSnoozeDays: 1,

  /** Lists */
  recentExercises: 20,
  repeatOnToday: 8,
  exerciseHistory: 8,

  /** Body tab */
  setsWindowDays: 7,
  secondaryMuscleShare: 0.5,
  /** A drop set counts as this much of a set, for muscle totals and fatigue. */
  dropSetShare: 0.5,
  /** Starting weekly set targets. Each one can be changed in the app. */
  weeklyTargets: {
    traps: 8, front_delts: 6, side_delts: 8, rear_delts: 8, chest: 12, upper_back: 12, lats: 12, lower_back: 6,
    biceps: 10, triceps: 10, forearms: 6, abs: 10, obliques: 6, glutes: 10, quads: 12,
    hamstrings: 10, adductors: 6, calves: 10,
  },
  targetMin: 1,
  targetMax: 40,
  fatigue: {
    /** Hours until a set no longer counts. It fades in a straight line. */
    fadeHours: 72,
    /** This many fresh sets for one muscle = fully "beat up". */
    fullSets: 12,
    sleepOkay: 1.15,
    sleepBad: 1.35,
    sleepVeryBad: 1.55,
    /** How much the night before last counts next to last night. */
    previousNightShare: 0.25,
  },
  zoneDefault: 6,

  /** Progress tab, exercise charts and weekly recap */
  progress: {
    /** Sets with more reps say little about the most you could lift once. */
    estimateMaxReps: 15,
    weeks: 8,
    topLifts: 6,
    shortRangeDays: 91,
    repRows: 8,
    /** Sleep and lifting: each lift is compared with the average of this many times before it. */
    compareWith: 3,
    minWorkoutsEach: 4,
    /** Smaller differences, in percent, are called "no clear difference". */
    clearDifference: 1,
  },
} as const
