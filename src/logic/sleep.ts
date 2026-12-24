import { CONFIG } from '../config'
import type { SleepNight } from '../types'
import { addDays } from './dates'

export const isTime = (s: unknown): s is string => typeof s === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(s)
const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))

/** Minutes asleep. A wake time at or before the bedtime belongs to the next day. Same time = 0. */
export function sleepMinutes(bed: string, wake: string): number {
  return (minutes(wake) - minutes(bed) + 1440) % 1440
}
export const nightMinutes = (n: SleepNight) => sleepMinutes(n.bed, n.wake)

export function fmtDuration(min: number): string {
  const m = Math.round(min)
  const h = Math.floor(m / 60)
  return h ? (m % 60 ? `${h}h ${m % 60}m` : `${h}h`) : `${m}m`
}
export function fmtTime(t: string): string {
  const h = Number(t.slice(0, 2))
  return `${h % 12 || 12}:${t.slice(3)} ${h < 12 ? 'AM' : 'PM'}`
}

/** Average over the nights logged in the last N days, today included. Skipped nights are left out, not counted as zero. */
export function averageSleep(nights: SleepNight[], today: string, days: number = CONFIG.sleepAverageDays): { minutes: number; nights: number } | null {
  const from = addDays(today, -(days - 1))
  const hit = nights.filter((n) => n.date >= from && n.date <= today)
  if (!hit.length) return null
  return { minutes: hit.reduce((s, n) => s + nightMinutes(n), 0) / hit.length, nights: hit.length }
}

/** Times to start from: the latest night logged before that day, otherwise the defaults. */
export function sleepPrefill(nights: SleepNight[], day: string): { bed: string; wake: string } {
  const prev = nights.filter((n) => n.date < day).sort((a, b) => (a.date < b.date ? 1 : -1))[0]
  return prev ? { bed: prev.bed, wake: prev.wake } : { bed: CONFIG.sleepDefaultBed, wake: CONFIG.sleepDefaultWake }
}

export type SleepGrade = 'good' | 'okay' | 'bad' | 'very bad'
export function gradeNight(n: SleepNight): SleepGrade {
  const m = nightMinutes(n)
  if (m < CONFIG.sleepVeryShortMinutes) return 'very bad'
  if (m < CONFIG.sleepShortMinutes || (n.quality !== null && n.quality <= 2)) return 'bad'
  return m >= CONFIG.sleepGoodMinutes ? 'good' : 'okay'
}
export const QUALITY = ['Awful', 'Poor', 'Okay', 'Good', 'Great']
