<script setup lang="ts">
import { computed, ref } from 'vue'
import ChessBoard from '@/components/ChessBoard.vue'
import RichText from '@/components/RichText.vue'
import { GLOSSARY, GROUPS, type Term } from '@/content/glossary'
import { locale, t } from '@/i18n'
import { arrow } from '@/lib/board'

const query = ref('')
const at = computed(() => ({ en: 0, fr: 1, ar: 2 })[locale.value])
// Accents and Arabic vowel signs do not matter for a search.
const plain = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f\u064b-\u0652]/g, '').replace(/[أإآ]/g, 'ا').toLowerCase()
const found = computed(() => {
  const q = plain(query.value.trim())
  return GLOSSARY.filter((x) => !q || x.name.some((n) => plain(n).includes(q)) || plain(x.text[at.value]).includes(q))
})
const groups = computed(() => (Object.keys(GROUPS) as Term['group'][]).map((g) => ({ g, list: found.value.filter((x) => x.group === g).sort((a, b) => a.name[at.value].localeCompare(b.name[at.value], locale.value)) })).filter((x) => x.list.length))
const open = ref<Term | null>(null)
/** The word in the other two languages, for anyone who reads foreign books. */
const others = (x: Term) => [...new Set(x.name.filter((n, i) => i !== at.value && n !== x.name[at.value]))]
</script>

<template>
  <div class="page">
    <header class="page-head"><div><h1>{{ t('tools.glossary') }}</h1><p>{{ t('tools.glossaryText') }}</p></div><input v-model="query" class="input" type="search" :placeholder="t('dict.search')" :aria-label="t('dict.search')" /></header>
    <p v-if="!found.length" class="muted">{{ t('dict.none') }}</p>
    <section v-for="{ g, list } in groups" :key="g">
      <h2>{{ GROUPS[g][at] }}</h2>
      <dl>
        <div v-for="x in list" :key="x.name[0]" :class="{ open: open === x }">
          <dt><button v-if="x.fen" :aria-expanded="open === x" @click="open = open === x ? null : x">{{ x.name[at] }}</button><template v-else>{{ x.name[at] }}</template><small><bdi v-for="o in others(x)" :key="o">{{ o }}</bdi></small></dt>
          <dd><RichText :text="x.text[at]" /></dd>
          <div v-if="open === x && x.fen" class="show"><ChessBoard :fen="x.fen" :arrows="x.arrows?.map(arrow)" :label="x.name[at]" /></div>
        </div>
      </dl>
    </section>
  </div>
</template>

<style scoped>
.page-head .input { width: min(100%, 300px); }
section { margin-top: 26px; }
h2 { font-size: 23px; margin-bottom: 10px; color: var(--glaze); }
dl { margin: 0; columns: 2 420px; column-gap: 14px; }
dl > div { break-inside: avoid; background: var(--panel); border-radius: 15px; padding: 14px 18px; margin-bottom: 10px; }
dt { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 12px; font: 700 18.5px/1.4 var(--display); }
dt button { font: inherit; text-decoration: underline; text-decoration-color: var(--clay); text-decoration-thickness: 3px; text-underline-offset: 5px; min-height: 36px; text-align: start; }
dt button:hover { color: var(--clay); }
dt small { display: flex; flex-wrap: wrap; gap: 0 12px; font: 400 14px var(--body, inherit); color: var(--ink-3); }
dd { margin: 4px 0 0; color: var(--ink-2); }
.show { max-width: 300px; margin: 12px 0 4px; }
</style>
