<script setup lang="ts">
import { ref } from 'vue'
import { play } from '@/core/chess'
import { t } from '@/i18n'

// Lets people who cannot or do not want to drag pieces type their moves.
const props = defineProps<{ fen: string }>()
const emit = defineEmits<{ move: [uci: string] }>()
const text = ref('')
const bad = ref(false)

function submit() {
  try {
    emit('move', play(props.fen, text.value.trim()).ply.uci)
    text.value = ''
    bad.value = false
  } catch {
    bad.value = true
  }
}
</script>

<template>
  <form class="typed" @submit.prevent="submit">
    <input v-model="text" class="input" dir="ltr" autocapitalize="off" autocomplete="off" spellcheck="false" :aria-label="t('board.type')" :placeholder="t('board.typeHint')" :aria-invalid="bad" @input="bad = false" />
    <p v-if="bad" class="small" role="alert">{{ t('board.illegal') }}</p>
  </form>
</template>

<style scoped>
.typed { margin-top: 10px; }
.typed p { color: var(--bad); margin-top: 4px; }
</style>
