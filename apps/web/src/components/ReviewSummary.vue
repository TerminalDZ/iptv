<script setup lang="ts">
import { computed } from 'vue'
import type { Phase, Review } from '@/core/types'
import { percent, t } from '@/i18n'
import { GRADES } from '@/lib/grades'
import { vRise } from '@/lib/motion'
import CountUp from './CountUp.vue'
import GradeIcon from './GradeIcon.vue'

const props = defineProps<{ review: Review; white: string; black: string }>()
const sides = computed(() => [props.review.white, props.review.black])
const used = computed(() => GRADES.filter((g) => sides.value.some((s) => s.grades[g])))
const phases = computed(() => (['opening', 'middlegame', 'endgame'] as Phase[]).filter((p) => sides.value.some((s) => s.phases[p] !== undefined)))
</script>

<template>
  <table class="summary">
    <thead><tr><th scope="col"><bdi>{{ white }}</bdi></th><td /><th scope="col"><bdi>{{ black }}</bdi></th></tr></thead>
    <tbody v-rise>
      <tr class="big"><td class="num"><CountUp :value="sides[0]!.accuracy" :format="(n) => percent(n, 1)" /></td><th scope="row">{{ t('accuracy') }}</th><td class="num"><CountUp :value="sides[1]!.accuracy" :format="(n) => percent(n, 1)" /></td></tr>
      <tr><td class="num"><b><CountUp :value="sides[0]!.performance" /></b></td><th scope="row">{{ t('review.playedLike') }}</th><td class="num"><b><CountUp :value="sides[1]!.performance" /></b></td></tr>
      <tr v-for="p in phases" :key="p">
        <td class="num">{{ sides[0]!.phases[p] === undefined ? '–' : percent(sides[0]!.phases[p]!) }}</td><th scope="row">{{ t(`phase.${p}`) }}</th><td class="num">{{ sides[1]!.phases[p] === undefined ? '–' : percent(sides[1]!.phases[p]!) }}</td>
      </tr>
      <tr v-for="g in used" :key="g">
        <td class="num">{{ sides[0]!.grades[g] ?? 0 }}</td><th scope="row"><GradeIcon :grade="g" :size="21" /> {{ t(`grade.${g}`) }}</th><td class="num">{{ sides[1]!.grades[g] ?? 0 }}</td>
      </tr>
    </tbody>
  </table>
</template>

<style scoped>
.summary { width: 100%; border-collapse: collapse; table-layout: fixed; }
td, th { padding: 6px 4px; text-align: center; font-weight: 500; }
thead th { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 600; }
tbody tr { border-top: 1px solid var(--line); }
tbody th { color: var(--ink-2); font-size: 15px; }
tbody th svg { display: inline-block; vertical-align: -5px; margin-inline-end: 4px; }
.big td { font: 700 25px var(--display); padding-block: 10px; }
</style>
