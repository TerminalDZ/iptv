<script setup lang="ts">
import { Download, HardDriveDownload, Trash2, Upload } from '@lucide/vue'
import { computed, onMounted, ref } from 'vue'
import ChessBoard from '@/components/ChessBoard.vue'
import ModalBox from '@/components/ModalBox.vue'
import ToggleRow from '@/components/ToggleRow.vue'
import { eraseAll, exportAll, importAll } from '@/core/db'
import { LOCALE_NAMES, LOCALES, number, t, tag, tn } from '@/i18n'
import { dayKey } from '@/lib/days'
import { download } from '@/lib/files'
import { RELEASES } from '@/lib/links'
import { install, isDesktop, offline } from '@/lib/offline'
import { toast } from '@/lib/toast'
import { useProfile } from '@/stores/profile'
import { BOARD_THEMES, PIECE_SETS, pieceUrl, useSettings } from '@/stores/settings'

const settings = useSettings()
const profile = useProfile()
const version = __APP_VERSION__
const used = ref<number>()
const size = computed(() => (used.value === undefined ? '…' : new Intl.NumberFormat(tag.value, { style: 'unit', unit: 'megabyte', maximumFractionDigits: 1 }).format(used.value / 1_048_576)))
const erasing = ref(false)
const restoring = ref<unknown>(null)
// An iPad introduces itself as a Mac, but no Mac has a touch screen.
const isApple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
const isPhone = isApple || /Android/.test(navigator.userAgent)
const depths = [[11, 'fast'], [14, 'normal'], [18, 'deep']] as const

onMounted(async () => {
  if (sessionStorage.getItem('restored')) {
    sessionStorage.removeItem('restored')
    toast(t('settings.imported'))
  }
  const { usage = 0 } = (await navigator.storage?.estimate?.()) ?? {}
  used.value = usage
})
const offlineText = computed(() => {
  if (offline.ready) return t('settings.offlineReady')
  if (!offline.supported || offline.failed) return t('settings.offlineNone')
  return t('settings.offlineProgress', { done: offline.done, total: offline.total || '…' })
})

async function backup() {
  await profile.flush()
  download(`firzan-${dayKey()}.json`, JSON.stringify(await exportAll()), 'application/json')
}
async function pickBackup(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  try {
    const parsed: unknown = JSON.parse(await file.text())
    if ((parsed as { app?: string }).app !== 'firzan') throw new Error('backup_format')
    restoring.value = parsed
  } catch {
    toast(t('settings.importBad'), true)
  }
}
async function restore() {
  try {
    await importAll(restoring.value)
    sessionStorage.setItem('restored', '1')
    location.reload()
  } catch {
    toast(t('settings.importBad'), true)
  }
  restoring.value = null
}
async function erase() {
  await eraseAll()
  localStorage.clear()
  location.hash = '#/'
  location.reload()
}
</script>

