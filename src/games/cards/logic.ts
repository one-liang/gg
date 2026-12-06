/**
 * 翻牌配對的純邏輯：盤面大小、發牌、翻牌判定、翻錯上限、計分與排版。
 * 這裡不碰 DOM、不碰動畫，方便用 Vitest 測試；Game.vue 只負責畫面與時間。
 */
import type { Rng } from '../../core/rng'

/** 牌面圖案的代號。順序固定：改了順序，同一個種子發出來的牌就會不一樣。 */
export const FACES = [
  'heart',
  'star',
  'moon',
  'sun',
  'bolt',
  'drop',
  'leaf',
  'flower',
  'crown',
  'cloud',
  'triangle',
  'square',
  'diamond',
  'ring',
  'plus',
] as const

export type Face = (typeof FACES)[number]

export interface BoardSize {
  cols: number
  rows: number
}

/** 每一關的盤面（直式手機友善）；超過最後一關就停在最大的盤面。 */
export const BOARD_SIZES: readonly BoardSize[] = [
  { cols: 3, rows: 4 }, // 6 組
  { cols: 4, rows: 4 }, // 8 組
  { cols: 4, rows: 5 }, // 10 組
  { cols: 4, rows: 6 }, // 12 組
  { cols: 5, rows: 6 }, // 15 組
]

/** 「多一次機會」每層增加的翻錯次數。 */
export const ALLOWANCE_PER_STACK = 2
/** 盤面封頂之後，每多一關翻錯上限少 1，最低到這個數字（不含強化卡）。 */
export const MIN_BASE_LIMIT = 4
/** 「偷看」每層亮牌幾秒。 */
export const PEEK_SECONDS_PER_STACK = 1
/** 配對成功的基本分。 */
export const BASE_POINTS = 10
/** 連擊加成最多算到第幾次連擊之後（連擊 1 沒有加成，所以最多加 6 級）。 */
export const COMBO_CAP = 6

export function boardSize(stage: number): BoardSize {
  const index = Math.min(Math.max(1, Math.floor(stage)), BOARD_SIZES.length) - 1
  return BOARD_SIZES[index]!
}

export function pairsOf(size: BoardSize): number {
  return (size.cols * size.rows) / 2
}

/**
 * 一盤最多可以翻錯幾次（超過才扣心）。
 * 基本值是「組數 / 2（無條件進位）+ 2」；盤面封頂後每關少 1，最低 MIN_BASE_LIMIT；
 * 再加上「多一次機會」每層 +2。
 */
export function mistakeLimit(pairs: number, stage: number, allowanceStacks = 0): number {
  const base = Math.ceil(pairs / 2) + 2
  const tighten = Math.max(0, Math.floor(stage) - BOARD_SIZES.length)
  return Math.max(MIN_BASE_LIMIT, base - tighten) + ALLOWANCE_PER_STACK * Math.max(0, allowanceStacks)
}

/** 每一級連擊加多少分：沒有「連擊加成」是 5，每層 +3。 */
export function comboStep(streakStacks = 0): number {
  return 5 + 3 * Math.max(0, streakStacks)
}

/** 配對成功的分數；combo 是回報 hit 之後的連擊數（第一次配對是 1）。 */
export function matchPoints(combo: number, streakStacks = 0): number {
  const level = Math.min(Math.max(0, Math.floor(combo) - 1), COMBO_CAP)
  return BASE_POINTS + comboStep(streakStacks) * level
}

export function peekSeconds(peekStacks: number): number {
  return PEEK_SECONDS_PER_STACK * Math.max(0, peekStacks)
}

export interface Deal extends BoardSize {
  pairs: number
  /** 依列優先排好的牌面，長度 = cols × rows，每個圖案剛好兩張。 */
  faces: Face[]
}

/** 發一盤牌：從圖案中不重複地抽出需要的組數，每組兩張，洗牌。 */
export function dealBoard(rng: Rng, stage: number): Deal {
  const size = boardSize(stage)
  const pairs = pairsOf(size)
  if (pairs > FACES.length) throw new RangeError(`圖案不夠：需要 ${pairs} 種，只有 ${FACES.length} 種`)
  const picked = rng.sample(FACES, pairs)
  return { ...size, pairs, faces: rng.shuffle([...picked, ...picked]) }
}

export type CardState = 'hidden' | 'open' | 'matched'

