// Renders the PNG icons from icon.svg. Run after changing the logo.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const { chromium } = createRequire(resolve(root, 'apps/web/package.json'))('@playwright/test')
const icons = resolve(root, 'apps/web/public/icons')
const svg = readFileSync(resolve(icons, 'icon.svg'), 'utf8')
const full = svg.replace(/ rx="\d+"/, '') // platforms round the corners themselves
const maskable = full.replace(/(<rect[^>]*>)(.*)<\/svg>/s, '$1<g transform="translate(12 12) scale(.8)">$2</g></svg>')

const desktop = resolve(root, 'apps/desktop')
mkdirSync(desktop, { recursive: true })
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined })
for (const [path, size, source] of [
  [`${icons}/icon-192.png`, 192, svg],
  [`${icons}/icon-512.png`, 512, svg],
  [`${icons}/maskable-512.png`, 512, maskable],
  [`${icons}/apple-touch-icon.png`, 180, full],
  [`${desktop}/app-icon.png`, 1024, svg],
]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } })
  await page.setContent(`<style>body{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${source}`)
  writeFileSync(path, await page.screenshot({ omitBackground: true }))
  await page.close()
}
await browser.close()
