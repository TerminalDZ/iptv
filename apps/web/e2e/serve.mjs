// A plain static host under a sub-folder, like GitHub Pages. It adds the content
// security policy of the desktop app, so that a breach of it fails a test here.
import { createHash } from 'node:crypto'
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, normalize } from 'node:path'

const root = join(import.meta.dirname, '../dist')
const types = {
  '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.json': 'application/json', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
}
const { csp } = JSON.parse(readFileSync(join(root, '../../desktop/src-tauri/tauri.conf.json'), 'utf8')).app.security
const page = readFileSync(join(root, 'index.html'), 'utf8')
const hash = (tag) => `'sha256-${createHash('sha256').update(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(page)[1]).digest('base64')}'`
// Tauri lets in what stands in index.html and nothing that is added later.
const policy = csp.replace("script-src 'self'", `script-src 'self' ${hash('script')}`)
  .replace("style-src 'self' 'unsafe-inline'", `style-src 'self' ${hash('style')}; style-src-attr 'unsafe-inline'`)

createServer((request, response) => {
  const path = decodeURIComponent(new URL(request.url, 'http://x').pathname)
  const file = join(root, normalize(path.replace(/^\/chess\//, '/')).replace(/\/$/, '/index.html'))
  if (!path.startsWith('/chess/') || !file.startsWith(root) || !existsSync(file) || !statSync(file).isFile()) return response.writeHead(404).end()
  response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream', 'content-length': statSync(file).size, 'content-security-policy': policy })
  createReadStream(file).pipe(response)
}).listen(4173)
