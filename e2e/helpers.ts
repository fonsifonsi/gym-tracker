import { expect, type Page } from '@playwright/test'

export const NOW = new Date(2026, 11, 23, 18, 30)
/** The tab bar is hidden on inner pages, so walk back first. More sits behind the gear on Today. */
export async function tab(page: Page, name: string) {
  const nav = page.getByRole('navigation', { name: 'Main' })
  if (name === 'More' && await page.getByRole('heading', { name: 'More', level: 1 }).isVisible()) return
  for (let i = 0; i < 4 && !(await nav.isVisible()); i++) {
    const path = page.url()
    await page.locator('.nav').getByRole('button', { name: 'Back', exact: true }).click()
    await expect.poll(() => page.url()).not.toBe(path)
  }
  if (name !== 'More') return nav.getByRole('button', { name, exact: true }).click()
  await nav.getByRole('button', { name: 'Today' }).click()
  await page.getByRole('button', { name: 'More', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'More', level: 1 })).toBeVisible()
}
/** Collects everything that should never happen. A blocked GIF is not an app error. */
export function watch(page: Page): string[] {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(`${e}`))
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type()) && !/exercisedb|ERR_FAILED|ERR_INTERNET|Failed to load resource/.test(m.text() + m.location().url)) errors.push(m.text()) })
  return errors
}
export async function importText(page: Page, text: string) {
  await page.goto('./#/more')
  await page.getByTestId('import').setInputFiles({ name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(text) })
  await page.getByRole('button', { name: 'Replace with the backup' }).click()
  await expect(page.getByText('Backup restored')).toBeVisible()
  await expect(page.locator('.sheet')).toHaveCount(0)
}
