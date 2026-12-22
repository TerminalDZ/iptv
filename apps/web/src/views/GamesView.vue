<script setup lang="ts">
import { ArrowDownToLine, ExternalLink, Trash2 } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import CoachSays from '@/components/CoachSays.vue'
import ImportPanel from '@/components/ImportPanel.vue'
import ModalBox from '@/components/ModalBox.vue'
import { Aborted } from '@/core/engine'
import { date, number, percent, t, tn } from '@/i18n'
import { SOURCE_NAMES } from '@/lib/import'
import { analyseGame } from '@/lib/review'
import { openingName } from '@/lib/openings'
import { toast } from '@/lib/toast'
import { useGames, type SavedGame } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useSettings } from '@/stores/settings'

const games = useGames()
const profile = useProfile()
const settings = useSettings()
const importing = ref(false)
const ready = ref(false)
const shown = ref(40)
const filter = ref<'all' | 'win' | 'draw' | 'loss' | 'new'>('all')
const query = ref('')
const removing = ref<SavedGame | null>(null)
onMounted(async () => {
  await games.load()
  ready.value = true
})

const outcome = (g: SavedGame) =>
  g.result === '*' ? null : g.result === '1/2-1/2' ? 'draw' : !g.mine ? null : (g.result === '1-0') === (g.mine === 'white') ? 'win' : 'loss'
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  return games.list.filter((g) => {
    if (filter.value === 'new' ? g.reviewed : filter.value !== 'all' && outcome(g) !== filter.value) return false
    return !q || `${g.white} ${g.black} ${g.opening}`.toLowerCase().includes(q)
  })
})

// Reviews several games in a row so that the diagnosis has something to read.
const batch = ref<{ done: number; total: number; part: number } | null>(null)
let job: AbortController | undefined
const waiting = computed(() => games.mine.filter((g) => !g.reviewed).slice(0, 10))
async function reviewAll() {
  const list = [...waiting.value]
  job = new AbortController()
  batch.value = { done: 0, total: list.length, part: 0 }
  try {
    for (const game of list) {
      const review = await analyseGame(game, {
        depth: Math.min(settings.reviewDepth, 13),
        signal: job.signal,
        onProgress: (a, b) => batch.value && (batch.value.part = a / b),
      })
      await games.saveReview(game, Math.min(settings.reviewDepth, 13), review)
      batch.value = { ...batch.value, done: batch.value.done + 1, part: 0 }
    }
    profile.record({ reviews: list.length }, 'review_game')
    toast(tn('games.reviewed', list.length))
  } catch (error) {
    if (!(error instanceof Aborted)) toast(t('error', { detail: String(error) }), true)
  } finally {
    batch.value = null
  }
}
async function remove() {
  await games.remove([removing.value!.id])
  removing.value = null
}
</script>

