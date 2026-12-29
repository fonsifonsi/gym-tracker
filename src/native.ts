/** The link to the iPhone app around this web app (ios/). In a browser none of this runs. */
import { effect } from '@preact/signals'
import { flush } from './db'
import { toDay } from './logic/dates'
import { nativeQueue } from './logic/native'
import { lastSets } from './logic/workout'
import { go, route } from './router'
import { draft, exerciseById, finishWorkout, routines, sessions, setDraft, settings, today } from './store'
import type { Draft } from './types'

interface Pull { rev: number; changed: boolean; draft: Draft | null; finished: { draft: Draft; endedAt: number }[] }
const bridge = (window as any).webkit?.messageHandlers?.gym as { postMessage(m: object): Promise<any> } | undefined
export const isNative = !!bridge
export const tell = (type: string, rest: object = {}) => bridge ? bridge.postMessage({ type, ...rest }).catch((e) => { console.error(type, e); return null }) : Promise.resolve(null)

/** The last state both sides agreed on. */
let rev = -1
let line: Promise<unknown> = Promise.resolve()
/** One at a time, so an answer never belongs to an older question. */
const inLine = (job: () => Promise<void>) => { line = line.then(job).catch((e) => console.error('native', e)); return line }

function state() {
  const queue = nativeQueue(routines.value, sessions.value, settings.value, today.value, Date.now())
  const ids = [...new Set([draft.value, ...queue.map((q) => q.draft)].flatMap((d) => d?.exercises.map((e) => e.exerciseId) ?? []))]
  const s = settings.value
  return {
    draft: draft.value, queue,
    info: Object.fromEntries(ids.map((id) => { const { name, bw, timed } = exerciseById(id); return [id, { name, bw: !!bw, timed: !!timed }] })),
    last: Object.fromEntries(ids.map((id) => [id, (lastSets(sessions.value, id, draft.value?.startedAt) ?? []).map(({ weight, reps }) => ({ weight, reps }))])),
    trained: sessions.value.map((x) => x.date).filter((d) => d >= toDay(Date.now() - 14 * 86_400_000)),
    rest: { auto: s.restAuto, seconds: s.restSeconds, sound: s.restSound },
  }
}

/** Takes over what was done on the Lock Screen. A finished workout is only let go of there once it is saved here. */
async function pull(): Promise<void> {
  const p = (await tell('pull')) as Pull | null
  if (!p) return
  if (!p.changed) {
    // iOS can close the app before its last save is on the disk. Then the copy over there is the newer one.
    const d = p.draft
    if (rev < 0 && d && d.updatedAt > (draft.value?.updatedAt ?? 0) && !sessions.value.some((s) => s.id === d.id)) setDraft(d)
    rev = p.rev
    return
  }
  for (const f of p.finished) if (!(await finishWorkout(f.draft, f.endedAt))) return
  setDraft(p.draft)
  rev = p.rev
  const last = p.finished.at(-1)
  if (p.draft) { if (route.value.name === 'today') go('workout') }
  else if (last && ['workout', 'today'].includes(route.value.name)) go(`done/${last.draft.id}`, { replace: route.value.name === 'workout' })
}
async function push(): Promise<void> {
  if (rev < 0) return
  // Whatever is sent counts as taken over, so it has to be saved here first.
  await flush()
  const r = (await tell('push', { base: rev, state: state() })) as { ok: boolean; rev: number } | null
  if (r?.ok) rev = r.rev
  else if (r) { await pull(); await flush(); const again = (await tell('push', { base: rev, state: state() })) as typeof r; if (again?.ok) rev = again.rev }
}

export async function startNative() {
  if (!bridge) return
  await inLine(pull)
  let waiting = false
  effect(() => {
    draft.value; routines.value; sessions.value; settings.value; today.value
    if (waiting) return
    waiting = true
    queueMicrotask(() => { waiting = false; inLine(push) })
  })
  effect(() => { tell('theme', { theme: settings.value.theme }) })
  // Asked once a workout runs, when it is clear what the alert is for.
  effect(() => { if (draft.value && !draft.value.editing && settings.value.restAuto) tell('askAlerts') })
  ;(window as any).gymSync = () => inLine(async () => { await pull(); await push() })
}
