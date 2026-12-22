import { computed, onScopeDispose, reactive, ref } from 'vue'
import type { Arrow } from '@/components/ChessBoard.vue'
import type { Mood } from '@/components/CoachFigure.vue'
import type { Lesson, LessonStep } from '@/content/lessons'
import { freeMoves, line, play, puzzles, START_FEN } from '@/core/chess'
import { engine } from '@/core/engine'
import type { Color, Ply, Puzzle } from '@/core/types'
import { number, pick, t, tn, type Localized } from '@/i18n'
import { useProfile } from '@/stores/profile'
import { useStudy } from '@/stores/study'
import { arrow, boardOf, pieces, turnOf } from './board'
import { skillsOf } from './skills'
import { moveSound, sound } from './sound'
import { usePlayout } from './usePlayout'
import { usePuzzle } from './usePuzzle'

type Of<T extends LessonStep['type']> = Extract<LessonStep, { type: T }>
export const isExercise = (step: LessonStep) => step.type !== 'text' && step.type !== 'demo'

/** Runs the steps of a lesson on one board. */
export function useLesson(lesson: Lesson, from = 0) {
  const profile = useProfile()
  const study = useStudy()

  const index = ref(-1)
  const finished = ref(false)
  /** First-attempt result of each exercise, by step. */
  const results = reactive<Record<number, boolean>>({})
  const s = reactive({
    ready: false, // the step is done, the learner may go on
    fen: START_FEN,
    last: null as string | null,
    orientation: 'white' as Color,
    movable: null as Color | null,
    pick: false,
    free: undefined as Record<string, string[]> | undefined,
    marks: {} as Record<string, string>,
    arrows: [] as Arrow[],
    say: (() => '') as () => string,
    mood: 'calm' as Mood,
    slips: 0,
    /** After a wrong move: the position stays until the learner tries again. */
    wrong: false,
    hinted: false,
    found: [] as string[],
    moves: 0,
    chosen: [] as number[],
    count: 0,
    error: '',
  })
  const step = computed<LessonStep | undefined>(() => lesson.steps[index.value])
  const text = computed(() => s.say())
  const tell = (value: Localized | (() => string) | undefined, mood: Mood = 'calm') => {
    s.say = typeof value === 'function' ? value : () => (value ? pick(value) : '')
    s.mood = mood
  }

  let timer: ReturnType<typeof setTimeout> | undefined
  const later = (ms: number, fn: () => void) => {
    clearTimeout(timer)
    timer = setTimeout(fn, ms)
  }
  onScopeDispose(() => clearTimeout(timer))

  const playout = usePlayout((won, clean) => {
    if (step.value?.type !== 'play' || !won) return
    if (!clean) s.slips++
    complete()
  })
  let queue: Puzzle[] = []
  const puzzle = usePuzzle({
    onResult(solved, p) {
      profile.puzzleResult(p.rating, solved, skillsOf(p.themes))
      profile.record({ puzzles: 1, solved: solved ? 1 : 0 })
      if (!solved) {
        s.slips++
        study.add({ id: p.id, kind: 'puzzle', rating: p.rating })
      }
      void puzzles().then((l) => l.markSeen([p.id]))
    },
    onFinish() {
      s.count++
      if (queue.length) return
      // One miss in a set still counts as a success.
      if (s.slips === 1) s.slips = 0
      complete()
    },
  })

  let demo: { ply: Ply; note?: Localized; arrows?: Arrow[] }[] = []
  const at = ref(0)
  let solution: Ply[] = []

  function complete() {
    if (step.value && isExercise(step.value)) results[index.value] ??= s.slips === 0 && !s.hinted
    s.ready = true
    s.movable = null
    s.pick = false
    s.wrong = false
    if (step.value && isExercise(step.value) && step.value.type !== 'practice' && step.value.type !== 'play') sound('success')
  }

  function open(i: number) {
    clearTimeout(timer)
    index.value = i
    const next = lesson.steps[i]!
    const fen = 'fen' in next && next.fen ? next.fen : undefined
    Object.assign(s, {
      ready: false, last: null, movable: null, pick: false, free: undefined, arrows: [], marks: {}, slips: 0, wrong: false, hinted: false,
      found: [], moves: 0, chosen: [], count: 0, error: '',
    })
    if (fen) s.fen = fen
    if (fen) s.orientation = next.type === 'move' ? turnOf(fen) : 'flip' in next && next.flip ? 'black' : 'white'
    if ('arrows' in next && next.arrows) s.arrows = next.arrows.map(arrow)
    if ('squares' in next && next.squares) s.marks = Object.fromEntries(next.squares.map((q) => [q, 'hl-focus']))
    starters[next.type](next as never)
    window.scrollTo({ top: 0 })
    const saved = study.lessons[lesson.id]
    study.saveLesson({ id: lesson.id, step: i, steps: lesson.steps.length, score: saved?.score ?? 0, done: null })
  }

  const starters: { [K in LessonStep['type']]: (step: Of<K>) => void } = {
    text(x) {
      tell(x.text)
      s.ready = true
    },
    demo(x) {
      demo = line(x.fen, x.moves.map((m) => m.uci).join(' ')).map((ply, i) => ({
        ply, note: x.moves[i]!.note, arrows: x.moves[i]!.arrows?.map(arrow),
      }))
      at.value = 0
      if (x.intro) tell(x.intro)
      else later(500, forward)
    },
    move(x) {
      solution = line(x.fen, x.solution.join(' '))
      at.value = 0
      s.movable = turnOf(x.fen)
      tell(x.prompt, 'think')
    },
    quiz(x) {
      tell(x.question, 'think')
    },
    squares(x) {
      s.pick = true
      tell(x.question, 'think')
    },
    collect(x) {
      tell(x.text)
      setFree(x, x.piece)
    },
    play(x) {
      playout.load(x.fen, x.goal)
      tell(x.text)
    },
    practice(x) {
      tell(x.text ?? (() => t('lesson.practice')), 'think')
      puzzles()
        .then((library) => library.pick(x.rating, x.themes, x.count))
        .then((list) => {
          queue = list
          nextPuzzle()
        })
        .catch((error) => (s.error = String(error)))
    },
  }

  // --- demos -----------------------------------------------------------------
  /** Plays on to the next move that has something to say. */
  function forward() {
    const item = demo[at.value]
    if (!item) return
    at.value++
    s.fen = item.ply.fen
    s.last = item.ply.uci
    s.arrows = item.arrows ?? []
    moveSound(item.ply)
    if (item.note) tell(item.note)
    if (at.value >= demo.length) complete()
    else if (!item.note) later(750, forward)
  }
  function replay() {
    const x = step.value as Of<'demo'>
    Object.assign(s, { fen: x.fen, last: null, arrows: (x.arrows ?? []).map(arrow), ready: false })
    at.value = 0
    if (x.intro) tell(x.intro)
    else later(500, forward)
  }

  // --- moves -------------------------------------------------------------------
  let before = { fen: '', last: null as string | null }
  async function answer(uci: string) {
    const x = step.value as Of<'move'>
    const expected = solution[at.value]
    if (!expected || s.wrong) return
    const played = play(s.fen, uci).ply
    before = { fen: s.fen, last: s.last }
    s.fen = played.fen
    s.last = uci
    s.arrows = []
    s.marks = {}
    moveSound(played)
    const alternative = at.value === 0 && !!x.alts?.includes(uci)
    if (uci !== expected.uci && !alternative && played.status !== 'checkmate') {
      s.slips++
      s.wrong = true
      s.marks = { [uci.slice(2, 4)]: 'hl-bad' }
      sound('fail')
      tell(() => t('lesson.notThis'), 'worried')
      if (x.told || played.status) return
      // Shows what the move allows, if the engine is at hand.
      const shown = played.fen
      const found = await engine().search({ fen: shown, movetime: 350 }).catch(() => null)
      const reply = found?.lines[0]?.pv.split(' ')[0]
      if (!reply || s.fen !== shown || !s.wrong) return
      const answerPly = line(shown, reply)[0]!
      s.arrows = [{ from: answerPly.from, to: answerPly.to, brush: 'red' }]
      tell(() => t('lesson.refuted', { move: played.san, reply: answerPly.san }), 'worried')
      return
    }
    at.value++
    if (alternative || played.status === 'checkmate' || at.value >= solution.length) {
      s.marks = { [uci.slice(2, 4)]: 'hl-good' }
      tell(x.success, 'happy')
      complete()
      return
    }
    s.movable = null
    tell(() => t('lesson.goOn'), 'happy')
    later(480, () => {
      const reply = solution[at.value++]!
      s.fen = reply.fen
      s.last = reply.uci
      s.movable = turnOf(reply.fen)
      moveSound(reply)
    })
  }
  function retry() {
    const x = step.value as Of<'move'>
    Object.assign(s, before, { wrong: false, arrows: [], marks: {} })
    tell(x.prompt, 'think')
  }
  function hint() {
    const x = step.value
    if (x?.type === 'play') return void playout.hint()
    if (x?.type === 'practice') return puzzle.hint()
    if (x?.type !== 'move') return
    if (s.wrong) retry()
    const next = solution[at.value]!
    // First the written hint or the piece, then the move itself.
    if (!s.hinted) {
      s.hinted = true
      s.marks = { [next.from]: 'hl-focus' }
      if (x.hint && at.value === 0) tell(x.hint, 'think')
      else tell(() => t('puzzle.hint1'), 'think')
    } else {
      s.arrows = [{ from: next.from, to: next.to, brush: 'yellow' }]
      tell(() => t('puzzle.hint2'), 'think')
    }
  }

  // --- quizzes, squares, stars ---------------------------------------------------
  function choose(i: number) {
    const x = step.value as Of<'quiz'>
    const option = x.options[i]!
    if (s.ready || s.chosen.includes(i)) return
    s.chosen.push(i)
    if (option.correct) {
      const why = option.why ?? x.options.find((o) => o.why)?.why
      tell(why ?? (() => t('puzzle.right')), 'happy')
      complete()
    } else {
      s.slips++
      sound('fail')
      if (option.why) tell(option.why, 'worried')
      else tell(() => t('lesson.wrongOption'), 'worried')
    }
  }
  function square(name: string) {
    const x = step.value as Of<'squares'>
    if (!s.pick || s.found.includes(name)) return
    if (x.answer.includes(name)) {
      s.found.push(name)
      s.marks = { ...s.marks, [name]: 'hl-good' }
      sound('tick')
      if (s.found.length === x.answer.length) {
        tell(x.why ?? (() => t('puzzle.right')), 'happy')
        complete()
      }
    } else {
      s.slips++
      sound('fail')
      s.marks = { ...s.marks, [name]: 'hl-bad' }
      later(700, () => {
        const { [name]: _gone, ...rest } = s.marks
        s.marks = rest
      })
    }
  }
  function setFree(x: Of<'collect'>, where: string) {
    const board = s.fen.split(' ')[0]!
    s.movable = 'white'
    s.free = { [where]: freeMoves(board, where).filter((to) => !pieces(board).has(to)) }
    s.marks = Object.fromEntries(x.targets.filter((q) => !s.found.includes(q)).map((q) => [q, 'hl-star']))
  }
  function collect(uci: string) {
    const x = step.value as Of<'collect'>
    const [a, b] = [uci.slice(0, 2), uci.slice(2, 4)]
    const map = pieces(s.fen)
    map.set(b, map.get(a)!)
    map.delete(a)
    s.fen = `${boardOf(map)} w - - 0 1`
    s.last = uci
    s.moves++
    if (x.targets.includes(b) && !s.found.includes(b)) {
      s.found.push(b)
      sound('tick')
    } else sound('move')
    if (s.found.length === x.targets.length) {
      s.marks = {}
      if (s.moves > x.par) s.slips = 1
      const n = s.moves
      tell(() => (n <= x.par ? t('lesson.perfectPath', { n: number(n) }) : tn('lesson.shorterPath', x.par)), n <= x.par ? 'happy' : 'calm')
      complete()
    } else setFree(x, b)
  }
  function restartStep() {
    if (index.value >= 0) open(index.value)
  }

  // --- puzzles -------------------------------------------------------------------
  function nextPuzzle() {
    const p = queue.shift()
    if (p) puzzle.load(p)
    else complete()
  }

  function move(uci: string) {
    const type = step.value?.type
    if (type === 'move') void answer(uci)
    else if (type === 'collect') collect(uci)
    else if (type === 'play') void playout.move(uci)
    else if (type === 'practice') puzzle.move(uci)
  }

  const score = computed(() => {
    const list = Object.values(results)
    return list.length ? list.filter(Boolean).length / list.length : 1
  })

  function next() {
    if (!s.ready) return
    if (index.value + 1 < lesson.steps.length) return open(index.value + 1)
    finished.value = true
    study.saveLesson({ id: lesson.id, step: 0, steps: lesson.steps.length, score: score.value, done: Date.now() })
    profile.record({ lessons: 1 }, 'lesson')
    sound('fanfare')
  }
  function back() {
    if (index.value > 0) open(index.value - 1)
  }

  open(Math.min(from, lesson.steps.length - 1))
  return {
    lesson, state: s, index, step, text, finished, results, score, at,
    playout, puzzle, move, square, choose, forward, replay, retry, hint, next, back, nextPuzzle, restartStep,
  }
}
