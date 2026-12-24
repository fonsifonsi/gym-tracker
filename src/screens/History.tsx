import { CONFIG } from '../config'
import { addDays, fmtDay, fmtLong, fmtMonth, fmtRelative, fmtShort, fmtYear } from '../logic/dates'
import { fmtValue, repBests, type Metric } from '../logic/progress'
import { countSets, draftForEdit, draftFromSession, fmtClock, fmtNum, fmtSet, lastSets, KIND_TEXT, minutesOf, setTrend, volume } from '../logic/workout'
import { back, go } from '../router'
import { deleteSession, draft, exerciseById, lifts, recentSessions, sessions, setDraft, settings, today } from '../store'
import type { Exercise, Session } from '../types'
import { MUSCLE_NAME } from '../types'
import { LineChart } from '../ui/chart'
import { Icon, Tri } from '../ui/icons'
import { ask, Cover, Empty, menu, Page, Segmented, Thumb, toast } from '../ui/kit'
import { ExerciseForm } from './Picker'
import { begin, plural, sessionSummary } from './Today'
import { nextName } from './Workout'
import { useState } from 'preact/hooks'

const isTimed = (id: string) => !!exerciseById(id).timed
const Tiles = ({ s }: { s: Session }) => (
  <div class="tiles">
    <div class="tile"><small>Time</small><b class="num">{minutesOf(s) >= 60 ? fmtClock(minutesOf(s) * 60).slice(0, -3) + ' h' : `${minutesOf(s)} min`}</b></div>
    <div class="tile"><small>Sets</small><b class="num">{countSets(s.exercises).done}</b></div>
    <div class="tile"><small>Volume</small><b class="num">{volume(s.exercises, isTimed).toLocaleString('en-US', { maximumFractionDigits: 0 })}<span class="muted" style="font:var(--t-sub)"> lb</span></b></div>
  </div>
)
function ExerciseLines({ s }: { s: Session }) {
  return <div class="lines">{s.exercises.map((e) => {
    const ex = exerciseById(e.exerciseId)
    const last = lastSets(sessions.value, e.exerciseId, s.startedAt)
    return (
      <div key={e.id}><button class="row" style="gap:16px;align-items:flex-start;padding-top:14px;padding-bottom:14px" onClick={() => go(`exercise/${ex.id}`)}>
        <Thumb ex={ex} />
        <span class="grow"><div class="clip2" style="font:var(--t-strong)">{ex.name}</div><div class="muted" style="font:var(--t-foot)">{ex.equipment}</div>
          <div style="display:flex;flex-wrap:wrap;gap:4px 14px;margin-top:6px;font:var(--t-sub)" class="num">{e.sets.map((x, i) => {
            const w = setTrend(x, last?.[i], 'weight'), r = setTrend(x, last?.[i], 'reps')
            const t = w && w.dir !== 'same' ? w : r && r.dir !== 'same' ? r : null
            return <span key={x.id} style="display:inline-flex;align-items:center;gap:4px">{fmtSet(x, ex)}{x.kind && <span class="muted" style="font:var(--t-foot)">{KIND_TEXT[x.kind]}</span>}{t && <span style={`color:var(--${t.dir === 'up' ? 'accent' : 'ink-2'})`}><Tri up={t.dir === 'up'} /></span>}</span>
          })}</div>
          {e.note && <div class="muted" style="font:var(--t-sub);margin-top:6px;overflow-wrap:anywhere">{e.note}</div>}</span>
      </button></div>)
  })}</div>
}
const NotFound = () => <Page title="Workout" backTo="calendar"><Empty icon="dumbbell" title="This workout is gone" body="It was deleted." /></Page>

