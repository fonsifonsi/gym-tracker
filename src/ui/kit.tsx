import { signal, useSignal } from '@preact/signals'
import type { ComponentChildren, RefObject } from 'preact'
import { createPortal } from 'preact/compat'
import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { CONFIG } from '../config'
import { moveItem } from '../logic/workout'
import { back, route, scrolls } from '../router'
import { draft } from '../store'
import type { Exercise } from '../types'
import { Icon } from './icons'

/* ---------- page ---------- */
export function Page(p: { title?: string; tab?: boolean; nav?: ComponentChildren; right?: ComponentChildren; backTo?: string; foot?: ComponentChildren; footPad?: boolean; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null)
  const { path, motion } = route.value
  const [scrolled, setScrolled] = useState('')
  // Read once: later route changes must not restart the entrance animation of a page that is leaving.
  const [enter] = useState(motion)
  useLayoutEffect(() => {
    const el = ref.current!
    if (motion !== 'push' && motion !== 'up') el.scrollTop = scrolls.get(path) ?? 0
  }, [])
  return (
    <>
      <main
        ref={ref} class={`page in-${enter} ${p.tab ? 'has-tabs' : ''} ${p.tab && draft.value && path !== 'today' ? 'has-mini' : ''} ${p.foot || p.footPad ? 'has-foot' : ''}`}
        onScroll={(e) => { const y = e.currentTarget.scrollTop; scrolls.set(path, y); setScrolled(y > 50 ? 'moved scrolled' : y > 4 ? 'moved' : '') }}
      >
        {p.tab ? <div class="statusbar" /> : (
          <header class={`nav ${scrolled}`}>
            {p.nav ?? <>
              <button class="round press" aria-label="Back" onClick={() => back(p.backTo)}><Icon n="left" s={22} w={2.4} /></button>
              <div class="nav-title clip">{p.title}</div>
              <div class="nav-right">{p.right}</div>
            </>}
          </header>
        )}
        {p.children}
      </main>
      {p.foot && <div class="foot">{p.foot}</div>}
    </>
  )
}
export const Head = ({ title, eyebrow, right }: { title: string; eyebrow?: string; right?: ComponentChildren }) => (
  <div class="head"><div class="grow">{eyebrow && <div class="eyebrow">{eyebrow}</div>}<h1>{title}</h1></div>{right}</div>
)
export const Section = ({ title, right, children }: { title: string; right?: ComponentChildren; children: ComponentChildren }) => (
  <section class="section"><div class="section-head"><h2>{title}</h2>{right}</div>{children}</section>
)

/* ---------- sheet ---------- */
export function Sheet(p: { title?: string; right?: ComponentChildren; tall?: boolean; foot?: ComponentChildren; label?: string; onClose: () => void; children: (close: (then?: () => void) => void) => ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null)
  const [closing, setClosing] = useState(false)
  const gone = useRef(false)
  const close = (then?: () => void) => {
    if (gone.current) return
    gone.current = true
    ;(document.activeElement as HTMLElement | null)?.blur?.()
    setClosing(true)
    setTimeout(() => { p.onClose(); then?.() }, 190)
  }
  useLayoutEffect(() => {
    const before = document.activeElement as HTMLElement | null
    ref.current!.focus({ preventScroll: true })
    const key = (e: KeyboardEvent) => {
      const sheets = document.querySelectorAll('.sheet')
      if (sheets[sheets.length - 1] !== ref.current) return
      if (e.key === 'Escape') close()
      if (e.key === 'Tab') {
        const items = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled), input, textarea')]
        const at = items.indexOf(document.activeElement as HTMLElement)
        if (items.length && (e.shiftKey ? at <= 0 : at === items.length - 1)) { e.preventDefault(); items[e.shiftKey ? items.length - 1 : 0].focus() }
      }
    }
    addEventListener('keydown', key)
    return () => { removeEventListener('keydown', key); before?.focus?.({ preventScroll: true }) }
  }, [])
  const drag = useDragDown(ref, () => close())
  return createPortal(
    <>
      <div class={`scrim ${closing ? 'closing' : ''}`} onClick={() => close()} />
      <div ref={ref} class={`sheet ${p.tall ? 'tall' : ''} ${closing ? 'closing' : ''}`} role="dialog" aria-modal="true" aria-label={p.label ?? p.title} tabIndex={-1}>
        <div class="grab" {...drag} />
        {p.title && <div class="sheet-head" {...drag}><h2 class="clip">{p.title}</h2>{p.right}</div>}
        <div class="sheet-body">{p.children(close)}</div>
        {p.foot && <div class="sheet-foot">{p.foot}</div>}
      </div>
    </>, document.getElementById('overlays')!)
}
function useDragDown(ref: RefObject<HTMLDivElement | null>, onClose: () => void) {
  const s = useRef<{ y: number; t: number; dy: number } | null>(null)
  const end = () => {
    const d = s.current, el = ref.current
    s.current = null
    if (!d || !el) return
    el.classList.remove('dragging')
    const speed = d.dy / Math.max(1, performance.now() - d.t)
    if (d.dy > 110 || (d.dy > 24 && speed > 0.5)) onClose()
    else el.style.transform = ''
  }
  return {
    onPointerDown: (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest('button')) return
      ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
      s.current = { y: e.clientY, t: performance.now(), dy: 0 }
      ref.current!.classList.add('dragging')
    },
    onPointerMove: (e: PointerEvent) => {
      if (!s.current) return
      s.current.dy = Math.max(0, e.clientY - s.current.y)
      ref.current!.style.transform = `translateY(${s.current.dy}px)`
    },
    onPointerUp: end, onPointerCancel: end,
  }
}

