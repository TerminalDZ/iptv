import { ref } from 'vue'

export const toasts = ref<{ id: number; text: string; bad: boolean }[]>([])
let id = 0

export function toast(text: string, bad = false) {
  const item = { id: ++id, text, bad }
  toasts.value.push(item)
  setTimeout(() => (toasts.value = toasts.value.filter((x) => x.id !== item.id)), bad ? 6000 : 3500)
}