export function SessionPage({ id }: { id: string }) {
  const s = sessions.value.find((x) => x.id === id)
  if (!s) return <NotFound />
  const options = () => menu({ title: s.name, items: [
    { label: 'Edit sets and notes', icon: 'edit', run: () => {
      if (draft.value) return toast('Finish your running workout first')
      setDraft(draftForEdit(s, Date.now())); go('workout')
    } },
    { label: 'Delete workout', icon: 'trash', run: async () => {
      if (await ask({ title: 'Delete this workout?', body: `${s.name} on ${fmtLong(s.date)} is removed from your history and calendar.`, yes: 'Delete workout' })) { back('calendar'); setTimeout(() => { deleteSession(s.id); toast('Workout deleted') }, 30) }
    } },
  ] })
  return (
    <Page title={s.name} backTo="calendar" right={<button class="round press" aria-label="Workout options" onClick={options}><Icon n="more" s={22} /></button>}
      foot={<button class="btn primary press" onClick={() => begin(draftFromSession(s, Date.now()))}><Icon n="repeat" s={20} />Repeat this workout</button>}>
      <div class="eyebrow">{fmtLong(s.date)}</div>
      <h1 class="title" style="margin-bottom:20px">{s.name}</h1>
      <Tiles s={s} />
      <div style="margin-top:16px"><ExerciseLines s={s} /></div>
      {s.note && <><div class="label" style="margin:20px 0 8px 4px">Notes</div><div class="card" style="overflow-wrap:anywhere;white-space:pre-wrap">{s.note}</div></>}
    </Page>
  )
}

export function Done({ id }: { id: string }) {
  const s = sessions.value.find((x) => x.id === id)
  if (!s) return <NotFound />
  let ups = 0
  for (const e of s.exercises) {
    const last = lastSets(sessions.value, e.exerciseId, s.startedAt)
    e.sets.forEach((x, i) => { const w = setTrend(x, last?.[i], 'weight'), r = setTrend(x, last?.[i], 'reps'); if (w?.dir === 'up' || (w?.dir !== 'down' && r?.dir === 'up')) ups++ })
  }
  const next = settings.value.mode === 'rotation' ? nextName(settings.value.nextRoutineId) : undefined
  return (
    <Page nav={<span />} foot={<button class="btn primary press" onClick={() => go('today', { replace: true })}>Done</button>}>
      <div style="display:grid;justify-items:center;text-align:center;gap:6px;padding:20px 0 28px">
        <span class="check-big"><Icon n="check" s={44} w={2.8} /></span>
        <h1 class="title" style="margin-top:14px">{s.name} done</h1>
        <p class="muted">{ups ? `${plural(ups, 'set')} better than last time.` : 'Saved on this phone.'}{next ? ` ${next} is up next.` : ''}</p>
      </div>
      <Tiles s={s} />
      <div style="margin-top:16px"><ExerciseLines s={s} /></div>
    </Page>
  )
}

export function History() {
  const list = recentSessions.value
  const months = [...new Set(list.map((s) => s.date.slice(0, 7)))]
  return (
    <Page title="Workouts">
      <h1 class="title" style="margin-bottom:8px">Workouts</h1>
      {!list.length && <div style="margin-top:20px"><Empty icon="repeat" title="No workouts yet" body="Finish one and it is listed here." /></div>}
      {months.map((m) => (
        <section key={m} style="margin-top:20px">
          <div class="label" style="margin:0 0 8px 4px">{fmtMonth(Number(m.slice(0, 4)), Number(m.slice(5)) - 1)}</div>
          <div class="list">{list.filter((s) => s.date.startsWith(m)).map((s) => <SessionRow key={s.id} s={s} />)}</div>
        </section>
      ))}
    </Page>
  )
}
export function SessionRow({ s, onTap }: { s: Session; onTap?: () => void }) {
  return (
    <button class="row" style="min-height:72px" onClick={onTap ?? (() => go(`session/${s.id}`))}>
      <Cover n={s.cover} style="width:44px;height:44px;border-radius:12px" />
      <span class="grow"><div class="clip" style="font:var(--t-strong)">{s.name}</div><div class="sub clip">{fmtRelative(s.date, today.value)} · {plural(countSets(s.exercises).done, 'set')} · {sessionSummary(s)}</div></span>
      <span class="muted"><Icon n="right" s={16} /></span>
    </button>
  )
}

