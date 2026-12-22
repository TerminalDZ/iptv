<script setup lang="ts">
import { X } from '@lucide/vue'
import { animate } from 'animejs'
import { onMounted, useId, useTemplateRef } from 'vue'
import { t } from '@/i18n'
import { moving, springy } from '@/lib/motion'

defineProps<{ title: string; wide?: boolean }>()
const emit = defineEmits<{ close: [] }>()
const el = useTemplateRef<HTMLDialogElement>('el')
const id = useId()
onMounted(() => {
  el.value?.showModal()
  if (el.value && moving()) animate(el.value, { opacity: [0, 1], translateY: [26, 0], scale: [0.96, 1], ease: springy(0.28, 340), onComplete: () => el.value?.style.removeProperty('transform') })
})
</script>

<template>
  <Teleport to="body">
    <dialog ref="el" :class="{ wide }" :aria-labelledby="id" @close="emit('close')" @click.self="emit('close')">
      <div class="inner">
        <header class="row between">
          <h2 :id="id">{{ title }}</h2>
          <button class="icon-btn" :aria-label="t('close')" @click="emit('close')"><X /></button>
        </header>
        <slot />
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
dialog { width: min(520px, calc(100vw - 24px)); max-height: calc(100dvh - 32px); padding: 0; border: 0; border-radius: 20px; background: var(--panel); color: var(--ink); box-shadow: var(--shadow); overscroll-behavior: contain; }
dialog.wide { width: min(780px, calc(100vw - 24px)); }
dialog::backdrop { background: rgb(4 12 13 / 0.7); animation: dim 0.25s; }
@keyframes dim { from { opacity: 0; } }
.inner { padding: 22px; display: grid; gap: 16px; }
header h2 { font-size: 22px; }
header .icon-btn { margin: -8px; }
</style>
