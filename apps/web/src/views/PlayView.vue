<script setup lang="ts">
import { Check, Flag, Handshake, Lightbulb, RotateCcw, ScanSearch, Undo2 } from '@lucide/vue'
import { computed, onMounted, ref, useTemplateRef } from 'vue'
import { useRoute } from 'vue-router'
import BoardControls from '@/components/BoardControls.vue'
import BoardWithBar from '@/components/BoardWithBar.vue'
import BotAvatar from '@/components/BotAvatar.vue'
import ChessBoard, { type Arrow } from '@/components/ChessBoard.vue'
import CoachSays from '@/components/CoachSays.vue'
import CountUp from '@/components/CountUp.vue'
import MiniBoard from '@/components/MiniBoard.vue'
import ModalBox from '@/components/ModalBox.vue'
import PlayerStrip from '@/components/PlayerStrip.vue'
import SanText from '@/components/SanText.vue'
import ToggleRow from '@/components/ToggleRow.vue'
import { BOTS } from '@/content/bots'
import { explain, info, loadOpenings, START_FEN, winPercent } from '@/core/chess'
import { engine } from '@/core/engine'
import type { Color, OpeningMatch } from '@/core/types'
import { number, pick, t } from '@/i18n'
import { celebrate, vPop } from '@/lib/motion'
import { notesText } from '@/lib/notes'
import { openingName } from '@/lib/openings'
import { useGame } from '@/lib/useGame'
import { useKeys } from '@/lib/useKeys'
import { useGames, type SavedGame } from '@/stores/games'
import { useProfile } from '@/stores/profile'

const route = useRoute()
const profile = useProfile()
const games = useGames()

// --- choosing an opponent ---------------------------------------------------
const custom = computed(() => {
  try {
    return route.query.fen ? info(String(route.query.fen)).fen : null
  } catch {
    return null
  }
})
/** Slightly stronger than the player: hard enough to learn, not to despair. */
const advised = computed(() => BOTS.find((b) => b.elo >= profile.level + 20) ?? BOTS.at(-1)!)
const chosen = ref(advised.value.id)
const bot = computed(() => BOTS.find((b) => b.id === chosen.value)!)
const color = ref<Color | 'random'>(custom.value ? info(custom.value).turn : 'random')
const TIMES: ([number, number] | null)[] = [null, [180, 2], [300, 3], [600, 0], [900, 10], [1800, 0]]
const time = ref(0)
const coach = ref(profile.level < 1600)

const game = useGame(() => void save())
const s = game.state
const orientation = ref<Color>('white')
const savedId = ref('')
const change = ref<number | null>(null)
const hint = ref<string | null>(null)
/** The first hint shows the piece, the second one the move. */
const told = ref(false)
const notice = ref('')
const confirming = ref(false)
const advice = ref<{ text: string } | null>(null)
const view = ref<number | null>(null) // a past position being looked at
const opening = ref<OpeningMatch | null>(null)

function start() {
  const side = color.value === 'random' ? (Math.random() < 0.5 ? 'white' : 'black') : color.value
  orientation.value = side
  savedId.value = ''
  change.value = null
  hint.value = null
  notice.value = ''
  advice.value = null
  view.value = null
  opening.value = null
  scrollTo({ top: 0 })
  game.begin({ bot: bot.value, side, time: TIMES[time.value]!, fen: custom.value ?? START_FEN })
}
const bots = useTemplateRef<HTMLElement>('bots')
function centre() {
  const [box, on] = [bots.value, bots.value?.querySelector<HTMLElement>('.on')]
  if (box && on) box.scrollBy({ left: on.getBoundingClientRect().left - box.getBoundingClientRect().left - (box.clientWidth - on.clientWidth) / 2 })
}
onMounted(() => {
  void loadOpenings()
  centre()
})

// --- during the game ------------------------------------------------------------
const side = computed(() => game.setup.value?.side ?? 'white')
const at = computed(() => view.value ?? s.plies.length)
const shown = computed(() => ({ fen: game.fens.value[at.value]!, last: s.plies[at.value - 1]?.uci ?? null }))
const live = computed(() => view.value === null)
const go = (n: number) => (view.value = n >= s.plies.length ? null : Math.max(0, n))

async function move(uci: string) {
  hint.value = null
  notice.value = ''
  advice.value = null
  const before = game.fen.value
  game.move(uci)
  if (s.start === START_FEN) void loadOpenings().then((o) => (opening.value = o.identify(s.plies.map((p) => p.uci)) ?? opening.value))
  if (coach.value && s.phase === 'playing') await warn(before, uci, s.plies.length)
}

