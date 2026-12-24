import { useState } from 'preact/hooks'
import { WEEKDAYS, weekday } from '../logic/dates'
import { nextInRotation } from '../logic/rotation'
import { go } from '../router'
import { createRoutine, deleteRoutines, orderedRoutines, patchSettings, reorderRoutines, setMode, settings, today } from '../store'
import type { Routine } from '../types'
import { Icon } from '../ui/icons'
import { ask, Cover, Empty, Head, Page, Segmented, Sheet, Sortable } from '../ui/kit'
import { plural } from './Today'

const dayList = (days: number[]) => [...days].sort().map((d) => WEEKDAYS[d].slice(0, 3)).join(', ')

export function Plan() {
  const list = orderedRoutines.value
  const { mode, nextRoutineId } = settings.value
  const [sorting, setSorting] = useState(false)
  const [creating, setCreating] = useState(false)
  const next = nextInRotation(list, nextRoutineId)
  const samples = list.filter((r) => r.sample)
  const info = (r: Routine) => mode === 'weekdays' ? (r.days.length ? dayList(r.days) : 'No day set') : plural(r.items.length, 'exercise')
  return (
    <Page tab>
      <Head title="Plan" right={<button class="round press" aria-label="New routine" onClick={() => setCreating(true)}><Icon n="plus" s={22} w={2.4} /></button>} />
      <Segmented label="Schedule" value={mode} options={[['rotation', 'In order'], ['weekdays', 'Fixed days']]} onChange={setMode} />
      <p class="muted" style="font:var(--t-sub);margin:12px 4px 0">{mode === 'rotation' ? 'After one workout the next in the list is up, whatever the day.' : 'Each routine has its own weekdays. Open one to set them.'}</p>
      {mode === 'weekdays' && list.length > 0 && <Week list={list} />}

      {samples.length > 0 && (
        <div class="notice" style="margin-top:20px">
          <div class="grow"><h3>Sample split</h3><p>These are examples, not your plan. Edit one and it becomes yours.</p>
            <div class="acts"><button class="btn small press" onClick={async () => {
              if (await ask({ title: `Delete ${plural(samples.length, 'sample routine')}?`, body: samples.map((r) => r.name).join(', ') + '. Finished workouts stay in your history.', yes: 'Delete samples' })) { deleteRoutines(samples.map((r) => r.id)); patchSettings({ welcomed: true }) }
            }}>Delete samples</button></div></div>
        </div>
      )}

      <div class="section-head" style="margin-top:24px"><h2>Routines</h2>{list.length > 1 && <button class="link" onClick={() => setSorting(!sorting)}>{sorting ? 'Done' : 'Reorder'}</button>}</div>
      {!list.length ? (
        <Empty icon="plan" title="No routines yet" body="A routine is a list of exercises, for example Push or Leg day."><button class="btn small primary press" onClick={() => setCreating(true)}><Icon n="plus" s={18} />New routine</button></Empty>
      ) : sorting ? (
        <Sortable items={list} onMove={(l) => reorderRoutines(l.map((r) => r.id))}>{(r) => <><Cover n={r.cover} style="width:60px;height:60px;border-radius:16px" /><div class="grow clip" style="font:var(--t-strong)">{r.name}</div></>}</Sortable>
      ) : (
        <div class="stack">{list.map((r, i) => (
          <button key={r.id} class="rcard press" style="width:100%;min-height:88px" onClick={() => go(`routine/${r.id}`)}>
            <Cover n={r.cover} style="width:76px" />
            <div class="txt grow" style="padding-left:16px"><div class="clip" style="font:var(--t-lead)">{r.name}</div>
              <div class="muted clip" style="font:var(--t-sub);margin-top:2px">{r.sample ? 'Sample · ' : ''}{info(r)}</div></div>
            <div style="align-self:center;padding-right:16px;display:flex;align-items:center;gap:8px" class="muted">
                            {mode === 'rotation' && r.id === next?.id ? <span class="tag accent">Up next</span> : mode === 'rotation' ? <span class="num" style="font:var(--t-sub-strong)">{i + 1}</span> : null}
              <Icon n="right" s={16} />
            </div>
          </button>))}
          <button class="btn press" onClick={() => setCreating(true)}><Icon n="plus" s={20} w={2.4} />New routine</button>
        </div>
      )}
      {creating && <NewRoutine onClose={() => setCreating(false)} />}
    </Page>
  )
}

function Week({ list }: { list: Routine[] }) {
  const now = weekday(today.value)
  return (
    <div class="card" style="margin-top:20px;padding:16px 14px 14px"><div class="week">
      {WEEKDAYS.map((name, d) => {
        const r = list.find((x) => x.days.includes(d))
        return <div key={d} class={d === now ? 'now' : ''}>{r ? <Cover n={r.cover} /> : <div class="off" />}{name.slice(0, 3)}<div class="clip" style="font:500 11px/14px var(--font)">{r?.name ?? 'Rest'}</div></div>
      })}
    </div></div>
  )
}

export function NewRoutine({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState('')
  const make = (close: (then?: () => void) => void) => { const n = name.trim(); if (n) close(() => go(`routine/${createRoutine(n).id}`)) }
  return (
    <Sheet title="New routine" onClose={onClose}>{(close) => (
      <form class="stack" onSubmit={(e) => { e.preventDefault(); make(close) }}>
        <input class="field" placeholder="Name, for example Upper body" aria-label="Routine name" maxLength={60} value={name} onInput={(e) => setName(e.currentTarget.value)} enterkeyhint="done" autocomplete="off" ref={(el) => { if (el && !el.dataset.f) { el.dataset.f = '1'; setTimeout(() => el.focus({ preventScroll: true }), 60) } }} />
        <button class="btn primary press" disabled={!name.trim()}>Create</button>
      </form>)}
    </Sheet>
  )
}
