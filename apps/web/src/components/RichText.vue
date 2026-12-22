<script setup lang="ts">
import { computed } from 'vue'
import SanText from './SanText.vue'

/** Text with `**strong**` words and `[[Nf3]]` notation; blank lines split paragraphs. */
const props = defineProps<{ text: string }>()
const paragraphs = computed(() =>
  props.text.split(/\n{2,}/).map((p) =>
    p
      .split(/(\*\*.+?\*\*|\[\[.+?\]\])/)
      .filter(Boolean)
      .map((s) =>
        s.startsWith('**') ? { strong: s.slice(2, -2) } : s.startsWith('[[') ? { san: s.slice(2, -2) } : { text: s },
      ),
  ),
)
</script>

<template>
  <p v-for="(parts, i) in paragraphs" :key="i" class="rich"><template v-for="(p, j) in parts" :key="j"><strong v-if="p.strong">{{ p.strong }}</strong><SanText v-else-if="p.san" :san="p.san" /><template v-else>{{ p.text }}</template></template></p>
</template>

<style scoped>
.rich + .rich { margin-top: 0.7em; }
strong { font-weight: 650; color: var(--ink); }
</style>
