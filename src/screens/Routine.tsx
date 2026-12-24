import { useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { WEEKDAYS } from '../logic/dates'
import { back, go } from '../router'
import { deleteRoutines, duplicateRoutine, exerciseById, newItem, orderedRoutines, patchSettings, setMode, settings, updateRoutine } from '../store'
import type { Routine, RoutineItem } from '../types'
import { Icon } from '../ui/icons'
import { ask, Cover, COVERS, Empty, menu, Page, Sheet, Sortable, Stepper, Thumb, toast } from '../ui/kit'
import { Picker } from './Picker'
import { beginRoutine, plural } from './Today'

export function RoutinePage({ id }: { id: string }) {
  const r = orderedRoutines.value.find((x) => x.id === id)
  const [adding, setAdding] = useState(false)
  const [sorting, setSorting] = useState(false)
  const [editing, setEditing] = useState<string | null>(null)
  const [swapping, setSwapping] = useState<string | null>(null)
  const [cover, setCover] = useState(false)
  if (!r) return <Page title="Routine" backTo="plan"><Empty icon="plan" title="This routine is gone" body="It was deleted." /></Page>
  const { mode, nextRoutineId } = settings.value
  const place = orderedRoutines.value.indexOf(r) + 1
  const sets = r.items.reduce((n, i) => n + i.sets, 0)
  const setItems = (items: RoutineItem[]) => updateRoutine(r.id, { items })
  const item = r.items.find((i) => i.id === editing)

  const options = () => menu({ title: r.name, items: [
    ...(mode === 'rotation' && nextRoutineId !== r.id ? [{ label: 'Make this the next workout', icon: 'next', run: () => { patchSettings({ nextRoutineId: r.id }); toast(`${r.name} is up next`) } }] : []),
    { label: 'Change cover', icon: 'cover', run: () => setCover(true) },
    { label: 'Duplicate', icon: 'copy', run: () => { go(`routine/${duplicateRoutine(r).id}`, { replace: true }); toast('Copy created') } },
    { label: 'Delete routine', icon: 'trash', run: async () => {
      if (await ask({ title: `Delete ${r.name}?`, body: 'Workouts you finished with it stay in your history.', yes: 'Delete routine' })) { back('plan'); setTimeout(() => deleteRoutines([r.id]), 30) }
    } },
  ] })

  return (
    <Page title={r.name} backTo="plan" right={<button class="round press" aria-label="Routine options" onClick={options}><Icon n="more" s={22} /></button>}
      foot={r.items.length > 0 && !sorting && <button class="btn primary press" onClick={() => beginRoutine(r)}>Start {r.name.length > 22 ? 'workout' : r.name}</button>}>
      <NameField r={r} />
      <div style="display:flex;gap:8px;margin-top:8px">{r.sample && <span class="tag">Sample</span>}{mode === 'rotation' && nextRoutineId === r.id && <span class="tag accent">Up next</span>}<span class="muted" style="font:var(--t-sub);line-height:24px">{plural(r.items.length, 'exercise')} · {plural(sets, 'set')}</span></div>

      <div class="label" style="margin-top:24px">Schedule</div>
      {mode === 'rotation' ? (
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;min-height:44px">
          <span>No fixed days, {place} of {orderedRoutines.value.length} in order</span>
          <button class="link" onClick={async () => {
            if (await ask({ title: 'Switch your plan to fixed days?', body: 'All routines then follow weekdays instead of the order. You can switch back in Plan.', yes: 'Use fixed days' })) setMode('weekdays')
          }}>Use days</button>
        </div>
      ) : (
        <>
          <div style="margin:4px 0 12px">{r.days.length ? [...r.days].sort().map((d) => WEEKDAYS[d]).join(', ') : 'No fixed days'}</div>
          <div class="days" role="group" aria-label="Weekdays">{WEEKDAYS.map((d, i) => (
            <button key={d} class="day-btn press" aria-label={d} aria-pressed={r.days.includes(i)} onClick={() => updateRoutine(r.id, { days: r.days.includes(i) ? r.days.filter((x) => x !== i) : [...r.days, i] })}>{d[0]}</button>))}</div>
        </>
      )}

      <div class="section-head" style="margin-top:24px"><h2>Exercises</h2>{r.items.length > 1 && <button class="link" onClick={() => setSorting(!sorting)}>{sorting ? 'Done' : 'Reorder'}</button>}</div>
      {!r.items.length ? (
        <Empty icon="dumbbell" title="Add your first exercise" body="Pick from 150 exercises or create your own."><button class="btn small primary press" onClick={() => setAdding(true)}><Icon n="plus" s={18} />Add exercise</button></Empty>
      ) : sorting ? (
        <Sortable items={r.items} onMove={setItems}>{(i) => <><Thumb ex={exerciseById(i.exerciseId)} /><RowText i={i} /></>}</Sortable>
      ) : (
        <div class="lines">{r.items.map((i) => (
          <div key={i.id}><button class="row" style="gap:16px" onClick={() => setEditing(i.id)}><Thumb ex={exerciseById(i.exerciseId)} /><RowText i={i} /><span class="muted"><Icon n="more" s={22} /></span></button></div>
        ))}</div>
      )}
      {r.items.length > 0 && !sorting && <button class="btn press" style="margin-top:12px" onClick={() => setAdding(true)}><Icon n="plus" s={20} w={2.4} />Add exercise</button>}

      {adding && <Picker onClose={() => setAdding(false)} onPick={(ids) => { setItems([...r.items, ...ids.map(newItem)]); toast(`${plural(ids.length, 'exercise')} added`) }} />}
      {swapping && <Picker single title="Swap exercise" onClose={() => setSwapping(null)} onPick={([x]) => setItems(r.items.map((i) => (i.id === swapping ? { ...newItem(x), id: i.id, sets: i.sets, reps: exerciseById(x).timed === exerciseById(i.exerciseId).timed ? i.reps : newItem(x).reps } : i)))} />}
      {item && <TargetSheet item={item} onClose={() => setEditing(null)}
        onChange={(p) => setItems(r.items.map((i) => (i.id === item.id ? { ...i, ...p } : i)))}
        onSwap={() => setSwapping(item.id)} onRemove={() => { const before = r.items; setItems(r.items.filter((i) => i.id !== item.id)); toast('Exercise removed', { label: 'Undo', run: () => setItems(before) }) }} />}
      {cover && <Sheet title="Cover" onClose={() => setCover(false)}>{(close) => (
        <div class="covers">{Array.from({ length: COVERS }, (_, n) => <button key={n} aria-label={`Cover ${n + 1}`} aria-pressed={r.cover === n} onClick={() => { updateRoutine(r.id, { cover: n, sample: r.sample }); close() }}><Cover n={n} /></button>)}</div>
      )}</Sheet>}
    </Page>
  )
}

function RowText({ i }: { i: RoutineItem }) {
  const ex = exerciseById(i.exerciseId)
  return <div class="grow"><div class="clip" style="font:var(--t-strong)">{ex.name}</div><div style="display:flex;align-items:center;gap:8px;margin-top:4px"><span class="tag">{ex.equipment}</span><span class="muted num" style="font:var(--t-sub)">{i.sets} × {i.reps}{ex.timed ? 's' : ''}</span></div></div>
}
function NameField({ r }: { r: Routine }) {
  const [name, setName] = useState(r.name)
  return <textarea class="name-input" rows={1} aria-label="Routine name" maxLength={60} value={name} enterkeyhint="done"
    ref={(el) => { if (el) fit(el) }}
    onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur() } }}
    onInput={(e) => { const v = e.currentTarget.value.replace(/\n/g, ' '); setName(v); fit(e.currentTarget); if (v.trim()) updateRoutine(r.id, { name: v.trim() }) }}
    onBlur={() => { if (!name.trim()) setName(r.name) }} />
}
/** Long names wrap onto new lines instead of being cut off. */
function fit(el: HTMLTextAreaElement) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight}px` }

function TargetSheet({ item, onClose, onChange, onSwap, onRemove }: { item: RoutineItem; onClose: () => void; onChange: (p: Partial<RoutineItem>) => void; onSwap: () => void; onRemove: () => void }) {
  const ex = exerciseById(item.exerciseId)
  return (
    <Sheet label={ex.name} onClose={onClose}>{(close) => (
      <>
        <div style="display:flex;align-items:center;gap:16px;margin-bottom:20px"><Thumb ex={ex} /><div class="grow"><div class="clip2" style="font:var(--t-head)">{ex.name}</div><span class="muted" style="font:var(--t-sub)">{ex.equipment}</span></div></div>
        <div class="list" style="margin-bottom:12px">
          <div class="row" style="min-height:64px"><span class="grow">Sets</span><Stepper label="Sets" value={item.sets} min={1} max={CONFIG.maxSets} onChange={(sets) => onChange({ sets })} /></div>
          <div class="row" style="min-height:64px"><span class="grow">{ex.timed ? 'Seconds' : 'Reps'}</span><Stepper label={ex.timed ? 'Seconds' : 'Reps'} value={item.reps} min={ex.timed ? 5 : 1} max={ex.timed ? 600 : 100} step={ex.timed ? 5 : 1} onChange={(reps) => onChange({ reps })} /></div>
        </div>
        <div class="list" style="margin-bottom:16px">
          <button class="row" onClick={() => close(() => go(`exercise/${ex.id}`))}><Icon n="history" s={22} /><span class="grow">Form and history</span></button>
          <button class="row" onClick={() => close(onSwap)}><Icon n="swap" s={22} /><span class="grow">Swap exercise</span></button>
          <button class="row" onClick={() => close(onRemove)}><Icon n="trash" s={22} /><span class="grow">Remove from routine</span></button>
        </div>
        <button class="btn primary press" onClick={() => close()}>Done</button>
      </>)}
    </Sheet>
  )
}
