<script setup lang="ts">
defineProps<{ label: string; note?: string }>()
const on = defineModel<boolean>({ required: true })
</script>

<template>
  <label class="toggle">
    <span class="grow">{{ label }}<small v-if="note">{{ note }}</small></span>
    <input v-model="on" type="checkbox" role="switch" />
    <i aria-hidden="true" />
  </label>
</template>

<style scoped>
.toggle { display: flex; align-items: center; gap: 16px; min-height: 48px; cursor: pointer; }
small { display: block; color: var(--ink-3); font-size: 14px; }
input { position: absolute; opacity: 0; width: 1px; }
i { width: 50px; height: 30px; border-radius: 99px; background: var(--panel-3); padding: 4px; flex: none; transition: background 0.15s; }
i::before { content: ''; display: block; width: 22px; height: 22px; border-radius: 50%; background: var(--ink-2); transition: transform 0.15s; }
input:checked + i { background: var(--glaze); }
input:checked + i::before { transform: translateX(20px); background: var(--on-glaze); }
[dir='rtl'] input:checked + i::before { transform: translateX(-20px); }
input:focus-visible + i { outline: 3px solid var(--glaze); outline-offset: 2px; }
</style>
