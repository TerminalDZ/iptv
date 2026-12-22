// Service worker: makes the whole app available offline and adds the headers
// that let the engine run on several threads.
//
// The build replaces __FILES__ with { path: [hash, size] }. Files are cached
// under path + hash, so an update downloads only what changed.
const FILES = __FILES__
const CACHE = 'firzan'
const base = new URL('./', self.location).href
const key = (name) => `${base}${name}?v=${FILES[name][0]}`

// Needed before the first screen can appear; everything else follows later.
const isShell = (name) => !/^(data|engine)\//.test(name)

async function store(name) {
  const cache = await caches.open(CACHE)
  if (await cache.match(key(name))) return
  const response = await fetch(`${base}${name}`, { cache: 'no-cache' })
  if (!response.ok) throw new Error(`${name}: ${response.status}`)
  await cache.put(key(name), response)
}

async function storeAll(names, onProgress) {
  const queue = [...names]
  let done = 0
  const worker = async () => {
    for (let name = queue.shift(); name !== undefined; name = queue.shift()) {
      await store(name)
      onProgress?.(++done, names.length)
    }
  }
  await Promise.all(Array.from({ length: 6 }, worker))
}

self.addEventListener('install', (event) => {
  event.waitUntil(storeAll(Object.keys(FILES).filter(isShell)))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE)
      const wanted = new Set(Object.keys(FILES).map(key))
      for (const request of await cache.keys()) {
        if (!wanted.has(request.url)) await cache.delete(request)
      }
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  const reply = (data) => event.source?.postMessage(data)
  if (event.data === 'activate') self.skipWaiting()
  if (event.data === 'warm') {
    event.waitUntil(
      storeAll(Object.keys(FILES), (done, total) => reply({ type: 'warm', done, total })).catch(
        (error) => reply({ type: 'warm-failed', message: String(error) }),
      ),
    )
  }
})

function isolated(response) {
  const headers = new Headers(response.headers)
  headers.set('Cross-Origin-Opener-Policy', 'same-origin')
  headers.set('Cross-Origin-Embedder-Policy', 'require-corp')
  headers.set('Cross-Origin-Resource-Policy', 'same-origin')
  const { status, statusText } = response
  return new Response(response.body, { status, statusText, headers })
}

async function respond(name, request) {
  const cache = await caches.open(CACHE)
  const cached = await cache.match(key(name))
  if (cached) return isolated(cached)
  const response = await fetch(request)
  // Storage may be full; the network answer is still good.
  if (response.ok) cache.put(key(name), response.clone()).catch(() => {})
  return isolated(response)
}

self.addEventListener('fetch', (event) => {
  const { url, method, mode } = event.request
  if (method !== 'GET' || !url.startsWith(base)) return
  let name = decodeURIComponent(url.slice(base.length).split(/[?#]/)[0])
  if (mode === 'navigate' && !FILES[name]) name = 'index.html'
  if (FILES[name]) event.respondWith(respond(name, event.request))
})
