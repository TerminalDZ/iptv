<script setup lang="ts">
import { ArrowLeft, ArrowRight } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import PlayoutPanel from '@/components/PlayoutPanel.vue'
import RichText from '@/components/RichText.vue'
import { endgameSets, type EndgameSet } from '@/content/library'
import { number, pick, t } from '@/i18n'
import { arrow } from '@/lib/board'
import { nextDrill } from '@/lib/drills'
import { celebrate, vPop } from '@/lib/motion'
import { usePlayout } from '@/lib/usePlayout'
import { useProfile } from '@/stores/profile'

const id = String(useRoute().params.id)
const profile = useProfile()
const sets = ref<EndgameSet[]>([])
const failed = ref('')
const set = computed(() => sets.value.find((s) => s.drills.some((d) => d.id === id)))
const drill = computed(() => set.value?.drills.find((d) => d.id === id))
const following = computed(() => {
  const list = set.value?.drills ?? []
  return list[list.findIndex((d) => d.id === id) + 1] ?? nextDrill(sets.value.flatMap((s) => s.drills).filter((d) => d.id !== id), profile.endgames, profile.level)
})

const playout = usePlayout((won, clean) => {
  if (!won) return
  profile.endgames[id] = Math.max(profile.endgames[id] ?? 0, clean ? 2 : 1)
  profile.record({ reviews: 1 }, 'endgame')
  if (clean) celebrate()
})
const s = playout.state
onMounted(async () => {
  try {
    sets.value = await endgameSets()
    if (drill.value) playout.load(drill.value.fen, drill.value.goal)
    else failed.value = t('end.missing')
  } catch (error) {
    failed.value = t('error', { detail: String(error) })
  }
})

const one = (uci: string, brush: Arrow['brush']): Arrow[] => [{ from: uci.slice(0, 2), to: uci.slice(2, 4), brush }]
const arrows = computed<Arrow[]>(() => {
  if (s.phase === 'slipped' && s.better) return one(s.better, 'green')
  if (s.hint) return one(s.hint, 'yellow')
  return s.moves ? [] : (drill.value?.arrows ?? []).map(arrow)
})
const marks = computed(() => (s.moves ? {} : Object.fromEntries((drill.value?.squares ?? []).map((q) => [q, 'hl-focus']))))
</script>

<template>
  <div v-if="failed" class="page"><h1>{{ t('nav.endgames') }}</h1><p role="alert">{{ failed }}</p><RouterLink to="/endgames" class="btn primary">{{ t('end.back') }}</RouterLink></div>
  <div v-else-if="drill && set && s.fen" class="boardroom">
    <ChessBoard :fen="s.fen" :orientation="s.side" :last-move="s.last" :movable="s.phase === 'yours' ? s.side : null" :arrows="arrows" :marks="marks" @move="playout.move" />
    <aside>
      <header>
        <RouterLink to="/endgames" class="crumb"><ArrowLeft :size="17" class="flip" />{{ pick(set.title) }}</RouterLink>
        <h1>{{ pick(drill.name) }}</h1>
        <p class="muted num">{{ t(`end.goal.${drill.goal}`) }} · {{ number(drill.rating) }}</p>
      </header>
      <PlayoutPanel :playout="playout" :intro="pick(drill.text)" />
      <template v-if="s.phase === 'won'">
        <p v-pop class="verdict" :class="{ clean: !s.slips }">{{ t(s.slips ? 'end.again' : 'end.clean') }}</p>
        <RouterLink v-if="following" :to="`/endgames/${following.id}`" class="btn primary">{{ t('end.next') }}: {{ pick(following.name) }}<ArrowRight :size="19" class="flip" /></RouterLink>
      </template>
      <details v-else-if="s.moves" class="card tight"><summary>{{ t('end.plan') }}</summary><RichText :text="pick(drill.text)" /></details>
    </aside>
  </div>
</template>

<style scoped>
h1 { font-size: 25px; }
.crumb { display: inline-flex; align-items: center; gap: 6px; min-height: 32px; color: var(--ink-3); text-decoration: none; }
.crumb:hover { color: var(--ink); }
.verdict { font-weight: 600; color: var(--sun); }
.verdict.clean { color: var(--good); }
summary { cursor: pointer; font-weight: 600; min-height: 30px; }
details .rich { margin-top: 6px; color: var(--ink-2); }
[dir='rtl'] .flip { transform: scaleX(-1); }
</style>