export interface Board extends Deal {
  states: CardState[]
  /** 目前翻開、還沒配對的牌（最多兩張）。 */
  open: number[]
  /** 已配好的組數。 */
  matched: number
  /** 這一輪已經翻錯幾次（扣心後歸零）。 */
  mistakes: number
  limit: number
}

export function createBoard(deal: Deal, limit: number): Board {
  return {
    ...deal,
    faces: deal.faces.slice(),
    states: deal.faces.map((): CardState => 'hidden'),
    open: [],
    matched: 0,
    mistakes: 0,
    limit,
  }
}

export function mistakesLeft(board: Board): number {
  return Math.max(0, board.limit - board.mistakes)
}

export function isCleared(board: Board): boolean {
  return board.matched >= board.pairs
}

/** 「自動配對」：隨機挑一組還沒配的牌直接配好，回傳兩張牌的位置。 */
export function autoMatch(board: Board, rng: Rng): [number, number] | null {
  const remaining = FACES.filter((face) =>
    board.faces.some((f, i) => f === face && board.states[i] === 'hidden'),
  )
  if (remaining.length === 0 || board.matched >= board.pairs - 1) return null
  const face = rng.pick(remaining)
  const pair = board.faces.flatMap((f, i) => (f === face ? [i] : [])) as [number, number]
  for (const i of pair) board.states[i] = 'matched'
  board.matched += 1
  return pair
}

export type FlipResult =
  | { kind: 'ignored' }
  | { kind: 'first'; index: number }
  | { kind: 'match'; pair: [number, number]; cleared: boolean }
  | { kind: 'mismatch'; pair: [number, number]; heartLost: boolean }

/**
 * 翻一張牌。蓋著的牌才能翻；已經有兩張翻開（翻錯還沒蓋回去）時忽略。
 * 翻錯會累加次數；超過上限就回報扣心並把次數歸零，這一盤繼續。
 */
export function flipCard(board: Board, index: number): FlipResult {
  if (index < 0 || index >= board.faces.length) return { kind: 'ignored' }
  if (board.states[index] !== 'hidden' || board.open.length >= 2) return { kind: 'ignored' }
  board.states[index] = 'open'
  if (board.open.length === 0) {
    board.open = [index]
    return { kind: 'first', index }
  }
  const first = board.open[0]!
  const pair: [number, number] = [first, index]
  if (board.faces[first] === board.faces[index]) {
    board.states[first] = 'matched'
    board.states[index] = 'matched'
    board.open = []
    board.matched += 1
    return { kind: 'match', pair, cleared: isCleared(board) }
  }
  board.open = pair
  board.mistakes += 1
  const heartLost = board.mistakes > board.limit
  if (heartLost) board.mistakes = 0
  return { kind: 'mismatch', pair, heartLost }
}

/** 把翻錯的兩張蓋回去，回傳被蓋回的位置。 */
export function coverOpen(board: Board): number[] {
  const covered = board.open.filter((i) => board.states[i] === 'open')
  for (const i of covered) board.states[i] = 'hidden'
  board.open = []
  return covered
}

export interface CardBox {
  width: number
  height: number
}

/** 在可用空間裡放下 cols × rows 張牌，回傳每張牌的大小（整數像素，寬高比固定）。 */
export function fitCards(
  width: number,
  height: number,
  cols: number,
  rows: number,
  gap: number,
  aspect: number,
  maxWidth: number,
): CardBox {
  const byWidth = (width - gap * (cols - 1)) / cols
  const byHeight = ((height - gap * (rows - 1)) / rows) * aspect
  const w = Math.max(0, Math.floor(Math.min(byWidth, byHeight, maxWidth)))
  return { width: w, height: Math.floor(w / aspect) }
}

/** 方向鍵移動焦點（不繞回）；不是移動鍵時回傳原位置。 */
export function moveFocus(index: number, key: string, cols: number, total: number): number {
  const row = Math.floor(index / cols)
  const col = index % cols
  let next = index
  switch (key) {
    case 'ArrowLeft':
      next = col > 0 ? index - 1 : index
      break
    case 'ArrowRight':
      next = col < cols - 1 && index + 1 < total ? index + 1 : index
      break
    case 'ArrowUp':
      next = row > 0 ? index - cols : index
      break
    case 'ArrowDown':
      next = index + cols < total ? index + cols : index
      break
    case 'Home':
      next = row * cols
      break
    case 'End':
      next = Math.min(total - 1, row * cols + cols - 1)
      break
  }
  return next
}
