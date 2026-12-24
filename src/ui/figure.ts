/** The low-poly body figure, ported from the finished handoff page (template2.html). Size = zone levels, color = paint(). */
import D from '../data/figure.json'
import { type Muscle, ZONES, type ZoneLevels } from '../types'

const NS = 'http://www.w3.org/2000/svg'
type Pair = [number[], number[]]
interface Sec { r: number[]; vs: number; ve: number; c: number[]; inv: number[]; v: string; m?: Muscle | null; img: { x: number; y: number; w: number; h: number; src: string } }
const secs = D.secs as unknown as Sec[]
const curves = D.curves as unknown as Record<string, Pair>
const dec = (s: string) => new Int16Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer)
const V = dec(D.v), B = dec(D.b), n = D.n
const VIEWS = { front: '175 5 540 1010', back: '785 5 540 1010', both: '175 5 1150 1010' }
export type View = keyof typeof VIEWS

function interp(x: number, [xs, ys]: Pair) {
  if (x <= xs[0]) return ys[0]
  for (let i = 1; i < xs.length; i++) if (x <= xs[i]) return ys[i - 1] + ((x - xs[i - 1]) / (xs[i] - xs[i - 1])) * (ys[i] - ys[i - 1])
  return ys[ys.length - 1]
}
const r1 = (v: number) => Math.round(v * 10) / 10
const DXS = [0, 1, 2, 3, 4, 6, 8, 10], DYS = [5, 7, 9, 11]
function el<K extends keyof SVGElementTagNameMap>(name: K, attrs: Record<string, string | number>, parent: Element) {
  const e = document.createElementNS(NS, name)
  for (const k in attrs) e.setAttribute(k, String(attrs[k]))
  parent.append(e)
  return e
}
/** Is this muscle drawn on that side? */
export const onSide = (m: Muscle, v: View) => v === 'both' || secs.some((s) => s.m === m && s.v === v[0])
let count = 0

export function createFigure(svg: SVGSVGElement, onTap?: (m: Muscle | null) => void) {
  const pre = `f${count++}`
  svg.replaceChildren()
  const defs = el('defs', {}, svg), gFill = el('g', {}, svg), gShade = el('g', { class: 'sh' }, svg)
  const gLine = el('g', { class: 'lines', 'stroke-width': D.w }, svg), gSel = el('g', { class: 'sels' }, svg)
  const S = secs.map((s, i) => {
    const pc = el('path', {}, el('clipPath', { id: `${pre}c${i}` }, defs))
    const pf = el('path', { class: 'fl', 'data-i': i }, gFill)
    const g = el('g', { 'clip-path': `url(#${pre}c${i})` }, gShade)
    const im = el('image', { href: s.img.src, x: s.img.x, y: s.img.y, width: s.img.w, height: s.img.h, preserveAspectRatio: 'none' }, g)
    const pl = el('path', { class: 'ln' }, gLine), ps = el('path', { class: 'selp' }, gSel)
    ps.style.display = 'none'
    return { s, pc, pf, g, im, pl, ps, on: true }
  })
  if (onTap) svg.onclick = (e) => { const i = (e.target as Element).getAttribute('data-i'); onTap(i === null ? null : secs[Number(i)].m ?? null) }
  const X = new Float32Array(n), Y = new Float32Array(n), c = new Float32Array(12)
  let selected: Muscle | null = null
  const showSel = () => S.forEach((e) => {
    const hit = !!selected && e.s.m === selected
    e.ps.style.display = hit && e.on ? '' : 'none'
    e.pf.style.opacity = e.g.style.opacity = selected && !hit ? '.4' : ''
  })
  return {
    size(lv: ZoneLevels) {
      const t = Object.fromEntries(ZONES.map(([k]) => [k, interp(lv[k], curves[k]) - 1])) as Record<string, number>
      const spread = Math.max(0, t.th) * D.spread
      ;[t.sh, t.ch, t.wa, t.hip + spread, t.ua, t.ua, t.fa, t.fa, t.th, t.th, t.ca, t.ca].forEach((v, i) => { c[i] = v / 100 })
      for (let j = 0; j < n; j++) {
        let dx = 0, dy = 0
        for (const q of DXS) dx += c[q] * B[j * 12 + q]
        for (const q of DYS) dy += c[q] * B[j * 12 + q]
        X[j] = V[2 * j] / 10 + dx
        Y[j] = V[2 * j + 1] / 10 + dy
      }
      for (const { s, pc, pf, pl, ps, im } of S) {
        let d = ''
        for (let a = 0; a < s.r.length; a += 2) {
          const st = s.r[a]
          for (let m = 0; m < s.r[a + 1]; m++) d += `${m ? 'L' : 'M'}${r1(X[st + m])} ${r1(Y[st + m])}`
          d += 'Z'
        }
        for (const p of [pf, pl, pc, ps]) p.setAttribute('d', d)
        // The shading picture follows its part: best-fit affine through the outline points.
        const [cx, cy] = s.c, iv = s.inv, x = [0, 0, 0], y = [0, 0, 0]
        for (let p = s.vs; p < s.ve; p++) {
          const u = V[2 * p] / 10 - cx, v = V[2 * p + 1] / 10 - cy
          x[0] += u * X[p]; x[1] += v * X[p]; x[2] += X[p]; y[0] += u * Y[p]; y[1] += v * Y[p]; y[2] += Y[p]
        }
        const f = (w: number[], k: number) => iv[k] * w[0] + iv[k + 1] * w[1] + iv[k + 2] * w[2]
        const a1 = f(x, 0), c1 = f(x, 3), b1 = f(y, 0), d1 = f(y, 3)
        im.setAttribute('transform', `matrix(${a1.toFixed(5)} ${b1.toFixed(5)} ${c1.toFixed(5)} ${d1.toFixed(5)} ${(f(x, 6) - a1 * cx - c1 * cy).toFixed(3)} ${(f(y, 6) - b1 * cx - d1 * cy).toFixed(3)})`)
      }
    },
    view(v: View) {
      svg.setAttribute('viewBox', VIEWS[v])
      for (const e of S) { e.on = v === 'both' || e.s.v === v[0]; e.pf.style.display = e.pl.style.display = e.g.style.display = e.on ? '' : 'none' }
      showSel()
    },
    paint(color: (m: Muscle) => string) { for (const e of S) e.pf.style.fill = e.s.m ? color(e.s.m) : '' },
    select(m: Muscle | null) { selected = m; showSel() },
  }
}
