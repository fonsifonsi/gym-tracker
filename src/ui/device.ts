import { isNative, tell } from '../native'

/** Small wrappers around phone features. Every one of them may be missing. */
let audio: AudioContext | null = null

/** iPhones only allow sound after a tap, so this runs on the first tap and on every checked set. */
export function unlockSound() {
  try {
    // Mix with music instead of stopping it.
    const session = (navigator as any).audioSession
    if (session && session.type !== 'transient') session.type = 'transient'
    audio ??= new AudioContext()
    if (audio.state !== 'running') audio.resume().catch(() => {})
  } catch { /* no sound */ }
}
export function beep() {
  if (!audio) return
  try {
    if (audio.state !== 'running') audio.resume().catch(() => {})
    const t = audio.currentTime + 0.02
    for (const [i, f] of [880, 880, 1318].entries()) {
      const o = audio.createOscillator(), g = audio.createGain()
      const at = t + i * 0.24
      o.frequency.value = f
      g.gain.setValueAtTime(0.0001, at)
      g.gain.exponentialRampToValueAtTime(0.5, at + 0.015)
      g.gain.exponentialRampToValueAtTime(0.0001, at + (i === 2 ? 0.45 : 0.17))
      o.connect(g).connect(audio.destination)
      o.start(at); o.stop(at + 0.5)
    }
  } catch { /* no sound */ }
}

let lock: { release(): Promise<void> } | null = null
let wanted = false
export async function keepAwake(on: boolean) {
  wanted = on
  if (isNative) return void tell('awake', { on })
  try {
    if (on && !lock && document.visibilityState === 'visible') {
      const l = await (navigator as any).wakeLock?.request('screen')
      if (!l) return
      lock = l
      l.addEventListener('release', () => { lock = null })
      if (!wanted) l.release()
    } else if (!on) await lock?.release()
  } catch { /* not allowed: the phone's own auto-lock applies */ }
}
document.addEventListener('visibilitychange', () => { if (wanted) keepAwake(true) })

export const isStandalone = () => isNative || matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true
export const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/** Share sheet on the phone ("Save to Files"), plain download elsewhere. Returns false when the user cancelled. */
export async function saveFile(name: string, text: string): Promise<boolean> {
  if (isNative) return !!(await tell('share', { name, text }))
  const file = new File([text], name, { type: 'application/json' })
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true } catch (e) { if ((e as Error).name === 'AbortError') return false }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
  return true
}
