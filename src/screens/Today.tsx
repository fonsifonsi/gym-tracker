import { useSignal } from '@preact/signals'
import { useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { backupDue } from '../logic/backup'
import { addDays, fmtLong, fmtRelative, fmtWeek, weekday, WEEKDAYS } from '../logic/dates'
import { weekStart, weekSummary } from '../logic/progress'
import { upNext } from '../logic/rotation'
import { averageSleep, fmtDuration, nightMinutes, QUALITY } from '../logic/sleep'
import { blank, countSets, draftFromRoutine, fmtSet, uid } from '../logic/workout'
import { go } from '../router'
import { deleteRoutines, draft, exerciseById, lifts, orderedRoutines, patchSettings, recentSessions, sessions, setDraft, settings, sleep, today } from '../store'
import type { Draft, Routine, Session } from '../types'
import { isIOS, isStandalone, unlockSound } from '../ui/device'
import { Icon } from '../ui/icons'
import { ask, Cover, Empty, Head, Page, Section, Sheet } from '../ui/kit'
import { exportNow } from './backup'
import { NewRoutine } from './Plan'
import { SleepForm, SleepSheet } from './Sleep'

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** Starts a workout. An unfinished one is never replaced without asking. */
export async function begin(d: Draft) {
  if (draft.value) {
    const { done } = countSets(draft.value.exercises)
    const ok = await ask({
      title: 'You have an unfinished workout',
      body: `${draft.value.name} has ${plural(done, 'checked set')}. Starting ${d.name} throws it away.`,
      yes: `Discard it and start ${d.name}`, no: 'Keep the unfinished one',
    })
    if (!ok) return
  }
  unlockSound()
  setDraft({ ...d, id: uid() })
  go('workout')
}
export const beginRoutine = (r: Routine) => begin(draftFromRoutine(r, sessions.value, Date.now()))

export function Today() {
  const s = settings.value
  const day = today.value
  const d = draft.value
  const [choosing, setChoosing] = useState(false)
  const [creating, setCreating] = useState(false)
  const [editNight, setEditNight] = useState(false)
  const night = sleep.value.find((n) => n.date === day)
  const avg = averageSleep(sleep.value, day)
  const doneToday = sessions.value.filter((x) => x.date === day)
  const next = upNext(routinesNow(), s.mode, s.nextRoutineId, day, doneToday.map((x) => x.routineId))
  const recent = recentSessions.value.slice(0, CONFIG.repeatOnToday)

  return (
    <Page tab>
      <Head title="Today" eyebrow={fmtLong(day)} right={<button class="round press" aria-label="More" onClick={() => go('more')}><Icon n="gear" s={22} /></button>} />
      <div class="stack">
        {!night && s.sleepSkipped !== day && (
          <div class="card">
            <h2 style="margin-bottom:14px">How did you sleep?</h2>
            <SleepForm date={day} onDone={() => {}} skip={() => patchSettings({ sleepSkipped: day })} />
          </div>
        )}
        {d ? <ResumeButton d={d} /> : <StartButton next={next} doneToday={doneToday} onChoose={() => setChoosing(true)} onCreate={() => setCreating(true)} />}
        {!d && (next || routinesNow().length > 0) && (
          <button class="btn plain press" style="min-height:44px;margin-top:4px" onClick={() => setChoosing(true)}><Icon n="swap" s={18} />Choose another workout</button>
        )}
        <Notices />
        <RecapCard />
        {(night || (avg && s.sleepSkipped === day)) && (
          <div class="tiles">
            <button class="tile press" onClick={() => setEditNight(true)}>
              <small>Last night</small>
              <b class="num">{night ? fmtDuration(nightMinutes(night)) : 'Not logged'}</b>
              <small>{night ? (night.quality ? QUALITY[night.quality - 1] : 'No rating') : 'Tap to add'}</small>
            </button>
            <button class="tile press" onClick={() => go('sleep')}>
              <small>7-day average</small>
              <b class="num">{avg ? fmtDuration(avg.minutes) : '–'}</b>
              <small>{avg ? `${plural(avg.nights, 'night')} logged` : 'No nights yet'}</small>
            </button>
          </div>
        )}
      </div>

      <Section title="Routines" right={<button class="link" onClick={() => go('plan', { replace: true })}>View all</button>}>
        <div class="rail">
          {orderedRoutines.value.map((r) => (
            <button key={r.id} class="rcard press" onClick={() => go(`routine/${r.id}`)}>
              <Cover n={r.cover} />
              <div class="txt"><div class="clip" style="font:var(--t-strong)">{r.name}</div><div class="muted clip" style="font:var(--t-foot)">{r.sample ? 'Sample · ' : ''}{plural(r.items.length, 'exercise')}</div></div>
            </button>
          ))}
          <button class="rcard add press" onClick={() => setCreating(true)}>
            <div class="cover-add"><Icon n="plus" s={26} w={2.6} /></div>
            <div class="txt"><div style="font:var(--t-strong)">New routine</div><div class="muted" style="font:var(--t-foot)">Build your own</div></div>
          </button>
        </div>
      </Section>

      <Section title="Repeat a workout" right={recent.length > 0 && <button class="link" onClick={() => go('history')}>View all</button>}>
        {recent.length ? <div class="rail">{recent.map((x) => <SessionCard key={x.id} s={x} />)}</div>
          : <Empty icon="repeat" title="Nothing here yet" body="Every workout you finish shows up here, ready to do again." />}
      </Section>

      {choosing && <ChooseSheet onClose={() => setChoosing(false)} />}
      {creating && <NewRoutine onClose={() => setCreating(false)} />}
      {editNight && <SleepSheet date={day} onClose={() => setEditNight(false)} />}
    </Page>
  )
}
const routinesNow = () => orderedRoutines.value

function StartButton({ next, doneToday, onChoose, onCreate }: { next: ReturnType<typeof upNext>; doneToday: Session[]; onChoose: () => void; onCreate: () => void }) {
  if (!next) {
    const none = !routinesNow().length
    return (
      <button class="hero press" data-testid="start" onClick={none ? onCreate : onChoose}>
        <span class="grow"><b>{none ? 'Create your first routine' : 'Start a workout'}</b><small>{none ? 'Then start it from here' : 'No routine has a fixed day yet'}</small></span>
        <Icon n={none ? 'plus' : 'go'} s={30} w={2.2} />
      </button>
    )
  }
  const r = next.routine
  const lead = doneToday.length ? `${doneToday.at(-1)!.name} is done today. ` : ''
  const why = next.reason === 'rotation' ? 'Next in your rotation' : next.reason === 'today' ? 'Planned for today' : `Planned for ${WEEKDAYS[weekday(next.day!)]}`
  return (
    <button class="hero press" data-testid="start" onClick={() => beginRoutine(r)}>
      <span class="grow"><b class="clip2">Start {r.name}</b><small>{lead}{why} · {plural(r.items.length, 'exercise')}</small></span>
      <Icon n="go" s={30} w={2.2} />
    </button>
  )
}
function ResumeButton({ d }: { d: Draft }) {
  const { done, total } = countSets(d.exercises)
  return (
    <button class="hero press" data-testid="resume" onClick={() => { unlockSound(); go('workout') }}>
      <span class="grow"><b class="clip2">{d.editing ? 'Continue editing' : 'Resume'} {d.name}</b><small>{done} of {plural(total, 'set')} done</small></span>
      <Icon n="go" s={30} w={2.2} />
      <span class="fill" style={`width:${total ? (done / total) * 100 : 0}%`} />
    </button>
  )
}

function ChooseSheet({ onClose }: { onClose: () => void }) {
  const list = orderedRoutines.value
  return (
    <Sheet title="Choose a workout" onClose={onClose}>{(close) => (
      <div class="list">
        {list.map((r) => (
          <button key={r.id} class="row" onClick={() => close(() => beginRoutine(r))}>
            <Cover n={r.cover} style="width:44px;height:44px;border-radius:12px" />
            <span class="grow"><div class="clip" style="font:var(--t-strong)">{r.name}</div><div class="sub">{plural(r.items.length, 'exercise')}{r.id === settings.value.nextRoutineId && settings.value.mode === 'rotation' ? ' · Up next' : ''}</div></span>
            <Icon n="right" s={18} />
          </button>
        ))}
        <button class="row" onClick={() => close(() => begin(blank(Date.now())))}>
          <span class="thumb none s" style="width:44px;height:44px"><Icon n="plus" s={22} /></span>
          <span class="grow"><div style="font:var(--t-strong)">Empty workout</div><div class="sub">Add exercises as you go</div></span>
          <Icon n="right" s={18} />
        </button>
      </div>)}
    </Sheet>
  )
}

export function sessionSummary(s: Session): string {
  const names = s.exercises.map((e) => exerciseById(e.exerciseId).name)
  return [...new Set(names)].slice(0, 3).join(', ')
}
function SessionCard({ s }: { s: Session }) {
  const top = s.exercises[0]
  const ex = top && exerciseById(top.exerciseId)
  const best = top && [...top.sets].sort((a, b) => (b.weight ?? 0) - (a.weight ?? 0))[0]
  return (
    <button class="wcard press" onClick={() => go(`session/${s.id}`)}>
      <span style="min-width:0;width:100%"><span class="muted" style="font:var(--t-foot)">{fmtRelative(s.date, today.value)} · {plural(countSets(s.exercises).done, 'set')}</span><b class="clip2">{s.name}</b></span>
      <span class="muted clip" style="font:var(--t-foot);width:100%">{ex && best ? `${ex.name} ${fmtSet(best, ex)}` : ''}{s.exercises.length > 1 ? ` +${s.exercises.length - 1}` : ''}</span>
    </button>
  )
}

/** From Sunday on: last week in one line, until it is opened or closed. */
function RecapCard() {
  const start = addDays(weekStart(today.value), -7)
  if (settings.value.recapSeen === start) return null
  const w = weekSummary(start, sessions.value, sleep.value, lifts.value)
  if (!w.workouts) return null
  const seen = () => patchSettings({ recapSeen: start })
  return (
    <div class="notice" data-testid="recap-card">
      <div class="ic"><Icon n="progress" s={22} /></div>
      <div class="grow"><h3>Your week, {fmtWeek(start)}</h3>
        <p>{plural(w.workouts, 'workout')}, {plural(w.sets, 'set')}{w.bests.length ? `, ${plural(w.bests.length, 'new best')}` : ''}.</p>
        <div class="acts">
          <button class="btn small soft press" onClick={() => { seen(); go(`week/${start}`) }}>See recap</button>
          <button class="btn small plain press" onClick={seen}>Dismiss</button>
        </div></div>
    </div>
  )
}

function Notices() {
  const s = settings.value
  const busy = useSignal(false)
  const sample = routinesNow().filter((r) => r.sample)
  if (isIOS() && !isStandalone() && !s.installHintDismissed) return (
    <div class="notice">
      <div class="ic"><Icon n="share" s={22} /></div>
      <div class="grow"><h3>Install it before you log anything</h3>
        <p>In Safari, tap Share, then Add to Home Screen. If you do not see Share, open the menu next to the address. The Home Screen app keeps its own data, so workouts logged here do not move over.</p>
        <div class="acts"><button class="btn small press" onClick={() => patchSettings({ installHintDismissed: true })}>Got it</button></div></div>
    </div>
  )
  if (!s.welcomed && sample.length > 0) return (
    <div class="notice">
      <div class="ic"><Icon n="plan" s={22} /></div>
      <div class="grow"><h3>This is a sample split</h3>
        <p>Push, Pull and Legs are only examples. Change them into your own split, or start with nothing.</p>
        <div class="acts">
          <button class="btn small press" onClick={() => patchSettings({ welcomed: true })}>Keep it</button>
          <button class="btn small plain press" onClick={async () => {
            if (await ask({ title: 'Delete the sample split?', body: 'Push, Pull and Legs are removed. You can build your own routines right away.', yes: 'Delete the samples' })) { deleteRoutines(sample.map((r) => r.id)); patchSettings({ welcomed: true }) }
          }}>Start empty</button>
        </div></div>
    </div>
  )
  if (backupDue(s, sessions.value.length, sleep.value.length, Date.now())) return (
    <div class="notice" data-testid="backup-card">
      <div class="ic"><Icon n="exportIcon" s={22} /></div>
      <div class="grow"><h3>Time for a backup</h3>
        <p>{s.lastBackupAt ? 'Your last backup is over a week old.' : 'You have not saved a backup yet.'} iPhones can clear a web app's data, so keep a copy in Files.</p>
        <div class="acts">
          <button class="btn small primary press" disabled={busy.value} onClick={async () => { busy.value = true; await exportNow(); busy.value = false }}>Export now</button>
          <button class="btn small plain press" onClick={() => patchSettings({ backupSnoozedAt: Date.now() })}>Later</button>
        </div></div>
    </div>
  )
  return null
}
