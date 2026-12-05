/**
 * 一氣呵成的純邏輯：題目生成、走法判定、提示、計時與計分。
 * 不碰 DOM，方便用 Vitest 測試；畫面與輸入在 Game.vue。
 *
 * 格子用一維索引表示：index = row * cols + col。
 *
 * 生成方式：先隨機擺障礙（不相鄰、不放角落），確認空格連通、黑白格數相差不超過 1，
 * 再用「Warnsdorff 優先走出路少的格子」加回溯的深度優先搜尋，找一條走完所有空格的路線。
 * 每次嘗試都有步數上限，失敗就用 fork 出來的亂數重擺；所以同一個種子永遠得到同一題，
 * 而且每一題都附帶一組解答（提示與「跳過一題」會用到）。
 */
import type { Rng } from '../../core/rng'

export interface StageSpec {
  cols: number
  rows: number
  obstacles: number
}

export interface Puzzle {
  cols: number
  rows: number
  /** blocked[i] 為 true 代表這格是障礙。 */
  blocked: readonly boolean[]
  /** 起點。 */
  start: number
  /** 一條從起點走完所有空格的路線。 */
  solution: readonly number[]
  /** 要走過的格子數（含起點）。 */
  open: number
}

export type MoveKind = 'extend' | 'retract' | 'invalid'

export type Direction = 'up' | 'down' | 'left' | 'right'

export interface Hint {
  /** 目前的線保留前幾格還解得開（等於線長代表不必退回）。 */
  keep: number
  /** 從保留的位置接下去該走的格子。 */
  steps: number[]
}

/** 前五關的盤面；手機 375 寬時一格仍有 44px 以上，所以寬度最多 6 格。 */
const STAGES: readonly StageSpec[] = [
  { cols: 4, rows: 4, obstacles: 0 },
  { cols: 5, rows: 5, obstacles: 1 },
  { cols: 5, rows: 6, obstacles: 2 },
  { cols: 6, rows: 6, obstacles: 3 },
  { cols: 6, rows: 7, obstacles: 4 },
]
export const MAX_OBSTACLES = 6

const MAX_ATTEMPTS = 40
const STARTS_PER_LAYOUT = 4
const SEARCH_BUDGET = 4000
const HINT_BUDGET = 20000

/** 第 n 關的盤面大小與障礙數；第 6 關起盤面不再變大，障礙慢慢加到上限。 */
export function stageSpec(stage: number): StageSpec {
  const s = Math.max(1, Math.floor(stage))
  if (s <= STAGES.length) return { ...STAGES[s - 1]! }
  const last = STAGES[STAGES.length - 1]!
  const extra = Math.floor((s - STAGES.length + 1) / 2)
  return { cols: last.cols, rows: last.rows, obstacles: Math.min(MAX_OBSTACLES, last.obstacles + extra) }
}

/**
 * 每題的時間（毫秒）：10 秒加上每格 1.25 秒，4×4 剛好 30 秒；
 * 第 6 關起每關少 5%，最少剩 75%；「多一點時間」每層 +10 秒。
 */
export function timeLimitMs(stage: number, open: number, moreTimeStacks = 0): number {
  const base = 10 + open * 1.25
  const factor = stage > STAGES.length ? Math.max(0.75, 1 - 0.05 * (stage - STAGES.length)) : 1
  return Math.round(base * factor + 10 * Math.max(0, moreTimeStacks)) * 1000
}

/** 解開一題的分數：50 + 每格 5 分 + 每剩 1 秒 3 分。 */
export function solveScore(open: number, secondsLeft: number): number {
  return 50 + open * 5 + Math.max(0, Math.floor(secondsLeft)) * 3
}

// ── 格子 ─────────────────────────────────────────────

export function neighborsOf(cols: number, rows: number, cell: number): number[] {
  const r = Math.floor(cell / cols)
  const c = cell % cols
  const out: number[] = []
  if (r > 0) out.push(cell - cols)
  if (c < cols - 1) out.push(cell + 1)
  if (r < rows - 1) out.push(cell + cols)
  if (c > 0) out.push(cell - 1)
  return out
}

