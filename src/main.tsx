import { effect } from '@preact/signals'
import { render } from 'preact'
import { applyTheme, App } from './App'
import { CONFIG } from './config'
import { onWriteError } from './db'
import { startNative } from './native'
import { go, route } from './router'
import { draft, init, status } from './store'
import { unlockSound } from './ui/device'
import { fitKeyboard } from './ui/keyboard'
import { toast } from './ui/kit'
import { watchUpdates } from './ui/update'
import './styles/tokens.css'
import './styles/app.css'

const dark = matchMedia('(prefers-color-scheme: dark)')
render(<App />, document.getElementById('app')!)
onWriteError((e) => { console.error(e); toast('Saving failed. Your phone may be out of space. Export a backup now.') })

init().then(async () => {
  if (status.value !== 'ready') return
  effect(() => applyTheme(dark.matches))
  dark.addEventListener('change', () => applyTheme(dark.matches))
  await startNative()
  const d = draft.value
  const fresh = d && Date.now() - d.updatedAt < CONFIG.autoResumeHours * 3_600_000
  if (fresh && route.value.name === 'today') go('workout')
  navigator.storage?.persist?.().catch(() => {})
})
addEventListener('pointerdown', unlockSound, { once: true })

fitKeyboard()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', watchUpdates)
}