/* ---------- questions, menus, toasts: callable from anywhere ---------- */
interface Ask { title: string; body?: string; yes: string; no?: string; done: (ok: boolean) => void }
interface Menu { title?: string; items: { label: string; icon?: string; /** a letter in place of the icon */ mark?: string; /** the current choice */ on?: boolean; run: () => void; off?: boolean }[] }
const asking = signal<Ask | null>(null)
const menuing = signal<Menu | null>(null)
interface ToastAction { label: string; run: () => void; /** Act when the finger lifts, without waiting for the click. `run` must then allow being called twice. */ onRelease?: boolean }
const toasting = signal<{ text: string; action?: ToastAction; key: number } | null>(null)

export const ask = (q: Omit<Ask, 'done'>) => new Promise<boolean>((done) => { asking.value = { ...q, done } })
export const menu = (m: Menu) => { menuing.value = m }
let timer = 0
export function toast(text: string, action?: ToastAction, stay = !!action) {
  clearTimeout(timer)
  toasting.value = { text, action, key: Date.now() }
  if (!stay) timer = window.setTimeout(() => { toasting.value = null }, 3200)
}
export function Overlays() {
  const q = asking.value, m = menuing.value, t = toasting.value
  const answer = useRef(false)
  return (
    <>
      {q && <Sheet key="ask" label={q.title} onClose={() => { asking.value = null; q.done(answer.current); answer.current = false }}>{(close) => (
        <div class="ask">
          <h2>{q.title}</h2><p>{q.body}</p>
          <button class="btn primary press" onClick={() => { answer.current = true; close() }}>{q.yes}</button>
          <button class="btn press" onClick={() => close()}>{q.no ?? 'Cancel'}</button>
        </div>)}</Sheet>}
      {m && <Sheet key="menu" label={m.title ?? 'Options'} onClose={() => { if (menuing.value === m) menuing.value = null }}>{(close) => (
        <>
          {m.title && <div class="label clip" style="margin:0 0 10px 4px">{m.title}</div>}
          <div class="list">{m.items.map((i) => (
            <button key={i.label} class="row" disabled={i.off} style={i.off ? 'opacity:.35' : ''} aria-current={i.on || undefined} onClick={() => close(i.run)}>{i.icon ? <Icon n={i.icon} s={22} /> : <span class="menu-mark num" aria-hidden="true">{i.mark}</span>}<span class="grow">{i.label}</span>{i.on && <Icon n="check" s={20} w={2.4} />}</button>
          ))}</div>
        </>)}</Sheet>}
      {t && createPortal(<div class="toast" role="status" key={t.key}><span>{t.text}</span>{t.action && <button onClick={() => { if (!t.action!.onRelease) toasting.value = null; t.action!.run() }} onPointerUp={t.action.onRelease ? t.action.run : undefined}>{t.action.label}</button>}</div>, document.getElementById('overlays')!)}
    </>
  )
}

/* ---------- controls ---------- */
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: [T, string][]; onChange: (v: T) => void; label: string }) {
  return <div class="seg" role="group" aria-label={label}>{options.map(([v, text]) => <button key={v} aria-pressed={v === value} onClick={() => onChange(v)}>{text}</button>)}</div>
}
export const Switch = ({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button class="switch" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} />
)
export function Stepper({ value, min, max, step = 1, label, format, onChange }: { value: number; min: number; max: number; step?: number; label: string; format?: (n: number) => string; onChange: (n: number) => void }) {
  return (
    <div class="stepper" role="group" aria-label={label}>
      <button aria-label={`${label}: less`} disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}><Icon n="minus" s={20} /></button>
      <output class="num">{format ? format(value) : value}</output>
      <button aria-label={`${label}: more`} disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}><Icon n="plus" s={20} /></button>
    </div>
  )
}
export const Empty = ({ icon, title, body, children }: { icon: string; title: string; body: string; children?: ComponentChildren }) => (
  <div class="empty"><div class="ic"><Icon n={icon} s={26} /></div><h3>{title}</h3><p>{body}</p>{children}</div>
)

