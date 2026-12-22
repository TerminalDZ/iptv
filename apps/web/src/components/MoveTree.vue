<script setup lang="ts">
import { computed, nextTick, useTemplateRef, watch } from 'vue'
import type { Tree, TreeNode } from '@/lib/useTree'
import RichText from './RichText.vue'
import SanText from './SanText.vue'

const props = defineProps<{ tree: Tree }>()
const box = useTemplateRef<HTMLElement>('box')

type Token =
  | { kind: 'move'; node: TreeNode; number: string; main: boolean }
  | { kind: 'comment'; text: string; id: number }
  | { kind: 'open' | 'close'; id: number }

const NAGS: Record<number, string> = { 1: '!', 2: '?', 3: '!!', 4: '??', 5: '!?', 6: '?!', 10: '=', 13: '∞', 14: '⩲', 15: '⩱', 16: '±', 17: '∓', 18: '+−', 19: '−+' }

const tokens = computed<Token[]>(() => {
  const { nodes } = props.tree
  const out: Token[] = []
  const push = (id: number, main: boolean, first: boolean) => {
    const node = nodes.get(id)!
    const [, turn, , , , full] = nodes.get(node.parent)!.fen.split(' ')
    const number = turn === 'w' ? `${full}.` : first ? `${full}…` : ''
    out.push({ kind: 'move', node, number, main })
    if (node.comment) out.push({ kind: 'comment', text: node.comment, id })
  }
  const walk = (parentId: number, main: boolean, first: boolean) => {
    let parent = nodes.get(parentId)!
    let fresh = first
    while (parent.children.length) {
      const [head, ...rest] = parent.children as [number, ...number[]]
      push(head, main, fresh)
      fresh = !!nodes.get(head)!.comment || rest.length > 0
      for (const id of rest) {
        out.push({ kind: 'open', id })
        push(id, false, true)
        walk(id, false, false)
        out.push({ kind: 'close', id })
      }
      parent = nodes.get(head)!
    }
  }
  const root = nodes.get(0)!
  if (root.comment) out.push({ kind: 'comment', text: root.comment, id: 0 })
  walk(0, true, true)
  return out
})

watch(props.tree.at, () => void nextTick(() => {
  const el = box.value?.querySelector<HTMLElement>('.on')
  if (el && box.value) {
    const [top, bottom] = [el.offsetTop - 8, el.offsetTop + el.offsetHeight + 8]
    if (top < box.value.scrollTop) box.value.scrollTop = top
    else if (bottom > box.value.scrollTop + box.value.clientHeight) box.value.scrollTop = bottom - box.value.clientHeight
  }
}))
</script>

<template>
  <div ref="box" class="tree ltr">
    <template v-for="(x, i) in tokens" :key="i">
      <button v-if="x.kind === 'move'" :class="{ on: tree.at.value === x.node.id, main: x.main }" @click="tree.go(x.node.id)">
        <span v-if="x.number" class="n">{{ x.number }}</span><SanText :san="x.node.ply!.san" />{{ (x.node.nags ?? []).map((n) => NAGS[n] ?? '').join('') }}
      </button>
      <div v-else-if="x.kind === 'comment'" class="comment" dir="auto"><RichText :text="x.text" /></div>
      <span v-else class="paren">{{ x.kind === 'open' ? '(' : ')' }}</span>
    </template>
    <slot v-if="!tokens.length" />
  </div>
</template>

<style scoped>
.tree { position: relative; max-height: 320px; min-height: 90px; overflow-y: auto; line-height: 1.3; }
button { display: inline-flex; align-items: baseline; min-height: 32px; padding: 5px 7px; border-radius: 7px; color: var(--ink-2); font-size: 15px; }
button.main { color: var(--ink); }
button:hover { background: var(--panel-2); }
button.on { background: var(--clay); color: var(--on-clay); }
.n { color: var(--ink-3); margin-right: 4px; font-size: 14px; }
.on .n { color: inherit; }
.paren { color: var(--ink-3); }
.comment { display: block; padding: 4px 8px; margin: 3px 0; font-size: 14.5px; line-height: 1.55; color: var(--ink-2); border-inline-start: 3px solid var(--line-strong); }
</style>
