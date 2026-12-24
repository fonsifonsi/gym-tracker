import { chromium } from '@playwright/test'
import { readFileSync } from 'node:fs'
const svg = readFileSync('public/icons/icon.svg', 'utf8')
const b = await chromium.launch()
for (const [name, size, scale] of [['apple-touch-icon', 180, 1], ['icon-192', 192, 1], ['icon-512', 512, 1], ['icon-maskable-512', 512, 0.84]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent(`<style>*{margin:0}body{background:linear-gradient(#26262c,#0f0f12);height:100vh;overflow:hidden}svg{width:100%;height:100%;display:block;transform:scale(${scale})}</style>${scale < 1 ? svg.replace('<rect width="512" height="512" fill="url(#b)"/>', '') : svg}`)
  await p.screenshot({ path: `public/icons/${name}.png` })
}
await b.close()
