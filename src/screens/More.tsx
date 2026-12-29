import { useRef, useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { fmtRelative, toDay } from '../logic/dates'
import { LIBRARY } from '../logic/exercises'
import { fmtClock } from '../logic/workout'
import { go } from '../router'
import { custom, patchSettings, sessions, settings, sleep, today } from '../store'
import { isNative } from '../native'
import { beep, isStandalone, unlockSound } from '../ui/device'
import { Icon } from '../ui/icons'
import { Page, Segmented, Sheet, Stepper, Switch } from '../ui/kit'
import { exportNow, importFile, wipe } from './backup'
import { Browser, ExerciseForm } from './Picker'
import type { ComponentChildren } from 'preact'

const Group = ({ title, note, children }: { title: string; note?: string; children: ComponentChildren }) => (
  <section style="margin-top:28px"><div class="label" style="margin:0 0 8px 4px">{title}</div><div class="list">{children}</div>{note && <p class="muted" style="font:var(--t-foot);margin:8px 4px 0">{note}</p>}</section>
)
const Link = ({ icon, text, val, onClick }: { icon: string; text: string; val?: string | number; onClick: () => void }) => (
  <button class="row" onClick={onClick}><Icon n={icon} s={22} /><span class="grow">{text}</span>{val !== undefined && <span class="val num">{val}</span>}<span class="muted"><Icon n="right" s={16} /></span></button>
)
const Toggle = ({ text, on, set }: { text: string; on: boolean; set: (v: boolean) => void }) => <div class="row"><span class="grow">{text}</span><Switch label={text} on={on} onChange={set} /></div>

export function More() {
  const s = settings.value
  const file = useRef<HTMLInputElement>(null)
  const [install, setInstall] = useState(false)
  const last = s.lastBackupAt ? fmtRelative(toDay(s.lastBackupAt), today.value) : 'Never'
  const i = CONFIG.restChoices.findIndex((x) => x >= s.restSeconds)
  return (
    <Page title="More">
      <h1 class="title" style="margin-bottom:20px">More</h1>
      <div class="list">
        <Link icon="dumbbell" text="Exercises" val={LIBRARY.length + custom.value.filter((e) => !e.archived).length} onClick={() => go('library')} />
        <Link icon="history" text="Workouts" val={sessions.value.length} onClick={() => go('history')} />
        <Link icon="moon" text="Sleep log" val={sleep.value.length} onClick={() => go('sleep')} />
      </div>

      <Group title="Look"><div style="padding:12px"><Segmented label="Theme" value={s.theme} options={[['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']]} onChange={(theme) => patchSettings({ theme })} /></div>
        <div class="row"><span class="grow">Weight unit</span><span class="val">Pounds (lb)</span></div></Group>

      <Group title="Calendar" note={s.mode === 'rotation' ? `A past day turns red from the ${ordinal(s.redGap)} day in a row without training.` : 'You use fixed days, so a skipped planned day turns red. This number counts again when you switch to training in order.'}>
        <div class="row"><span class="grow">Red from rest day</span><Stepper label="Red from rest day" value={s.redGap} min={CONFIG.redDayGapMin} max={CONFIG.redDayGapMax} onChange={(redGap) => patchSettings({ redGap })} /></div>
      </Group>

      <Group title="During a workout" note={isNative ? 'With the app closed or the phone locked, you get a notification when rest is over.' : 'The timer only rings while the app is open on screen. iPhones do not let web apps ring when locked.'}>
        <Toggle text="Start rest after each set" on={s.restAuto} set={(restAuto) => patchSettings({ restAuto })} />
        <div class="row"><span class="grow">Rest time</span><Stepper label="Rest time" value={i < 0 ? CONFIG.restChoices.length - 1 : i} min={0} max={CONFIG.restChoices.length - 1} format={(n) => fmtClock(CONFIG.restChoices[n])} onChange={(n) => patchSettings({ restSeconds: CONFIG.restChoices[n] })} /></div>
        <Toggle text="Beep when rest is over" on={s.restSound} set={(restSound) => { patchSettings({ restSound }); if (restSound) { unlockSound(); beep() } }} />
        <Toggle text="Keep the screen on" on={s.keepAwake} set={(keepAwake) => patchSettings({ keepAwake })} />
      </Group>

      <Group title="Backup" note="Everything lives only on this phone. A backup is one file with all your data that you can save to Files.">
        <button class="row" onClick={exportNow}><Icon n="exportIcon" s={22} /><span class="grow">Export all data</span><span class="val">{last}</span></button>
        <button class="row" onClick={() => file.current!.click()}><Icon n="importIcon" s={22} /><span class="grow">Import a backup</span></button>
        <Toggle text="Weekly reminder" on={s.backupReminder} set={(backupReminder) => patchSettings({ backupReminder })} />
      </Group>
      <input ref={file} type="file" accept=".json,application/json" hidden data-testid="import" onChange={(e) => { const f = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (f) importFile(f) }} />

      <Group title="App">
        {!isStandalone() && <Link icon="share" text="Add to Home Screen" onClick={() => setInstall(true)} />}
        <button class="row" onClick={wipe}><Icon n="trash" s={22} /><span class="grow">Clear all data</span></button>
      </Group>
      <p class="muted" style="font:var(--t-foot);text-align:center;margin-top:24px">{CONFIG.appName} {__VERSION__}</p>

      {install && <Sheet title="Add to Home Screen" onClose={() => setInstall(false)}>{(close) => <>
        <ol class="steps"><li>Open this page in Safari on your iPhone.</li><li><span>Tap Share. If you do not see it, open the menu next to the address first.</span></li><li><span>Choose Add to Home Screen, then Add. It may be under View More.</span></li></ol>
        <p class="muted" style="font:var(--t-sub);margin:0 0 20px">The Home Screen app starts with its own empty data. To bring over what you logged here, export first and import there.</p>
        <button class="btn primary press" onClick={() => close()}>Got it</button></>}</Sheet>}
    </Page>
  )
}
const ordinal = (n: number) => `${n}${n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`

export function Library() {
  const [create, setCreate] = useState<string | null>(null)
  return (
    <Page title="Exercises" backTo="more" right={<button class="round press" aria-label="Create exercise" onClick={() => setCreate('')}><Icon n="plus" s={22} w={2.4} /></button>}>
      <h1 class="title" style="margin-bottom:12px">Exercises</h1>
      <Browser onTap={(e) => go(`exercise/${e.id}`)} onCreate={setCreate} />
      {create !== null && <ExerciseForm name={create} onClose={() => setCreate(null)} onSaved={(e) => go(`exercise/${e.id}`)} />}
    </Page>
  )
}
