// Installation, offline storage and updates.
import { reactive } from 'vue'

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export const offline = reactive({
  supported: 'serviceWorker' in navigator && import.meta.env.PROD,
  done: 0,
  total: 0,
  ready: false,
  failed: false,
  update: null as ServiceWorker | null,
  prompt: null as InstallPrompt | null,
  installed: matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true,
})

export const isDesktop = '__TAURI_INTERNALS__' in window

addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault()
  offline.prompt = event as InstallPrompt
})
addEventListener('appinstalled', () => {
  offline.installed = true
  offline.prompt = null
})

export async function install() {
  const choice = await offline.prompt?.prompt()
  if (choice?.outcome === 'accepted') offline.prompt = null
}

export function applyUpdate() {
  navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true })
  offline.update?.postMessage('activate')
}

/** Files are downloaded in the background once the app is idle. */
function warm() {
  navigator.serviceWorker.controller?.postMessage('warm')
}

export function startOffline() {
  void navigator.storage?.persist?.()
  // The desktop app already carries every file.
  if (!offline.supported || isDesktop) {
    offline.ready = isDesktop
    return
  }
  navigator.serviceWorker.addEventListener('message', (event: MessageEvent<{ type: string; done: number; total: number }>) => {
    if (event.data.type === 'warm') {
      offline.done = event.data.done
      offline.total = event.data.total
      offline.ready = offline.done === offline.total
    }
    if (event.data.type === 'warm-failed') offline.failed = true
  })
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).then(async (registration) => {
    const watchForUpdate = (worker: ServiceWorker | null) => {
      worker?.addEventListener('statechange', () => {
        if (worker.state === 'installed' && navigator.serviceWorker.controller) offline.update = worker
      })
    }
    if (registration.waiting && navigator.serviceWorker.controller) offline.update = registration.waiting
    registration.addEventListener('updatefound', () => watchForUpdate(registration.installing))
    await navigator.serviceWorker.ready
    if (navigator.serviceWorker.controller) setTimeout(warm, 2500)
    else navigator.serviceWorker.addEventListener('controllerchange', () => setTimeout(warm, 2500), { once: true })
    // Installed apps may stay open for days.
    setInterval(() => void registration.update().catch(() => {}), 6 * 3_600_000)
  }).catch(() => (offline.failed = true))
}
