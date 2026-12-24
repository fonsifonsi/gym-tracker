import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { countSets, fmtClock, fmtNum, fmtSet, lastSets, moveItem, parseNumber, prefillSets, setTrend, stepWeight, uid, type Trend } from '../logic/workout'
import { fmtShort } from '../logic/dates'
import { back, go } from '../router'
import { draft, exerciseById, finishWorkout, orderedRoutines, sessions, setDraft, settings } from '../store'
import type { Draft, SessionExercise, SetKind, WorkSet } from '../types'
import { beep, keepAwake, unlockSound } from '../ui/device'
import { Icon, Tri } from '../ui/icons'
import { ask, Empty, menu, Page, Thumb, toast } from '../ui/kit'
import { Picker } from './Picker'
import { plural } from './Today'

const update = (fn: (d: Draft) => Draft) => { if (draft.value) setDraft(fn(draft.value)) }
const setExercises = (fn: (list: SessionExercise[]) => SessionExercise[]) => update((d) => ({ ...d, exercises: fn(d.exercises) }))
const patchExercise = (id: string, fn: (e: SessionExercise) => SessionExercise) => setExercises((l) => l.map((e) => (e.id === id ? fn(e) : e)))
const patchSet = (exId: string, setId: string, p: Partial<WorkSet>) => patchExercise(exId, (e) => ({ ...e, sets: e.sets.map((s) => (s.id === setId ? { ...s, ...p } : s)) }))

function useTick(ms: number) {
  const [, set] = useState(0)
  useEffect(() => { const t = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(t) }, [ms])
}
const Elapsed = ({ from }: { from: number }) => { useTick(1000); return <span class="num" role="timer">{fmtClock((Date.now() - from) / 1000)}</span> }

const KINDS: [SetKind | undefined, string, string][] = [[undefined, 'Normal set', ''], ['drop', 'Drop set', 'D'], ['fail', 'To failure', 'F']]

/** The number box with its stepper stays open until another box or a check is tapped, so the page never jumps under a finger. */
export type Active = { set: string; field: 'weight' | 'reps' } | null

