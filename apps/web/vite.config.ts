import vue from '@vitejs/plugin-vue'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vitest/config'

// Lets Stockfish use several threads. In production the service worker adds
// the same headers, since static hosts such as GitHub Pages cannot.
const isolation = {
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',
}

/** Writes the service worker with a list of every file and its hash. */
function serviceWorker(): Plugin {
  let outDir = 'dist'
  return {
    name: 'firzan-service-worker',
    apply: 'build',
    configResolved: (config) => void (outDir = config.build.outDir),
    closeBundle() {
      const root = fileURLToPath(new URL(outDir + '/', import.meta.url))
      const walk = (dir: string): string[] =>
        readdirSync(dir).flatMap((name) => {
          const path = join(dir, name)
          return statSync(path).isDirectory() ? walk(path) : [path]
        })
      const files: Record<string, [string, number]> = {}
      for (const path of walk(root)) {
        const name = relative(root, path).split(sep).join('/')
        if (name === 'sw.js' || name.endsWith('.map')) continue
        const bytes = readFileSync(path)
        files[name] = [createHash('sha256').update(bytes).digest('hex').slice(0, 10), bytes.length]
      }
      const source = readFileSync(new URL('./src/sw.js', import.meta.url), 'utf8')
      writeFileSync(join(root, 'sw.js'), source.replace('= __FILES__', () => `= ${JSON.stringify(files)}`))
    },
  }
}

const lessonCount = () => {
  try {
    const index = readFileSync(new URL('./public/data/content/index.json', import.meta.url), 'utf8')
    return (JSON.parse(index) as { lessons: unknown[] }).lessons.length
  } catch {
    return 0 // the content has not been built yet
  }
}
const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }

export default defineConfig({
  define: { __LESSON_COUNT__: lessonCount(), __APP_VERSION__: JSON.stringify(version) },
  base: './',
  plugins: [vue(), serviceWorker()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  server: { headers: isolation, port: 5173, strictPort: true },
  preview: { headers: {} },
  build: { target: 'es2022', chunkSizeWarningLimit: 700 },
  worker: { format: 'es' },
  test: { environment: 'node', include: ['tests/**/*.test.ts'], setupFiles: ['tests/setup.ts'] },
})
