/** Figure colors, taken from the handoff. */
export const PALETTE = {
  light: { sets: ['#CFDDFB', '#1E47B8'], fatigue: ['#FBE9C0', '#B3261E'], plain: '#C8C8C8' },
  dark: { sets: ['#223157', '#8FB2FF'], fatigue: ['#3A2D14', '#FF6B5E'], plain: '#A3ABA6' },
}
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
export function mix(a: string, b: string, t: number): string {
  const A = rgb(a), Z = rgb(b), k = Math.max(0, Math.min(1, t))
  return `rgb(${A.map((v, i) => Math.round(v + (Z[i] - v) * k)).join(',')})`
}
export type BodyMode = 'sets' | 'fatigue' | 'plain'
/** '' keeps the plain figure color. */
export function muscleColor(mode: BodyMode, dark: boolean, sets: number, target: number, fatigue: number): string {
  const p = PALETTE[dark ? 'dark' : 'light']
  if (mode === 'sets') return mix(p.sets[0], p.sets[1], sets / target)
  if (mode === 'fatigue' && fatigue >= 0.04) return mix(p.fatigue[0], p.fatigue[1], fatigue)
  return ''
}
