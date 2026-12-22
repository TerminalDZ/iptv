<script setup lang="ts">
import { ArrowUpToLine, Copy, Download, FilePlus2, MessageSquare, Swords, Trash2 } from '@lucide/vue'
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import BoardControls from '@/components/BoardControls.vue'
import BoardWithBar from '@/components/BoardWithBar.vue'
import BookPanel from '@/components/BookPanel.vue'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import EnginePanel from '@/components/EnginePanel.vue'
import HumanPanel from '@/components/HumanPanel.vue'
import ModalBox from '@/components/ModalBox.vue'
import MoveTree from '@/components/MoveTree.vue'
import { ChessError, info, loadOpenings, START_FEN, type OpeningTable } from '@/core/chess'
import type { EngineLine } from '@/core/engine'
import type { Color } from '@/core/types'
import { has, t } from '@/i18n'
import { copyText, download } from '@/lib/files'
import { openingName } from '@/lib/openings'
import { toast } from '@/lib/toast'
import { useKeys } from '@/lib/useKeys'
import { useTree } from '@/lib/useTree'
import { useGames } from '@/stores/games'

const route = useRoute()
const router = useRouter()
const games = useGames()
const tree = useTree()
const orientation = ref<Color>('white')
const engineOn = ref(true)
const lines = ref<EngineLine[]>([])
const tab = ref<'moves' | 'book' | 'human'>('moves')
const hover = ref<string | null>(null)
const table = ref<OpeningTable>()
const loading = ref(false)
const input = ref('')
const problem = ref('')
const comment = ref<string | null>(null)

onMounted(async () => {
  void loadOpenings().then((x) => (table.value = x))
  const { fen, game, ply, moves, color, tab: open } = route.query as Record<string, string | undefined>
  if (open === 'book') tab.value = 'book'
  if (color === 'black') orientation.value = 'black'
  if (game) {
    await games.load()
    const g = games.get(game)
    if (g) {
      tree.reset(g.startFen, { White: g.white, Black: g.black, Result: g.result })
      tree.result.value = g.result
      for (const uci of g.moves) tree.move(uci, true)
      tree.at.value = Math.min(Number(ply ?? 0), g.moves.length)
      orientation.value = g.mine ?? 'white'
    }
  } else if (fen || moves) {
    try {
      tree.reset(fen ?? START_FEN)
      for (const uci of moves?.split(' ') ?? []) tree.move(uci, true)
      if (fen && !color) orientation.value = info(fen).turn
    } catch {
      toast(t('analysis.badFen'), true)
    }
  }
})

const position = computed(() => tree.position.value)
const over = computed(() => !!position.value.status || tree.threefold.value)
const opening = computed(() => {
  if (!table.value || tree.start.value !== START_FEN) return null
  const path = tree.path()
  return path.length ? table.value.identify(path.map((n) => n.ply!.uci)) : null
})
const arrows = computed<Arrow[]>(() => {
  if (hover.value) return [{ from: hover.value.slice(0, 2), to: hover.value.slice(2, 4), brush: 'yellow' }]
  if (!engineOn.value) return []
  return lines.value
    .map((l) => l?.pv.split(' ')[0])
    .filter((m): m is string => !!m)
    .map((m, i): Arrow => ({ from: m.slice(0, 2), to: m.slice(2, 4), brush: i ? 'pale' : 'green' }))
    .reverse()
})
const best = computed(() => lines.value[0])
const status = computed(() => {
  const s = position.value.status
  if (s) return t(`status.${s}`)
  if (tree.threefold.value) return t('status.threefold')
  return t(position.value.turn === 'white' ? 'board.whiteToMove' : 'board.blackToMove')
})

function open() {
  const text = input.value.trim()
  problem.value = ''
  try {
    if (/^[1-8pnbrqk]+(\/[1-8pnbrqk]+){7}/i.test(text)) {
      tree.reset(text)
      orientation.value = position.value.turn
    } else if (!tree.loadPgn(text)) {
      problem.value = t('import.error.empty')
      return
    }
    loading.value = false
    input.value = ''
  } catch (error) {
    const code = error instanceof ChessError ? `chess.${error.code}` : ''
    problem.value = has(code) ? t(code) : t('analysis.badFen')
  }
}
function clear() {
  tree.reset()
  void router.replace({ query: {} })
}
async function copy(text: string) {
  if (await copyText(text)) toast(t('copied'))
}
function saveComment() {
  tree.current.value.comment = comment.value?.trim() || undefined
  comment.value = null
}
watch(() => tree.at.value, () => (hover.value = null))

const flip = () => (orientation.value = orientation.value === 'white' ? 'black' : 'white')
useKeys({ ArrowLeft: tree.back, ArrowRight: tree.forward, ArrowUp: tree.first, ArrowDown: tree.last, f: flip, l: () => (engineOn.value = !engineOn.value) })
</script>

