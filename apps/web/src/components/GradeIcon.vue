<script setup lang="ts">
import { computed } from 'vue'
import type { Grade } from '@/core/types'
import { t } from '@/i18n'
import { gradeSvg } from '@/lib/grades'

const props = withDefaults(defineProps<{ grade: Grade; size?: number }>(), { size: 22 })
const html = computed(() => gradeSvg(props.grade))
</script>

<template>
  <!-- eslint-disable-next-line vue/no-v-html -- built from constants -->
  <svg viewBox="0 0 100 100" :width="size" :height="size" role="img" :aria-label="t(`grade.${grade}`)" style="flex: none" v-html="html" />
</template>