/** Speaks up only when the last move gave something away. */
async function warn(before: string, uci: string, ply: number) {
  const after = s.plies[ply - 1]!.fen
  try {
    const [a, b] = [await engine().search({ fen: before, depth: 12 }), await engine().search({ fen: after, depth: 12 })]
    const [x, y] = [a.lines[0], b.lines[0]]
    if (!x || !y || s.plies[ply - 1]?.uci !== uci) return
    const chance = (l: typeof x) => {
      const white = l.mate != null ? (l.mate > 0 ? 100 : 0) : winPercent(l.cp ?? 0)
      return side.value === 'white' ? white : 100 - white
    }
    if (chance(x) - chance(y) < 16) return
    const sign = side.value === 'white' ? 1 : -1
    const notes = explain({
      fen: before, played: uci, best_line: x.pv, reply_line: y.pv, bad: true,
      mate_before: x.mate === null ? null : x.mate * sign, mate_after: y.mate === null ? null : y.mate * sign,
    })
    advice.value = { text: notesText(notes, 2) || t('review.solid') }
  } catch {
    // The coach stays silent when the engine is busy or gone.
  }
}

async function askHint() {
  if (hint.value) told.value = true
  else {
    told.value = false
    hint.value = await game.hint().catch(() => null)
  }
}
async function draw() {
  notice.value = (await game.offerDraw()) ? '' : t('play.drawRefused', { name: pick(bot.value.name) })
}
function takeBack() {
  advice.value = null
  hint.value = null
  view.value = null
  game.takeBack()
}

// --- the end ------------------------------------------------------------------------
const outcome = computed(() => (s.winner === null ? 0.5 : s.winner === side.value ? 1 : 0))
async function save() {
  view.value = null
  hint.value = null
  const { bot: b, side: mine, time: clock, fen } = game.setup.value!
  if (s.plies.length < 2) return
  const you = profile.name || t('play.you')
  const elo = Math.round(profile.play?.rating ?? profile.level)
  const saved: SavedGame = {
    id: `firzan-${Date.now()}`, source: 'firzan', date: Date.now(),
    white: mine === 'white' ? you : pick(b.name), black: mine === 'black' ? you : pick(b.name),
    whiteElo: mine === 'white' ? elo : b.elo, blackElo: mine === 'black' ? elo : b.elo,
    result: s.winner === 'white' ? '1-0' : s.winner === 'black' ? '0-1' : '1/2-1/2',
    mine, speed: !clock ? 'casual' : clock[0] < 480 ? 'blitz' : 'rapid', time: clock,
    opening: opening.value?.name ?? '', startFen: s.start, moves: s.plies.map((p) => p.uci), clocks: [...s.clocks], reviewed: false,
  }
  await games.add([saved])
  savedId.value = saved.id
  // Only full games without help say something about strength.
  if (!s.helped && !coach.value && fen === START_FEN && s.plies.length >= 10) {
    const before = Math.round(profile.play?.rating ?? profile.level)
    profile.gameResult(b.elo, outcome.value)
    change.value = Math.round(profile.play!.rating) - before
  }
  if (outcome.value === 1) celebrate()
  if (outcome.value === 1 && !s.helped && !profile.botsBeaten.includes(b.id)) profile.botsBeaten.push(b.id)
  profile.record({ games: 1 }, 'play')
}

const players = computed(() => {
  const clock = (c: Color) => (game.setup.value?.time ? s.left[c] : null)
  const me = { name: profile.name || t('play.you'), elo: Math.round(profile.play?.rating ?? profile.level) }
  const it = { name: pick(bot.value.name), elo: bot.value.elo }
  return {
    white: { ...(side.value === 'white' ? me : it), color: 'white' as const, clock: clock('white'), active: s.phase === 'playing' && game.turn.value === 'white' },
    black: { ...(side.value === 'black' ? me : it), color: 'black' as const, clock: clock('black'), active: s.phase === 'playing' && game.turn.value === 'black' },
  }
})
const flipped = computed<Color>(() => (orientation.value === 'white' ? 'black' : 'white'))
const arrows = computed<Arrow[]>(() => (hint.value && live.value ? [{ from: hint.value.slice(0, 2), to: told.value ? hint.value.slice(2, 4) : undefined, brush: 'yellow' }] : []))
const speech = computed(() => {
  if (s.error) return t('error', { detail: s.error })
  if (s.phase === 'over') {
    const result = `${t(outcome.value === 1 ? 'play.youWon' : outcome.value ? 'play.youDrew' : 'play.youLost')} ${t(`play.by.${s.reason!}`)}`
    return outcome.value === 1 || !savedId.value ? result : `${result} ${t('play.lookBack')}`
  }
  if (advice.value) return `${t('play.careful')} ${advice.value.text}`
  if (notice.value) return notice.value
  if (hint.value) return told.value ? t('play.hintIs', { move: game.san(hint.value) }) : t('play.hintPiece')
  return t(game.mine.value ? 'play.yourMove' : 'play.botThinks', { name: pick(bot.value.name) })
})
const rows = computed(() => {
  const black = s.start.split(' ')[1] === 'b'
  const cells = black ? [null, ...s.plies] : [...s.plies]
  const first = Number(s.start.split(' ')[5])
  return Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => ({ n: first + i, cells: [0, 1].map((k) => ({ ply: cells[i * 2 + k], at: i * 2 + k + (black ? 0 : 1) })) }))
})
const label = (x: [number, number] | null) => (x ? `${x[0] / 60}${x[1] ? `+${x[1]}` : ''}` : t('play.noClock'))
useKeys({ ArrowLeft: () => s.phase !== 'setup' && go(at.value - 1), ArrowRight: () => s.phase !== 'setup' && go(at.value + 1), f: () => (orientation.value = flipped.value) })
</script>