export function Workout() {
  const d = draft.value
  const [adding, setAdding] = useState(false)
  const [swapping, setSwapping] = useState<string | null>(null)
  const [active, setActive] = useState<Active>(null)
  const [noting, setNoting] = useState<string | null>(null)
  useEffect(() => { if (settings.value.keepAwake) keepAwake(true); return () => { keepAwake(false) } }, [])
  if (!d) return <Page title="Workout"><Empty icon="dumbbell" title="No workout running" body="Start one from Today."><button class="btn small primary press" onClick={() => go('today', { replace: true })}>Go to Today</button></Empty></Page>

  const { done, total } = countSets(d.exercises)
  const editing = !!d.editing

  const finish = async () => {
    if (done === 0) {
      if (await ask({ title: 'Nothing is checked yet', body: editing ? 'A workout needs at least one checked set. You can delete it from its page instead.' : 'Check off at least one set to save this workout, or discard it.', yes: editing ? 'Discard my changes' : 'Discard workout', no: 'Keep going' })) discardNow()
      return
    }
    if (done < total && !(await ask({
      title: `${plural(total - done, 'set')} not checked`, body: 'Only checked sets are saved. The rest is left out.', yes: 'Finish anyway', no: 'Keep going',
    }))) return
    const s = await finishWorkout()
    if (!s) return toast('Could not save. Your workout is still here, try again.')
    if (editing) { toast('Changes saved'); back(`session/${s.id}`) } else go(`done/${s.id}`, { replace: true })
  }
  const discardNow = () => { back('today'); setTimeout(() => { setDraft(null); toast(editing ? 'Changes discarded' : 'Workout discarded') }, 30) }
  const discard = async () => {
    if (await ask(editing ? { title: 'Discard your changes?', body: 'The workout stays as it was before.', yes: 'Discard changes', no: 'Keep editing' }
      : { title: 'Discard this workout?', body: done ? `${plural(done, 'checked set')} will be lost.` : 'Nothing is saved.', yes: 'Discard workout', no: 'Keep going' })) discardNow()
  }

  const check = (e: SessionExercise, s: WorkSet) => {
    unlockSound()
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setActive(null)
    const on = !s.done
    patchSet(e.id, s.id, { done: on, doneAt: on ? (editing ? s.doneAt ?? d.editing!.endedAt : Date.now()) : undefined })
    const left = countSets(draft.value!.exercises)
    // A drop set follows right away, without rest.
    const following = e.sets[e.sets.findIndex((x) => x.id === s.id) + 1]
    if (on && following?.kind === 'drop' && !following.done) update((x) => ({ ...x, rest: null }))
    else if (on && !editing && settings.value.restAuto && left.done < left.total) {
      const seconds = settings.value.restSeconds
      update((x) => ({ ...x, rest: { endAt: Date.now() + seconds * 1000, total: seconds } }))
    } else if (on && left.done === left.total) update((x) => ({ ...x, rest: null }))
  }

  const options = (e: SessionExercise, i: number) => {
    const ex = exerciseById(e.exerciseId)
    menu({ title: ex.name, items: [
      { label: 'Form and history', icon: 'history', run: () => go(`exercise/${e.exerciseId}`) },
      { label: e.note ? 'Edit note' : 'Add note', icon: 'note', run: () => setNoting(e.id) },
      { label: 'Swap exercise', icon: 'swap', run: () => setSwapping(e.id) },
      ...(i > 0 ? [{ label: 'Move up', icon: 'up', run: () => setExercises((l) => moveItem(l, i, i - 1)) }] : []),
      ...(i < d.exercises.length - 1 ? [{ label: 'Move down', icon: 'downArrow', run: () => setExercises((l) => moveItem(l, i, i + 1)) }] : []),
      { label: 'Remove exercise', icon: 'trash', run: async () => {
        const n = e.sets.filter((s) => s.done).length
        if (n && !(await ask({ title: `Remove ${ex.name}?`, body: `${plural(n, 'checked set')} will be lost.`, yes: 'Remove exercise' }))) return
        setExercises((l) => l.filter((x) => x.id !== e.id))
      } },
    ] })
  }
  const swap = (exId: string, to: string) => setExercises((list) => list.flatMap((e) => {
    if (e.id !== exId) return [e]
    const kept = e.sets.filter((s) => s.done)
    const count = Math.max(1, e.sets.length - kept.length)
    const reps = exerciseById(to).timed ? CONFIG.defaultSeconds : exerciseById(e.exerciseId).timed ? CONFIG.defaultReps : e.sets.at(-1)?.reps ?? CONFIG.defaultReps
    const fresh = { id: uid(), exerciseId: to, sets: prefillSets(count, reps, lastSets(sessions.value, to, d.startedAt)) }
    return kept.length ? [{ ...e, sets: kept }, fresh] : [fresh]
  }))

  return (
    <Page footPad={!!d.rest} nav={<>
      <button class="round press" aria-label="Minimize workout" onClick={() => back('today')}><Icon n="down" s={22} w={2.4} /></button>
      <div class="nav-title always">{editing ? 'Editing' : <Elapsed from={d.startedAt} />}</div>
      <div class="nav-right"><button class={`btn small press ${done === total && total > 0 ? 'primary' : ''}`} onClick={finish}>{editing ? 'Save' : 'Finish'}</button></div>
    </>}>
      <h1 class="title" style="margin-top:4px">{d.name}</h1>
      <div style="display:flex;align-items:center;gap:12px;margin:10px 0 20px">
        <div class="bar grow" role="progressbar" aria-valuenow={done} aria-valuemax={total} aria-label="Sets done"><i style={`width:${total ? (done / total) * 100 : 0}%`} /></div>
        <span class="muted num" style="font:var(--t-sub-strong)">{editing ? fmtShort(d.date) : `${done} of ${total}`}</span>
      </div>

      {d.exercises.length === 0 && <Empty icon="dumbbell" title="Empty workout" body="Add the first exercise and start checking off sets."><button class="btn small primary press" onClick={() => setAdding(true)}><Icon n="plus" s={18} />Add exercise</button></Empty>}
      {d.exercises.map((e, i) => <ExerciseCard key={e.id} e={e} startedAt={d.startedAt} active={active} setActive={setActive} onCheck={(s) => check(e, s)} onMenu={() => options(e, i)} noting={noting === e.id} />)}
      {d.exercises.length > 0 && <button class="btn press" style="margin-top:12px" onClick={() => setAdding(true)}><Icon n="plus" s={20} w={2.4} />Add exercise</button>}

      <div class="label" style="margin:28px 0 8px 4px">Workout notes</div>
      <textarea class="field" style="background:var(--surface)" rows={2} placeholder="How did it go?" aria-label="Workout notes" value={d.note ?? ''} onInput={(e) => { const note = e.currentTarget.value; update((x) => ({ ...x, note })) }} />
      <div class="stack" style="margin-top:20px">
        {total > 0 && <button class="btn primary press" onClick={finish}>{editing ? 'Save changes' : 'Finish workout'}</button>}
        <button class="btn plain press muted" onClick={discard}>{editing ? 'Discard changes' : 'Discard workout'}</button>
      </div>

      {adding && <Picker onClose={() => setAdding(false)} onPick={(ids) => setExercises((l) => [...l, ...ids.map((id) => ({
        id: uid(), exerciseId: id, sets: prefillSets(CONFIG.defaultSets, exerciseById(id).timed ? CONFIG.defaultSeconds : CONFIG.defaultReps, lastSets(sessions.value, id, d.startedAt)),
      }))])} />}
      {swapping && <Picker single title="Swap exercise" onClose={() => setSwapping(null)} onPick={([id]) => swap(swapping, id)} />}
    </Page>
  )
}

