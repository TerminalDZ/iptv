<script setup lang="ts">
import { ArrowRight, Check } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import PositionCard from '@/components/PositionCard.vue'
import { endgameSets, type EndgameSet } from '@/content/library'
import { number, pick, t } from '@/i18n'
import { nextDrill } from '@/lib/drills'
import { vRise } from '@/lib/motion'
import { turnOf } from '@/lib/board'
import { useProfile } from '@/stores/profile'
import { pieceUrl, useSettings } from '@/stores/settings'

const profile = useProfile()
const settings = useSettings()
const sets = ref<EndgameSet[]>([])
const failed = ref('')
onMounted(() => endgameSets().then((s) => (sets.value = s)).catch((e) => (failed.value = String(e))))

const drills = computed(() => sets.value.flatMap((s) => s.drills))
const next = computed(() => nextDrill(drills.value, profile.endgames, profile.level))
const mastered = (set: EndgameSet) => set.drills.filter((d) => profile.endgames[d.id] === 2).length
</script>

<template>
  <div class="page">
    <header class="page-head"><div><h1>{{ t('nav.endgames') }}</h1><p class="muted">{{ t('end.sub') }}</p></div></header>
    <p v-if="failed" role="alert">{{ t('error', { detail: failed }) }}</p>

    <RouterLink v-if="next" :to="`/endgames/${next.id}`" class="banner">
      <span class="grow"><small>{{ t('end.next') }}</small><b>{{ pick(next.name) }}</b></span>
      <span class="btn">{{ t('start') }}<ArrowRight :size="19" class="flip" /></span>
    </RouterLink>

    <section v-for="set in sets" :key="set.id">
      <header>
        <img :src="pieceUrl(`w${set.icon}`, settings.pieces)" alt="" />
        <div class="grow"><h2>{{ pick(set.title) }}</h2><p class="muted">{{ pick(set.intro) }}</p></div>
        <p class="faint num">{{ t('end.done', { done: mastered(set), total: set.drills.length }) }}</p>
      </header>
      <ul v-rise class="grid">
        <li v-for="d in set.drills" :key="d.id">
          <PositionCard :to="`/endgames/${d.id}`" :fen="d.fen" :orientation="turnOf(d.fen)" :title="pick(d.name)">
            <span class="row wrap facts"><span class="goal" :class="d.goal">{{ t(`end.goal.${d.goal}`) }}</span><span class="faint num">{{ number(d.rating) }}</span></span>
            <span v-if="profile.endgames[d.id]" class="state" :class="{ clean: profile.endgames[d.id] === 2 }"><Check :size="17" :stroke-width="3" />{{ t(profile.endgames[d.id] === 2 ? 'end.mastered' : 'end.almost') }}</span>
          </PositionCard>
        </li>
      </ul>
    </section>
  </div>
</template>

<style scoped>
section { margin-top: 34px; }
section > header { display: flex; align-items: center; gap: 16px; margin-bottom: 14px; }
section > header img { width: 58px; height: 58px; padding: 6px; border-radius: 15px; background: var(--dark); flex: none; }
h2 { font-size: 22px; }
.grid { display: grid; gap: 12px; grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr)); }
.facts { gap: 4px 12px; font-size: 15px; }
.goal { font-weight: 600; color: var(--glaze); }
.goal.draw { color: var(--sun); }
.state { display: flex; align-items: center; gap: 6px; margin-top: auto; font-size: 14.5px; font-weight: 500; color: var(--sun); }
.state.clean { color: var(--good); }
[dir='rtl'] .flip { transform: scaleX(-1); }
@media (max-width: 620px) { section > header { flex-wrap: wrap; gap: 8px 12px; } section > header img { width: 46px; height: 46px; } section > header > div { flex-basis: 60%; } }
</style>
