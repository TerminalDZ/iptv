<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import BrandMark from '@/components/BrandMark.vue'
import CoachFigure from '@/components/CoachFigure.vue'
import { t } from '@/i18n'

const faq = ['free', 'server', 'offline', 'level', 'master'] as const
const keys = [[['←', '→'], 'arrows'], [['↑', '↓'], 'ends'], [['F'], 'flip']] as const
const REPOSITORY = 'https://github.com/TerminalDZ/chess'
const credits = [
  ['Stockfish', 'https://stockfishchess.org', 'GPL-3.0'], ['stockfish.js', 'https://github.com/nmrugg/stockfish.js', 'GPL-3.0'], ['Maia Chess', 'https://maiachess.com', 'GPL-3.0'],
  ['Lichess puzzles, openings and games', 'https://database.lichess.org', 'CC0-1.0'], ['Lichess broadcasts', 'https://huggingface.co/datasets/Lichess/tournament-chess-games', 'CC BY-SA 4.0'], ['chessground', 'https://github.com/lichess-org/chessground', 'GPL-3.0'],
  ['shakmaty', 'https://github.com/niklasf/shakmaty', 'GPL-3.0'], ['anime.js', 'https://animejs.com', 'MIT'], ['Vue', 'https://vuejs.org', 'MIT'], ['Lucide', 'https://lucide.dev', 'ISC'],
  ['Kufam, Readex Pro', 'https://fonts.google.com', 'OFL-1.1'],
] as const
</script>

<template>
  <div class="page about">
    <header><CoachFigure :size="112" mood="happy" /><div><BrandMark /><h1 class="lead">{{ t('about.lead') }}</h1></div></header>
    <section>
      <h2>{{ t('about.how') }}</h2>
      <details v-for="q in faq" :key="q"><summary>{{ t(`faq.${q}.q`) }}<ChevronDown :size="20" aria-hidden="true" /></summary><p>{{ t(`faq.${q}.a`) }}</p></details>
    </section>
    <section>
      <h2>{{ t('about.keys') }}</h2>
      <dl><div v-for="[list, key] in keys" :key="key"><dt class="ltr"><kbd v-for="k in list" :key="k">{{ k }}</kbd></dt><dd>{{ t(`about.key.${key}`) }}</dd></div></dl>
      <p class="muted">{{ t('about.key.right') }}</p>
    </section>
    <section><h2>{{ t('about.privacy') }}</h2><p>{{ t('about.privacyText') }}</p></section>
    <section><h2>{{ t('about.numbers') }}</h2><p>{{ t('about.accuracy') }}</p><p>{{ t('about.levels') }}</p><p>{{ t('about.memory') }}</p></section>
    <section>
      <h2>{{ t('about.credits') }}</h2>
      <ul class="credits"><li v-for="[name, url, licence] in credits" :key="name"><a :href="url" target="_blank" rel="noopener"><bdi>{{ name }}</bdi></a><small class="ltr">{{ licence }}</small></li></ul>
      <p>{{ t('about.licence') }} <a :href="REPOSITORY" target="_blank" rel="noopener">{{ t('about.source') }}</a></p>
    </section>
  </div>
</template>

<style scoped>
.about { max-width: 860px; display: grid; gap: 38px; }
header { display: flex; align-items: center; gap: 24px; }
.lead { font: 700 clamp(22px, 3.4vw, 32px)/1.3 var(--display); margin-top: 8px; text-wrap: balance; }
section { display: grid; gap: 10px; }
section > p { max-width: 70ch; color: var(--ink-2); }
h2 { font-size: 25px; }
details { border-top: 1px solid var(--line); }
summary { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 56px; font-weight: 600; font-size: 17px; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary svg { flex: none; color: var(--ink-3); transition: rotate 0.2s; }
details[open] svg { rotate: 180deg; }
details p { color: var(--ink-2); padding-bottom: 18px; }
dl { display: grid; gap: 8px; margin: 0; }
dl > div { display: flex; align-items: center; gap: 16px; }
dt { display: flex; gap: 6px; min-width: 96px; } dd { margin: 0; }
kbd { min-width: 40px; padding: 5px 10px; text-align: center; font: 600 16px var(--display); border-radius: 9px; background: var(--panel-2); box-shadow: 0 3px 0 var(--bg-deep); }
.credits { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 2px 20px; }
.credits li { display: flex; justify-content: space-between; align-items: center; gap: 10px; min-height: 44px; border-bottom: 1px solid var(--line); }
.credits small { color: var(--ink-3); font-size: 13.5px; white-space: nowrap; }
</style>
