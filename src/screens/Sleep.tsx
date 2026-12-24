import { useState } from 'preact/hooks'
import { addDays, fmtLong, fmtShort } from '../logic/dates'
import { averageSleep, fmtDuration, fmtTime, isTime, nightMinutes, QUALITY, sleepMinutes, sleepPrefill } from '../logic/sleep'
import { deleteNight, saveNight, sleep, today } from '../store'
import { Icon } from '../ui/icons'
import { Empty, Page, Sheet, toast } from '../ui/kit'
import { plural } from './Today'

export function SleepForm({ date, onDone, skip }: { date: string; onDone: () => void; skip?: () => void }) {
  const old = sleep.value.find((n) => n.date === date)
  const start = old ?? sleepPrefill(sleep.value, date)
  const [bed, setBed] = useState(start.bed)
  const [wake, setWake] = useState(start.wake)
  const [quality, setQuality] = useState<number | null>(old?.quality ?? null)
  /** The iPhone picker has a Reset button that empties the field. Go back to the time it started with. */
  const pick = (set: (t: string) => void, was: string) => (e: { currentTarget: HTMLInputElement }) => {
    if (!e.currentTarget.value) e.currentTarget.value = was
    set(e.currentTarget.value)
  }
  const min = isTime(bed) && isTime(wake) ? sleepMinutes(bed, wake) : 0
  return (
    <div class="stack">
      <div class="times">
        <label class="time"><span class="label">Went to bed</span><input type="time" value={bed} onInput={pick(setBed, start.bed)} /></label>
        <label class="time"><span class="label">Woke up</span><input type="time" value={wake} onInput={pick(setWake, start.wake)} /></label>
      </div>
      <div class="quality" role="group" aria-label="Sleep quality">
        {QUALITY.map((q, i) => <button key={q} aria-pressed={quality === i + 1} aria-label={`Quality ${i + 1} of 5, ${q}`} onClick={() => setQuality(quality === i + 1 ? null : i + 1)}><b>{i + 1}</b>{q}</button>)}
      </div>
      <div class="btn-row" style={skip || old ? 'grid-template-columns:1fr auto;grid-auto-columns:auto' : ''}>
        <button class={`btn press ${skip ? 'soft' : 'primary'}`} disabled={min === 0} onClick={() => { saveNight({ date, bed, wake, quality }); toast('Sleep saved'); onDone() }}>
          {min ? <>Save <span class="num">{fmtDuration(min)}</span></> : 'Pick two different times'}
        </button>
        {skip && <button class="btn plain press" style="width:auto" onClick={skip}>Skip</button>}
        {old && !skip && <button class="btn press" style="width:60px;padding:0" aria-label="Delete this night" onClick={() => { deleteNight(date); toast('Night removed'); onDone() }}><Icon n="trash" s={22} /></button>}
      </div>
    </div>
  )
}
export const SleepSheet = ({ date, onClose }: { date: string; onClose: () => void }) => (
  <Sheet title="Sleep" onClose={onClose}>{(close) => (
    <><p class="muted" style="margin:0 0 16px">The night before {fmtLong(date)}</p><SleepForm date={date} onDone={() => close()} /></>
  )}</Sheet>
)

export function SleepLog() {
  const [edit, setEdit] = useState<string | null>(null)
  const nights = [...sleep.value].sort((a, b) => (a.date < b.date ? 1 : -1))
  const day = today.value
  const week = averageSleep(nights, day), month = averageSleep(nights, day, 30)
  const missing = Array.from({ length: 7 }, (_, i) => addDays(day, -i)).filter((d) => !nights.some((n) => n.date === d))
  return (
    <Page title="Sleep log" backTo="more">
      <h1 class="title">Sleep log</h1>
      <div class="tiles" style="margin:20px 0 28px">
        <div class="tile"><small>7-day average</small><b class="num">{week ? fmtDuration(week.minutes) : '–'}</b><small>{plural(week?.nights ?? 0, 'night')}</small></div>
        <div class="tile"><small>30-day average</small><b class="num">{month ? fmtDuration(month.minutes) : '–'}</b><small>{plural(month?.nights ?? 0, 'night')}</small></div>
      </div>
      {missing.length > 0 && <>
        <div class="label" style="margin:0 0 8px 4px">Not logged this week</div>
        <div class="chips" style="margin-bottom:28px">{missing.map((d) => <button key={d} class="chip press" onClick={() => setEdit(d)}>{fmtShort(d)}</button>)}</div>
      </>}
      {nights.length ? (
        <div class="list">{nights.map((n) => (
          <button key={n.date} class="row" onClick={() => setEdit(n.date)}>
            <span class="grow"><div style="font:var(--t-strong)">{fmtShort(n.date)}</div><div class="sub num">{fmtTime(n.bed)} to {fmtTime(n.wake)}{n.quality ? ` · ${QUALITY[n.quality - 1]}` : ''}</div></span>
            <span class="num" style="font:var(--t-strong)">{fmtDuration(nightMinutes(n))}</span><span class="muted"><Icon n="right" s={16} /></span>
          </button>))}</div>
      ) : <Empty icon="moon" title="No nights logged" body="Log a night from Today, or pick a day above. Skipped nights simply stay blank." />}
      {edit && <SleepSheet date={edit} onClose={() => setEdit(null)} />}
    </Page>
  )
}
