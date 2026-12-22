<script setup lang="ts">
import type { PuzzleRun } from '@/lib/usePuzzle'
import ChessBoard from './ChessBoard.vue'

defineProps<{ run: PuzzleRun }>()
const EMPTY = '8/8/8/8/8/8/8/8 w - - 0 1'
</script>

<template>
  <ChessBoard
    :fen="run.state.fen || EMPTY" :orientation="run.state.orientation" :last-move="run.state.last"
    :movable="run.state.phase === 'solve' ? run.solver.value : null" :marks="run.marks.value" :arrows="run.arrows.value" @move="run.move"
  />
</template>
