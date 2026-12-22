<script setup lang="ts">
import { ChevronDown } from '@lucide/vue'
import CoachFigure from '@/components/CoachFigure.vue'
import BrandMark from '@/components/BrandMark.vue'
import DailyPuzzle from '@/components/DailyPuzzle.vue'
import GradeIcon from '@/components/GradeIcon.vue'
import MiniBoard from '@/components/MiniBoard.vue'
import PlanCard from '@/components/PlanCard.vue'
import ZelligeBand from '@/components/ZelligeBand.vue'
import { BOTS } from '@/content/bots'
import { STAGES } from '@/content/stages'
import type { Grade } from '@/core/types'
import { LOCALE_NAMES, LOCALES, locale, pick, t } from '@/i18n'
import { useProfile } from '@/stores/profile'
import { useSettings } from '@/stores/settings'

const profile = useProfile()
const settings = useSettings()
const LESSONS = __LESSON_COUNT__
const PUZZLES = 113_326
const strip: Grade[] = ['book', 'best', 'great', 'inaccuracy', 'excellent', 'brilliant', 'blunder']
const faq = ['free', 'server', 'offline', 'level', 'master'] as const
</script>

<template>
  <div class="home">
    <section class="hero">
      <ZelligeBand />
      <div class="intro">
        <template v-if="!profile.onboarded">
          <div class="speech"><CoachFigure mood="happy" :size="92" /><p>{{ t('home.hello') }}</p></div>
          <h1>{{ t('home.title') }}</h1>
          <p class="lead">{{ t('home.lead') }}</p>
          <div class="row wrap">
            <RouterLink to="/welcome" class="btn primary big">{{ t('home.begin') }}</RouterLink>
            <RouterLink to="/welcome?new=1" class="btn ghost big">{{ t('home.beginner') }}</RouterLink>
          </div>
          <div class="langs" role="group" :aria-label="t('settings.language')">
            <button v-for="l in LOCALES" :key="l" :lang="l" :aria-pressed="locale === l" @click="settings.locale = l">{{ LOCALE_NAMES[l] }}</button>
          </div>
        </template>
        <PlanCard v-else />
      </div>
      <DailyPuzzle class="today" />
    </section>

    <section class="page">
      <h2 class="title">{{ t('home.everything') }}</h2>
      <div class="bento">
        <RouterLink to="/learn" class="card learn">
          <div><h3>{{ t('nav.learn') }}</h3><p>{{ t('home.academy', { n: LESSONS }) }}</p></div>
          <ol class="ladder" aria-hidden="true">
            <li v-for="(s, i) in STAGES" :key="s.id" :style="{ height: `${34 + i * 11}%` }" :class="{ here: i === profile.stage && profile.onboarded }"><span>{{ pick(s.name) }}</span></li>
          </ol>
        </RouterLink>
        <RouterLink to="/puzzles" class="card puzzles">
          <MiniBoard fen="6k1/5ppp/8/3q4/8/2N5/5PPP/3R2K1 w - - 0 1" />
          <h3>{{ t('nav.puzzles') }}</h3><p>{{ t('home.puzzles', { n: PUZZLES }) }}</p>
        </RouterLink>
        <RouterLink to="/games" class="card review">
          <div class="grades" aria-hidden="true"><GradeIcon v-for="g in strip" :key="g" :grade="g" :size="30" /></div>
          <h3>{{ t('nav.games') }}</h3><p>{{ t('home.review') }}</p>
        </RouterLink>
        <RouterLink to="/play" class="card play">
          <div class="faces" aria-hidden="true"><i v-for="b in BOTS.slice(0, 10)" :key="b.id" :style="{ background: b.color }">{{ b.elo }}</i></div>
          <h3>{{ t('nav.play') }}</h3><p>{{ t('home.play') }}</p>
        </RouterLink>
        <RouterLink to="/openings" class="card openings">
          <div><h3>{{ t('nav.openings') }}</h3><p>{{ t('home.openings') }}</p></div>
          <MiniBoard fen="r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3" last="f1b5" />
        </RouterLink>
        <RouterLink to="/endgames" class="card endgames">
          <div><h3>{{ t('nav.endgames') }}</h3><p>{{ t('home.endgames') }}</p></div>
          <MiniBoard fen="1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1" />
        </RouterLink>
        <RouterLink to="/insights" class="card insights">
          <h3>{{ t('nav.insights') }}</h3><p>{{ t('home.insights') }}</p>
        </RouterLink>
      </div>

      <div class="faq">
        <h2 class="title">{{ t('home.faq') }}</h2>
        <details v-for="q in faq" :key="q">
          <summary>{{ t(`faq.${q}.q`) }}<ChevronDown :size="20" aria-hidden="true" /></summary>
          <p>{{ t(`faq.${q}.a`) }}</p>
        </details>
      </div>
    </section>

    <footer>
      <BrandMark /><p>{{ t('home.footer') }}</p>
      <RouterLink to="/about">{{ t('nav.about') }}</RouterLink>
    </footer>
  </div>
</template>

