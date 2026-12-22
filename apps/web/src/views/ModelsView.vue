<script setup lang="ts">
import { Star } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import PositionCard from '@/components/PositionCard.vue'
import { modelIndex, type ModelInfo } from '@/content/library'
import { number, percent, pick, t, tn } from '@/i18n'
import { vRise } from '@/lib/motion'
import { useProfile } from '@/stores/profile'

const profile = useProfile()
const games = ref<ModelInfo[]>([])
const failed = ref('')
onMounted(() => modelIndex().then((g) => (games.value = g)).catch((e) => (failed.value = String(e))))
const sorted = computed(() => [...games.value].sort((a, b) => a.rating - b.rating))
const best = (id: string) => profile.models[id]
</script>

<template>
  <div class="page">
    <header class="page-head"><div><h1>{{ t('nav.models') }}</h1><p class="muted">{{ t('model.sub') }}</p></div></header>
    <p v-if="failed" role="alert">{{ t('error', { detail: failed }) }}</p>
    <ul v-if="sorted.length" v-rise class="grid">
      <li v-for="g in sorted" :key="g.id">
        <PositionCard :to="`/models/${g.id}`" :fen="g.fen" :orientation="g.side" :title="pick(g.title)">
          <span class="who">{{ pick(g.white) }} – {{ pick(g.black) }}</span>
          <span class="faint small">{{ pick(g.place) }} · <span class="num">{{ g.year }}</span> · {{ tn('model.moves', g.length) }} · <span class="num">{{ number(g.rating) }}</span></span>
          <span class="goal">{{ pick(g.goal) }}</span>
          <span v-if="best(g.id)" class="best num"><Star :size="16" fill="currentColor" />{{ t('model.best', { score: percent(Math.round((100 * best(g.id)!.score) / best(g.id)!.of)) }) }}</span>
        </PositionCard>
      </li>
    </ul>
  </div>
</template>

<style scoped>
.grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 420px), 1fr)); }
.who { font-weight: 500; }
.goal { font-size: 15px; line-height: 1.5; color: var(--ink-2); }
.best { display: flex; align-items: center; gap: 6px; font-size: 14.5px; font-weight: 500; color: var(--sun); }
</style>
