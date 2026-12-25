import { signal } from '@preact/signals'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { fatigue, sleepFactor, weeklySets } from '../logic/body'
import { type BodyMode, muscleColor, PALETTE } from '../logic/colors'
import { gradeNight } from '../logic/sleep'
import { fmtNum } from '../logic/workout'
import { exerciseById, patchSettings, sessions, settings, sleep, targets, today } from '../store'
import { type Muscle, MUSCLES, ZONES, type ZoneLevels } from '../types'
import { createFigure, onSide, type View } from '../ui/figure'
import { Icon } from '../ui/icons'
import { Head, Page, Segmented, Sheet, Stepper } from '../ui/kit'
import { useDark } from '../ui/theme'

const mode = signal<BodyMode>('sets')
const view = signal<View>('both')

function Figure({ levels, side, color, selected, onTap, label }: { levels: ZoneLevels; side: View; color?: (m: Muscle) => string; selected?: Muscle | null; onTap?: (m: Muscle | null) => void; label: string }) {
  const svg = useRef<SVGSVGElement>(null)
  const fig = useRef<ReturnType<typeof createFigure> | null>(null)
  const tap = useRef(onTap)
  tap.current = onTap
  useLayoutEffect(() => { fig.current = createFigure(svg.current!, (m) => tap.current?.(m)) }, [])
  useLayoutEffect(() => { fig.current!.size(levels) }, [levels])
  useLayoutEffect(() => { fig.current!.view(side) }, [side])
  useLayoutEffect(() => { fig.current!.paint(color ?? (() => '')) })
  useLayoutEffect(() => { fig.current!.select(selected ?? null) }, [selected])
  return <svg ref={svg} class="fig" role="img" aria-label={label} viewBox="175 5 1150 1010" />
}

const tired = (f: number) => (f < 0.04 ? 'Fresh' : f < 0.35 ? 'A little tired' : f < 0.7 ? 'Tired' : 'Beat up')

export default function Body() {
  const [picked, setPicked] = useState<Muscle | null>(null)
  const [sizing, setSizing] = useState(false)
  const [aiming, setAiming] = useState(false)
  const goal = targets.value
  const dark = useDark()
  const now = Date.now()
  const sets = weeklySets(sessions.value, exerciseById, now)
  const fat = fatigue(sessions.value, exerciseById, sleep.value, now, today.value)
  const color = (m: Muscle) => muscleColor(mode.value, dark, sets[m], goal[m], fat[m])
  const p = PALETTE[dark ? 'dark' : 'light']
  const night = sleep.value.find((n) => n.date === today.value)
  const sleepy = sleepFactor(sleep.value, today.value) > 1.05 && Object.values(fat).some((f) => f >= 0.04)
  const why = night && gradeNight(night) !== 'good' ? (night.quality !== null && night.quality <= 2 ? 'A rough night is adding to fatigue.' : 'Short sleep is adding to fatigue.') : 'The night before last is still adding a little fatigue.'
  const list = [...MUSCLES].sort((a, b) => (mode.value === 'fatigue' ? fat[b[0]] - fat[a[0]] : sets[b[0]] / goal[b[0]] - sets[a[0]] / goal[a[0]]))
  const toggle = (m: Muscle | null) => setPicked((x) => (x === m ? null : m))
  const fromList = (m: Muscle) => {
    toggle(m)
    if (picked === m) return
    if (!onSide(m, view.value)) view.value = 'both'
    // A direct jump: Safari can cut a smooth scroll short when the page redraws under it.
    document.querySelector('.fig')?.closest('main')?.scrollTo(0, 0)
  }
  return (
    <Page tab>
      <Head title="Body" right={<button class="btn small press" onClick={() => setSizing(true)}><Icon n="sliders" s={18} />Size</button>} />
      <Segmented label="What the colors show" value={mode.value} options={[['sets', 'Sets'], ['fatigue', 'Fatigue'], ['plain', 'Plain']]} onChange={(v) => { mode.value = v }} />
      <div class="card" style="margin-top:12px;padding:16px">
        <Figure levels={settings.value.zoneLevels} side={view.value} color={color} selected={picked} onTap={toggle} label="Body figure. Pick a muscle in the list below." />
        {picked ? <div aria-live="polite" class="fig-info"><b>{MUSCLES.find(([k]) => k === picked)![1]}</b><span class="muted num">{fmtNum(sets[picked])} of {goal[picked]} sets · {tired(fat[picked])}</span></div>
          : mode.value === 'plain' ? <div class="fig-info muted">Tap a muscle to see its sets</div>
          : <div class="fig-info" style="font:var(--t-foot);gap:10px">
          <span class="muted">{mode.value === 'sets' ? '0 sets' : 'Fresh'}</span>
          <span class="ramp" style={`background:linear-gradient(90deg,${mode.value === 'sets' ? '' : `${p.plain},`}${p[mode.value === 'sets' ? 'sets' : 'fatigue'].join(',')})`} />
          <span class="muted">{mode.value === 'sets' ? 'At target' : 'Beat up'}</span></div>}
        <div style="margin-top:14px"><Segmented label="Side" value={view.value} options={[['front', 'Front'], ['back', 'Back'], ['both', 'Both']]} onChange={(v) => { view.value = v; if (picked && !onSide(picked, v)) setPicked(null) }} /></div>
      </div>
      {mode.value === 'fatigue' && sleepy && <div class="notice" style="margin-top:12px;align-items:center"><div class="ic"><Icon n="moon" s={22} /></div><div class="grow">{why}</div></div>}

      <div class="section-head" style="margin-top:24px"><h2>{mode.value === 'fatigue' ? 'Recovery' : 'Last 7 days'}</h2>{mode.value !== 'fatigue' && <button class="btn small press" onClick={() => setAiming(true)}>Targets</button>}</div>
      <div class="list">{list.map(([m, name]) => {
        const share = mode.value === 'fatigue' ? fat[m] : Math.min(1, sets[m] / goal[m])
        return (
          <button key={m} class="row" aria-pressed={picked === m} style={picked === m ? 'background:var(--fill)' : ''} onClick={() => fromList(m)}>
            <span class="clip" style={`width:96px;font:var(--t-sub${picked === m ? '-strong' : ''})`}>{name}</span>
            <span class="bar grow"><i style={`width:${share * 100}%;background:${color(m) || 'var(--ink-3)'}`} /></span>
            <span class="muted num" style="width:92px;text-align:right;font:var(--t-foot)">{mode.value === 'fatigue' ? tired(fat[m]) : `${fmtNum(sets[m])} of ${goal[m]} sets`}</span>
          </button>)
      })}</div>
      <p class="muted" style="font:var(--t-foot);margin:10px 4px 0">{mode.value === 'fatigue' ? 'Counts sets from the last 3 days, recent ones more, and last night\'s sleep.' : 'Main muscles count a full set, helping muscles half a set. Drop sets count half. Tap Targets to set your own.'}</p>
      {sizing && <SizeSheet onClose={() => setSizing(false)} />}
      {aiming && <TargetsSheet onClose={() => setAiming(false)} />}
    </Page>
  )
}

