<script setup lang="ts">
import { FileUp } from '@lucide/vue'
import { ref } from 'vue'
import { t, tn } from '@/i18n'
import { learnFromGames } from '@/lib/diagnosis'
import { importChessCom, ImportError, importLichess, importLink, importPgn, type Speed } from '@/lib/import'
import { toast } from '@/lib/toast'
import { useGames, type SavedGame } from '@/stores/games'
import { useProfile } from '@/stores/profile'
import { useSettings } from '@/stores/settings'

const emit = defineEmits<{ done: [added: SavedGame[]] }>()
const settings = useSettings()
const profile = useProfile()
const games = useGames()
const tab = ref<'chesscom' | 'lichess' | 'pgn'>(settings.lichess && !settings.chesscom ? 'lichess' : 'chesscom')
const max = ref(50)
const speeds = ref<Speed[]>([])
const pgn = ref('')
const link = ref('')
const over = ref(false)
const busy = ref(false)
const found = ref(0)
const failure = ref('')
let job: AbortController | undefined

const SPEEDS: Speed[] = ['bullet', 'blitz', 'rapid', 'daily']
const toggle = (s: Speed) => (speeds.value = speeds.value.includes(s) ? speeds.value.filter((x) => x !== s) : [...speeds.value, s])

async function run(work: (signal: AbortSignal) => Promise<SavedGame[]>) {
  busy.value = true
  failure.value = ''
  found.value = 0
  job = new AbortController()
  try {
    const list = await work(job.signal)
    const added = await games.add(list)
    learnFromGames()
    toast(added ? tn('import.added', added) : t('import.nothingNew'))
    emit('done', list)
  } catch (error) {
    if ((error as Error).name === 'AbortError') return
    failure.value = error instanceof ImportError ? t(`import.error.${error.code}`) : t('error', { detail: String(error) })
  } finally {
    busy.value = false
  }
}
const account = () => {
  const site = tab.value as 'chesscom' | 'lichess'
  const user = settings[site].trim()
  if (!user) return
  const load = site === 'chesscom' ? importChessCom : importLichess
  void run((signal) => load(user, { max: max.value, speeds: speeds.value, signal, onProgress: (n) => (found.value = n) }))
}
const names = () => [profile.name, settings.chesscom, settings.lichess]
const isLink = (s: string) => /^\s*(https?:\/\/|lichess\.org\/)\S+\s*$/.test(s)
/** People paste addresses into the field for moves, too. */
const text = () => void run(() => (isLink(pgn.value) ? importLink(pgn.value, settings.lichess) : importPgn(pgn.value, names())))
const fromLink = () => void run(() => importLink(link.value, settings.lichess))
async function files(list?: FileList | null) {
  over.value = false
  if (!list?.length) return
  const all = await Promise.all([...list].map((f) => f.text()))
  void run(() => importPgn(all.join('\n\n'), names()))
}
</script>

<template>
  <section class="card stack">
    <div class="segmented" role="group" :aria-label="t('import.title')">
      <button :aria-pressed="tab === 'chesscom'" @click="tab = 'chesscom'">Chess.com</button>
      <button :aria-pressed="tab === 'lichess'" @click="tab = 'lichess'">Lichess</button>
      <button :aria-pressed="tab === 'pgn'" @click="tab = 'pgn'">{{ t('import.other') }}</button>
    </div>

    <form v-if="tab !== 'pgn'" class="stack" @submit.prevent="account">
      <label class="field">
        <span>{{ t('import.username', { site: tab === 'chesscom' ? 'Chess.com' : 'Lichess' }) }}</span>
        <input v-if="tab === 'chesscom'" v-model="settings.chesscom" class="input" dir="ltr" required autocapitalize="off" autocomplete="off" spellcheck="false" />
        <input v-else v-model="settings.lichess" class="input" dir="ltr" required autocapitalize="off" autocomplete="off" spellcheck="false" />
      </label>
      <div class="row wrap">
        <button v-for="s in SPEEDS" :key="s" type="button" class="chip" :class="{ on: speeds.includes(s) }" :aria-pressed="speeds.includes(s)" @click="toggle(s)">{{ t(`speed.${s}` as 'speed.blitz') }}</button>
      </div>
      <div class="row wrap">
        <label class="row small muted">{{ t('import.max') }}
          <select v-model.number="max" class="input count"><option v-for="n in [20, 50, 100, 300, 1000]" :key="n" :value="n">{{ n }}</option></select>
        </label>
        <button class="btn primary grow" :disabled="busy">{{ busy ? t('import.busy', { n: found }) : t('import.go') }}</button>
        <button v-if="busy" type="button" class="btn ghost" @click="job?.abort()">{{ t('cancel') }}</button>
      </div>
      <p class="faint small">{{ t('import.publicNote') }}</p>
    </form>

    <template v-else>
      <label class="drop" :class="{ over }" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="files($event.dataTransfer?.files)">
        <FileUp :size="28" aria-hidden="true" /><b>{{ t('import.drop') }}</b><span class="faint small">{{ t('import.dropNote') }}</span>
        <input type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" multiple class="sr" @change="files(($event.target as HTMLInputElement).files)" />
      </label>
      <form class="stack" @submit.prevent="text">
        <label class="field"><span>{{ t('import.paste') }}</span><textarea v-model="pgn" class="input" dir="ltr" spellcheck="false" placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5" /></label>
        <button class="btn primary" :disabled="busy || !pgn.trim()">{{ t('import.go') }}</button>
      </form>
      <form class="field" @submit.prevent="fromLink">
        <span id="link">{{ t('import.link') }}</span>
        <div class="row"><input v-model="link" class="input" dir="ltr" inputmode="url" aria-labelledby="link" placeholder="https://lichess.org/study/…" /><button class="btn" :disabled="busy || !link.trim()">{{ t('import.go') }}</button></div>
      </form>
    </template>
    <p v-if="failure" class="bad" role="alert">{{ failure }}</p>
  </section>
</template>

<style scoped>
.count { width: auto; min-height: 42px; padding-block: 6px; }
.drop { display: grid; justify-items: center; gap: 4px; padding: 26px 16px; border: 2px dashed var(--line-strong); border-radius: 14px; cursor: pointer; text-align: center; }
.drop svg { color: var(--glaze); }
.drop.over, .drop:hover { border-color: var(--glaze); background: var(--glaze-soft); }
.drop:focus-within { outline: 3px solid var(--glaze); outline-offset: 2px; }
.bad { color: var(--bad); font-weight: 500; }
</style>
