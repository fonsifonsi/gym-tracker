import raw from '../data/library.txt?raw'
import type { BodyPart, Exercise, Muscle, Session } from '../types'
import { MUSCLE_NAME } from '../types'

const slug = (s: string) => s.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export function parseLibrary(text: string): Exercise[] {
  return text.split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((line) => {
    const [name, bodyPart, equipment, gif, primary, secondary, flags] = line.split('|')
    const f = (flags ?? '').split(',')
    const list = (s: string) => (s ? s.split(',') : []) as Muscle[]
    return {
      id: `${slug(name)}--${slug(equipment)}`, name, equipment, bodyPart: bodyPart as BodyPart, gif,
      primary: list(primary), secondary: list(secondary),
      ...(f.includes('bw') && { bw: true }), ...(f.includes('sec') && { timed: true }),
    }
  })
}
export const LIBRARY: Exercise[] = parseLibrary(raw)

/** Words people type that are not in the clean names. */
const ALIASES: [RegExp, string][] = [
  [/romanian deadlift/i, 'rdl'], [/overhead press|shoulder press/i, 'ohp military'], [/chest fly/i, 'pec deck butterfly flye'],
  [/lateral raise/i, 'side lat raise'], [/skull crusher/i, 'lying triceps extension french press'], [/bulgarian/i, 'rear foot elevated'],
  [/pulldown/i, 'lat pull down'], [/pull-up/i, 'pullup'], [/chin-up/i, 'chinup'], [/push-up/i, 'pushup press up'], [/sit-up/i, 'situp'],
  [/back extension/i, 'hyperextension'], [/^squat/i, 'back squat'], [/seated row/i, 'cable row'], [/ab wheel/i, 'rollout'],
  [/bicycle crunch/i, 'air bike'], [/dumbbell/i, 'db'], [/barbell/i, 'bb'], [/bodyweight/i, 'body weight'], [/calf/i, 'calves'],
  [/rear delt fly/i, 'reverse fly pec deck'], [/triceps pushdown/i, 'tricep push down'], [/triceps/i, 'tricep'], [/hip abduction/i, 'abductor'], [/hip adduction/i, 'adductor'],
]
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
const haystacks = new Map<string, string>()
function haystack(e: Exercise): string {
  const key = `${e.id}|${e.name}|${e.equipment}|${e.bodyPart}|${e.primary}`
  let h = haystacks.get(key)
  if (!h) {
    const base = `${e.name} ${e.equipment}`
    h = ` ${norm([base, e.bodyPart, ...e.primary.map((m) => MUSCLE_NAME[m]), ...ALIASES.filter(([r]) => r.test(base)).map(([, w]) => w)].join(' '))}`
    haystacks.set(key, h)
  }
  return h
}
/** Every typed word must start a word of the exercise, in any order. */
export function matches(e: Exercise, query: string): boolean {
  const h = haystack(e)
  return norm(query).split(' ').every((w) => h.includes(` ${w}`))
}

export interface Group { name: string; bodyPart: BodyPart; variants: Exercise[] }
export function groupExercises(list: Exercise[]): Group[] {
  const map = new Map<string, Group>()
  for (const e of list) {
    const key = `${e.custom ? e.id : ''}${e.name}`
    const g = map.get(key)
    if (g) g.variants.push(e)
    else map.set(key, { name: e.name, bodyPart: e.bodyPart, variants: [e] })
  }
  return [...map.values()]
}
export function searchGroups(all: Exercise[], query: string, part: BodyPart | 'All'): Group[] {
  const list = all.filter((e) => !e.archived && (part === 'All' || e.bodyPart === part) && matches(e, query))
  const q = norm(query)
  const rank = (g: Group) => (q && norm(g.name) === q ? 0 : q && norm(g.name).startsWith(q) ? 1 : q && norm(g.name).includes(q) ? 2 : 3)
  return groupExercises(list).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

export function recentExerciseIds(sessions: Session[], limit: number): string[] {
  const out: string[] = []
  for (const s of [...sessions].sort((a, b) => b.startedAt - a.startedAt))
    for (const e of s.exercises) {
      if (!out.includes(e.exerciseId)) out.push(e.exerciseId)
      if (out.length >= limit) return out
    }
  return out
}
