import { effect } from '@preact/signals'
import { render } from 'preact'
import { applyTheme, App } from './App'
import { CONFIG } from './config'
import { onWriteError } from './db'
import { go, route } from './router'
import { draft, init, status } from './store'
import { unlockSound } from './ui/device'
import { toast } from './ui/kit'
import './styles/tokens.css'
import './styles/app.css'

const dark = matchMedia('(prefers-color-scheme: dark)')
render(<App />, document.getElementById('app')!)
onWriteError((e) => { console.error(e); toast('Saving failed. Your phone may be out of space. Export a backup now.') })

init().then(() => {
  if (status.value !== 'ready') return
  effect(() => applyTheme(dark.matches))
  dark.addEventListener('change', () => applyTheme(dark.matches))
  const d = draft.value
  const fresh = d && Date.now() - d.updatedAt < CONFIG.autoResumeHours * 3_600_000
  if (fresh && route.value.name === 'today') go('workout')
  navigator.storage?.persist?.().catch(() => {})
})
addEventListener('pointerdown', unlockSound, { once: true })

/** Room for the on-screen keyboard at the end of sheets. */
const vv = window.visualViewport
vv?.addEventListener('resize', () => {
  const kb = Math.max(0, innerHeight - vv.height)
  document.documentElement.style.setProperty('--kb', kb > 120 ? `${kb}px` : '0px')
})

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  addEventListener('load', async () => {
    const reg = await navigator.serviceWorker.register('./sw.js').catch(() => null)
    if (!reg) return
    const offer = () => {
      if (!reg.waiting || !navigator.serviceWorker.controller) return
      toast('A new version is ready', { label: 'Update', run: () => {
        navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
        reg.waiting?.postMessage('update')
      } })
    }
    offer()
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', offer))
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
  })
}
