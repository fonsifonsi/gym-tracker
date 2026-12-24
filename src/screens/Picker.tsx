import { useMemo, useRef, useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { type Group, recentExerciseIds, searchGroups } from '../logic/exercises'
import { uid } from '../logic/workout'
import { allExercises, custom, deleteExercise, findExercise, saveExercise, sessions } from '../store'
import { BODY_PARTS, type BodyPart, type Exercise, type Muscle, MUSCLES } from '../types'
import { Icon } from '../ui/icons'
import { ask, Empty, Sheet, Switch, Thumb, toast } from '../ui/kit'

type TabKey = 'All' | 'Recent' | 'Custom'

/** Search, chips and grouped rows. Used by the add sheet and by the library page. */
export function Browser({ picked, onTap, onCreate }: { picked?: string[]; onTap: (e: Exercise) => void; onCreate: (name: string) => void }) {
  const [tab, setTab] = useState<TabKey>('All')
  const [q, setQ] = useState('')
  const [part, setPart] = useState<BodyPart | 'All'>('All')
  const [open, setOpen] = useState<string | null>(null)
  const all = allExercises.value
  const groups = useMemo<Group[]>(() => {
    if (tab === 'Recent') {
      const list = recentExerciseIds(sessions.value, CONFIG.recentExercises).map(findExercise).filter((e): e is Exercise => !!e && !e.archived)
      const hit = new Set(searchGroups(list, q, part).flatMap((g) => g.variants.map((v) => v.id)))
      return list.filter((e) => hit.has(e.id)).map((e) => ({ name: e.name, bodyPart: e.bodyPart, variants: [e] }))
    }
    return searchGroups(tab === 'Custom' ? custom.value : all, q, part)
  }, [tab, q, part, all, sessions.value])
  const filtered = q.trim() !== '' || part !== 'All'
  return (
    <>
      <div class="ptabs" role="group" aria-label="Which exercises">{(['All', 'Recent', 'Custom'] as const).map((t) => <button key={t} aria-pressed={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
      <div class="search"><Icon n="search" s={20} /><input type="search" placeholder="Search bench press" aria-label="Search exercises" value={q} onInput={(e) => setQ(e.currentTarget.value)} enterkeyhint="search" autocomplete="off" autocorrect="off" spellcheck={false} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        {q && <button aria-label="Clear search" onClick={() => setQ('')}><Icon n="close" s={18} /></button>}</div>
      <div class="chips" style="margin-top:12px;margin-bottom:4px" role="group" aria-label="Body part">{(['All', ...BODY_PARTS] as const).map((b) => <button key={b} class="chip" aria-pressed={part === b} onClick={() => setPart(b)}>{b}</button>)}</div>
      {groups.length ? (
        <div class="lines" data-testid="results">{groups.map((g) => {
          const key = `${g.name}${g.variants[0].id}`
          const one = g.variants.length === 1
          const on = g.variants.filter((v) => picked?.includes(v.id)).length
          const isOpen = !one && open === key
          return (
            <div key={key}>
              <button class="row" style="gap:16px" aria-expanded={one ? undefined : isOpen} onClick={() => (one ? onTap(g.variants[0]) : setOpen(isOpen ? null : key))}>
                <Thumb ex={g.variants[0]} />
                <div class="grow"><div class="clip" style="font:var(--t-strong)">{g.name}</div><div class="muted clip" style="font:var(--t-sub)">{g.bodyPart} · {g.variants[0].equipment}{one ? '' : ` +${g.variants.length - 1}`}</div></div>
                {one ? <Mark on={on > 0} pick={!!picked} /> : <>{on > 0 && <span class="pick on num" style="font:var(--t-foot-strong)">{on}</span>}<span class={`muted turn ${isOpen ? 'open' : ''}`}><Icon n="right" s={18} w={2.4} /></span></>}
              </button>
              {isOpen && <div class="variants">{g.variants.map((v) => (
                <button key={v.id} class="row" style="gap:14px" onClick={() => onTap(v)}><Thumb ex={v} size="s" /><span class="grow">{v.equipment}</span><Mark on={!!picked?.includes(v.id)} pick={!!picked} /></button>))}</div>}
            </div>
          )
        })}</div>
      ) : (
        <div style="margin-top:20px">
          {tab === 'Custom' && !filtered ? <Empty icon="dumbbell" title="No exercises of your own" body="Missing a machine or a move? Add it with its muscles and it works like any other."><button class="btn small primary press" onClick={() => onCreate('')}><Icon n="plus" s={18} />Create exercise</button></Empty>
            : tab === 'Recent' && !filtered ? <Empty icon="clock" title="Nothing recent" body="Exercises from your last workouts show up here." />
              : <Empty icon="search" title="No match" body={q.trim() ? `Nothing found for "${q.trim()}"${part !== 'All' ? ` in ${part}` : ''}.` : `Nothing in ${part} here.`}>{q.trim() && <button class="btn small primary press" onClick={() => onCreate(q.trim())}><Icon n="plus" s={18} />Create it</button>}</Empty>}
        </div>
      )}
    </>
  )
}
const Mark = ({ on, pick }: { on: boolean; pick: boolean }) => pick
  ? <span class={`pick ${on ? 'on' : ''}`}><Icon n={on ? 'check' : 'plus'} s={on ? 16 : 22} w={on ? 3 : 2} /></span>
  : <span class="muted"><Icon n="right" s={18} w={2.4} /></span>

export function Picker({ onClose, onPick, single, title = 'Add exercise' }: { onClose: () => void; onPick: (ids: string[]) => void; single?: boolean; title?: string }) {
  const [picked, setPicked] = useState<string[]>([])
  const [create, setCreate] = useState<string | null>(null)
  const closer = useRef<((then?: () => void) => void) | null>(null)
  const pick = (ids: string[]) => closer.current?.(() => onPick(ids))
  const toggle = (id: string) => (single ? pick([id]) : setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id])))
  return (
    <>
      <Sheet tall title={title} onClose={onClose} right={<button class="link" onClick={() => setCreate('')}><Icon n="plus" s={18} w={2.4} />Create</button>}
        foot={picked.length > 0 && <button class="btn primary press" onClick={() => pick(picked)}>Add {picked.length} {picked.length === 1 ? 'exercise' : 'exercises'}</button>}>
        {(close) => { closer.current = close; return <Browser picked={picked} onTap={(e) => toggle(e.id)} onCreate={setCreate} /> }}
      </Sheet>
      {create !== null && <ExerciseForm name={create} onClose={() => setCreate(null)} onSaved={(e) => { if (single) pick([e.id]); else setPicked((p) => [...p, e.id]) }} />}
    </>
  )
}

const EQUIPMENT = ['Barbell', 'Dumbbell', 'Cable', 'Machine', 'Bodyweight', 'Smith Machine', 'Kettlebell', 'EZ Bar', 'Band', 'Other']
export function ExerciseForm({ old, name: preset = '', onClose, onSaved, onDeleted }: { old?: Exercise; name?: string; onClose: () => void; onSaved?: (e: Exercise) => void; onDeleted?: () => void }) {
  const [name, setName] = useState(old?.name ?? preset)
  const [part, setPart] = useState<BodyPart | null>(old?.bodyPart ?? null)
  const [equipment, setEquipment] = useState(old?.equipment ?? '')
  const [main, setMain] = useState<Muscle[]>(old?.primary ?? [])
  const [help, setHelp] = useState<Muscle[]>(old?.secondary ?? [])
  const [timed, setTimed] = useState(!!old?.timed)
  const missing = !name.trim() ? 'Give it a name' : !part ? 'Pick a body part' : !equipment ? 'Pick the equipment' : !main.length ? 'Pick a main muscle' : ''
  const flip = (list: Muscle[], m: Muscle) => (list.includes(m) ? list.filter((x) => x !== m) : [...list, m])
  const save = (close: (then?: () => void) => void) => {
    const e: Exercise = { id: old?.id ?? `custom-${uid()}`, name: name.trim(), bodyPart: part!, equipment, primary: main, secondary: help.filter((m) => !main.includes(m)), custom: true, ...(equipment === 'Bodyweight' && { bw: true }), ...(timed && { timed: true }) }
    saveExercise(e)
    toast(old ? 'Exercise saved' : `${e.name} created`)
    close(() => onSaved?.(e))
  }
  const Group = ({ title, children }: { title: string; children: any }) => <div role="group" aria-label={title}><div class="label" style="margin:0 0 8px 4px">{title}</div>{children}</div>
  return (
    <Sheet tall title={old ? 'Edit exercise' : 'New exercise'} onClose={onClose}>{(close) => (
      <div style="display:grid;gap:24px">
        <input class="field" placeholder="Exercise name" aria-label="Exercise name" maxLength={60} value={name} onInput={(e) => setName(e.currentTarget.value)} autocomplete="off" enterkeyhint="done" onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        {Group({ title: 'Body part', children: <div class="chips wrap">{BODY_PARTS.map((b) => <button key={b} class="chip" aria-pressed={part === b} onClick={() => setPart(b)}>{b}</button>)}</div> })}
        {Group({ title: 'Equipment', children: <div class="chips wrap">{EQUIPMENT.map((b) => <button key={b} class="chip" aria-pressed={equipment === b} onClick={() => setEquipment(b)}>{b}</button>)}</div> })}
        {Group({ title: 'Main muscles', children: <div class="chips wrap">{MUSCLES.map(([k, n]) => <button key={k} class="chip" aria-pressed={main.includes(k)} onClick={() => setMain(flip(main, k))}>{n}</button>)}</div> })}
        {Group({ title: 'Helping muscles, optional', children: <div class="chips wrap">{MUSCLES.filter(([k]) => !main.includes(k)).map(([k, n]) => <button key={k} class="chip" aria-pressed={help.includes(k)} onClick={() => setHelp(flip(help, k))}>{n}</button>)}</div> })}
        <div class="list"><div class="row"><span class="grow">Count seconds instead of reps</span><Switch label="Count seconds instead of reps" on={timed} onChange={setTimed} /></div></div>
        <div class="stack">
          <button class="btn primary press" disabled={!!missing} onClick={() => save(close)}>{missing || (old ? 'Save' : 'Create exercise')}</button>
          {old && <button class="btn press" onClick={async () => {
            if (await ask({ title: `Delete ${old.name}?`, body: 'It is removed from your routines. Finished workouts keep it.', yes: 'Delete exercise' })) close(() => { deleteExercise(old); onDeleted?.() })
          }}>Delete exercise</button>}
        </div>
      </div>)}
    </Sheet>
  )
}