<style scoped>
.hero { position: relative; overflow: hidden; display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 28px clamp(24px, 4vw, 64px); align-items: center; padding: clamp(20px, 4vw, 48px) clamp(16px, 4vw, 56px); background: var(--bg-deep); }
.intro { position: relative; display: grid; gap: 20px; justify-self: end; width: 100%; max-width: 580px; }
.today { position: relative; width: 100%; max-width: min(480px, calc(100dvh - 190px)); min-width: min(100%, 320px); }
.speech { display: flex; align-items: center; gap: 14px; }
.speech p { background: var(--panel-2); padding: 12px 18px; border-radius: 18px; max-width: 360px; font-weight: 500; }
h1 { font-size: clamp(33px, 4.3vw, 56px); font-weight: 800; }
.lead { font-size: 18px; color: var(--ink-2); max-width: 54ch; }
.langs { display: flex; gap: 4px; margin-inline-start: -10px; }
.langs button { min-height: 44px; padding: 6px 12px; color: var(--ink-3); border-radius: 9px; font-weight: 500; }
.langs button[aria-pressed='true'] { color: var(--ink); text-decoration: underline; text-decoration-color: var(--clay); text-decoration-thickness: 3px; text-underline-offset: 7px; }
.title { margin-bottom: 18px; }
.bento { display: grid; gap: 14px; grid-template-columns: repeat(6, minmax(0, 1fr)); }
.bento .card { padding: 22px; display: flex; flex-direction: column; gap: 6px; min-height: 190px; }
.bento h3 { font-size: 21px; }
.bento p { color: var(--ink-2); max-width: 46ch; }
.learn { grid-column: span 4; justify-content: space-between; }
.puzzles { grid-column: span 2; justify-content: end; background: var(--clay) !important; color: var(--on-clay); }
.puzzles p { color: inherit !important; }
.puzzles .mini { width: 104px; margin-bottom: auto; }
.review { grid-column: span 3; }
.play { grid-column: span 3; }
.openings, .endgames { grid-column: span 2; flex-direction: row !important; align-items: end; }
.openings > div, .endgames > div { flex: 1; min-width: 0; }
.openings .mini, .endgames .mini { width: 108px; flex: none; }
.insights { grid-column: span 2; justify-content: end; background: var(--glaze-soft) !important; }
.review, .play { justify-content: end; }
.grades { display: flex; gap: 7px; margin-bottom: auto; padding-bottom: 18px; direction: ltr; }
.faces { display: flex; gap: 5px; overflow: hidden; margin-bottom: auto; padding-bottom: 18px; direction: ltr; }
.faces i { width: 46px; height: 46px; border-radius: 50%; display: grid; place-items: center; font: 700 12.5px var(--font); color: #0b1a1c; flex: none; }
.ladder { display: flex; align-items: end; gap: 6px; height: 128px; margin-top: 14px; }
.ladder li { flex: 1; min-width: 0; border-radius: 8px 8px 3px 3px; background: var(--panel-3); display: flex; align-items: end; justify-content: center; padding: 7px 3px; font-size: 13px; font-weight: 500; line-height: 1.25; text-align: center; color: var(--ink-2); }
.ladder li:nth-child(n + 4) { background: color-mix(in oklab, var(--glaze), var(--panel) 62%); color: var(--ink); }
.ladder li:last-child { background: var(--glaze); color: var(--on-glaze); }
.ladder li.here { outline: 3px solid var(--clay); }
.ladder span { overflow: hidden; text-overflow: ellipsis; }
.faq { margin-top: 48px; max-width: 820px; }
details { border-top: 1px solid var(--line); }
details:last-child { border-bottom: 1px solid var(--line); }
summary { display: flex; justify-content: space-between; align-items: center; gap: 12px; min-height: 58px; padding: 10px 2px; font-weight: 600; font-size: 17px; cursor: pointer; list-style: none; }
summary::-webkit-details-marker { display: none; }
summary svg { color: var(--ink-3); flex: none; transition: transform 0.2s; }
details[open] summary svg { transform: rotate(180deg); }
details p { color: var(--ink-2); padding: 0 2px 20px; max-width: 68ch; }
footer { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding: 24px clamp(16px, 3vw, 36px); background: var(--bg-deep); color: var(--ink-2); font-size: 15px; }
footer a { margin-inline-start: auto; padding: 10px 0; }
@media (max-width: 1080px) { .hero { grid-template-columns: minmax(0, 1fr); justify-items: center; } .intro { justify-self: center; } }
@media (max-width: 1000px) { .bento { grid-template-columns: repeat(2, minmax(0, 1fr)); } .bento .card { grid-column: span 1; } .bento .learn { grid-column: span 2; } }
@media (max-width: 620px) {
  .bento { grid-template-columns: minmax(0, 1fr); } .bento .card, .bento .learn { grid-column: span 1; min-height: 0; }
  .ladder { height: 116px; gap: 4px; } .ladder li { font-size: 0; }
  .hero .btn { flex: 1 1 100%; }
  .puzzles .mini { margin-bottom: 14px; }
}
</style>
