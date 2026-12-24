import { useEffect, useState } from 'preact/hooks'
import type { ComponentType } from 'preact'
import { goTab, isTab, route, type Tab } from './router'
import { draft, settings, status, today } from './store'
import { toDay } from './logic/dates'
import { Icon, Mark } from './ui/icons'
import { Empty, Head, Overlays, Page } from './ui/kit'
import { Calendar } from './screens/Calendar'
import { Done, ExercisePage, History, SessionPage } from './screens/History'
import { Library, More } from './screens/More'
import { Plan } from './screens/Plan'
import { RoutinePage } from './screens/Routine'
import { SleepLog } from './screens/Sleep'
import { Today } from './screens/Today'
import { WeekPage } from './screens/Week'
import { MiniBar, RestBar, RestBell, Workout } from './screens/Workout'

const TAB_BAR: [Tab, string, string][] = [['today', 'Today', 'today'], ['plan', 'Plan', 'plan'], ['body', 'Body', 'body'], ['calendar', 'Calendar', 'calendar'], ['progress', 'Progress', 'progress']]

/** Loads a screen on first use. The service worker has it ready offline. */
function lazy(title: string, icon: string, load: () => Promise<{ default: ComponentType }>) {
  let Ready: ComponentType | null = null
  return function Lazy() {
    const [, setReady] = useState(!!Ready)
    const [failed, setFailed] = useState(false)
    useEffect(() => { if (!Ready) load().then((m) => { Ready = m.default; setReady(true) }).catch(() => setFailed(true)) }, [])
    if (Ready) return <Ready />
    return <Page tab><Head title={title} />{failed ? <Empty icon={icon} title="Could not load this tab" body="Connect to the internet once, then open it again." /> : <div class="card" style="height:52dvh" aria-label="Loading" />}</Page>
  }
}
const Body = lazy('Body', 'body', () => import('./screens/Body'))
const Progress = lazy('Progress', 'progress', () => import('./screens/Progress'))

function Screen() {
  const { name, id } = route.value
  switch (name) {
    case 'plan': return <Plan />
    case 'body': return <Body />
    case 'calendar': return <Calendar />
    case 'progress': return <Progress />
    case 'week': return <WeekPage id={id} />
    case 'more': return <More />
    case 'routine': return <RoutinePage id={id} />
    case 'workout': return <Workout />
    case 'done': return <Done id={id} />
    case 'session': return <SessionPage id={id} />
    case 'history': return <History />
    case 'exercise': return <ExercisePage id={id} />
    case 'library': return <Library />
    case 'sleep': return <SleepLog />
    default: return <Today />
  }
}

export function App() {
  useEffect(() => {
    const tick = () => { const d = toDay(Date.now()); if (d !== today.value) today.value = d }
    const t = setInterval(tick, 20_000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', tick) }
  }, [])
  if (status.value === 'loading') return <div class="boot" aria-label="Loading"><Mark /></div>
  if (status.value === 'error') return (
    <div class="boot"><Mark /><h1 style="font:var(--t-head)">Storage is not available</h1>
      <p class="muted" style="max-width:300px">The app saves everything on this phone and could not open its storage. Private browsing blocks it. Your data is not deleted.</p>
      <button class="btn small primary press" onClick={() => location.reload()}>Try again</button></div>
  )
  const { path, name } = route.value
  const tab = isTab(name)
  return (
    <>
      <Screen key={path} />
      {tab && (
        <div class="tabs-wrap">
          {draft.value && name !== 'today' && <MiniBar />}
          <nav class="tabs" aria-label="Main">{TAB_BAR.map(([k, text, icon]) => (
            <button key={k} class="tab" aria-current={name === k ? 'page' : undefined} onClick={() => goTab(k)}><Icon n={icon} s={23} />{text}</button>))}</nav>
        </div>
      )}
      {draft.value?.rest && <RestBell />}
      {name === 'workout' && draft.value?.rest && <RestBar />}
      <Overlays />
    </>
  )
}
/** iPhones keep the old color behind the clock until the bar at the top of the page is laid out again, so unstick it for a moment. */
function repaintTop() {
  const nav = document.querySelector<HTMLElement>('.nav')
  if (!nav) return
  Object.assign(nav.style, { position: 'relative', top: `${nav.parentElement!.scrollTop}px` })
  requestAnimationFrame(() => requestAnimationFrame(() => Object.assign(nav.style, { position: '', top: '' })))
}
export function applyTheme(dark: boolean) {
  const t = settings.value.theme
  const mode = t === 'auto' ? (dark ? 'dark' : 'light') : t
  const changed = document.documentElement.dataset.theme !== mode
  document.documentElement.dataset.theme = mode
  document.querySelector('meta[name="theme-color"]')!.setAttribute('content', mode === 'dark' ? '#0c0c0e' : '#f2f2f3')
  if (changed) repaintTop()
  try { localStorage.setItem('gym-tracker.theme', t) } catch { /* only used to avoid a flash */ }
}
