import { Fragment } from 'preact'
import { useState } from 'preact/hooks'
import { addDays, daysBetween, fmtWeek, isDay } from '../logic/dates'
import { fmtValue, weekStart, weekSummary, type Best } from '../logic/progress'
import { fmtDuration } from '../logic/sleep'
import { go } from '../router'
import { exerciseById, lifts, recentSessions, sessions, sleep, today } from '../store'
import { Icon } from '../ui/icons'
import { Empty, Page } from '../ui/kit'
import { metricLine, SessionRow } from './History'

export const summary = (start: string) => weekSummary(start, sessions.value, sleep.value, lifts.value)

export function WeekPage({ id }: { id: string }) {
  const now = weekStart(today.value)
  const [start, setStart] = useState(isDay(id) && id <= now ? weekStart(id) : now)
  const w = summary(start), before = summary(addDays(start, -7))
  const oldest = recentSessions.value.at(-1)?.date
  const ago = daysBetween(start, now) / 7
  const list = recentSessions.value.filter((s) => s.date >= start && s.date < addDays(start, 7))
  const rows: [string, string | number, string | number][] = [
    ['Workouts', w.workouts, before.workouts], ['Sets', w.sets, before.sets],
    ['Time', w.minutes ? fmtDuration(w.minutes) : '–', before.minutes ? fmtDuration(before.minutes) : '–'],
    ['Average sleep', w.sleep === null ? '–' : fmtDuration(w.sleep), before.sleep === null ? '–' : fmtDuration(before.sleep)],
    ['New bests', w.bests.length, before.bests.length],
  ]
  return (
    <Page title="Your week" backTo="progress">
      <div class="eyebrow">{ago === 0 ? 'This week so far' : ago === 1 ? 'Last week' : `${ago} weeks ago`}</div>
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:20px">
        <h1 class="title grow num" style="font:var(--t-title)">{fmtWeek(start)}</h1>
        <button class="round press" aria-label="Week before" disabled={!oldest || start <= weekStart(oldest)} onClick={() => setStart(addDays(start, -7))}><Icon n="left" s={20} w={2.4} /></button>
        <button class="round press" aria-label="Week after" disabled={ago === 0} onClick={() => setStart(addDays(start, 7))}><Icon n="right" s={20} w={2.4} /></button>
      </div>
      <div class="card compare num" data-testid="week">
        <span class="hd" /><span class="hd n">{ago === 0 ? 'So far' : 'That week'}</span><span class="hd n">Week before</span>
        {rows.map(([name, a, b]) => <Fragment key={name}><hr /><span>{name}</span><span class="n" style="font:var(--t-strong)">{a}</span><span class="n muted">{b}</span></Fragment>)}
      </div>
      {w.bests.length > 0 && <><div class="section-head" style="margin-top:24px"><h2>New bests</h2></div><div class="list">{w.bests.map((b) => <BestRow key={b.id} b={b} />)}</div></>}
      <div class="section-head" style="margin-top:24px"><h2>Workouts</h2></div>
      {list.length ? <div class="list">{list.map((s) => <SessionRow key={s.id} s={s} />)}</div> : <Empty icon="dumbbell" title={ago === 0 ? 'No workouts yet this week' : 'No workouts this week'} body="Weeks run from Sunday to Saturday." />}
    </Page>
  )
}
function BestRow({ b }: { b: Best }) {
  const ex = exerciseById(b.id)
  return (
    <button class="row" onClick={() => go(`exercise/${b.id}`)}>
      <span class="grow"><div class="clip" style="font:var(--t-strong)">{ex.name}</div><div class="sub clip">{metricLine(b.metric, ex)}</div></span>
      <span class="num" style="text-align:right"><div style="font:var(--t-strong)">{fmtValue(b.value, b.metric)}</div><div class="muted" style="font:var(--t-foot)">before {fmtValue(b.before, b.metric)}</div></span>
    </button>
  )
}
