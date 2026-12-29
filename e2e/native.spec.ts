import { expect, test } from '@playwright/test'
import { watch } from './helpers'

/** Stands in for the iPhone app: keeps the shared state and answers like ios/App/Web.swift. */
test('Lock Screen: sets logged and workouts finished outside end up in the app, once', async ({ page }) => {
  const errors = watch(page)
  await page.route('**/*.gif', (r) => r.abort())
  await page.addInitScript(() => {
    const w = window as any, get = () => JSON.parse(localStorage.getItem('fake') ?? '{"rev":0,"changed":false,"draft":null,"finished":[]}')
    w.fake = { get, set: (s: object) => localStorage.setItem('fake', JSON.stringify(s)) }
    w.webkit = { messageHandlers: { gym: { postMessage: async (m: any) => {
      const s = get()
      if (m.type === 'pull') return { rev: s.rev, changed: s.changed, draft: s.draft, finished: s.finished }
      if (m.type !== 'push') return true
      if (m.base !== s.rev) return { ok: false, rev: s.rev }
      w.fake.set({ ...m.state, rev: s.rev + 1, changed: false, finished: [] })
      return { ok: true, rev: s.rev + 1 }
    } } } }
  })
  await page.goto('./')
  await expect.poll(() => page.evaluate(() => (window as any).fake.get().queue?.map((q: any) => q.draft.name))).toEqual(['Push', 'Pull', 'Legs'])

  // A set checked in the app reaches the card; one checked on the card reaches the app
  await page.getByTestId('start').click()
  await page.getByRole('checkbox', { name: 'Set 1 done' }).first().click()
  await expect.poll(() => page.evaluate(() => (window as any).fake.get().draft?.exercises[0].sets[0].done)).toBe(true)
  await page.evaluate(() => {
    const w = window as any, s = w.fake.get()
    Object.assign(s.draft.exercises[0].sets[1], { done: true, doneAt: Date.now(), weight: 135, reps: 6 })
    s.draft.updatedAt = Date.now(); s.rev++; s.changed = true; w.fake.set(s)
    return w.gymSync()
  })
  await expect(page.getByRole('checkbox', { name: 'Set 2 done' }).first()).toBeChecked()

  // Finished on the card, and the same answer comes twice
  await page.evaluate(async () => {
    const w = window as any, s = w.fake.get(), done = { draft: s.draft, endedAt: Date.now() }
    for (let i = 0; i < 2; i++) { const now = w.fake.get(); w.fake.set({ ...now, draft: null, finished: [done], changed: true, rev: now.rev + 1 }); await w.gymSync() }
  })
  await expect(page.getByRole('heading', { name: 'Push done' })).toBeVisible()
  await expect.poll(() => page.evaluate(() => { const s = (window as any).fake.get(); return [s.trained.length, s.finished.length, s.draft, s.queue[0].draft.name] })).toEqual([1, 0, null, 'Pull'])

  // Finished while the app was closed
  await page.evaluate(() => {
    const w = window as any, s = w.fake.get(), draft = { ...s.queue[0].draft, id: 'closed', startedAt: Date.now() - 6e5, updatedAt: Date.now() }
    Object.assign(draft.exercises[0].sets[0], { done: true, doneAt: Date.now(), weight: 100, reps: 10 })
    w.fake.set({ ...s, draft: null, finished: [{ draft, endedAt: Date.now() }], changed: true, rev: s.rev + 1 })
  })
  await page.goto('./'); await page.reload()
  await expect.poll(() => page.evaluate(() => (window as any).fake.get().trained.length)).toBe(2)
  expect(errors).toEqual([])
})

