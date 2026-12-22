<script setup lang="ts">
import { ArrowRight, Compass, Search } from '@lucide/vue'
import { computed, onMounted, ref, shallowRef } from 'vue'
import PositionCard from '@/components/PositionCard.vue'
import RichText from '@/components/RichText.vue'
import SanText from '@/components/SanText.vue'
import { openingIndex, type OpeningInfo } from '@/content/library'
import { loadOpenings, type OpeningTable } from '@/core/chess'
import { number, pick, t, tn } from '@/i18n'
import { vRise } from '@/lib/motion'
import { openingName } from '@/lib/openings'
import { useStudy } from '@/stores/study'

const study = useStudy()
const courses = ref<OpeningInfo[]>([])
const failed = ref('')
const side = ref<'all' | 'white' | 'black'>('all')
const query = ref('')
const table = shallowRef<OpeningTable>()
onMounted(() => {
  openingIndex().then((o) => (courses.value = o)).catch((e) => (failed.value = String(e)))
  void loadOpenings().then((x) => (table.value = x))
})

const shown = computed(() => courses.value.filter((c) => side.value === 'all' || c.side === side.value))
const due = computed(() => study.dueOpenings.length)
const known = computed(() => {
  const out: Record<string, number> = {}
  for (const c of Object.values(study.cards)) if (c.kind === 'opening' && c.card.reps) out[c.deck!] = (out[c.deck!] ?? 0) + 1
  return out
})
const found = computed(() => (query.value.trim().length > 1 ? (table.value?.search(query.value.trim(), 24) ?? []) : null))
</script>

<template>
  <div class="page">
    <header class="page-head"><div><h1>{{ t('nav.openings') }}</h1><p class="muted">{{ t('open.sub') }}</p></div></header>
    <p v-if="failed" role="alert">{{ t('error', { detail: failed }) }}</p>

    <RouterLink v-if="due" to="/openings/review" class="banner">
      <b class="grow">{{ tn('plan.review_openings', due) }}</b>
      <span class="btn">{{ t('open.reviewNow') }}<ArrowRight :size="19" class="flip" /></span>
    </RouterLink>

    <div class="tools">
      <div class="segmented" role="group">
        <button v-for="x in (['all', 'white', 'black'] as const)" :key="x" :aria-pressed="side === x" @click="side = x">{{ t(`open.${x}`) }}</button>
      </div>
      <label class="search"><Search :size="19" aria-hidden="true" /><input v-model="query" class="input" type="search" :placeholder="t('open.search')" :aria-label="t('open.search')" /></label>
    </div>

    <template v-if="found">
      <ul class="names card">
        <li v-for="o in found" :key="o.uci.join()"><RouterLink :to="{ path: '/analysis', query: { moves: o.uci.join(' '), tab: 'book' } }"><b>{{ openingName(o.name) }}</b><span class="ltr muted"><span class="faint">{{ o.eco }}</span> <SanText v-for="(m, i) in o.line.slice(0, 8)" :key="i" :san="m" /></span></RouterLink></li>
      </ul>
      <p v-if="!found.length" class="muted">{{ t('open.noResult') }}</p>
    </template>
    <template v-else>
      <ul v-rise="side" class="grid">
        <li v-for="c in shown" :key="c.id">
          <PositionCard :to="`/openings/${c.id}`" :fen="c.fen" :orientation="c.side" :title="pick(c.title)">
            <span class="faint small num">{{ number(c.rating) }} · {{ tn('open.lines', c.lines) }}</span>
            <span class="goal"><RichText :text="pick(c.goal)" /></span>
            <span v-if="known[c.id]" class="small known num">{{ tn('open.knownCount', known[c.id]!) }}</span>
          </PositionCard>
        </li>
      </ul>
      <RouterLink :to="{ path: '/analysis', query: { tab: 'book' } }" class="card explorer">
        <Compass :size="34" aria-hidden="true" />
        <span class="grow"><b>{{ t('open.explorer') }}</b><span class="muted">{{ t('open.explorerNote') }}</span></span>
        <ArrowRight :size="22" class="flip" />
      </RouterLink>
    </template>
  </div>
</template>

<style scoped>
.tools { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px; margin: 22px 0 16px; }
.search { position: relative; width: min(100%, 360px); }
.search svg { position: absolute; inset-inline-start: 14px; top: 50%; translate: 0 -50%; color: var(--ink-3); }
.search .input { width: 100%; padding-inline-start: 42px; }
.grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 380px), 1fr)); }
.goal { font-size: 15px; line-height: 1.5; color: var(--ink-2); }
.known { color: var(--glaze); font-weight: 500; }
.names { padding: 8px; }
.names a { display: grid; gap: 2px; padding: 10px 12px; border-radius: 11px; text-decoration: none; }
.names a:hover { background: var(--panel-2); }
.names .ltr { display: flex; flex-wrap: wrap; gap: 0 8px; justify-content: start; font-size: 15px; }
[dir='rtl'] .names .ltr { justify-content: end; }
.explorer { display: flex; align-items: center; gap: 18px; margin-top: 18px; text-decoration: none; }
.explorer:hover { background: var(--panel-2); }
.explorer > svg:first-child { color: var(--clay); flex: none; }
.explorer b { display: block; font: 700 19px var(--display); }
[dir='rtl'] .flip { transform: scaleX(-1); }
</style>
