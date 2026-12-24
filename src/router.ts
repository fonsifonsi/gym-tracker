import { signal } from '@preact/signals'

export const TABS = ['today', 'plan', 'body', 'calendar', 'progress'] as const
export type Tab = (typeof TABS)[number]
export interface Route { path: string; name: string; id: string; motion: 'tab' | 'push' | 'back' | 'up' }

const read = (): string => location.hash.replace(/^#\/?/, '') || 'today'
let index: number = history.state?.i ?? 0
const parse = (path: string, motion: Route['motion']): Route => {
  const [name, id = ''] = path.split('/')
  return { path, name, id: decodeURIComponent(id), motion }
}
export const route = signal<Route>(parse(read(), 'tab'))
export const isTab = (name: string) => (TABS as readonly string[]).includes(name)
/** Scroll position per page, restored when going back. */
export const scrolls = new Map<string, number>()

addEventListener('popstate', () => {
  const i = history.state?.i ?? 0
  const path = read()
  route.value = parse(path, i < index ? 'back' : isTab(path) ? 'tab' : 'push')
  index = i
})

export function go(path: string, opts: { replace?: boolean } = {}) {
  if (path === route.value.path) return
  const name = path.split('/')[0]
  const tab = isTab(name)
  if (!opts.replace) index++
  scrolls.delete(path)
  history[opts.replace ? 'replaceState' : 'pushState']({ i: index }, '', `#/${path}`)
  route.value = parse(path, tab ? (isTab(route.value.name) ? 'tab' : 'back') : name === 'workout' || name === 'done' ? 'up' : 'push')
}
/** Tabs replace each other, so "back" never walks through old tabs. */
export const goTab = (tab: Tab) => go(tab, { replace: isTab(route.value.name) })
export function back(fallback = 'today') {
  if (index > 0) history.back()
  else go(fallback, { replace: true })
}
