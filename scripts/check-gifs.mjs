/** Checks that every hotlinked GIF of the library still answers (headers only, 6 at a time). Usage: npm run check:gifs */
import { readFileSync } from 'node:fs'

const rows = readFileSync(new URL('../src/data/library.txt', import.meta.url), 'utf8').split('\n').filter((l) => l.trim() && !l.startsWith('#')).map((l) => l.split('|'))
const total = rows.length, bad = []
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let r; (r = rows.shift());) {
    const [name, , equipment, id] = r
    try {
      const res = await fetch(`https://static.exercisedb.dev/media/${id}.gif`, { method: 'HEAD', signal: AbortSignal.timeout(15_000) })
      if (!res.ok || !res.headers.get('content-type')?.includes('gif')) bad.push(`${res.status} ${name}, ${equipment} (${id})`)
    } catch (e) { bad.push(`${e.name} ${name}, ${equipment} (${id})`) }
  }
}))
console.log(`${total - bad.length} of ${total} GIF links work`)
bad.forEach((b) => console.log(b))
process.exit(bad.length ? 1 : 0)