/** iOS can close the app at any moment, also between "taken over from the card" and "saved in the app". */
test('Lock Screen: an older copy in the app never overwrites newer numbers from the card', async ({ page }) => {
  const errors = watch(page)
  await page.route('**/*.gif', (r) => r.abort())
  await page.addInitScript(() => {
    const w = window as any, get = () => JSON.parse(localStorage.getItem('fake') ?? '{"rev":0,"changed":false,"draft":null,"finished":[]}')
    const stored = () => new Promise<any>((done) => { const o = indexedDB.open('gym-tracker'); o.onsuccess = () => { const r = o.result.transaction('kv').objectStore('kv').get('draft'); r.onsuccess = () => { o.result.close(); done(r.result ?? null) } } })
    w.early = 0
    w.fake = { get, stored, set: (s: object) => localStorage.setItem('fake', JSON.stringify(s)) }
    w.webkit = { messageHandlers: { gym: { postMessage: async (m: any) => {
      const s = get()
      if (m.type === 'pull') return { rev: s.rev, changed: s.changed, draft: s.draft, finished: s.finished }
      if (m.type !== 'push') return true
      if (s.changed && m.base !== s.rev) return { ok: false, rev: s.rev }
      w.fake.set({ ...m.state, rev: s.rev + 1, changed: false, finished: [] })
      if (w.watching && (await stored())?.updatedAt !== m.state.draft?.updatedAt) w.early++
      return { ok: true, rev: s.rev + 1 }
    } } } }
  })
  await page.goto('./')
  await page.getByTestId('start').click()
  const weight = () => page.evaluate(() => (window as any).fake.get().draft?.exercises[0].sets[0].weight)
  const tap = (lb: number) => page.evaluate((lb) => {
    const w = window as any, s = w.fake.get()
    s.draft.exercises[0].sets[0].weight = lb; s.draft.updatedAt = Date.now(); s.rev++; s.changed = true; w.fake.set(s)
    return w.gymSync()
  }, lb)
  await expect.poll(() => page.evaluate(async () => !!(await (window as any).fake.stored()))).toBe(true)
  await tap(85)
  const old = await page.evaluate(() => (window as any).fake.stored())
  expect(old.exercises[0].sets[0].weight).toBe(85)

  // The card only hears "taken over" once it is saved
  await page.evaluate(() => { (window as any).watching = true })
  for (const lb of [80, 75, 70, 65, 60, 55]) await tap(lb)
  expect(await page.evaluate(() => (window as any).early)).toBe(0)

  // The save got lost all the same: the app starts with its old copy
  await page.addInitScript((old) => {
    if (sessionStorage.getItem('lost') !== 'yes') return
    sessionStorage.setItem('lost', 'done')
    localStorage.setItem('gym-tracker.draft', JSON.stringify(old))
    const o = indexedDB.open('gym-tracker'); o.onsuccess = () => { o.result.transaction('kv', 'readwrite').objectStore('kv').put(old, 'draft'); o.result.close() }
  }, old)
  await page.evaluate(() => sessionStorage.setItem('lost', 'yes'))
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Set 1 done' }).first()).toBeVisible()
  await page.evaluate(() => (window as any).gymSync())
  expect(await page.evaluate(() => sessionStorage.getItem('lost'))).toBe('done')
  expect(await weight()).toBe(55)
  expect((await page.evaluate(() => (window as any).fake.stored())).exercises[0].sets[0].weight).toBe(55)

  // Finished in the app, but the card did not hear it: the workout does not come back
  await page.getByRole('checkbox', { name: 'Set 1 done' }).first().click()
  const before = await page.evaluate(() => (window as any).fake.get())
  await page.evaluate(async () => {
    const w = window as any, s = w.fake.get()
    w.fake.set({ ...s, draft: null, finished: [{ draft: s.draft, endedAt: Date.now() }], changed: true, rev: s.rev + 1 }); await w.gymSync()
  })
  await expect(page.getByRole('heading', { name: 'Push done' })).toBeVisible()
  await page.evaluate((b) => (window as any).fake.set({ ...b, changed: false }), before)
  await page.goto('./'); await page.reload()
  await expect.poll(() => page.evaluate(() => (window as any).fake.get().draft)).toBe(null)
  expect(errors).toEqual([])
})
