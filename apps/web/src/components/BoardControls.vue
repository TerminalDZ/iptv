<script setup lang="ts">
import { ArrowUpDown, ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, CircleHelp } from '@lucide/vue'
import { ref } from 'vue'
import { t } from '@/i18n'
import ReadingGuide from './ReadingGuide.vue'

const guide = ref(false)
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
    <button class="icon-btn" :aria-label="t('guide.title')" :title="t('guide.title')" @click="guide = true"><CircleHelp :size="21" /></button>
    <slot />
  </div>
  <ReadingGuide v-if="guide" @close="guide = false" />
</template>

<style scoped>
.controls { display: flex; justify-content: center; gap: 4px; }
.controls > .icon-btn { width: 52px; }
</style>
