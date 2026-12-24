import { useLayoutEffect, useRef, useState } from 'preact/hooks'
import { fmtDay, fmtMonthYear } from '../logic/dates'
import { axis } from '../logic/progress'

function useWidth() {
  const ref = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useLayoutEffect(() => {
    const el = ref.current!
    setWidth(el.clientWidth)
    const o = new ResizeObserver(() => setWidth(el.clientWidth))
    o.observe(el)
    return () => o.disconnect()
  }, [])
  return [ref, width] as const
}

/** A tap or a sideways slide picks what is nearest. A finger that starts to scroll the page picks nothing. */
let startX = 0
let sliding = false
export const scrub = (pick: (x: number, y: number) => void) => {
  const at = (e: MouseEvent) => { const r = (e.currentTarget as HTMLElement).getBoundingClientRect(); pick(e.clientX - r.left, e.clientY - r.top) }
  return {
    onPointerDown: (e: PointerEvent) => { startX = e.clientX; sliding = false },
    onPointerMove: (e: PointerEvent) => {
      if (e.pointerType === 'mouse') return at(e)
      if (e.buttons && Math.abs(e.clientX - startX) > 8) sliding = true
      if (sliding && e.buttons) at(e)
    },
    onClick: at,
  }
}

export interface ChartPoint { date: string; at: number; value: number }
const H = 188, TOP = 12, BOTTOM = 26, RIGHT = 40, LEFT = 8

/** Every point is a real workout. Straight lines, nothing smoothed. */
export function LineChart({ points, picked, onPick, label, text }: { points: ChartPoint[]; picked: number; onPick: (i: number) => void; label: string; text: (i: number) => string }) {
  const [box, width] = useWidth()
  const { lo, hi, ticks } = axis(Math.min(...points.map((p) => p.value)), Math.max(...points.map((p) => p.value)))
  const first = points[0], last = points.at(-1)!
  const inner = Math.max(1, width - LEFT - RIGHT)
  const x = (p: ChartPoint) => LEFT + (last.at === first.at ? inner / 2 : ((p.at - first.at) / (last.at - first.at)) * inner)
  const y = (v: number) => TOP + (1 - (v - lo) / (hi - lo)) * (H - TOP - BOTTOM)
  const nearest = (px: number) => points.reduce((best, p, i) => (Math.abs(x(p) - px) < Math.abs(x(points[best]) - px) ? i : best), 0)
  const on = points[picked]
  const date = last.at - first.at > 300 * 86_400_000 ? fmtMonthYear : fmtDay
  const roomy = inner / Math.max(1, points.length - 1) >= 16
  const key = (e: KeyboardEvent) => {
    const to = { ArrowLeft: picked - 1, ArrowDown: picked - 1, ArrowRight: picked + 1, ArrowUp: picked + 1, Home: 0, End: points.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    onPick(Math.max(0, Math.min(points.length - 1, to)))
  }
  return (
    <div ref={box} class="chart" style={`height:${H}px`} role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={picked + 1} aria-valuetext={text(picked)} onKeyDown={key} {...scrub((px) => onPick(nearest(px)))}>
      {width > 0 && <svg width={width} height={H} aria-hidden="true">
        {ticks.map((t) => <g key={t}><line x1={0} x2={width - RIGHT + 6} y1={y(t)} y2={y(t)} class="grid" /><text x={width} y={y(t) + 4} text-anchor="end" class="num">{t.toLocaleString('en-US')}</text></g>)}
        <text x={first === last ? x(first) : LEFT - 4} y={H - 4} text-anchor={first === last ? 'middle' : 'start'}>{date(first.date)}</text>
        {first !== last && <text x={LEFT + inner + 4} y={H - 4} text-anchor="end">{date(last.date)}</text>}
        {points.length > 1 && <line x1={x(on)} x2={x(on)} y1={TOP - 6} y2={H - BOTTOM} class="cross" />}
        <polyline points={points.map((p) => `${x(p)},${y(p.value)}`).join(' ')} class="line" />
        {roomy && points.map((p) => <circle key={p.at} cx={x(p)} cy={y(p.value)} r={4} class="dot" />)}
        <circle cx={x(on)} cy={y(on.value)} r={6} class="dot on" />
      </svg>}
    </div>
  )
}

/** The small line in a list row. The row's own text says the numbers. */
export function Spark({ points }: { points: ChartPoint[] }) {
  const W = 64, S = 30, pad = 5
  const v = points.map((p) => p.value), lo = Math.min(...v), hi = Math.max(...v)
  const from = points[0].at, span = points.at(-1)!.at - from
  const x = (p: ChartPoint) => (span ? pad + ((p.at - from) / span) * (W - pad * 2) : W - pad)
  const y = (p: ChartPoint) => (hi === lo ? S / 2 : pad + (1 - (p.value - lo) / (hi - lo)) * (S - pad * 2))
  const end = points.at(-1)!
  return (
    <svg class="spark" width={W} height={S} aria-hidden="true">
      <polyline points={points.map((p) => `${x(p)},${y(p)}`).join(' ')} class="line" />
      <circle cx={x(end)} cy={y(end)} r={4} class="dot" />
    </svg>
  )
}

export interface HeatRow { key: string; name: string; colors: string[]; texts: string[] }
/** One surface for the finger: small squares would be too hard to hit one by one. */
export function Heatmap({ rows, picked, onPick, from, to, label }: { rows: HeatRow[]; picked: [number, number] | null; onPick: (row: number, col: number) => void; from: string; to: string; label: string }) {
  const grid = useRef<HTMLDivElement>(null)
  const cols = rows[0].colors.length
  const clamp = (n: number, max: number) => Math.max(0, Math.min(max - 1, n))
  const [r, c] = picked ?? [0, cols - 1]
  const key = (e: KeyboardEvent) => {
    const d = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[e.key]
    if (!d) return
    e.preventDefault()
    onPick(clamp(r + d[0], rows.length), clamp(c + d[1], cols))
  }
  const pick = (x: number, y: number) => { const g = grid.current!; onPick(clamp(Math.floor((y / g.clientHeight) * rows.length), rows.length), clamp(Math.floor((x / g.clientWidth) * cols), cols)) }
  return (
    <div class="heat" role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={rows.length * cols} aria-valuenow={r * cols + c + 1} aria-valuetext={picked ? `${rows[r].name}, ${rows[r].texts[c]}` : 'Nothing picked'} onKeyDown={key}>
      <div class="heat-names" aria-hidden="true">{rows.map((row, i) => <span key={row.key} class={`clip ${picked?.[0] === i ? 'on' : ''}`}>{row.name}</span>)}</div>
      <div class="grow">
        <div ref={grid} class="heat-grid" style={`--cols:${cols}`} {...scrub(pick)}>
          {rows.map((row, i) => row.colors.map((color, j) => <i key={`${row.key}${j}`} class={picked?.[0] === i && picked[1] === j ? 'on' : ''} style={color ? `background:${color}` : ''} />))}
        </div>
        <div class="heat-x muted" aria-hidden="true"><span>{from}</span><span>{to}</span></div>
      </div>
    </div>
  )
}
