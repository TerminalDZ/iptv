<script setup lang="ts">
import { animate } from 'animejs'
import { onMounted, useTemplateRef, watch } from 'vue'
import { moving, springy } from '@/lib/motion'
import CoachFigure, { type Mood } from './CoachFigure.vue'
import RichText from './RichText.vue'

const props = defineProps<{ text?: string; mood?: Mood; small?: boolean }>()
const bubble = useTemplateRef<HTMLElement>('bubble')

/** The bubble springs out of the coach and the words follow. */
function speak() {
  const el = bubble.value
  if (!el || !moving()) return
  animate(el, { scale: [0.955, 1], duration: 420, ease: springy(0.45, 380), onComplete: () => el.style.removeProperty('transform') })
  el.querySelectorAll('.rich').forEach((p, i) => p.animate([{ opacity: 0, translate: '0 7px' }, { opacity: 1, translate: '0 0' }], { duration: 320, delay: 50 + i * 90, easing: 'cubic-bezier(.2,.8,.3,1)', fill: 'backwards' }))
}
onMounted(speak)
watch(() => props.text, speak, { flush: 'post' })
</script>

<template>
  <div class="says" :class="{ small }">
    <CoachFigure :mood="mood" :size="small ? 58 : 84" />
    <div ref="bubble" class="bubble" aria-live="polite">
      <RichText v-if="text" :text="text" />
      <slot />
    </div>
  </div>
</template>

<style scoped>
.says { display: flex; align-items: flex-end; gap: 14px; }
.bubble { position: relative; flex: 1; min-width: 0; background: var(--panel-2); border-radius: 16px; padding: 13px 17px; min-height: 54px; margin-bottom: 10px; }
.bubble { transform-origin: 0 80%; }
[dir='rtl'] .bubble { transform-origin: 100% 80%; }
.bubble::before { content: ''; position: absolute; bottom: 14px; inset-inline-start: -9px; width: 20px; height: 18px; background: inherit; clip-path: polygon(0 100%, 100% 0, 100% 100%); }
[dir='rtl'] .bubble::before { transform: scaleX(-1); }
.small .bubble { font-size: 15px; padding: 10px 14px; }
</style>