export function isAdjacent(cols: number, a: number, b: number): boolean {
  const dr = Math.abs(Math.floor(a / cols) - Math.floor(b / cols))
  const dc = Math.abs((a % cols) - (b % cols))
  return dr + dc === 1
}

/** 往某個方向走一格；出界回傳 null。 */
export function stepFrom(cols: number, rows: number, cell: number, dir: Direction): number | null {
  const r = Math.floor(cell / cols)
  const c = cell % cols
  if (dir === 'up') return r > 0 ? cell - cols : null
  if (dir === 'down') return r < rows - 1 ? cell + cols : null
  if (dir === 'left') return c > 0 ? cell - 1 : null
  return c < cols - 1 ? cell + 1 : null
}

/** 從 from 朝 to 前進一格的候選（差距大的方向優先）；拖太快跳格時用來補中間的格子。 */
export function stepsToward(cols: number, from: number, to: number): number[] {
  const dr = Math.floor(to / cols) - Math.floor(from / cols)
  const dc = (to % cols) - (from % cols)
  const vertical = dr === 0 ? null : from + Math.sign(dr) * cols
  const horizontal = dc === 0 ? null : from + Math.sign(dc)
  const order = Math.abs(dc) >= Math.abs(dr) ? [horizontal, vertical] : [vertical, horizontal]
  return order.filter((x): x is number => x !== null)
}

// ── 走法 ─────────────────────────────────────────────

/** 把 target 接到線尾會發生什麼：往前一格、退回上一格，或不能走。 */
export function classifyMove(puzzle: Puzzle, path: readonly number[], target: number): MoveKind {
  const { cols, rows, blocked } = puzzle
  if (!Number.isInteger(target) || target < 0 || target >= cols * rows) return 'invalid'
  const end = path[path.length - 1]
  if (end === undefined) return 'invalid'
  if (path.length >= 2 && target === path[path.length - 2]) return 'retract'
  if (blocked[target] || !isAdjacent(cols, end, target) || path.includes(target)) return 'invalid'
  return 'extend'
}

/** 線是否合法：從起點出發、每步相鄰、不重複、不踩障礙。 */
export function isValidPath(puzzle: Puzzle, path: readonly number[]): boolean {
  if (path[0] !== puzzle.start) return false
  const seen = new Set<number>()
  for (let i = 0; i < path.length; i++) {
    const cell = path[i]!
    if (cell < 0 || cell >= puzzle.cols * puzzle.rows || puzzle.blocked[cell] || seen.has(cell)) return false
    if (i > 0 && !isAdjacent(puzzle.cols, path[i - 1]!, cell)) return false
    seen.add(cell)
  }
  return true
}

export function isSolved(puzzle: Puzzle, path: readonly number[]): boolean {
  return path.length === puzzle.open && isValidPath(puzzle, path)
}

// ── 搜尋 ─────────────────────────────────────────────

function adjacency(cols: number, rows: number, blocked: readonly boolean[]): number[][] {
  return blocked.map((b, i) => (b ? [] : neighborsOf(cols, rows, i).filter((j) => !blocked[j])))
}

/**
 * 從 prefix 接下去，找一條走完 total 格的路線；找到回傳完整路線，找不到或超過步數上限回傳 null。
 * 候選順序用 Warnsdorff（剩下出路少的先走），平手時用亂數（生成題目）或格子編號（提示）決定。
 */
