/** Opens the live site like a phone would and checks it. Usage: node scripts/check-live.mjs <url> */
import { chromium, devices, webkit } from '@playwright/test'
const url = process.argv[2]
const say = (ok, what) => { console.log(`${ok ? 'ok  ' : 'FAIL'} ${what}`); if (!ok) process.exitCode = 1 }
for (const [name, engine] of [['chromium', chromium], ['webkit', webkit]]) {
  const browser = await engine.launch()
  const context = await browser.newContext({ ...devices['iPhone 14'], ...(name === 'chromium' && { defaultBrowserType: undefined }) })
  const page = await context.newPage()
  const errors = []
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text())); page.on('pageerror', (e) => errors.push(String(e)))
  await page.goto(url)
  await page.getByTestId('start').waitFor()
  say(true, `${name}: opens`)
  const man = await page.evaluate(async () => { const href = document.querySelector('link[rel=manifest]').href; const m = await (await fetch(href)).json(); const icons = await Promise.all([...m.icons.map((i) => new URL(i.src, href).href), document.querySelector('link[rel=apple-touch-icon]').href].map(async (u) => (await fetch(u)).ok)); return { display: m.display, start: new URL(m.start_url, href).href, icons } })
  say(man.display === 'standalone' && man.start.startsWith(url) && man.icons.every(Boolean), `${name}: install file and ${man.icons.length} icons, starts at ${man.start}`)
  await page.getByTestId('start').click()
  const loaded = await page.waitForFunction(() => { const i = [...document.querySelectorAll('.thumb img')].slice(0, 2); return i.length === 2 && i.every((x) => x.complete && x.naturalWidth > 0) }, null, { timeout: 20000 }).then(() => true, () => false)
  say(loaded, `${name}: exercise GIFs show`)
  await page.screenshot({ path: `shots/live-${name}.png` })
  if (name === 'chromium') {
    await page.evaluate(async () => { await navigator.serviceWorker.ready }); await page.waitForTimeout(1500)
    say(errors.length === 0, `${name}: no errors ${errors.join(' | ')}`)
    await context.setOffline(true); await page.goto('about:blank'); await page.goto(url)
    say(await page.getByTestId('set').first().waitFor({ timeout: 8000 }).then(() => true, () => false), `${name}: offline, the unfinished workout is back`)
  } else say(errors.length === 0, `${name}: no errors ${errors.join(' | ')}`)
  await browser.close()
}
