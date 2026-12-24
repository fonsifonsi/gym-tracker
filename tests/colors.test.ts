import { expect, it } from 'vitest'
import { muscleColor, PALETTE } from '../src/logic/colors'

const CARD = [0x19, 0x19, 0x1c] // --surface in dark mode
const light = (c: number[]) => { const [r, g, b] = c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const contrast = (css: string) => (light(css.match(/\d+/g)!.map(Number)) + 0.05) / (light(CARD) + 0.05)

it('keeps every muscle color easy to see on the dark card', () => {
  for (let i = 0; i <= 10; i++) {
    expect(contrast(muscleColor('sets', true, i, 10, 0))).toBeGreaterThanOrEqual(3)
    if (i) expect(contrast(muscleColor('fatigue', true, 0, 10, i / 10))).toBeGreaterThanOrEqual(3)
  }
  expect(PALETTE.dark.sets).not.toEqual(PALETTE.light.sets)
})