function completePath(
  adj: readonly number[][],
  blocked: readonly boolean[],
  total: number,
  prefix: readonly number[],
  budget: number,
  rng?: Rng,
): number[] | null {
  const n = adj.length
  const visited = new Uint8Array(n)
  for (const c of prefix) visited[c] = 1
  const path = prefix.slice()
  const queue = new Int32Array(n)
  const seen = new Uint8Array(n)
  let steps = 0
  let aborted = false

  const onward = (cell: number) => {
    let d = 0
    for (const x of adj[cell]!) if (!visited[x]) d++
    return d
  }

  // 剪枝：剩下的空格要連成一塊；出路只剩一條的格子只能當終點，最多一個。
  const viable = (): boolean => {
    const remaining = total - path.length
    if (remaining <= 0) return true
    const cur = path[path.length - 1]!
    let ends = 0
    let first = -1
    for (let u = 0; u < n; u++) {
      if (blocked[u] || visited[u]) continue
      if (first < 0) first = u
      let avail = 0
      for (const x of adj[u]!) if (!visited[x] || x === cur) avail++
      if (avail === 0) return false
      if (avail === 1 && ++ends > 1) return false
    }
    if (first < 0) return false
    seen.fill(0)
    let head = 0
    let tail = 0
    queue[tail++] = first
    seen[first] = 1
    while (head < tail) {
      const u = queue[head++]!
      for (const x of adj[u]!) {
        if (visited[x] || seen[x]) continue
        seen[x] = 1
        queue[tail++] = x
      }
    }
    return tail === remaining
  }

  const dfs = (): boolean => {
    if (path.length === total) return true
    if (++steps > budget) {
      aborted = true
      return false
    }
    if (!viable()) return false
    const cur = path[path.length - 1]!
    const options = adj[cur]!
      .filter((x) => !visited[x])
      .map((x) => ({ x, d: onward(x), k: rng ? rng.next() : x }))
      .sort((a, b) => a.d - b.d || a.k - b.k)
    for (const { x } of options) {
      visited[x] = 1
      path.push(x)
      if (dfs()) return true
      path.pop()
      visited[x] = 0
      if (aborted) return false
    }
    return false
  }

  if (prefix.length === 0) return null
  return dfs() ? path : null
}

// ── 生成 ─────────────────────────────────────────────

function isCorner(cols: number, rows: number, cell: number): boolean {
  const r = Math.floor(cell / cols)
  const c = cell % cols
  return (r === 0 || r === rows - 1) && (c === 0 || c === cols - 1)
}

/** 棋盤著色：(row + col) 為偶數算黑格。路線每走一步就換一次顏色。 */
function isDark(cols: number, cell: number): boolean {
  return (Math.floor(cell / cols) + (cell % cols)) % 2 === 0
}

/**
 * 隨機擺障礙：彼此不相鄰、不放角落；擺不滿就回傳 null。
 * 路線黑白交錯，剩下的空格黑白數量最多只能差 1，所以先算好要擋掉幾個黑格，照配額擺。
 */
function placeObstacles(spec: StageSpec, rng: Rng): boolean[] | null {
  const { cols, rows, obstacles } = spec
  const n = cols * rows
  const diff = Math.ceil(n / 2) - Math.floor(n / 2)
  // 擋掉 k 個黑格之後，黑白差 = diff + obstacles - 2k，要落在 -1..1
  const darkQuota = rng.int(
    Math.max(0, Math.ceil((diff + obstacles - 1) / 2)),
    Math.min(obstacles, Math.floor((diff + obstacles + 1) / 2)),
  )
  const blocked = new Array<boolean>(n).fill(false)
  let dark = 0
  let light = 0
  for (const cell of rng.shuffle([...blocked.keys()])) {
    if (dark + light >= obstacles) break
    if (isCorner(cols, rows, cell)) continue
    if (neighborsOf(cols, rows, cell).some((x) => blocked[x])) continue
    if (isDark(cols, cell)) {
      if (dark >= darkQuota) continue
      dark++
    } else {
      if (light >= obstacles - darkQuota) continue
      light++
    }
    blocked[cell] = true
  }
  return dark + light === obstacles ? blocked : null
}

function isConnected(adj: readonly number[][], blocked: readonly boolean[]): boolean {
  const first = blocked.indexOf(false)
  if (first < 0) return false
  const seen = new Set([first])
  const stack = [first]
  while (stack.length) {
    for (const x of adj[stack.pop()!]!) {
      if (seen.has(x)) continue
      seen.add(x)
      stack.push(x)
    }
  }
  return seen.size === blocked.filter((b) => !b).length
}

/**
 * 替一組障礙找起點與解答。
 * 路線黑白交錯：黑白一樣多時兩端一黑一白；差一格時兩端都是多的那色。
 * 只有一個鄰居的格子（死路）一定是路線的一端，用來縮小起點的範圍。
 */
