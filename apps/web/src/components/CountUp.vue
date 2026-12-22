<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import { number } from '@/i18n'
import { count } from '@/lib/motion'

/** A number that runs to its value when it appears or changes. */
const props = withDefaults(defineProps<{ value: number; from?: number; format?: (n: number) => string }>(), { format: (n: number) => number(Math.round(n)) })
const shown = ref(props.from ?? 0)
onMounted(() => count(shown.value, props.value, (n) => (shown.value = n)))
watch(() => props.value, (to, before) => count(before, to, (n) => (shown.value = n), 600))
</script>

<template><span class="num" :aria-label="format(value)">{{ format(shown) }}</span></template>