/** Form GIF from the exercise server. Loading, missing and offline all fall back to a quiet dumbbell tile. */
export function Thumb({ ex, size = 'm' }: { ex: Exercise; size?: 's' | 'm' | 'l' }) {
  const state = useSignal<'wait' | 'ok' | 'fail'>('wait')
  const icon = { s: 22, m: 26, l: 56 }[size]
  if (!ex.gif || state.value === 'fail') return <div class={`thumb none ${size}`} aria-hidden={size !== 'l'}><Icon n="dumbbell" s={icon} w={1.8} /></div>
  const px = size === 'l' ? 180 : 60
  return (
    <div class={`thumb ${size} ${state.value === 'wait' ? 'wait' : ''}`}>
      <img src={`${CONFIG.gifBase}${ex.gif}.gif`} alt={size === 'l' ? `How to do ${ex.name}, ${ex.equipment}` : ''} width={px} height={px} loading="lazy" decoding="async" referrerpolicy="no-referrer"
        onLoad={() => { state.value = 'ok' }} onError={() => { state.value = 'fail' }} />
    </div>
  )
}

const MESH = [
  ['#e8d9c0', '#5f8fb8', '#1f3556', '#e2a25e'], ['#d9d3ee', '#6d6bc6', '#2a2350', '#eab6a0'],
  ['#f0d9a8', '#c97b3a', '#4a2a1c', '#8fb4c9'], ['#cfe0ea', '#3f7ea6', '#12293f', '#c9b48a'],
  ['#ecc9d6', '#a2527f', '#33173a', '#e9b872'], ['#e6e2d6', '#8a8578', '#2d2b2a', '#c8a878'],
  ['#c5d2f2', '#3d5fc4', '#141f4c', '#d7c2ea'], ['#f3e2c7', '#b98f5a', '#3a3f5c', '#7f9cc0'],
]
export const COVERS = MESH.length
export function Cover({ n, class: c = '', style = '' }: { n: number; class?: string; style?: string }) {
  const [a, b, d, e] = MESH[n % MESH.length]
  const bg = `radial-gradient(90% 80% at 85% 8%, ${b}, transparent 62%), radial-gradient(75% 60% at 18% 62%, ${d}, transparent 66%), radial-gradient(70% 55% at 78% 88%, ${e}, transparent 70%), ${a}`
  return <div class={`cover ${c}`} style={`background:${bg};${style}`} aria-hidden="true" />
}

/* ---------- drag to reorder ---------- */
export function Sortable<T extends { id: string }>({ items, onMove, children }: { items: T[]; onMove: (items: T[]) => void; children: (item: T) => ComponentChildren }) {
  const box = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<{ from: number; to: number; dy: number; h: number } | null>(null)
  const s = useRef<{ y: number; tops: number[]; h: number } | null>(null)
  const shift = (i: number) => {
    if (!drag) return ''
    if (i === drag.from) return `transform:translateY(${drag.dy}px)`
    if (i > drag.from && i <= drag.to) return `transform:translateY(${-drag.h}px)`
    if (i < drag.from && i >= drag.to) return `transform:translateY(${drag.h}px)`
    return ''
  }
  const drop = () => {
    if (drag && drag.to !== drag.from) onMove(moveItem(items, drag.from, drag.to))
    s.current = null
    setDrag(null)
  }
  return (
    <div class="lines" ref={box}>
      {items.map((item, i) => (
        <div key={item.id} data-sort class={drag ? (i === drag.from ? 'drag' : 'shift') : ''} style={shift(i)}>
          <div class="row">
            <div class="grow" style="display:flex;align-items:center;gap:16px">{children(item)}</div>
            <button class="grip" aria-label="Drag to move, or use the arrow keys"
              onKeyDown={(e) => {
                const d = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0
                if (d && i + d >= 0 && i + d < items.length) { e.preventDefault(); onMove(moveItem(items, i, i + d)) }
              }}
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId)
                const rows = [...box.current!.querySelectorAll('[data-sort]')].map((r) => r.getBoundingClientRect())
                s.current = { y: e.clientY, tops: rows.map((r) => r.top + r.height / 2), h: rows[i].height }
                setDrag({ from: i, to: i, dy: 0, h: rows[i].height })
              }}
              onPointerMove={(e) => {
                if (!s.current || !drag) return
                const dy = e.clientY - s.current.y
                const mid = s.current.tops[drag.from] + dy
                let to = 0
                s.current.tops.forEach((t, k) => { if (k !== drag.from && mid > t) to++ })
                setDrag({ ...drag, dy, to })
              }}
              onPointerUp={drop} onPointerCancel={() => { s.current = null; setDrag(null) }}
            ><Icon n="grip" s={22} /></button>
          </div>
        </div>
      ))}
    </div>
  )
}
