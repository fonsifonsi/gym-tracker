import { expect, test } from '@playwright/test'
import { readFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import { extname } from 'node:path'
import type { AddressInfo } from 'node:net'
import { tab, watch } from './helpers'

// Its own small server, so that a "new version" here cannot disturb the other tests.
const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' }
let server: Server, url = '', version = 1
test.beforeEach(async () => {
  version = 1
  server = createServer(async (req, res) => {
    const file = new URL(req.url!, 'http://x').pathname.slice(1) || 'index.html'
    try {
      const body = await readFile(`dist/${file}`)
      res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' })
        .end(file === 'sw.js' ? body.toString().replace("PREFIX + '", `PREFIX + 'v${version}-`) : body)
    } catch { res.writeHead(404).end() }
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`
})
test.afterEach(() => { server.closeAllConnections(); server.close() })

test('a new version is offered once, and one tap switches to it', async ({ page }) => {
  const errors = watch(page), offer = page.getByText('A new version is ready')
  await page.goto(url)
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  await page.waitForTimeout(300)
  await expect(offer).toHaveCount(0) // nothing to update on a first install

  version = 2
  await page.evaluate(async () => { (window as any).old = true; await (await navigator.serviceWorker.ready).update() })
  await expect(offer).toBeVisible()
  await page.getByRole('button', { name: 'Update' }).tap()
  await expect.poll(() => page.evaluate(() => (window as any).old ?? 'new page').catch(() => 'loading')).toBe('new page')
  await expect(page.getByTestId('start')).toBeVisible()
  await page.waitForTimeout(500)
  await expect(offer).toHaveCount(0)
  await expect(page.getByText('Updating…')).toHaveCount(0)
  expect(await page.evaluate(() => caches.keys())).toEqual([expect.stringContaining('v2-')])
  expect(errors).toEqual([])
})

test('a tap always leads somewhere, even if the switch does not happen', async ({ page }) => {
  await page.goto(url)
  await page.waitForFunction(() => navigator.serviceWorker.controller?.state === 'activated')
  version = 2
  await page.evaluate(async () => {
    (window as any).old = true
    ServiceWorker.prototype.postMessage = () => {} // the message gets lost
    await (await navigator.serviceWorker.ready).update()
  })
  await page.getByRole('button', { name: 'Update' }).tap()
  await expect(page.getByText('Updating…')).toBeVisible()
  await expect.poll(() => page.evaluate(() => (window as any).old ?? 'new page').catch(() => 'loading')).toBe('new page')
  await expect(page.getByText('A new version is ready')).toBeVisible()
})

test('switching the theme keeps the bar at the top in place', async ({ page }) => {
  await page.goto('./'); await tab(page, 'More')
  const main = page.locator('main').last(), nav = main.locator('.nav')
  await main.evaluate((el) => { el.scrollTop = 120 })
  for (const theme of ['Dark', 'Light']) {
    const tops = await page.evaluate(async (name) => {
      const bar = [...document.querySelectorAll('.nav')].at(-1)!, seen = [bar.getBoundingClientRect().top]
      ;[...document.querySelectorAll('button')].find((b) => b.textContent === name)!.click()
      for (let i = 0; i < 5; i++) { seen.push(bar.getBoundingClientRect().top); await new Promise(requestAnimationFrame) }
      return seen
    }, theme)
    expect(new Set(tops)).toEqual(new Set([0]))
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme.toLowerCase())
    expect(await nav.getAttribute('style')).toBeFalsy()
  }
})
