import { test, type Page } from '@playwright/test'
import { importText, NOW } from './helpers'
import { seedFile } from './seed'

for (const theme of ['light', 'dark'] as const) {
  const run = (name: string, fn: (page: Page, shot: (n: string) => Promise<void>) => Promise<void>) =>
    test(`${theme} ${name}`, async ({ browser }) => {
      const ctx = await browser.newContext({ colorScheme: theme })
      const page = await ctx.newPage()
      // GIF_DIR points at a local copy of the GIFs, so the test run does not load the real server.
      if (process.env.GIF_DIR) await page.route('https://static.exercisedb.dev/media/*', (r) => r.fulfill({ path: `${process.env.GIF_DIR}/${r.request().url().split('/').pop()}` }))
      await page.clock.install({ time: NOW })
      let n = 0
      const shot = async (s: string) => {
        await page.clock.runFor(300)
        await page.waitForTimeout(300)
        await page.waitForFunction(() => !document.querySelector('.thumb.wait img:not([loading=lazy])'))
        await page.screenshot({ path: `shots/${theme}/${name}-${String(++n).padStart(2, '0')}-${s}.png` })
      }
      await fn(page, shot)
      await ctx.close()
    })
  const seeded = async (page: Page) => { await importText(page, seedFile(NOW.getTime())); await page.clock.runFor(4000) }
  const scroll = (page: Page, y = 9999) => page.evaluate((v) => { const s = document.querySelector('.sheet-body') ?? document.querySelector('.page'); s!.scrollTop = v }, y)
  const tab = (page: Page, name: string) => page.getByRole('navigation').getByRole('button', { name }).click()

  run('a-first', async (page, shot) => {
    await page.goto('./'); await shot('today')
    await scroll(page); await shot('today-end')
    await tab(page, 'Plan'); await shot('plan')
    await tab(page, 'Calendar'); await shot('calendar')
    await page.goto('./#/history'); await shot('history')
    await page.goto('./#/sleep'); await shot('sleep')
    await page.goto('./#/library'); await page.getByRole('button', { name: 'Custom' }).click(); await shot('custom')
  })
  run('b-today', async (page, shot) => {
    await seeded(page); await tab(page, 'Today'); await shot('today')
    await scroll(page); await shot('today-end'); await scroll(page, 0)
    await page.getByRole('button', { name: 'Choose another' }).click(); await shot('choose')
    await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.getByRole('button', { name: /Quality 4/ }).click()
    await page.getByRole('button', { name: /^Save/ }).click(); await page.clock.runFor(5000); await shot('sleep-logged')
  })
  run('c-plan', async (page, shot) => {
    await seeded(page); await tab(page, 'Plan'); await shot('plan')
    await page.getByRole('button', { name: 'Reorder' }).click(); await shot('reorder'); await page.getByRole('button', { name: 'Done' }).click()
    await page.getByRole('button', { name: 'New routine' }).first().click(); await shot('new'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.locator('.rcard', { hasText: 'Push' }).click(); await shot('routine')
    await scroll(page); await shot('routine-end')
    await page.locator('.lines .row').first().click(); await shot('target'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.getByRole('button', { name: 'Routine options' }).click(); await shot('options')
    await page.getByRole('button', { name: 'Change cover' }).click(); await page.clock.runFor(400); await shot('cover'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.getByRole('button', { name: 'Back' }).click(); await page.clock.runFor(400)
    await page.getByRole('button', { name: 'Fixed days' }).click()
    await page.locator('.rcard', { hasText: 'Push' }).click()
    for (const d of ['Monday', 'Thursday']) await page.getByRole('button', { name: d }).click()
    await shot('routine-days'); await page.getByRole('button', { name: 'Back' }).click(); await page.clock.runFor(400); await shot('plan-days')
  })
  run('d-picker', async (page, shot) => {
    await seeded(page); await tab(page, 'Plan'); await page.locator('.rcard', { hasText: 'Push' }).click()
    await page.getByRole('button', { name: 'Add exercise' }).click(); await shot('add')
    await page.getByLabel('Search exercises').fill('curl'); await page.getByTestId('results').locator('.row').first().click(); await shot('variants')
    await page.locator('.variants .row').nth(1).click(); await page.locator('.variants .row').nth(3).click(); await shot('picked')
    await page.getByLabel('Search exercises').fill('zottman thing'); await shot('no-match')
    await page.getByLabel('Search exercises').fill(''); await page.getByRole('button', { name: 'Recent' }).click(); await shot('recent')
    await page.getByRole('button', { name: 'Create', exact: true }).click(); await shot('create'); await scroll(page); await page.evaluate(() => { const s = document.querySelectorAll('.sheet-body'); s[s.length - 1].scrollTop = 9999 }); await shot('create-end')
  })
  run('e-workout', async (page, shot) => {
    await seeded(page); await tab(page, 'Today'); await page.getByTestId('start').click(); await page.clock.runFor(500); await shot('start')
    await page.getByLabel('Set 1 weight in lb').first().click(); await page.getByRole('button', { name: '+5' }).click(); await shot('edit')
    await page.getByLabel('Set 1 done').first().click(); await page.clock.runFor(12_000); await shot('rest')
    await page.getByLabel('Set 2 reps').first().fill('5'); await page.getByLabel('Set 2 done').first().click(); await page.clock.runFor(91_000); await shot('rest-over')
    await page.getByRole('button', { name: /^Options for/ }).first().click(); await shot('menu'); await page.keyboard.press('Escape'); await page.clock.runFor(8000)
    await page.getByRole('button', { name: 'Add set' }).first().click()
    await scroll(page); await shot('end')
    await page.getByRole('button', { name: 'Finish workout' }).click(); await shot('warn'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.getByRole('button', { name: 'Discard workout' }).click(); await shot('discard'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.getByRole('button', { name: 'Minimize workout' }).click(); await page.clock.runFor(400); await scroll(page, 0); await shot('today-resume')
    await page.getByTestId('resume').click()
    await page.clock.runFor(400)
    await page.evaluate(async () => { for (let el; (el = document.querySelector<HTMLElement>('[role=checkbox][aria-checked=false]')); ) { el.click(); await new Promise((r) => requestAnimationFrame(r)) } })
    await page.clock.runFor(1_200_000); await shot('all-done')
    await page.getByRole('button', { name: 'Finish', exact: true }).click(); await page.clock.runFor(500); await shot('done')
    await page.getByRole('button', { name: 'Done', exact: true }).click(); await page.clock.runFor(400); await shot('today-after')
  })
  run('f-calendar', async (page, shot) => {
    await seeded(page); await tab(page, 'Calendar'); await shot('month')
    await page.locator('[data-day="2026-12-22"]').click(); await shot('day'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.locator('.cal-day.red').first().click(); await shot('red-day')
    await page.getByRole('button', { name: /sleep/i }).last().click(); await page.clock.runFor(400); await shot('sleep-edit'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.getByRole('button', { name: 'Previous month' }).click(); await shot('prev')
    await page.goto('./#/session/s1'); await page.clock.runFor(400); await shot('session')
    await page.goto('./#/exercise/bench-press--barbell'); await page.clock.runFor(400); await shot('exercise')
    await page.goto('./#/history'); await page.clock.runFor(400); await shot('history')
    await page.goto('./#/sleep'); await page.clock.runFor(400); await shot('sleep-log')
  })
  run('i-body', async (page, shot) => {
    await seeded(page); await tab(page, 'Body'); await page.waitForTimeout(500); await shot('sets')
    await page.getByRole('button', { name: 'Back', exact: true }).click(); await page.locator('.list .row', { hasText: 'Lats' }).click(); await page.waitForTimeout(600); await page.clock.runFor(600); await shot('picked')
    await page.goto('./#/today'); await page.getByRole('button', { name: /Quality 1/ }).click(); await page.getByRole('button', { name: /^Save/ }).click(); await page.clock.runFor(5000)
    await tab(page, 'Body'); await page.getByRole('button', { name: 'Fatigue' }).click(); await page.getByRole('button', { name: 'Both' }).click(); await shot('fatigue')
    await page.getByRole('button', { name: 'Size' }).click(); await page.clock.runFor(400); await page.getByLabel('Thighs').fill('2'); await page.getByLabel('Upper arms').fill('9'); await shot('size')
  })
  run('g-more', async (page, shot) => {
    await seeded(page); await shot('more'); await scroll(page); await shot('more-end')
    await page.getByRole('button', { name: 'Add to Home Screen' }).click(); await shot('install'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await page.getByRole('button', { name: 'Clear all data' }).click(); await shot('clear'); await page.keyboard.press('Escape'); await page.clock.runFor(400)
    await scroll(page, 0); await page.getByRole('button', { name: /^Exercises/ }).click(); await page.clock.runFor(400); await shot('library')
  })
  run('h-stress', async (page, shot) => {
    const f = JSON.parse(seedFile(NOW.getTime()))
    f.data.routines[0].name = 'Upper body strength and hypertrophy day, heavy version A'
    f.data.exercises.push({ id: 'custom-2', name: 'Single-Arm Half-Kneeling Landmine Press With Pause At The Top', equipment: 'Smith Machine', bodyPart: 'Shoulders', primary: ['front_delts'], secondary: [], custom: true })
    f.data.routines[0].items.unshift({ id: 'x', exerciseId: 'custom-2', sets: 12, reps: 100 }, { id: 'y', exerciseId: 'plank--bodyweight', sets: 2, reps: 60 }, { id: 'z', exerciseId: 'pull-up--bodyweight', sets: 2, reps: 8 })
    f.data.settings.nextRoutineId = f.data.routines[0].id
    f.data.settings.lastBackupAt = NOW.getTime() - 9 * 86_400_000
    await page.route('**/*.gif', (r) => r.abort())
    await importText(page, JSON.stringify(f)); await page.evaluate(() => 0); await page.clock.runFor(4000)
    await page.getByRole('switch', { name: 'Weekly reminder' }).scrollIntoViewIfNeeded()
    await tab(page, 'Today'); await shot('today'); await tab(page, 'Plan'); await shot('plan')
    await page.locator('.rcard', { hasText: 'Upper' }).click(); await page.clock.runFor(400); await shot('routine')
    await page.getByRole('button', { name: /^Start/ }).click(); await page.clock.runFor(400)
    await page.getByLabel('Set 1 weight in lb').first().fill('1002.5'); await shot('workout')
    await scroll(page, 820); await shot('workout-mid')
  })
}
