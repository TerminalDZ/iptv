<script setup lang="ts">
import { ref, watch } from 'vue'
import { loadBook, type BookName } from '@/core/chess'
import type { BookMove } from '@/core/types'
import { number, percent, t } from '@/i18n'
import SanText from './SanText.vue'

const props = defineProps<{ fen: string }>()
const emit = defineEmits<{ play: [uci: string]; hover: [uci: string | null] }>()
const book = defineModel<BookName>('book', { default: 'masters' })
const moves = ref<BookMove[]>([])
const failed = ref('')

watch(
  () => [props.fen, book.value] as const,
  async ([fen, name]) => {
    try {
      const found = (await loadBook(name)).moves(fen)
      if (props.fen === fen) moves.value = found
    } catch (error) {
      failed.value = String(error)
    }
  },
  { immediate: true },
)
</script>

<template>
  <section class="book">
    <div class="segmented" role="group" :aria-label="t('book.source')">
      <button :aria-pressed="book === 'masters'" @click="book = 'masters'">{{ t('book.masters') }}</button>
      <button :aria-pressed="book === 'club'" @click="book = 'club'">{{ t('book.club') }}</button>
    </div>
    <p v-if="failed" role="alert" class="small">{{ t('error', { detail: failed }) }}</p>
    <p v-else-if="!moves.length" class="muted small">{{ t('book.none') }}</p>
    <ul v-else>
      <li v-for="m in moves" :key="m.uci">
        <button @click="emit('play', m.uci)" @pointerenter="emit('hover', m.uci)" @pointerleave="emit('hover', null)">
          <SanText :san="m.san" />
          <span class="num share">{{ percent(m.share * 100) }}</span>
          <span class="num faint count">{{ number(m.total) }}</span>
          <span class="wdl ltr" role="img" :aria-label="t('book.wdl', { w: Math.round((100 * m.white) / m.total), d: Math.round((100 * m.draws) / m.total), b: Math.round((100 * m.black) / m.total) })">
            <i class="w" :style="{ flexGrow: m.white }">{{ m.white / m.total > 0.17 ? percent((100 * m.white) / m.total) : '' }}</i>
            <i class="d" :style="{ flexGrow: m.draws }">{{ m.draws / m.total > 0.17 ? percent((100 * m.draws) / m.total) : '' }}</i>
            <i class="b" :style="{ flexGrow: m.black }">{{ m.black / m.total > 0.17 ? percent((100 * m.black) / m.total) : '' }}</i>
          </span>
        </button>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.book { display: grid; grid-template-columns: minmax(0, 1fr); gap: 10px; }
li + li { border-top: 1px solid var(--line); }
li button { display: grid; grid-template-columns: 74px 48px 62px 1fr; align-items: center; gap: 8px; width: 100%; min-height: 40px; }
li button:hover { background: var(--panel-2); }
.share { text-align: end; font-weight: 500; }
.count { font-size: 14px; text-align: end; }
.wdl { display: flex; gap: 2px; height: 22px; border-radius: 5px; overflow: hidden; font-size: 12px; font-weight: 600; }
.wdl i { flex: 1 1 0; min-width: 0; display: grid; place-items: center; font-style: normal; overflow: hidden; }
.w { background: #f0e6d2; color: #14292c; }
.d { background: #6f8a88; color: #06181a; }
.b { background: #1c3a3f; color: #f0e6d2; }
@media (max-width: 420px) { li button { grid-template-columns: 64px 44px 1fr; } .count { display: none; } }
</style>
