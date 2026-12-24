import { toast } from './kit'

/** Offers a new version of the app and switches to it after a tap. */
export async function watchUpdates() {
  const sw = navigator.serviceWorker
  const reg = await sw.register('./sw.js').catch(() => null)
  if (!reg) return
  let going = false
  const reload = () => location.reload()
  const update = () => {
    if (going) return
    going = true
    toast('Updating…', undefined, true)
    sw.addEventListener('controllerchange', reload, { once: true })
    // Never leave a tap without a result: if the switch does not happen, load again. The offer then comes back.
    setTimeout(reload, 2500)
    if (reg.waiting) reg.waiting.postMessage('update')
    else reload()
  }
  const offer = () => {
    // Safari reports changes late: just after the tap, and on a first install, the new version can still look like it is waiting.
    if (going || !reg.waiting || !reg.active || !sw.controller) return
    toast('A new version is ready', { label: 'Update', run: update, onRelease: true })
  }
  offer()
  reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', offer))
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
}