export function ExercisePage({ id }: { id: string }) {
  const ex = exerciseById(id)
  const [edit, setEdit] = useState(false)
  const past = recentSessions.value.flatMap((s) => s.exercises.filter((e) => e.exerciseId === id && e.sets.length).map((e) => ({ s, e }))).slice(0, CONFIG.exerciseHistory)
  const best = bestSet(ex)
  const names = (l: Exercise['primary']) => l.map((m) => MUSCLE_NAME[m]).join(', ')
  return (
    <Page title={ex.name} backTo="library" right={ex.custom && !ex.archived && <button class="round press" aria-label="Edit exercise" onClick={() => setEdit(true)}><Icon n="edit" s={20} /></button>}>
      <Thumb ex={ex} size="l" />
      <h1 class="title" style="margin-top:20px">{ex.name}</h1>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px"><span class="tag">{ex.equipment}</span><span class="tag">{ex.bodyPart}</span>{ex.custom && <span class="tag accent">Yours</span>}</div>
      <div class="list" style="margin-top:20px">
        {ex.primary.length > 0 && <div class="row"><span class="muted" style="width:92px">Main</span><span class="grow">{names(ex.primary)}</span></div>}
        {ex.secondary.length > 0 && <div class="row"><span class="muted" style="width:92px">Helping</span><span class="grow">{names(ex.secondary)}</span></div>}
        {best && <div class="row"><span class="muted" style="width:92px">Best set</span><span class="grow num">{fmtSet(best.set, ex)}</span><span class="muted" style="font:var(--t-foot)">{fmtYear(best.date)}</span></div>}
      </div>
      <Strength ex={ex} />
      <RepBests ex={ex} />
      <div class="section-head" style="margin-top:24px"><h2>History</h2></div>
      {past.length ? <div class="list">{past.map(({ s, e }) => (
        <button key={e.id} class="row" onClick={() => go(`session/${s.id}`)}><span class="grow"><div style="font:var(--t-strong)">{fmtRelative(s.date, today.value)}</div><div class="num muted" style="font:var(--t-sub);margin-top:2px">{e.sets.map((x) => fmtSet(x, ex) + (x.kind ? ` ${KIND_TEXT[x.kind]}` : '')).join(', ')}</div></span><span class="muted"><Icon n="right" s={16} /></span></button>))}</div>
        : <Empty icon="history" title="Not done yet" body="Your sets show up here after the first workout with it." />}
      {edit && <ExerciseForm old={ex} onClose={() => setEdit(false)} onDeleted={() => { back('library'); toast('Exercise deleted') }} />}
    </Page>
  )
}
export const METRIC: Record<Metric, string> = { max: 'Estimated one-rep max', weight: 'Heaviest weight', reps: 'Most reps', time: 'Longest time' }
export const metricName = (m: Metric, ex: Exercise) => (m === 'weight' && ex.bw ? 'Heaviest added weight' : METRIC[m])
/** For list rows: the equipment tells two lifts with the same name apart. */
export const metricLine = (m: Metric, ex: Exercise) => `${ex.equipment} · ${{ max: 'est. max', weight: 'heaviest', reps: 'most reps', time: 'longest' }[m]}`
type Range = '3m' | '1y' | 'all'