function ExerciseCard({ e, startedAt, active, setActive, onCheck, onMenu, noting }: { e: SessionExercise; startedAt: number; active: Active; setActive: (a: Active) => void; onCheck: (s: WorkSet) => void; onMenu: () => void; noting: boolean }) {
  const ex = exerciseById(e.exerciseId)
  const last = useMemo(() => lastSets(sessions.value, e.exerciseId, startedAt), [sessions.value, e.exerciseId, startedAt])
  const removeSet = async (s: WorkSet, n: number) => {
    if (s.done && !(await ask({ title: `Remove set ${n}?`, body: `${fmtSet(s, ex)} is already checked.`, yes: 'Remove set' }))) return
    patchExercise(e.id, (x) => ({ ...x, sets: x.sets.filter((y) => y.id !== s.id) }))
  }
  const addSet = () => patchExercise(e.id, (x) => {
    const i = x.sets.length, prev = x.sets.at(-1), old = last?.[i]
    return { ...x, sets: [...x.sets, { id: uid(), weight: old?.weight ?? prev?.weight ?? null, reps: old?.reps ?? prev?.reps ?? (ex.timed ? CONFIG.defaultSeconds : CONFIG.defaultReps), done: false, ...(old?.kind === 'drop' ? { kind: 'drop' as const } : {}) }] }
  })
  return (
    <section class="ex" aria-label={`${ex.name}, ${ex.equipment}`}>
      <div class="ex-head">
        <button class="press" aria-label={`${ex.name}: form and history`} onClick={() => go(`exercise/${ex.id}`)}><Thumb ex={ex} /></button>
        <div class="grow"><h2 class="clip2">{ex.name}</h2><span class="tag" style="margin-top:4px">{ex.equipment}</span></div>
        <button class="dots" aria-label={`Options for ${ex.name}`} onClick={onMenu}><Icon n="more" s={22} /></button>
      </div>
      <div class="sets">
        <div class="set hd" aria-hidden="true"><span>Set</span><span>Last time</span><span>{ex.bw ? '+ lb' : 'lb'}</span><span>{ex.timed ? 'Sec' : 'Reps'}</span><span>Done</span></div>
        {e.sets.map((s, i) => {
          const before = last?.[i]
          const on = active?.set === s.id
          return [
            <div key={s.id} class={`set ${s.done ? 'done' : ''}`} data-testid="set">
              <button class={`set-no num ${s.kind ? 'marked' : ''}`} aria-label={`Set ${i + 1}${s.kind ? `, ${KINDS.find(([k]) => k === s.kind)![1].toLowerCase()},` : ''} options`} onClick={() => menu({ title: `Set ${i + 1}`, items: [
                ...KINDS.map(([kind, label, mark]) => ({ label, mark: mark || String(i + 1), on: s.kind === kind, run: () => patchSet(e.id, s.id, { kind }) })),
                { label: 'Remove this set', icon: 'trash', run: () => removeSet(s, i + 1) },
              ] })}>{KINDS.find(([k]) => k === s.kind)![2] || i + 1}</button>
              <span class="last num clip">{before ? fmtSet(before, ex).replace(' reps', '') : '–'}</span>
              <NumberCell label={`Set ${i + 1} weight in lb`} value={s.weight} placeholder={ex.bw ? 'BW' : '–'} t={setTrend(s, before, 'weight')} onFocus={() => setActive({ set: s.id, field: 'weight' })} onChange={(weight) => patchSet(e.id, s.id, { weight })} />
              <NumberCell whole label={`Set ${i + 1} ${ex.timed ? 'seconds' : 'reps'}`} value={s.reps} placeholder="–" t={setTrend(s, before, 'reps')} onFocus={() => setActive({ set: s.id, field: 'reps' })} onChange={(reps) => patchSet(e.id, s.id, { reps })} />
              <button class="check" role="checkbox" aria-checked={s.done} aria-label={`Set ${i + 1} done`} onClick={() => onCheck(s)}><i><Icon n="check" s={20} w={3} /></i></button>
            </div>,
            on && <Nudge key={`${s.id}n`} timed={!!ex.timed} field={active!.field} s={s} onChange={(p) => patchSet(e.id, s.id, p)} />,
          ]
        })}
      </div>
      {(noting || !!e.note) && <div class="ex-note"><textarea class="field" rows={1} placeholder="Note for this exercise" aria-label={`Note for ${ex.name}`} value={e.note ?? ''}
        ref={(el) => { if (el && noting && !el.dataset.f) { el.dataset.f = '1'; el.focus() } if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` } }}
        onInput={(ev) => { const note = ev.currentTarget.value; patchExercise(e.id, (x) => ({ ...x, note })) }} /></div>}
      <div class="set-acts">
        <button disabled={e.sets.length <= 1} onClick={() => removeSet(e.sets.at(-1)!, e.sets.length)}><Icon n="minus" s={18} w={2.4} />Remove set</button>
        <button disabled={e.sets.length >= CONFIG.maxSets} onClick={addSet}><Icon n="plus" s={18} w={2.4} />Add set</button>
      </div>
    </section>
  )
}

function NumberCell({ label, value, placeholder, t, whole, onFocus, onChange }: { label: string; value: number | null; placeholder: string; t: Trend; whole?: boolean; onFocus: () => void; onChange: (n: number | null) => void }) {
  const [text, setText] = useState<string | null>(null)
  const typed = useRef<number | null>(value)
  const shown = text !== null && typed.current === value ? text : value === null ? '' : fmtNum(value)
  const show = t && t.dir !== 'same'
  return (
    <div class={`cell ${show ? 'has-trend' : ''}`}>
      <input class="num" type="text" inputMode="decimal" enterkeyhint="done" autocomplete="off" aria-label={label} placeholder={placeholder} value={shown}
        onFocus={(e) => { const el = e.currentTarget; onFocus(); requestAnimationFrame(() => el.setSelectionRange(0, el.value.length)) }}
        onInput={(e) => {
          const raw = e.currentTarget.value
          const n = parseNumber(raw, whole)
          if (n === undefined) { e.currentTarget.value = shown; return }
          typed.current = n
          setText(raw)
          onChange(n)
        }}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }}
        onBlur={() => setText(null)} />
      {show && <span class={`trend ${t.dir}`} aria-label={`${t.dir} ${t.diff} from last time`}><Tri up={t.dir === 'up'} />{fmtNum(t.diff)}</span>}
    </div>
  )
}
function Nudge({ s, field, timed, onChange }: { s: WorkSet; field: 'weight' | 'reps'; timed: boolean; onChange: (p: Partial<WorkSet>) => void }) {
  const steps = field === 'weight' ? CONFIG.weightSteps : timed ? [5, 15] : [1]
  const all = [...steps.map((n) => -n).reverse(), ...steps]
  return (
    <div class="nudge" role="group" aria-label={field === 'weight' ? 'Change weight' : 'Change reps'}>
      {/* Keeps the keyboard open while stepping. */}
      {all.map((n) => <button key={n} class="num" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()}
        onClick={() => onChange(field === 'weight' ? { weight: stepWeight(s.weight, n) } : { reps: Math.max(0, (s.reps ?? 0) + n) })}>{n > 0 ? '+' : '−'}{Math.abs(n)}{field === 'weight' ? '' : timed ? ' s' : ' rep'}</button>)}
    </div>
  )
}

/** Rings on every screen of the app. A web app cannot ring while the phone is locked. */
export function RestBell() {
  useTick(200)
  const rest = draft.value?.rest
  const rang = useRef(0)
  const left = rest ? (rest.endAt - Date.now()) / 1000 : 0
  useEffect(() => {
    if (!rest || left > 0) return
    // Only ring at the moment itself. Coming back much later just clears the bar.
    if (left > -1.5 && rang.current !== rest.endAt) { rang.current = rest.endAt; if (settings.value.restSound) beep() }
    if (left < -6) update((d) => ({ ...d, rest: null }))
  })
  return null
}
export function RestBar() {
  useTick(200)
  const rest = draft.value?.rest
  const left = rest ? (rest.endAt - Date.now()) / 1000 : 0
  if (!rest || left < -6) return null
  const nudge = (n: number) => update((d) => ({ ...d, rest: { endAt: Math.max(Date.now(), d.rest!.endAt) + n * 1000, total: Math.max(1, d.rest!.total + n) } }))
  const skip = () => update((d) => ({ ...d, rest: null }))
  return (
    <div class={`rest ${left <= 0 ? 'over' : ''}`} role="timer" aria-label="Rest timer">
      <span class="t">{left > 0 ? fmtClock(Math.ceil(left)) : 'Go'}</span>
      <small>{left > 0 ? 'Rest' : 'Next set'}</small>
      {left > 0 ? <span style="display:flex"><button aria-label="15 seconds less" disabled={left <= CONFIG.restNudge} style={left <= CONFIG.restNudge ? 'opacity:.35' : ''} onClick={() => nudge(-CONFIG.restNudge)}>−{CONFIG.restNudge}</button><button aria-label="15 seconds more" onClick={() => nudge(CONFIG.restNudge)}>+{CONFIG.restNudge}</button></span> : <span />}
      <button class="skip" onClick={skip}>{left > 0 ? 'Skip' : 'OK'}</button>
      {left > 0 && <span class="fill" style={`transform:scaleX(${Math.min(1, left / rest.total)})`} />}
    </div>
  )
}

export function MiniBar() {
  const d = draft.value!
  const { done, total } = countSets(d.exercises)
  useTick(1000)
  const rest = d.rest ? (d.rest.endAt - Date.now()) / 1000 : 0
  return (
    <button class="mini press" onClick={() => { unlockSound(); go('workout') }}>
      <span class="grow"><div class="clip" style="font:var(--t-strong)">{d.name}</div><small class="num">{d.editing ? 'Editing' : rest > 0 ? `Rest ${fmtClock(Math.ceil(rest))}` : <Elapsed from={d.startedAt} />} · {done} of {total} sets</small></span>
      <span class="btn small" style="background:color-mix(in srgb, var(--on-primary) 14%, transparent)">{d.editing ? 'Continue' : 'Resume'}</span>
    </button>
  )
}
export const nextName = (id: string | null) => orderedRoutines.value.find((r) => r.id === id)?.name
