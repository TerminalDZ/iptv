<script setup lang="ts">
import { computed } from 'vue'
import { locale } from '@/i18n'
import { useSettings } from '@/stores/settings'

const props = defineProps<{ san: string }>()
const settings = useSettings()

const LETTERS = {
  en: { K: 'K', Q: 'Q', R: 'R', B: 'B', N: 'N' },
  fr: { K: 'R', Q: 'D', R: 'T', B: 'F', N: 'C' },
  ar: { K: 'م', Q: 'و', R: 'ر', B: 'ف', N: 'ح' },
}
type Role = keyof typeof LETTERS.en

/** Notation split into text and piece symbols: Nf3, exd8=Q+, O-O. */
const parts = computed(() =>
  props.san
    .split(/([KQRBN])/)
    .filter(Boolean)
    .map((p) => (p in LETTERS.en ? { role: p as Role } : { text: p })),
)
</script>

<template><bdi class="san" dir="ltr"><template v-for="(p, i) in parts" :key="i"><template v-if="p.role"><i v-if="settings.notation === 'figurine'" :class="['fig', p.role]" role="img" :aria-label="LETTERS.en[p.role]" /><template v-else>{{ LETTERS[locale][p.role] }}</template></template><template v-else>{{ p.text }}</template></template></bdi></template>

<style scoped>
.san { font-weight: 600; white-space: nowrap; font-variant-numeric: tabular-nums; }
.fig { display: inline-block; width: 1.15em; height: 1.15em; margin-inline: -0.02em 0.04em; vertical-align: -0.2em; background: currentColor; mask: var(--m) center / 112% no-repeat; -webkit-mask: var(--m) center / 112% no-repeat; }
.K { --m: url('/pieces/firzan/bK.svg'); }
.Q { --m: url('/pieces/firzan/bQ.svg'); }
.R { --m: url('/pieces/firzan/bR.svg'); }
.B { --m: url('/pieces/firzan/bB.svg'); }
.N { --m: url('/pieces/firzan/bN.svg'); }
</style>
