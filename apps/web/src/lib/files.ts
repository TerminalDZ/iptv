import { isDesktop } from './offline'

type Shell = { invoke: (command: string, args: object) => Promise<unknown> }

export function download(name: string, content: string, type = 'text/plain') {
  if (isDesktop) {
    // Desktop web views do not download; the shell asks where to save.
    void (window as unknown as { __TAURI_INTERNALS__: Shell }).__TAURI_INTERNALS__.invoke('save_text', { name, text: content })
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(new Blob([content], { type }))
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    // Some web views refuse the clipboard but still honour the old command.
    const box = document.body.appendChild(document.createElement('textarea'))
    box.value = text
    box.select()
    const copied = document.execCommand('copy')
    box.remove()
    return copied
  }
}