<template>
  <div class="page">
    <header class="page-head"><h1>{{ t('nav.settings') }}</h1></header>
    <div class="cols">
      <div class="stack">
        <section class="card stack">
          <h2>{{ t('settings.language') }}</h2>
          <div class="segmented" role="group" :aria-label="t('settings.language')">
            <button v-for="l in LOCALES" :key="l" :lang="l" :aria-pressed="settings.locale === l" @click="settings.locale = l">{{ LOCALE_NAMES[l] }}</button>
          </div>
        </section>

        <section class="card stack">
          <h2>{{ t('settings.appearance') }}</h2>
          <div class="field">
            <span id="theme">{{ t('settings.theme') }}</span>
            <div class="segmented" role="group" aria-labelledby="theme">
              <button v-for="x in (['dark', 'light', 'system'] as const)" :key="x" :aria-pressed="settings.theme === x" @click="settings.theme = x">{{ t(`settings.theme.${x}`) }}</button>
            </div>
          </div>
          <div class="field">
            <span id="boards">{{ t('settings.board') }}</span>
            <div class="swatches" role="group" aria-labelledby="boards">
              <button v-for="([light, dark], id) in BOARD_THEMES" :key="id" :aria-pressed="settings.board === id" :aria-label="id" :style="{ background: `conic-gradient(${dark} 25%, ${light} 0 50%, ${dark} 0 75%, ${light} 0)` }" @click="settings.board = id" />
            </div>
          </div>
          <div class="field">
            <span id="sets">{{ t('settings.pieces') }}</span>
            <div class="swatches sets" role="group" aria-labelledby="sets">
              <button v-for="set in PIECE_SETS" :key="set" :aria-pressed="settings.pieces === set" :aria-label="set" @click="settings.pieces = set">
                <img :src="pieceUrl('wN', set)" alt="" /><img :src="pieceUrl('bQ', set)" alt="" />
              </button>
            </div>
          </div>
          <div class="field">
            <span id="notation">{{ t('settings.notation') }}</span>
            <div class="segmented" role="group" aria-labelledby="notation">
              <button v-for="x in (['figurine', 'letters'] as const)" :key="x" :aria-pressed="settings.notation === x" @click="settings.notation = x">{{ t(`settings.notation.${x}`) }}</button>
            </div>
          </div>
        </section>

        <section class="card">
          <h2>{{ t('settings.behaviour') }}</h2>
          <ToggleRow v-model="settings.sound" :label="t('settings.sound')" />
          <ToggleRow v-model="settings.animation" :label="t('settings.animation')" />
          <ToggleRow v-model="settings.coordinates" :label="t('settings.coordinates')" />
          <ToggleRow v-model="settings.destinations" :label="t('settings.destinations')" />
          <ToggleRow v-model="settings.autoQueen" :label="t('settings.autoQueen')" />
          <ToggleRow v-model="settings.typedMoves" :label="t('settings.typedMoves')" />
        </section>
      </div>

      <div class="stack">
        <div class="preview"><ChessBoard fen="r1bq1rk1/pp2bppp/2n1pn2/3p4/2PP4/2N2N2/PP2BPPP/R1BQ1RK1 w - - 0 9" last-move="f8e8" movable="white" @move="() => {}" /></div>
        <section class="card stack">
          <h2>{{ t('settings.training') }}</h2>
          <label class="field"><span>{{ t('settings.name') }}</span><input v-model.trim="profile.name" class="input" maxlength="40" autocomplete="nickname" @change="profile.save()" /></label>
          <div class="field">
            <span id="minutes">{{ t('settings.minutes') }}</span>
            <div class="segmented" role="group" aria-labelledby="minutes">
              <button v-for="n in [10, 20, 30, 45, 60]" :key="n" :aria-pressed="settings.minutes === n" :aria-label="tn('minutes', n)" @click="settings.minutes = n">{{ number(n) }}</button>
            </div>
          </div>
          <div class="field">
            <span id="depth">{{ t('settings.depth') }}</span>
            <div class="segmented" role="group" aria-labelledby="depth">
              <button v-for="[d, key] in depths" :key="d" :aria-pressed="settings.reviewDepth === d" @click="settings.reviewDepth = d">{{ t(`settings.depth.${key}`) }}</button>
            </div>
          </div>
        </section>

        <section class="card stack">
          <h2>{{ t('settings.app') }}</h2>
          <template v-if="!isDesktop">
            <p v-if="offline.installed">{{ t('settings.installed') }}</p>
            <button v-else-if="offline.prompt" class="btn primary" @click="install"><Download :size="19" />{{ t('settings.install') }}</button>
            <p v-else class="muted">{{ t(isApple ? 'settings.installIos' : 'settings.installOther') }}</p>
            <p v-if="!isPhone" class="muted small"><a :href="RELEASES" target="_blank" rel="noopener">{{ t('settings.desktop') }}</a>: {{ t('settings.desktopNote') }}</p>
          </template>
          <div>
            <p class="row between"><b>{{ t('settings.offline') }}</b></p>
            <p class="muted small" aria-live="polite">{{ offlineText }}</p>
            <div v-if="offline.total && !offline.ready" class="bar" style="margin-top: 8px"><i :style="{ width: `${(offline.done / offline.total) * 100}%` }" /></div>
          </div>
          <p class="faint small">{{ t('settings.version', { v: version }) }}</p>
        </section>

        <section class="card stack">
          <h2>{{ t('settings.data') }}</h2>
          <p class="muted">{{ t('settings.dataNote', { size }) }}</p>
          <div class="row wrap">
            <button class="btn" @click="backup"><HardDriveDownload :size="19" />{{ t('settings.export') }}</button>
            <label class="btn"><Upload :size="19" />{{ t('settings.import') }}<input type="file" accept="application/json,.json" class="sr" @change="pickBackup" /></label>
          </div>
          <button class="btn ghost" @click="erasing = true"><Trash2 :size="19" />{{ t('settings.erase') }}</button>
        </section>
      </div>
    </div>

    <ModalBox v-if="erasing" :title="t('settings.erase')" @close="erasing = false">
      <p>{{ t('settings.eraseWarn') }}</p>
      <div class="row wrap"><button class="btn danger" @click="erase">{{ t('settings.erase') }}</button><button class="btn" @click="erasing = false">{{ t('cancel') }}</button></div>
    </ModalBox>
    <ModalBox v-if="restoring" :title="t('settings.import')" @close="restoring = null">
      <p>{{ t('settings.importWarn') }}</p>
      <div class="row wrap"><button class="btn primary" @click="restore">{{ t('settings.import') }}</button><button class="btn" @click="restoring = null">{{ t('cancel') }}</button></div>
    </ModalBox>
  </div>
</template>

<style scoped>
.cols { display: grid; gap: 16px; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: start; }
.preview { max-width: 420px; width: 100%; margin-inline: auto; }
.swatches { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 9px; direction: ltr; }
.swatches button { aspect-ratio: 1; border-radius: 11px; }
.swatches button[aria-pressed='true'] { box-shadow: 0 0 0 3px var(--panel), 0 0 0 6px var(--clay); }
.sets { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.sets button { aspect-ratio: 2; display: flex; background: linear-gradient(90deg, var(--dark) 50%, var(--light) 0); overflow: hidden; }
.sets img { width: 50%; }
label.btn { cursor: pointer; }
label.btn:focus-within { outline: 3px solid var(--glaze); outline-offset: 2px; }
@media (max-width: 860px) { .cols { grid-template-columns: minmax(0, 1fr); } }
</style>