function TargetsSheet({ onClose }: { onClose: () => void }) {
  const goal = targets.value
  const own = settings.value.targets ?? {}
  return (
    <Sheet tall title="Weekly targets" onClose={onClose}>{() => (
      <>
        <p class="muted" style="font:var(--t-sub);margin:0 4px 12px">Sets per muscle in 7 days. A muscle reaches its full color at your number.</p>
        <div class="list">{MUSCLES.map(([m, name]) => (
          <div key={m} class="row"><span class="grow">{name}</span>
            <Stepper label={`${name} target`} value={goal[m]} min={CONFIG.targetMin} max={CONFIG.targetMax} onChange={(n) => patchSettings({ targets: { ...settings.value.targets, [m]: n } })} /></div>))}</div>
        <button class="btn press" style="margin-top:12px" disabled={!Object.keys(own).length} onClick={() => patchSettings({ targets: {} })}>Reset to starting targets</button>
      </>)}
    </Sheet>
  )
}

function SizeSheet({ onClose }: { onClose: () => void }) {
  const lv = settings.value.zoneLevels
  return (
    <Sheet tall title="Body size" onClose={onClose}>{() => (
      <>
        <div class="card" style="padding:10px;position:sticky;top:0;z-index:2;box-shadow:var(--shadow-2)"><div class="fig-box"><Figure levels={lv} side="both" label="Preview of your figure" /></div></div>
        <p class="muted" style="font:var(--t-sub);margin:16px 4px 4px">Set each part by hand. 1 is skinny, 6 is your figure from the design, 10 is huge.</p>
        {ZONES.map(([k, name, parts]) => (
          <div key={k} style="padding:10px 4px 0">
            <div style="display:flex;justify-content:space-between;align-items:baseline"><label for={`z-${k}`} style="font:var(--t-strong)">{name}</label><span class="num" style="font:var(--t-strong)">{lv[k].toFixed(1)}</span></div>
            <div class="muted" style="font:var(--t-foot)">{parts}</div>
            <input id={`z-${k}`} type="range" min="1" max="10" step="0.5" value={lv[k]} style={`--p:${((lv[k] - 1) / 9) * 100}%`} onInput={(e) => patchSettings({ zoneLevels: { ...settings.value.zoneLevels, [k]: Number(e.currentTarget.value) } })} />
          </div>))}
        <button class="btn press" style="margin-top:12px" onClick={() => patchSettings({ zoneLevels: Object.fromEntries(ZONES.map(([k]) => [k, CONFIG.zoneDefault])) as ZoneLevels })}>Reset all to {CONFIG.zoneDefault}</button>
      </>)}
    </Sheet>
  )
}
