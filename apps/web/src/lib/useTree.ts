import { computed, reactive, ref, shallowRef } from 'vue'
import { info, isThreefold, parsePgn, play, START_FEN, writePgn, type WritableNode } from '@/core/chess'
import type { GameNode, ParsedGame, Ply } from '@/core/types'
import { moveSound } from './sound'

export interface TreeNode {
  id: number
  parent: number
  children: number[]
  /** Null only for the root. */
  ply: Ply | null
  fen: string
  depth: number
  comment?: string
  nags?: number[]
  shapes?: string[]
}

/** A game with variations and a current position. */
export function useTree(startFen = START_FEN) {
  const nodes = reactive(new Map<number, TreeNode>())
  const at = ref(0)
  const headers = shallowRef<Record<string, string>>({})
  const result = ref('*')
  let counter = 0

  function reset(fen = START_FEN, tags: Record<string, string> = {}) {
    const clean = info(fen).fen
    nodes.clear()
    counter = 0
    nodes.set(0, { id: 0, parent: -1, children: [], ply: null, fen: clean, depth: 0 })
    at.value = 0
    headers.value = tags
    result.value = '*'
  }
  reset(startFen)

  const node = (id: number) => nodes.get(id)!
  const current = computed(() => nodes.get(at.value)!)
  const position = computed(() => info(current.value.fen))
  const start = computed(() => nodes.get(0)!.fen)

  function attach(parent: number, ply: Ply, extra: Partial<TreeNode> = {}): number {
    const p = node(parent)
    const twin = p.children.find((c) => node(c).ply!.uci === ply.uci)
    if (twin !== undefined) return twin
    const id = ++counter
    nodes.set(id, { id, parent, children: [], ply, fen: ply.fen, depth: p.depth + 1, ...extra })
    p.children.push(id)
    return id
  }

  /** Plays a move from the current position, creating a variation if needed. */
  function move(uci: string, quiet = false): boolean {
    let ply: Ply
    try {
      ply = play(current.value.fen, uci).ply
    } catch {
      return false
    }
    at.value = attach(at.value, ply)
    if (!quiet) moveSound(ply)
    return true
  }

  function load(game: ParsedGame) {
    reset(game.start_fen, game.headers)
    result.value = game.result
    if (game.comment) node(0).comment = game.comment
    const walk = (parent: number, list: GameNode[]) => {
      for (const n of list) {
        const { children, comment, nags, shapes, clock: _c, eval_cp: _e, eval_mate: _m, ...ply } = n
        walk(attach(parent, ply, { comment, nags, shapes }), children)
      }
    }
    walk(0, game.moves)
  }

  function loadPgn(text: string): boolean {
    const [game] = parsePgn(text)
    if (!game || (!game.moves.length && !game.headers.FEN)) return false
    load(game)
    return true
  }

  const go = (id: number) => {
    if (!nodes.has(id) || id === at.value) return
    const forward = node(id).parent === at.value
    at.value = id
    if (forward) moveSound(node(id).ply!)
  }
  const forward = () => current.value.children[0] !== undefined && go(current.value.children[0])
  const back = () => current.value.parent >= 0 && go(current.value.parent)
  const first = () => go(0)
  function last() {
    let n = current.value
    while (n.children[0] !== undefined) n = node(n.children[0])
    at.value = n.id
  }

  /** Nodes from the first move to the given one. */
  function path(id = at.value): TreeNode[] {
    const out: TreeNode[] = []
    for (let n = node(id); n.ply; n = node(n.parent)) out.unshift(n)
    return out
  }
  const mainline = computed(() => {
    const out: TreeNode[] = []
    for (let n = nodes.get(0)!; n.children[0] !== undefined; ) out.push((n = node(n.children[0])))
    return out
  })
  const fens = computed(() => [start.value, ...path().map((n) => n.fen)])
  const threefold = computed(() => isThreefold(fens.value))

  function remove(id: number) {
    if (!id) return
    const target = node(id)
    if (path().some((n) => n.id === id)) at.value = target.parent
    const drop = (x: number) => {
      node(x).children.forEach(drop)
      nodes.delete(x)
    }
    const parent = node(target.parent)
    parent.children = parent.children.filter((c) => c !== id)
    drop(id)
  }

  /** Makes the variation through this node the first choice at each branch. */
  function promote(id: number) {
    for (const n of path(id)) {
      const parent = node(n.parent)
      parent.children = [n.id, ...parent.children.filter((c) => c !== n.id)]
    }
  }

  function pgn(): string {
    const build = (ids: number[]): WritableNode[] =>
      ids.map((id) => {
        const n = node(id)
        return { san: n.ply!.san, comment: n.comment ?? null, nags: n.nags ?? [], children: build(n.children) }
      })
    return writePgn({ headers: headers.value, start_fen: start.value, moves: build(node(0).children), result: result.value })
  }

  return {
    nodes, at, headers, result, current, position, start, fens, threefold, mainline,
    reset, move, load, loadPgn, go, forward, back, first, last, path, remove, promote, pgn, node,
  }
}
export type Tree = ReturnType<typeof useTree>
