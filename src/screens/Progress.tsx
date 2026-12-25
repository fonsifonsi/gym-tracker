import { useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { PALETTE, muscleColor } from '../logic/colors'
import { addDays, fmtDay } from '../logic/dates'
import { fmtValue, setsByWeek, sleepEffect, topLifts, weekStart } from '../logic/progress'
import { fmtNum } from '../logic/workout'
import { go } from '../router'
import { exerciseById, findExercise, lifts, sessions, sleep, targets, today } from '../store'
import { MUSCLES } from '../types'
import { Heatmap, Spark } from '../ui/chart'
import { Icon, Tri } from '../ui/icons'
import { Empty, Head, Page, Section } from '../ui/kit'
import { useDark } from '../ui/theme'
import { metricLine } from './History'
import { plural } from './Today'
import { summary } from './Week'

const P = CONFIG.progress

export default function Progress() {
  const start = weekStart(today.value)
  if (!sessions.value.length) return (
    <Page tab><Head title="Progress" /><Empty icon="progress" title="Nothing to show yet" body="Finish your first workout. Your lifts, muscles and weeks show up here." /></Page>
  )
  const now = summary(start), last = summary(addDays(start, -7))
  const tile = (name: string, a: number, b: number) => <div class="tile"><small>{name}</small><b>{a}</b><small class="num">{b} last week</small></div>
  return (
    <Page tab>
      <Head title="Progress" />
      <div class="section-head"><h2>This week</h2><button class="link" onClick={() => go(`week/${start}`)}>Recap</button></div>
      <div class="tiles">{tile('Workouts', now.workouts, last.workouts)}{tile('Sets', now.sets, last.sets)}{tile('New bests', now.bests.length, last.bests.length)}</div>
      <Section title="Your lifts"><Lifts /></Section>
      <Section title="Muscles by week"><Muscles /></Section>
      <Section title="Sleep and lifting"><Sleep /></Section>
    </Page>
  )
}

function Lifts() {
  const top = topLifts(lifts.value, addDays(weekStart(today.value), (1 - P.weeks) * 7))
  if (!top.length) return <Empty icon="dumbbell" title={`Nothing in the last ${P.weeks} weeks`} body="Your most trained exercises show up here." />
  return (
    <>
      <div class="list" data-testid="lifts">{top.map(({ id, metric, points }) => {
        const ex = exerciseById(id), end = points.at(-1)!.value, diff = Math.round((end - points[0].value) * 10) / 10
        return (
          <button key={id} class="row" style="min-height:68px" onClick={() => go(`exercise/${id}`)}>
            <span class="grow"><div class="clip" style="font:var(--t-strong)">{ex.name}</div><div class="sub clip">{metricLine(metric, ex)}</div></span>
            <Spark points={points} />
            <span class="num" style="width:78px;text-align:right"><div style="font:var(--t-strong)">{fmtValue(end, metric)}</div>
              <div class="muted" style="font:var(--t-foot);display:flex;align-items:center;justify-content:flex-end;gap:4px">{points.length === 1 ? (lifts.value.get(id)!.points.length === 1 ? 'First time' : '1 workout') : Math.abs(diff) < 0.5 ? 'Same' : <><span class="sr">{diff > 0 ? 'up' : 'down'}</span><span style={`color:var(--${diff > 0 ? 'accent' : 'ink-2'})`}><Tri up={diff > 0} /></span>{fmtValue(Math.abs(diff), metric)}</>}</div></span>
          </button>)
      })}</div>
      <p class="muted" style="font:var(--t-foot);margin:8px 4px 0">First to latest workout of the last {P.weeks} weeks. Tap one for its full history.</p>
    </>
  )
}

function Muscles() {
  const dark = useDark()
  const [picked, setPicked] = useState<[number, number] | null>(null)
  const weeks = setsByWeek(sessions.value, findExercise, today.value)
  const week = (i: number) => (i === weeks.length - 1 ? 'this week' : i === weeks.length - 2 ? 'last week' : `week of ${fmtDay(weeks[i].start)}`)
  const target = targets.value
  const rows = MUSCLES.map(([m, name]) => ({
    key: m, name,
    colors: weeks.map((w) => (w.sets[m] ? muscleColor('sets', dark, w.sets[m], target[m], 0) : '')),
    texts: weeks.map((w, i) => `${fmtNum(w.sets[m])} of ${target[m]} sets, ${week(i)}`),
  }))
  const ramp = PALETTE[dark ? 'dark' : 'light'].sets
  return (
    <div class="card" data-testid="heatmap">
      <div aria-live="polite" class="fig-info" style="margin:0 0 12px">{picked
        ? <><b>{rows[picked[0]].name}</b><span class="muted num">{rows[picked[0]].texts[picked[1]]}</span></>
        : <><span class="muted" style="font:var(--t-foot)">0 sets</span><span class="heat-zero" /><span class="ramp" style={`background:linear-gradient(90deg,${ramp.join(',')})`} /><span class="muted" style="font:var(--t-foot)">At target</span></>}</div>
      <Heatmap label="Sets per muscle and week" rows={rows} picked={picked} onPick={(r, c) => setPicked([r, c])} from={fmtDay(weeks[0].start)} to="This week" />
    </div>
  )
}

function Sleep() {
  const { good, other, missing } = sleepEffect(sessions.value, sleep.value, lifts.value)
  const pct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`
  const how = `Each lift is compared with your own last ${P.compareWith} times doing it.`
  if (missing[0] || missing[1]) {
    const need = [missing[0] && `${plural(missing[0], 'workout')} after good nights`, missing[1] && `${plural(missing[1], 'workout')} after other nights`].filter(Boolean).join(' and ')
    return (
      <div class="notice" data-testid="sleep-effect"><div class="ic"><Icon n="moon" s={22} /></div>
        <div class="grow"><h3>Too early to tell</h3><p>Still needed: {need}. Only days with a logged night count. {how}</p></div></div>
    )
  }
  const a = Math.round(good.change! * 10) / 10, b = Math.round(other.change! * 10) / 10, diff = a - b
  const clear = Math.abs(diff) >= P.clearDifference
  return (
    <div class="card" data-testid="sleep-effect">
      <h3 style="font:var(--t-strong)">{!clear ? 'No clear difference so far' : `Your lifts were ${Math.abs(diff).toFixed(1)}% ${diff > 0 ? 'better' : 'lower'} after good nights`}</h3>
      <div class="tiles" style="margin:14px 0 12px">
        <div class="tile flat"><small>Good nights</small><b>{pct(a)}</b><small>{plural(good.workouts, 'workout')}</small></div>
        <div class="tile flat"><small>Other nights</small><b>{pct(b)}</b><small>{plural(other.workouts, 'workout')}</small></div>
      </div>
      <p class="muted" style="font:var(--t-foot)">{how} A good night is {CONFIG.sleepGoodMinutes / 60} hours or more and not rated poor. This is a pattern, not proof.</p>
    </div>
  )
}
