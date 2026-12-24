import { expect, test } from '@playwright/test'
import { watch } from './helpers'

test('works offline after the first load', async ({ page, context }) => {
  const errors = watch(page)
  await page.goto('./')
  await page.evaluate(async () => { const r = await navigator.serviceWorker.ready; if (r.active!.state !== 'activated') await new Promise((ok) => r.active!.addEventListener('statechange', ok)) })
  await context.setOffline(true)
  await page.goto('about:blank')
  await page.goto('./')
  await expect(page.getByTestId('start')).toContainText('Start Push')
  await page.getByTestId('start').click()
  await page.getByRole('checkbox', { name: 'Set 1 done' }).first().click()
  await expect(page.locator('.thumb.none').first()).toBeVisible() // GIFs need the network and show the placeholder
  await page.reload()
  await expect(page.getByRole('checkbox', { name: 'Set 1 done' }).first()).toBeChecked()
  await page.getByRole('button', { name: 'Minimize workout' }).click()
  await page.getByRole('navigation').getByRole('button', { name: 'Body' }).click()
  await expect(page.locator('svg.fig path.fl').first()).toBeVisible()
  await page.getByRole('navigation').getByRole('button', { name: 'Progress' }).click()
  await expect(page.getByText('Nothing to show yet')).toBeVisible()
  const cached = await page.evaluate(async () => (await Promise.all((await caches.keys()).map(async (k) => (await (await caches.open(k)).keys()).map((r) => r.url)))).flat())
  expect(cached.length).toBeGreaterThan(5)
  expect(cached.filter((u) => u.endsWith('.gif'))).toEqual([])
  expect(errors).toEqual([])
})
