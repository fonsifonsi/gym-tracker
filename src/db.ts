import { openDB, type IDBPDatabase } from 'idb'
import { defaultSettings, migrate, SCHEMA_VERSION } from './logic/backup'
import type { AppData, Draft, Exercise, Routine, Session, Settings, SleepNight } from './types'

export const DB_NAME = 'gym-tracker'
const LISTS = ['exercises', 'routines', 'sessions', 'sleep'] as const
type List = (typeof LISTS)[number]
const STORES = [...LISTS, 'kv'] as const
const MIRROR = 'gym-tracker.draft'

let db: IDBPDatabase
/** Writes run one after another, so an older draft can never land on top of a newer one. */
let queue: Promise<unknown> = Promise.resolve()
let onError: (e: unknown) => void = () => {}
export const onWriteError = (fn: (e: unknown) => void) => { onError = fn }

function write<T>(job: () => Promise<T>): Promise<T | undefined> {
  const run = queue.then(job).catch((e) => { onError(e); return undefined })
  queue = run
  return run
}
export const flush = () => queue

export async function open(name = DB_NAME, version = SCHEMA_VERSION, migrateFn = migrate): Promise<void> {
  db = await openDB(name, version, {
    async upgrade(d, from, _to, tx) {
      if (from === 0) {
        for (const s of LISTS) d.createObjectStore(s, { keyPath: s === 'sleep' ? 'date' : 'id' })
        d.createObjectStore('kv')
        return
      }
      // Existing data takes the same migration steps as an imported backup file.
      const data: Record<string, any> = {}
      for (const s of LISTS) data[s] = await tx.objectStore(s).getAll()
      data.settings = await tx.objectStore('kv').get('settings')
      data.draft = (await tx.objectStore('kv').get('draft')) ?? null
      const next = migrateFn(data, from)
      for (const s of LISTS) {
        await tx.objectStore(s).clear()
        for (const row of next[s]) await tx.objectStore(s).put(row)
      }
      await tx.objectStore('kv').put(next.settings, 'settings')
      await tx.objectStore('kv').put(next.draft, 'draft')
    },
    blocking() { db.close(); location.reload() },
  })
}
export const close = () => db.close()

/** The draft is also written to localStorage, which is instant: closing the app right after a tap loses nothing. */
function mirror(d: Draft | null) {
  try { d ? localStorage.setItem(MIRROR, JSON.stringify(d)) : localStorage.removeItem(MIRROR) } catch { /* full or blocked: IndexedDB still has it */ }
}
function readMirror(): Draft | null {
  try { return JSON.parse(localStorage.getItem(MIRROR) ?? 'null') } catch { return null }
}

export async function load(): Promise<(Omit<AppData, 'settings'> & { settings: Settings | null })> {
  await queue
  const tx = db.transaction(STORES)
  const [exercises, routines, sessions, sleep, settings, saved] = await Promise.all([
    tx.objectStore('exercises').getAll(), tx.objectStore('routines').getAll(), tx.objectStore('sessions').getAll(),
    tx.objectStore('sleep').getAll(), tx.objectStore('kv').get('settings'), tx.objectStore('kv').get('draft'),
  ])
  const fast = readMirror()
  let draft: Draft | null = saved ?? null
  if (fast && (!draft || fast.updatedAt > draft.updatedAt)) draft = fast
  if (draft && !draft.editing && sessions.some((s: Session) => s.id === draft!.id)) { draft = null; mirror(null) }
  return { exercises, routines, sessions, sleep, draft, settings: settings ? { ...defaultSettings(Date.now()), ...settings } : null }
}

export const put = (store: List, value: Exercise | Routine | Session | SleepNight) => write(() => db.put(store, value))
export const putAll = (store: List, values: (Exercise | Routine)[]) => write(async () => {
  const tx = db.transaction(store, 'readwrite')
  for (const v of values) tx.store.put(v)
  await tx.done
})
export const remove = (store: List, key: string) => write(() => db.delete(store, key))
export const saveSettings = (s: Settings) => write(() => db.put('kv', s, 'settings'))
export function saveDraft(d: Draft | null) {
  mirror(d)
  return write<unknown>(() => (d ? db.put('kv', d, 'draft') : db.delete('kv', 'draft')))
}
/** Stores the finished workout and clears the draft in one step: either both happen or neither. */
export async function finish(s: Session, settings: Settings): Promise<boolean> {
  const ok = await write(async () => {
    const tx = db.transaction(['sessions', 'kv'], 'readwrite')
    tx.objectStore('sessions').put(s)
    tx.objectStore('kv').put(settings, 'settings')
    tx.objectStore('kv').delete('draft')
    await tx.done
    return true
  })
  if (ok) mirror(null)
  return !!ok
}
/** Replaces everything in one transaction, so a failed import leaves the old data in place. */
export async function replaceAll(data: AppData | null): Promise<boolean> {
  const ok = await write(async () => {
    const tx = db.transaction(STORES, 'readwrite')
    for (const s of STORES) tx.objectStore(s).clear()
    if (data) {
      for (const s of LISTS) for (const row of data[s]) tx.objectStore(s).put(row)
      tx.objectStore('kv').put(data.settings, 'settings')
      if (data.draft) tx.objectStore('kv').put(data.draft, 'draft')
    }
    await tx.done
    return true
  })
  if (ok) mirror(data?.draft ?? null)
  return !!ok
}