<template>
  <div v-if="s.phase === 'setup'" class="page">
    <header class="page-head"><div><h1>{{ t('nav.play') }}</h1><p class="muted">{{ t('play.sub') }}</p></div></header>
    <div class="setup">
      <div ref="bots" class="bots" role="radiogroup" :aria-label="t('play.opponent')">
        <button v-for="b in BOTS" :key="b.id" role="radio" :aria-checked="b.id === chosen" :class="{ on: b.id === chosen }" @click="chosen = b.id">
          <BotAvatar :bot="b" :size="62" /><b>{{ pick(b.name) }}</b><span class="num">{{ b.elo > 3000 ? '∞' : number(b.elo) }}</span>
          <i v-if="profile.botsBeaten.includes(b.id)" class="beaten" :title="t('play.beaten')"><Check :size="15" :stroke-width="3.5" /></i>
        </button>
      </div>
      <section class="card options">
        <div class="row who"><BotAvatar :bot="bot" :size="92" /><div><h2>{{ pick(bot.name) }}</h2><p class="muted">{{ pick(bot.style) }}</p><p v-if="bot.id === advised.id" class="tag">{{ t('play.advised') }}</p></div></div>
        <div v-if="custom" class="row"><MiniBoard :fen="custom" class="from" /><p class="muted">{{ t('play.fromPosition') }}</p></div>
        <fieldset><legend>{{ t('play.color') }}</legend>
          <div class="segmented"><button v-for="c in (['white', 'random', 'black'] as const)" :key="c" :class="{ on: color === c }" :aria-pressed="color === c" @click="color = c">{{ t(c === 'random' ? 'play.random' : c) }}</button></div>
        </fieldset>
        <fieldset><legend>{{ t('play.time') }}</legend>
          <div class="row wrap"><button v-for="(x, i) in TIMES" :key="i" class="chip num" :class="{ on: time === i }" :aria-pressed="time === i" @click="time = i"><bdi>{{ label(x) }}</bdi></button></div>
        </fieldset>
        <ToggleRow v-model="coach" :label="t('play.coach')" :note="t('play.coachNote')" />
        <button class="btn primary big block" @click="start">{{ t('play.start') }}</button>
      </section>
    </div>
  </div>

  <div v-else class="boardroom">
    <BoardWithBar>
      <template #top><PlayerStrip v-bind="players[flipped]" :fen="shown.fen" /></template>
      <ChessBoard
        :fen="shown.fen" :last-move="shown.last" :orientation="orientation" :movable="s.phase === 'playing' && live ? side : null" :arrows="arrows"
        @move="move"
      />
      <template #bottom>
        <PlayerStrip v-bind="players[orientation]" :fen="shown.fen" />
        <BoardControls :at-start="at === 0" :at-end="live" @first="go(0)" @back="go(at - 1)" @forward="go(at + 1)" @last="view = null" @flip="orientation = flipped" />
      </template>
    </BoardWithBar>
    <aside>
      <div class="row who small-who">
        <BotAvatar :bot="bot" :size="54" /><div class="grow"><b>{{ pick(bot.name) }}</b><p class="muted small">{{ opening ? openingName(opening.name) : pick(bot.style) }}</p></div>
      </div>
      <CoachSays :text="speech" small :mood="s.phase === 'over' ? (outcome === 1 ? 'proud' : outcome ? 'calm' : 'worried') : advice ? 'worried' : hint ? 'think' : 'calm'">
        <p v-if="change !== null" class="num">{{ t('play.rating') }} <b><CountUp :value="profile.play!.rating" :from="profile.play!.rating - change" /></b> <span v-pop class="ltr" :class="change >= 0 ? 'up' : 'down'">{{ change >= 0 ? '+' : '−' }}{{ Math.abs(change) }}</span></p>
      </CoachSays>
      <div v-if="s.phase === 'playing'" class="row wrap actions">
        <button class="btn" :class="{ glaze: advice }" :disabled="s.plies.length < 2 && !(s.plies.length && side === 'white')" @click="takeBack"><Undo2 :size="19" />{{ t('play.takeBack') }}</button>
        <button class="btn" :disabled="!game.mine.value || (!!hint && told)" @click="askHint"><Lightbulb :size="19" />{{ t('hint') }}</button>
        <button class="btn ghost" :disabled="!game.mine.value" @click="draw"><Handshake :size="19" />{{ t('play.offerDraw') }}</button>
        <button class="btn ghost" @click="confirming = true"><Flag :size="18" />{{ t('play.resign') }}</button>
      </div>
      <div v-else class="row wrap">
        <RouterLink v-if="savedId" :to="`/games/${savedId}`" class="btn primary grow"><ScanSearch :size="19" />{{ t('play.review') }}</RouterLink>
        <button class="btn" @click="start"><RotateCcw :size="18" />{{ t('play.rematch') }}</button>
        <button class="btn ghost" @click="s.phase = 'setup'">{{ t('play.other') }}</button>
      </div>
      <ol v-if="rows.length" class="moves ltr card tight">
        <li v-for="r in rows" :key="r.n"><span class="faint num">{{ r.n }}.</span><template v-for="c in r.cells" :key="c.at"><button v-if="c.ply" :class="{ on: at === c.at }" @click="go(c.at)"><SanText :san="c.ply.san" /></button><span v-else /></template></li>
      </ol>
    </aside>
    <ModalBox v-if="confirming" :title="t('play.resignSure')" @close="confirming = false">
      <div class="row wrap"><button class="btn danger" @click="confirming = false; game.resign()">{{ t('play.resign') }}</button><button class="btn" @click="confirming = false">{{ t('cancel') }}</button></div>
    </ModalBox>
  </div>
