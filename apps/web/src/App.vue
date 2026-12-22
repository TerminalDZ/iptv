<script setup lang="ts">
import {
  BookOpen, ChartNoAxesColumn, CircleHelp, Crown, GraduationCap, House, Library, Menu, Puzzle, ScanSearch,
  Settings, Stethoscope, Swords, TrendingUp, Wrench,
} from '@lucide/vue'
import { ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import BrandMark from './components/BrandMark.vue'
import ModalBox from './components/ModalBox.vue'
import ToastHost from './components/ToastHost.vue'
import { has, locale, t } from './i18n'
import { applyUpdate, offline } from './lib/offline'

const main = [
  { to: '/', key: 'nav.home', icon: House },
  { to: '/learn', key: 'nav.learn', icon: GraduationCap },
  { to: '/puzzles', key: 'nav.puzzles', icon: Puzzle },
  { to: '/play', key: 'nav.play', icon: Swords },
  { to: '/games', key: 'nav.games', icon: Library },
] as const
const study = [
  { to: '/insights', key: 'nav.insights', icon: Stethoscope },
  { to: '/openings', key: 'nav.openings', icon: BookOpen },
  { to: '/endgames', key: 'nav.endgames', icon: Crown },
  { to: '/models', key: 'nav.models', icon: TrendingUp },
  { to: '/analysis', key: 'nav.analysis', icon: ScanSearch },
  { to: '/tools', key: 'nav.tools', icon: Wrench },
] as const
const own = [
  { to: '/profile', key: 'nav.profile', icon: ChartNoAxesColumn },
  { to: '/settings', key: 'nav.settings', icon: Settings },
  { to: '/about', key: 'nav.about', icon: CircleHelp },
] as const
const tabs = main.slice(0, 4)

const route = useRoute()
const more = ref(false)
const isOn = (to: string) => (to === '/' ? route.path === '/' : route.path === to || route.path.startsWith(`${to}/`))

watch(
  () => [route.fullPath, locale.value],
  () => {
    more.value = false
    const key = String(route.meta.title ?? '')
    document.title = has(key) && route.path !== '/' ? `${t(key)} · ${t('name')}` : `${t('name')} · ${t('tagline')}`
  },
  { immediate: true },
)
</script>

<template>
  <a class="skip" href="#main" @click.prevent="($refs.content as HTMLElement).focus()">{{ t('nav.skip') }}</a>
  <nav class="side" :aria-label="t('nav.main')">
    <RouterLink to="/" class="brand"><BrandMark /><span>{{ t('name') }}</span></RouterLink>
    <ul v-for="(group, i) in [main, study, own]" :key="i" :class="{ last: i === 2 }">
      <li v-for="item in group" :key="item.to">
        <RouterLink :to="item.to" :class="{ on: isOn(item.to) }" :aria-current="isOn(item.to) ? 'page' : undefined">
          <component :is="item.icon" :size="21" :stroke-width="1.9" aria-hidden="true" />{{ t(item.key) }}
        </RouterLink>
      </li>
    </ul>
  </nav>

  <main id="main" ref="content" tabindex="-1">
    <div v-if="offline.update" class="update" role="status">
      <span>{{ t('update.ready') }}</span>
      <button class="btn small primary" @click="applyUpdate">{{ t('update.apply') }}</button>
    </div>
    <RouterView :key="$route.path" />
  </main>

  <nav class="tabs" :aria-label="t('nav.main')">
    <RouterLink v-for="item in tabs" :key="item.to" :to="item.to" :class="{ on: isOn(item.to) }" :aria-current="isOn(item.to) ? 'page' : undefined">
      <component :is="item.icon" :size="23" :stroke-width="1.9" aria-hidden="true" /><span>{{ t(item.key) }}</span>
    </RouterLink>
    <button :class="{ on: [...main.slice(4), ...study, ...own].some((i) => isOn(i.to)) }" :aria-expanded="more" @click="more = true">
      <Menu :size="23" :stroke-width="1.9" aria-hidden="true" /><span>{{ t('nav.more') }}</span>
    </button>
  </nav>

  <ModalBox v-if="more" :title="t('nav.more')" @close="more = false">
    <ul class="sheet">
      <li v-for="item in [...main.slice(4), ...study, ...own]" :key="item.to">
        <RouterLink :to="item.to" :class="{ on: isOn(item.to) }" @click="more = false">
          <component :is="item.icon" :size="22" :stroke-width="1.9" aria-hidden="true" />{{ t(item.key) }}
        </RouterLink>
      </li>
    </ul>
  </ModalBox>
  <ToastHost />
</template>

<style scoped>
.skip { position: fixed; z-index: 100; top: 8px; inset-inline-start: 8px; padding: 10px 16px; background: var(--ink); color: var(--bg); border-radius: 10px; opacity: 0; pointer-events: none; }
.skip:focus { opacity: 1; pointer-events: auto; }
main { margin-inline-start: var(--nav); min-height: 100dvh; padding-bottom: var(--tabbar); outline: none; }
.side { position: fixed; inset-block: 0; inset-inline-start: 0; width: var(--nav); display: flex; flex-direction: column; gap: 14px; padding: 18px 12px; overflow-y: auto; background: var(--bg-deep); scrollbar-width: thin; }
.brand { display: flex; align-items: center; gap: 11px; padding: 2px 10px 8px; font: 800 25px/1.2 'Kufam Variable', var(--font); text-decoration: none; }
.side ul { display: grid; gap: 1px; }
.side ul + ul { border-top: 1px solid var(--line); padding-top: 14px; }
.side ul.last { margin-top: auto; }
.side li a { display: flex; align-items: center; gap: 12px; min-height: 43px; padding: 8px 12px; border-radius: 11px; color: var(--ink-2); text-decoration: none; font-weight: 500; font-size: 15.5px; line-height: 1.3; }
.side li a:hover { background: var(--panel); color: var(--ink); }
.side li a.on { background: var(--glaze-soft); color: var(--ink); }
.side li a.on svg { color: var(--glaze); }
.tabs { display: none; }
.update { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 8px 16px; padding: 10px 16px; background: var(--glaze-soft); font-weight: 500; }
.sheet { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 8px; }
.sheet a { display: flex; align-items: center; gap: 11px; min-height: 54px; padding: 10px 14px; border-radius: 12px; background: var(--panel-2); text-decoration: none; font-weight: 500; line-height: 1.3; }
.sheet a.on { background: var(--glaze-soft); }
.sheet svg { color: var(--glaze); flex: none; }
@media (max-width: 860px) {
  .side { display: none; }
  .tabs { position: fixed; z-index: 50; inset-inline: 0; bottom: 0; display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); height: var(--tabbar); padding-bottom: env(safe-area-inset-bottom, 0px); background: var(--bg-deep); border-top: 1px solid var(--line); }
  .tabs > * { display: grid; place-content: center; justify-items: center; gap: 2px; color: var(--ink-3); text-decoration: none; font-size: 12px; font-weight: 500; line-height: 1.3; }
  .tabs .on { color: var(--glaze); }
  .tabs span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100%; }
}
</style>