function Strength({ ex }: { ex: Exercise }) {
  const lift = lifts.value.get(ex.id)
  const all = lift?.points ?? []
  const since = (days: number) => all.filter((p) => p.date > addDays(today.value, -days))
  const recent = since(CONFIG.progress.shortRangeDays), year = since(365)
  const [range, setRange] = useState<Range>(recent.length > 1 ? '3m' : 'all')
  const [picked, setPicked] = useState<number | null>(null)
  if (!lift || !all.length) return null
  const points = { '3m': recent, '1y': year, all }[range]
  const i = Math.min(picked ?? points.length - 1, points.length - 1)
  const p = points[i], diff = points.length > 1 ? p.value - points[0].value : 0
  const say = (n: number) => `${fmtValue(points[n].value, lift.metric)}, ${fmtLong(points[n].date)}, ${fmtSet(points[n].set, ex)}`
  return (
    <>
      <div class="section-head" style="margin-top:24px"><h2>Strength</h2></div>
      <div class="card" data-testid="strength">
        <div class="muted" style="font:var(--t-foot-strong)">{metricName(lift.metric, ex)}</div>
        {p ? <>
          <div class="readout"><b>{fmtValue(p.value, lift.metric)}</b>{Math.abs(diff) >= 0.5 && i > 0 && <span class="muted">{diff > 0 ? '+' : '−'}{fmtValue(Math.abs(diff), lift.metric)} since {points[0].date.slice(0, 4) === today.value.slice(0, 4) ? fmtDay(points[0].date) : fmtYear(points[0].date)}</span>}</div>
          <div class="muted num" style="font:var(--t-foot);margin-bottom:10px">{fmtShort(p.date)}{lift.metric === 'max' ? ` · from ${fmtSet(p.set, ex)}` : lift.metric === 'weight' ? ` · ${fmtSet(p.set, ex)}` : ''}</div>
          <LineChart points={points} picked={i} onPick={setPicked} label={`${metricName(lift.metric, ex)} per workout`} text={say} />
        </> : <p class="muted" style="padding:28px 0;text-align:center;font:var(--t-sub)">Not done in this time.</p>}
        {all.length > recent.length && <div style="margin-top:14px"><Segmented label="Time range" value={range} options={[['3m', '3 months'], ['1y', '1 year'], ['all', 'All']]} onChange={(r) => { setRange(r); setPicked(null) }} /></div>}
      </div>
      <p class="muted" style="font:var(--t-foot);margin:8px 4px 0">{all.length === 1 ? 'The line starts with your next workout. ' : ''}{lift.metric === 'max' ? `An estimate from your best set each day: weight × (1 + reps ÷ 30). Sets above ${CONFIG.progress.estimateMaxReps} reps are left out.` : 'Your best set each day.'}</p>
    </>
  )
}
function RepBests({ ex }: { ex: Exercise }) {
  const [open, setOpen] = useState(false)
  const rows = ex.timed ? [] : repBests(ex.id, sessions.value)
  if (!rows.length) return null
  const shown = open ? rows : rows.slice(0, CONFIG.progress.repRows)
  return (
    <>
      <div class="section-head" style="margin-top:24px"><h2>Best weight by reps</h2></div>
      <div class="list" data-testid="rep-bests">
        {shown.map((r) => <div key={r.reps} class="row num"><span class="muted" style="width:92px">{plural(r.reps, 'rep')}</span><span class="grow" style="font:var(--t-strong)">{ex.bw ? '+' : ''}{fmtNum(r.weight)} lb</span><span class="muted" style="font:var(--t-foot)">{fmtYear(r.date)}</span></div>)}
        {rows.length > shown.length && <button class="row" onClick={() => setOpen(true)}><span class="grow">Show all {rows.length}</span><span class="muted"><Icon n="down" s={16} /></span></button>}
      </div>
    </>
  )
}
/** Heaviest weight, then most reps. */
function bestSet(ex: Exercise) {
  let best: { set: { weight: number | null; reps: number | null }; date: string } | null = null
  for (const s of sessions.value) for (const e of s.exercises) if (e.exerciseId === ex.id) for (const x of e.sets) {
    const a = x.weight ?? 0, b = best?.set.weight ?? 0
    if (x.done && (!best || a > b || (a === b && (x.reps ?? 0) > (best.set.reps ?? 0)))) best = { set: x, date: s.date }
  }
  return best
}
