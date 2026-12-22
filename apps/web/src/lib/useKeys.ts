import { onBeforeUnmount, onMounted } from 'vue'

/** Page-wide shortcuts, ignored while typing or when a dialog is open. */
export function useKeys(keys: Record<string, () => unknown>) {
  const listener = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement
    if (event.ctrlKey || event.metaKey || event.altKey) return
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) || document.querySelector('dialog[open]')) return
    // A focused button or link answers to Enter by itself.
    if (event.key === 'Enter' && target.closest('button, a')) return
    const action = keys[event.key]
    if (!action) return
    event.preventDefault()
    action()
  }
  onMounted(() => addEventListener('keydown', listener))
  onBeforeUnmount(() => removeEventListener('keydown', listener))
}
