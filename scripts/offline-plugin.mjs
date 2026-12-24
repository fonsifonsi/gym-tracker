import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/** After the build: writes dist/sw.js with the exact list of app files. A changed file gives a new cache name. */
export function offline() {
  let out = 'dist'
  return {
    name: 'offline',
    apply: 'build',
    configResolved(c) { out = join(c.root, c.build.outDir) },
    closeBundle() {
      const files = readdirSync(out, { recursive: true, withFileTypes: true })
        .filter((f) => f.isFile() && !['sw.js', '.nojekyll'].includes(f.name))
        .map((f) => join(f.parentPath, f.name).slice(out.length + 1).replaceAll('\\', '/')).sort()
      const hash = createHash('sha256')
      for (const f of files) hash.update(f).update(readFileSync(join(out, f)))
      const list = ['./', ...files.filter((f) => f !== 'index.html')]
      const sw = readFileSync(new URL('./sw-template.js', import.meta.url), 'utf8')
        .replace('__VERSION__', hash.digest('hex').slice(0, 12)).replace('__FILES__', JSON.stringify(list))
      writeFileSync(join(out, 'sw.js'), sw)
      writeFileSync(join(out, '.nojekyll'), '')
    },
  }
}
