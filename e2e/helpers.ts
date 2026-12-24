import { expect, type Page } from '@playwright/test'

export const NOW = new Date(2026, 11, 23, 18, 30)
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