function solveLayout(spec: StageSpec, blocked: boolean[], rng: Rng): Puzzle | null {
  const { cols, rows } = spec
  const adj = adjacency(cols, rows, blocked)
  if (!isConnected(adj, blocked)) return null
  const open = [...blocked.keys()].filter((i) => !blocked[i])
  const dark = open.filter((i) => isDark(cols, i)).length
  const light = open.length - dark
  if (Math.abs(dark - light) > 1) return null

  const majorityDark = dark > light
  const endOk = (cell: number) => dark === light || isDark(cols, cell) === majorityDark
  const pairOk = (a: number, b: number) =>
    a !== b && (dark === light ? isDark(cols, a) !== isDark(cols, b) : endOk(a) && endOk(b))

  const deadEnds = open.filter((c) => adj[c]!.length === 1)
  let pool: number[]
  if (deadEnds.length > 2) return null
  if (deadEnds.length === 2) {
    if (!pairOk(deadEnds[0]!, deadEnds[1]!)) return null
    pool = deadEnds
  } else if (deadEnds.length === 1) {
    const end = deadEnds[0]!
    if (!endOk(end)) return null
    pool = open.filter((c) => c === end || pairOk(c, end))
  } else {
    pool = open.filter(endOk)
  }
  for (const start of rng.shuffle(pool).slice(0, STARTS_PER_LAYOUT)) {
    const solution = completePath(adj, blocked, open.length, [start], SEARCH_BUDGET, rng)
    if (solution) return { cols, rows, blocked, start, solution, open: open.length }
  }
  return null
}

/** 保底：蛇行走完整個盤面，取前面需要的格數，剩下的當障礙。一定解得開。 */
function snakeFallback(spec: StageSpec): Puzzle {
  const { cols, rows } = spec
  const open = cols * rows - spec.obstacles
  const order: number[] = []
  for (let r = 0; r < rows; r++) {
    for (let k = 0; k < cols; k++) order.push(r * cols + (r % 2 === 0 ? k : cols - 1 - k))
  }
  const solution = order.slice(0, open)
  const blocked = new Array<boolean>(cols * rows).fill(true)
  for (const c of solution) blocked[c] = false
  return { cols, rows, blocked, start: solution[0]!, solution, open }
}

/** 依盤面規格生成一題；同一個 rng 種子永遠得到同一題。 */
export function generateFromSpec(spec: StageSpec, rng: Rng): Puzzle {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const r = rng.fork(`try/${attempt}`)
    const blocked = placeObstacles(spec, r)
    if (!blocked) continue
    const puzzle = solveLayout(spec, blocked, r)
    if (puzzle) return puzzle
  }
  return snakeFallback(spec)
}

export function generatePuzzle(stage: number, rng: Rng): Puzzle {
  return generateFromSpec(stageSpec(stage), rng)
}

// ── 提示 ─────────────────────────────────────────────

/**
 * 找出目前的線最長還能保留到哪裡（之後仍解得開），以及從那裡接下去的 count 步。
 * 和內建解答相同的前綴一定解得開；更長的前綴用搜尋確認（越長越難接，所以可以二分）。
 */
export function findHint(puzzle: Puzzle, path: readonly number[], count = 3, budget = HINT_BUDGET): Hint {
  const { cols, rows, blocked, solution, open } = puzzle
  let matched = 0
  while (matched < path.length && path[matched] === solution[matched]) matched++
  matched = Math.max(1, matched)
  let best: Hint = { keep: matched, steps: solution.slice(matched) }

  if (path.length > matched && isValidPath(puzzle, path)) {
    const adj = adjacency(cols, rows, blocked)
    const restAfter = (k: number) => completePath(adj, blocked, open, path.slice(0, k), budget)?.slice(k) ?? null
    const whole = restAfter(path.length)
    if (whole) {
      best = { keep: path.length, steps: whole }
    } else {
      let lo = matched
      let hi = path.length
      while (hi - lo > 1) {
        const mid = (lo + hi) >> 1
        const rest = restAfter(mid)
        if (rest) {
          lo = mid
          best = { keep: mid, steps: rest }
        } else {
          hi = mid
        }
      }
    }
  }
  return { keep: best.keep, steps: best.steps.slice(0, count) }
}