<template>
  <div class="page">
    <header class="page-head">
      <div><h1>{{ t('nav.games') }}</h1><p>{{ t('games.lead') }}</p></div>
      <button v-if="games.list.length" class="btn primary" @click="importing = !importing"><ArrowDownToLine :size="19" />{{ t('import.title') }}</button>
    </header>

    <div v-if="ready && !games.list.length" class="empty">
      <CoachSays :text="t('games.empty')" />
      <ImportPanel @done="importing = false" />
    </div>
    <template v-else-if="ready">
      <ImportPanel v-if="importing" class="importer" @done="importing = false" />
      <div v-if="batch" class="card row wrap batch" role="status">
        <p class="grow">{{ t('games.batch', { n: Math.min(batch.done + 1, batch.total), total: batch.total }) }}</p>
        <div class="bar grow"><i :style="{ width: `${((batch.done + batch.part) / batch.total) * 100}%` }" /></div>
        <button class="btn small" @click="job?.abort()">{{ t('cancel') }}</button>
      </div>
      <div v-else-if="waiting.length" class="card row wrap batch">
        <p class="grow">{{ t('games.batchOffer') }}</p>
        <button class="btn small glaze" @click="reviewAll">{{ tn('games.batchGo', waiting.length) }}</button>
      </div>

      <div class="row wrap filters">
        <button v-for="f in (['all', 'new', 'win', 'draw', 'loss'] as const)" :key="f" class="chip" :class="{ on: filter === f }" :aria-pressed="filter === f" @click="filter = f">{{ f === 'new' ? t('games.notReviewed') : t(f) }}</button>
        <input v-model="query" class="input grow" type="search" :placeholder="t('games.search')" :aria-label="t('games.search')" />
      </div>

      <ul class="list">
        <li v-for="g in filtered.slice(0, shown)" :key="g.id">
          <RouterLink :to="`/games/${encodeURIComponent(g.id)}`">
            <span class="result" :class="outcome(g) ?? 'none'">{{ outcome(g) ? t(outcome(g)!) : g.result }}</span>
            <span class="who">
              <b><i class="white" /><bdi>{{ g.white || t('white') }}</bdi> <small v-if="g.whiteElo" class="num">{{ number(g.whiteElo) }}</small></b>
              <b><i class="black" /><bdi>{{ g.black || t('black') }}</bdi> <small v-if="g.blackElo" class="num">{{ number(g.blackElo) }}</small></b>
            </span>
            <span class="what"><bdi>{{ g.opening ? openingName(g.opening) : t('games.custom') }}</bdi><small>{{ SOURCE_NAMES[g.source] }}<template v-if="g.speed"> · {{ t(`speed.${g.speed}` as 'speed.blitz') }}</template><template v-if="g.date"> · {{ date(g.date) }}</template></small></span>
            <span class="acc"><template v-if="g.accuracy"><b class="num">{{ percent(g.accuracy[g.mine ?? 'white'], 0) }}</b><small>{{ t('accuracy') }}</small></template><span v-else class="chip">{{ t('games.review') }}</span></span>
          </RouterLink>
          <a v-if="g.url" class="icon-btn" :href="g.url" target="_blank" rel="noopener" :aria-label="t('games.open', { site: SOURCE_NAMES[g.source] })"><ExternalLink :size="18" /></a>
          <button class="icon-btn" :aria-label="t('delete')" @click="removing = g"><Trash2 :size="18" /></button>
        </li>
      </ul>
      <p v-if="!filtered.length" class="muted">{{ t('games.none') }}</p>
      <button v-if="filtered.length > shown" class="btn block" style="margin-top: 14px" @click="shown += 60">{{ t('games.more') }}</button>
    </template>

    <ModalBox v-if="removing" :title="t('games.delete')" @close="removing = null">
      <p><bdi>{{ removing.white }}</bdi> – <bdi>{{ removing.black }}</bdi></p>
      <div class="row"><button class="btn danger" @click="remove">{{ t('delete') }}</button><button class="btn" @click="removing = null">{{ t('cancel') }}</button></div>
    </ModalBox>
  </div>
</template>

<style scoped>
.empty { display: grid; gap: 18px; max-width: 620px; }
.importer { margin-bottom: 16px; max-width: 620px; }
.batch { margin-bottom: 16px; }
.filters { margin-bottom: 14px; }
.filters .input { min-width: 180px; min-height: 42px; }
.list { display: grid; gap: 6px; }
li { display: flex; align-items: center; background: var(--panel); border-radius: 13px; padding-inline-end: 6px; }
li:hover { background: var(--panel-2); }
li a:first-child { flex: 1; min-width: 0; display: grid; grid-template-columns: 82px minmax(0, 1fr) minmax(0, 1.2fr) 92px; gap: 14px; align-items: center; padding: 11px 14px; text-decoration: none; }
.result { text-align: center; padding: 5px 4px; border-radius: 8px; font-weight: 600; font-size: 14.5px; background: var(--panel-3); color: var(--ink-2); }
.result.win { background: color-mix(in oklab, var(--good), transparent 78%); color: var(--good); }
.result.loss { background: color-mix(in oklab, var(--bad), transparent 80%); color: var(--bad); }
.who, .what { display: grid; gap: 1px; min-width: 0; }
.who b { font-weight: 500; display: flex; align-items: center; gap: 8px; line-height: 1.5; }
.who bdi, .what bdi { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.who i { width: 11px; height: 11px; border-radius: 3px; flex: none; box-shadow: 0 0 0 1px var(--line-strong); }
i.white { background: #f7efdf; } i.black { background: #14292c; }
small { color: var(--ink-3); font-size: 13.5px; font-weight: 400; }
.acc { display: grid; justify-items: center; line-height: 1.3; }
.acc b { font-size: 18px; }
@media (max-width: 720px) {
  li a:first-child { grid-template-columns: minmax(0, 1fr) auto; gap: 6px 10px; }
  .result { order: 2; justify-self: end; padding-inline: 12px; } .who { order: 1; } .what { order: 3; } .acc { order: 4; justify-self: end; }
  li .icon-btn { display: none; }
}
</style>
