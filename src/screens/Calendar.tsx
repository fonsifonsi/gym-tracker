import { useRef, useState } from 'preact/hooks'
import { dayColor, restDays } from '../logic/calendar'
import { dayToDate, fmtLong, fmtMonth, monthGrid, WEEKDAYS } from '../logic/dates'
import { fmtDuration, fmtTime, nightMinutes, QUALITY } from '../logic/sleep'
import { go } from '../router'
import { sessions, settings, sleep, today, trainedDays } from '../store'
import { Icon } from '../ui/icons'
import { Head, Page, Sheet } from '../ui/kit'
import { SessionRow } from './History'
import { SleepSheet } from './Sleep'
import { plural } from './Today'

const Moon = ({ s = 9 }: { s?: number }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 14.8A9 9 0 0 1 9.2 3.5a9 9 0 1 0 11.3 11.3z" /></svg>
let kept: { y: number; m: number } | null = null

export function Calendar() {
  const now = dayToDate(today.value)
  const [view, setView] = useState(kept ?? { y: now.getFullYear(), m: now.getMonth() })
  const [open, setOpen] = useState<string | null>(null)
  const [night, setNight] = useState<string | null>(null)
  const current = view.y === now.getFullYear() && view.m === now.getMonth()
  const show = (y: number, m: number) => { const d = new Date(y, m, 1); kept = { y: d.getFullYear(), m: d.getMonth() }; setView(kept) }
  const input = { trained: trainedDays.value, scheduleLog: settings.value.scheduleLog, redGap: settings.value.redGap, today: today.value }
  const grid = monthGrid(view.y, view.m)
  const days = grid.filter((d): d is string => !!d)
  const logged = new Set(sleep.value.map((n) => n.date))
  const workouts = sessions.value.filter((s) => days.includes(s.date))
  const nights = sleep.value.filter((n) => days.includes(n.date))
  const rest = restDays(trainedDays.value, today.value)
  const swipe = useRef<{ x: number; y: number } | null>(null)

  return (
    <Page tab>
      <Head title="Calendar" right={!current && <button class="btn small press" onClick={() => show(now.getFullYear(), now.getMonth())}>Today</button>} />
      <div class="card" style="padding:12px 12px 16px"
        onPointerDown={(e) => { swipe.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={(e) => { const s = swipe.current; swipe.current = null; if (s && Math.abs(e.clientX - s.x) > 60 && Math.abs(e.clientY - s.y) < 50) show(view.y, view.m + (e.clientX < s.x ? 1 : -1)) }} >
        <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px">
          <button class="dots" aria-label="Previous month" onClick={() => show(view.y, view.m - 1)}><Icon n="left" s={20} w={2.4} /></button>
          <h2 aria-live="polite">{fmtMonth(view.y, view.m)}</h2>
          <button class="dots" aria-label="Next month" onClick={() => show(view.y, view.m + 1)}><Icon n="right" s={20} w={2.4} /></button>
        </div>
        <div class="cal" key={`${view.y}-${view.m}`} style="animation:fade var(--mid);touch-action:pan-y">
          {WEEKDAYS.map((d) => <div key={d} class="wd" aria-hidden="true">{d.slice(0, 3)}</div>)}
          {grid.map((d, i) => {
            if (!d) return <span key={`x${i}`} />
            const c = dayColor(d, input)
            const slept = logged.has(d)
            return (
              <button key={d} class={`cal-day num ${c ?? ''} ${d > today.value ? 'future' : ''} ${d === today.value ? 'today' : ''}`} data-day={d}
                aria-label={`${fmtLong(d)}${c === 'green' ? ', trained' : c === 'red' ? ', missed' : ''}${slept ? ', sleep logged' : ''}`} onClick={() => setOpen(d)}>
                {Number(d.slice(8))}{slept && <span class="moon"><Moon /></span>}
              </button>)
          })}
        </div>
        <div class="legend" style="padding:16px 8px 0">
          <span><i style="background:var(--trained)" />Trained</span>
          <span><i style="background:var(--missed-soft);box-shadow:inset 0 0 0 1.5px var(--missed)" />{settings.value.mode === 'weekdays' ? 'Skipped a planned day' : `${settings.value.redGap}+ days without training`}</span>
          <span><Moon s={12} />Sleep logged</span>
        </div>
      </div>
      <div class="tiles" style="margin-top:12px">
        <div class="tile"><small>{current ? 'This month' : fmtMonth(view.y, view.m).split(' ')[0]}</small><b class="num">{workouts.length}</b><small>{workouts.length === 1 ? 'workout' : 'workouts'}</small></div>
        <div class="tile"><small>Rest</small><b class="num">{rest ?? '–'}</b><small>{rest === null ? 'no workout yet' : rest === 1 ? 'day so far' : 'days so far'}</small></div>
        <div class="tile"><small>Avg sleep</small><b class="num">{nights.length ? fmtDuration(nights.reduce((a, n) => a + nightMinutes(n), 0) / nights.length) : '–'}</b><small>{plural(nights.length, 'night')}</small></div>
      </div>
      {open && <DaySheet day={open} onClose={() => setOpen(null)} onSleep={() => setNight(open)} />}
      {night && <SleepSheet date={night} onClose={() => setNight(null)} />}
    </Page>
  )
}

function DaySheet({ day, onClose, onSleep }: { day: string; onClose: () => void; onSleep: () => void }) {
  const list = sessions.value.filter((s) => s.date === day).sort((a, b) => a.startedAt - b.startedAt)
  const n = sleep.value.find((x) => x.date === day)
  const s = settings.value
  const c = dayColor(day, { trained: trainedDays.value, scheduleLog: s.scheduleLog, redGap: s.redGap, today: today.value })
  const mode = s.scheduleLog.filter((e) => e.from <= day).at(-1)?.mode
  const future = day > today.value
  const text = c === 'red' ? (mode === 'weekdays' ? 'A workout was planned for this day.' : `At least ${s.redGap} days in a row without training.`)
    : future ? 'Still to come.' : day === today.value ? 'No workout yet today.' : 'Rest day.'
  return (
    <Sheet title={fmtLong(day)} onClose={onClose}>{(close) => (
      <>
        {list.length ? <div class="list">{list.map((x) => <SessionRow key={x.id} s={x} onTap={() => close(() => go(`session/${x.id}`))} />)}</div>
          : <div class="list"><div class="row"><span class="thumb none s" style="width:44px;height:44px"><Icon n="dumbbell" s={22} /></span><span class="grow">{text}</span></div></div>}
        {!future && <div class="list" style="margin-top:12px">
          <button class="row" style="min-height:72px" onClick={() => close(onSleep)}>
            <span class="thumb none s" style="width:44px;height:44px"><Icon n="moon" s={22} /></span>
            <span class="grow">{n ? <><div class="num" style="font:var(--t-strong)">{fmtDuration(nightMinutes(n))} of sleep</div><div class="sub num">{fmtTime(n.bed)} to {fmtTime(n.wake)}{n.quality ? ` · ${QUALITY[n.quality - 1]}` : ''}</div></> : <><div style="font:var(--t-strong)">Sleep not logged</div><div class="sub">Tap to add this night</div></>}</span>
            <span class="muted"><Icon n="right" s={16} /></span>
          </button>
        </div>}
      </>)}
    </Sheet>
  )
}