<template>
  <div class="boardroom">
    <BoardWithBar :bar="engineOn" :cp="best?.cp" :mate="best?.mate ?? (position.status === 'checkmate' ? (position.turn === 'white' ? -1 : 1) : null)" :orientation="orientation">
      <ChessBoard :fen="tree.current.value.fen" :last-move="tree.current.value.ply?.uci" :orientation="orientation" movable="both" :arrows="arrows" @move="tree.move($event)" />
      <template #bottom>
        <BoardControls :at-start="!tree.at.value" :at-end="!tree.current.value.children.length" @first="tree.first" @back="tree.back" @forward="tree.forward" @last="tree.last" @flip="flip" />
      </template>
    </BoardWithBar>

    <aside>
      <header>
        <h1>{{ opening ? openingName(opening.name) : t('nav.analysis') }}</h1>
        <p class="muted small"><span v-if="opening" class="ltr">{{ opening.eco }} · </span>{{ status }}</p>
      </header>
      <section class="card tight">
        <EnginePanel v-model="engineOn" :fen="tree.current.value.fen" :finished="over" @update="lines = $event" @play="tree.move($event)" />
      </section>
      <section class="card tight stack">
        <div class="segmented" role="group">
          <button :aria-pressed="tab === 'moves'" @click="tab = 'moves'">{{ t('review.moves') }}</button>
          <button :aria-pressed="tab === 'book'" @click="tab = 'book'">{{ t('book.title') }}</button>
          <button :aria-pressed="tab === 'human'" @click="tab = 'human'">{{ t('human.title') }}</button>
        </div>
        <template v-if="tab === 'moves'">
          <MoveTree :tree="tree"><p class="muted small" dir="auto">{{ t('analysis.empty') }}</p></MoveTree>
          <div v-if="tree.at.value" class="row tools">
            <button class="icon-btn" :title="t('analysis.comment')" :aria-label="t('analysis.comment')" @click="comment = tree.current.value.comment ?? ''"><MessageSquare :size="20" /></button>
            <button class="icon-btn" :title="t('analysis.promote')" :aria-label="t('analysis.promote')" @click="tree.promote(tree.at.value)"><ArrowUpToLine :size="20" /></button>
            <button class="icon-btn" :title="t('analysis.remove')" :aria-label="t('analysis.remove')" @click="tree.remove(tree.at.value)"><Trash2 :size="20" /></button>
          </div>
        </template>
        <BookPanel v-else-if="tab === 'book'" :fen="tree.current.value.fen" @play="tree.move($event)" @hover="hover = $event" />
        <HumanPanel v-else :fens="tree.fens.value" :finished="!!position.status" @play="tree.move($event)" />
      </section>
      <div class="row wrap">
        <button class="btn small" @click="loading = true"><FilePlus2 :size="18" />{{ t('analysis.load') }}</button>
        <button class="btn small" @click="copy(tree.current.value.fen)"><Copy :size="18" />FEN</button>
        <button class="btn small" @click="copy(tree.pgn())"><Copy :size="18" />PGN</button>
        <button class="btn small" @click="download('firzan.pgn', tree.pgn(), 'application/x-chess-pgn')"><Download :size="18" />PGN</button>
        <RouterLink class="btn small" :to="{ path: '/play', query: { fen: tree.current.value.fen } }"><Swords :size="18" />{{ t('analysis.play') }}</RouterLink>
        <RouterLink class="btn small" :to="{ path: '/tools/editor', query: { fen: tree.current.value.fen } }">{{ t('analysis.edit') }}</RouterLink>
        <button v-if="tree.nodes.size > 1" class="btn small ghost" @click="clear">{{ t('analysis.clear') }}</button>
      </div>
    </aside>

    <ModalBox v-if="loading" :title="t('analysis.load')" @close="loading = false">
      <form class="stack" @submit.prevent="open">
        <label class="field"><span>{{ t('analysis.loadNote') }}</span><textarea v-model="input" class="input" dir="ltr" spellcheck="false" autofocus /></label>
        <p v-if="problem" role="alert" class="bad">{{ problem }}</p>
        <button class="btn primary" :disabled="!input.trim()">{{ t('analysis.open') }}</button>
      </form>
    </ModalBox>
    <ModalBox v-if="comment !== null" :title="t('analysis.comment')" @close="comment = null">
      <form class="stack" @submit.prevent="saveComment">
        <textarea v-model="comment" class="input" dir="auto" :aria-label="t('analysis.comment')" />
        <button class="btn primary">{{ t('save') }}</button>
      </form>
    </ModalBox>
  </div>
</template>

<style scoped>
h1 { font-size: 20px; }
.tools { gap: 2px; margin: -8px 0 -6px; }
.bad { color: var(--bad); }
</style>
