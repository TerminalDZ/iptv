<script setup lang="ts">
import { ArrowUpDown, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight } from '@lucide/vue'
import { t } from '@/i18n'

defineProps<{ atStart?: boolean; atEnd?: boolean; noFlip?: boolean }>()
defineEmits<{ first: []; back: []; forward: []; last: []; flip: [] }>()
</script>

<template>
  <!-- Moves run left to right on the board in every language. -->
  <div class="controls ltr" role="group">
    <button class="icon-btn" :disabled="atStart" :aria-label="t('board.first')" @click="$emit('first')"><ChevronFirst /></button>
    <button class="icon-btn" :disabled="atStart" :aria-label="t('previous')" @click="$emit('back')"><ChevronLeft /></button>
    <button class="icon-btn" :disabled="atEnd" :aria-label="t('next')" @click="$emit('forward')"><ChevronRight /></button>
    <button class="icon-btn" :disabled="atEnd" :aria-label="t('board.last')" @click="$emit('last')"><ChevronLast /></button>
    <button v-if="!noFlip" class="icon-btn" :aria-label="t('flip')" :title="t('flip')" @click="$emit('flip')"><ArrowUpDown :size="21" /></button>
    <slot />
  </div>
</template>

<style scoped>
.controls { display: flex; justify-content: center; gap: 4px; }
.controls > .icon-btn { width: 52px; }
</style>
