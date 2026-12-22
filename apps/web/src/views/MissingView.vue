<script setup lang="ts">
import CoachSays from '@/components/CoachSays.vue'
import { t } from '@/i18n'
</script>

<template>
  <div class="page stack" style="max-width: 560px">
    <h1 class="sr">{{ t('notFound') }}</h1>
    <CoachSays mood="worried" :text="t('notFound')" />
    <RouterLink to="/" class="btn primary">{{ t('toHome') }}</RouterLink>
  </div>
</template>
