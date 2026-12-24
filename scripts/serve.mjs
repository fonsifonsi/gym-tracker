// Serves dist/ under /gym-tracker/, like GitHub Pages does.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' }
createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  if (!path.startsWith('/gym-tracker/')) return res.writeHead(404).end()
  const file = normalize(path.slice('/gym-tracker/'.length) || 'index.html')
  if (file.startsWith('..')) return res.writeHead(403).end()
  try { res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(await readFile(join('dist', file))) } catch { res.writeHead(404).end() }
}).listen(4173)