</template>

<style scoped>
.setup { display: grid; grid-template-columns: minmax(0, 1fr) minmax(320px, 400px); gap: 24px; align-items: start; }
.bots { display: grid; gap: 10px; grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); }
.bots button { position: relative; display: grid; justify-items: center; gap: 2px; padding: 14px 8px 11px; border-radius: 16px; background: var(--panel); border: 2px solid transparent; }
.bots button:hover { background: var(--panel-2); }
.bots button > svg { transition: transform 0.35s cubic-bezier(0.3, 1.8, 0.5, 1); transform-origin: 50% 90%; }
.bots button:hover > svg, .bots .on > svg { transform: scale(1.13); }
.bots .on { border-color: var(--clay); background: var(--panel-2); }
.bots span { color: var(--ink-3); font-size: 14.5px; }
.beaten { position: absolute; top: 9px; inset-inline-end: 9px; width: 24px; height: 24px; display: grid; place-items: center; border-radius: 50%; background: var(--good); color: #06240f; }
.options { display: grid; gap: 18px; position: sticky; top: 20px; }
.who { gap: 16px; align-items: center; }
.who h2 { font-size: 24px; }
.tag { display: inline-block; margin-top: 6px; font-size: 13.5px; font-weight: 600; padding: 2px 11px; border-radius: 20px; background: var(--glaze-soft); }
.from { width: 96px; flex: none; }
fieldset { border: 0; padding: 0; margin: 0; min-width: 0; }
legend { padding: 0; margin-bottom: 8px; font-size: 15px; color: var(--ink-2); }
.up { color: var(--good); font-weight: 600; }
.down { color: var(--bad); font-weight: 600; }
.moves { list-style: none; margin: 0; max-height: 260px; overflow: auto; }
.moves li { display: grid; grid-template-columns: 38px 1fr 1fr; align-items: center; }
.moves button { text-align: start; padding: 5px 9px; border-radius: 7px; min-height: 32px; }
.moves button:hover { background: var(--panel-2); }
.moves .on { background: var(--glaze-soft); }
@media (max-width: 960px) {
  .setup { grid-template-columns: minmax(0, 1fr); }
  .options { position: static; }
  .bots { grid-auto-flow: column; grid-template-columns: none; grid-auto-columns: 112px; overflow-x: auto; margin-inline: -12px; padding: 2px 12px 8px; scroll-snap-type: x proximity; }
  .bots button { scroll-snap-align: center; }
  .small-who { display: none; }
}
@media (max-width: 560px) {
  .actions { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .actions .btn { flex-direction: column; gap: 4px; padding: 8px 2px; font-size: 13px; line-height: 1.25; white-space: normal; text-align: center; min-height: 62px; }
}
</style>
