/**
 * 神機妙算的純邏輯：依關卡出題、做出「看起來很像對」的錯誤答案、倒數秒數與計分。
 * 這裡不碰畫面與計時器，方便用 Vitest 驗證；所有亂數都從傳進來的 Rng 取，
 * 同一個種子、同一關永遠出一樣的 8 題。
 */
import type { Rng } from '../../core/rng'

/** 畫面上直接顯示的運算子（減號用真正的減號 U+2212）。 */
export type Op = '+' | '−' | '×' | '÷'
export type Token = number | Op

/**
 * 錯誤答案的來源：
 * - offset：差一點（±1、±2，兩位數以上還有 ±10 的進位錯）
 * - swap：個位和十位寫反（42 → 24）
 * - table：乘法背錯一格（7 × 6 寫成 7 × 7 或 8 × 6 的答案）
 * - operator：看錯運算子（8 + 5 算成 8 − 5）
 * - precedence：忘了先乘除後加減（3 + 4 × 5 算成 35）
 */
export type WrongKind = 'offset' | 'swap' | 'table' | 'operator' | 'precedence'

export interface Question {
  /** 等號左邊的算式，數字與運算子交錯，例如 [7, '×', 6]。 */
  tokens: Token[]
  /** 正確結果。 */
  answer: number
  /** 畫面上等號右邊的數字。 */
  shown: number
  /** 畫面上的算式是否正確（shown === answer）。 */
  correct: boolean
  /** 錯誤答案是怎麼做出來的；正確的題目是 null。 */
  wrong: WrongKind | null
}

type Range = readonly [number, number]

/** 某一關的出題規格。 */
export interface Difficulty {
  /** 各運算出現的權重；沒列的不會出現。 */
  weights: Partial<Record<Op, number>>
  /** 加法兩個數的範圍。 */
  add: { a: Range; b: Range }
  /** 減法：被減數範圍與減數範圍（減數不會大於被減數，結果不會是負的）。 */
  sub: { a: Range; b: Range }
  /** 乘法兩個因數的範圍。 */
  mul: { a: Range; b: Range }
  /** 除法：除數與商的範圍；被除數 = 除數 × 商，一定整除。 */
  div: { divisor: Range; quotient: Range }
  /** 出現兩個運算子（要先乘除後加減）的機率。 */
  twoOps: number
  /** 兩個運算子的題目裡，加減那一個數的上限。 */
  twoOpsAddMax: number
}

/** 每關幾題（超時、跳過也算一題）。 */
export const QUESTIONS_PER_STAGE = 8
/** 「時間暫停」讓倒數停住多久。 */
export const FREEZE_MS = 5000
/** 「雙倍分數」持續幾題。 */
export const DOUBLE_QUESTIONS = 5
/** 「多想一下」每層加多少時間。 */
export const MORE_TIME_MS = 1000
/** 有兩個運算子的題目多給的時間。 */
export const TWO_OPS_BONUS_MS = 1000
/** 倒數的下限與第 1 關多出的時間：第 1 關 5 秒，之後每關剩 80%，逐漸接近 3 秒。 */
export const MIN_TIME_MS = 3000
export const EXTRA_TIME_MS = 2000
export const TIME_DECAY = 0.8

export const BASE_POINTS = 10
export const SPEED_BONUS_MAX = 10
export const COMBO_POINTS = 2
export const COMBO_CAP = 10

const ADD_SUB_2 = {
  add: { a: [11, 59], b: [4, 39] },
  sub: { a: [20, 89], b: [4, 39] },
} as const

const SMALL_MUL = { a: [2, 9], b: [2, 9] } as const
const SMALL_DIV = { divisor: [2, 9], quotient: [2, 9] } as const

/** 難度表：第 7 關以後都用最後一列。 */
const TABLE: readonly Difficulty[] = [
  // 第 1 關：個位數加減
  {
    weights: { '+': 1, '−': 1 },
    add: { a: [1, 9], b: [1, 9] },
    sub: { a: [2, 9], b: [1, 9] },
    mul: SMALL_MUL,
    div: SMALL_DIV,
    twoOps: 0,
    twoOpsAddMax: 0,
  },
  // 第 2 關：兩位數加減
  { weights: { '+': 1, '−': 1 }, ...ADD_SUB_2, mul: SMALL_MUL, div: SMALL_DIV, twoOps: 0, twoOpsAddMax: 0 },
  // 第 3 關：加入九九乘法
  { weights: { '+': 1, '−': 1, '×': 1.5 }, ...ADD_SUB_2, mul: SMALL_MUL, div: SMALL_DIV, twoOps: 0, twoOpsAddMax: 0 },
  // 第 4 關：加入整除的除法
  {
    weights: { '+': 1, '−': 1, '×': 1.2, '÷': 1.2 },
    ...ADD_SUB_2,
    mul: SMALL_MUL,
    div: SMALL_DIV,
    twoOps: 0,
    twoOpsAddMax: 0,
  },
  // 第 5 關：四則混合、數字變大，偶爾出現兩個運算子
  {
    weights: { '+': 1, '−': 1, '×': 1, '÷': 1 },
    add: { a: [15, 99], b: [12, 99] },
    sub: { a: [30, 99], b: [12, 99] },
    mul: { a: [2, 12], b: [2, 9] },
    div: { divisor: [2, 9], quotient: [2, 12] },
    twoOps: 0.25,
    twoOpsAddMax: 20,
  },
  // 第 6 關
  {
    weights: { '+': 1, '−': 1, '×': 1, '÷': 1 },
    add: { a: [15, 99], b: [12, 99] },
    sub: { a: [30, 99], b: [12, 99] },
    mul: { a: [2, 12], b: [2, 12] },
    div: { divisor: [2, 12], quotient: [2, 12] },
    twoOps: 0.35,
    twoOpsAddMax: 30,
  },
  // 第 7 關以後
  {
    weights: { '+': 1, '−': 1, '×': 1, '÷': 1 },
    add: { a: [20, 149], b: [12, 99] },
    sub: { a: [40, 149], b: [12, 99] },
    mul: { a: [3, 12], b: [3, 12] },
    div: { divisor: [3, 12], quotient: [3, 12] },
    twoOps: 0.45,
    twoOpsAddMax: 40,
  },
]

export function difficulty(stage: number): Difficulty {
  const s = Math.max(1, Math.floor(stage))
  return TABLE[Math.min(s, TABLE.length) - 1]!
}

// ── 計算 ─────────────────────────────────────────────

/** 算一步；結果是負數、不是整數或除以 0 時回傳 null。 */
export function apply(a: number, op: Op, b: number): number | null {
  const value = op === '+' ? a + b : op === '−' ? a - b : op === '×' ? a * b : b === 0 ? NaN : a / b
  return Number.isInteger(value) && value >= 0 ? value : null
}

function isOp(token: Token | undefined): token is Op {
  return token === '+' || token === '−' || token === '×' || token === '÷'
}

/** 依先乘除後加減計算；任何一步出現負數或除不盡就回傳 null。 */
export function evaluate(tokens: readonly Token[]): number | null {
  if (tokens.length % 2 === 0 || typeof tokens[0] !== 'number') return null
  const nums: number[] = [tokens[0]]
  const ops: Op[] = []
  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i]
    const n = tokens[i + 1]
    if (!isOp(op) || typeof n !== 'number') return null
    if (op === '×' || op === '÷') {
      const value = apply(nums[nums.length - 1]!, op, n)
      if (value === null) return null
      nums[nums.length - 1] = value
    } else {
      ops.push(op)
      nums.push(n)
    }
  }
  let acc = nums[0]!
  for (let i = 0; i < ops.length; i++) {
    const value = apply(acc, ops[i]!, nums[i + 1]!)
    if (value === null) return null
    acc = value
  }
  return acc
}

/**
 * 忘了先乘除、直接從左算到右會得到的答案（3 + 4 × 5 算成 35）。
 * 從左算到右剛好是對的（例如 6 × 7 + 2），或中途出現負數、除不盡時回傳 null。
 */
export function ignorePrecedence(tokens: readonly Token[]): number | null {
  if (tokens.length < 5 || typeof tokens[0] !== 'number') return null
  let acc: number | null = tokens[0]
  for (let i = 1; i < tokens.length && acc !== null; i += 2) {
    const op = tokens[i]
    const n = tokens[i + 1]
    if (!isOp(op) || typeof n !== 'number') return null
    acc = apply(acc, op, n)
  }
  return acc !== null && acc !== evaluate(tokens) ? acc : null
}

/** 把最後兩位數字對調（42 → 24、132 → 123）；對調後一樣或會變成 0 開頭時回傳 null。 */
export function swapDigits(n: number): number | null {
  if (!Number.isInteger(n) || n < 10) return null
  const s = String(n)
  const last = s.length - 1
  if (s[last] === s[last - 1]) return null
  if (s.length === 2 && s[1] === '0') return null
  return Number(s.slice(0, last - 1) + s[last] + s[last - 1])
}

export function isTwoOps(question: Pick<Question, 'tokens'>): boolean {
  return question.tokens.length > 3
}

// ── 出題 ─────────────────────────────────────────────

function pickWeighted<T extends { weight: number }>(rng: Rng, items: readonly T[]): T {
  const total = items.reduce((sum, item) => sum + item.weight, 0)
  let roll = rng.next() * total
  for (const item of items) {
    roll -= item.weight
    if (roll < 0) return item
  }
  return items[items.length - 1]!
}

const between = (rng: Rng, range: Range) => rng.int(range[0], range[1])

function oneOp(rng: Rng, d: Difficulty): Token[] {
  const entries = (Object.entries(d.weights) as [Op, number | undefined][])
    .filter((entry): entry is [Op, number] => (entry[1] ?? 0) > 0)
    .map(([op, weight]) => ({ op, weight }))
  const { op } = pickWeighted(rng, entries)
  switch (op) {
    case '+': {
      const a = between(rng, d.add.a)
      const b = between(rng, d.add.b)
      return rng.chance(0.5) ? [a, '+', b] : [b, '+', a]
    }
    case '−': {
      const a = between(rng, d.sub.a)
      const b = rng.int(d.sub.b[0], Math.min(d.sub.b[1], a))
      return [a, '−', b]
    }
    case '×': {
      const a = between(rng, d.mul.a)
      const b = between(rng, d.mul.b)
      return rng.chance(0.5) ? [a, '×', b] : [b, '×', a]
    }
    case '÷': {
      const divisor = between(rng, d.div.divisor)
      const quotient = between(rng, d.div.quotient)
      return [divisor * quotient, '÷', divisor]
    }
  }
}

/** 兩個運算子：乘除那一項用九九乘法的範圍，加減那一項依關卡放大，幾秒內算得完。 */
function twoOps(rng: Rng, d: Difficulty): Token[] {
  let part: Token[]
  let value: number
  if (rng.chance(0.4)) {
    const divisor = rng.int(2, 9)
    value = rng.int(2, 9)
    part = [divisor * value, '÷', divisor]
  } else {
    const a = rng.int(2, 9)
    const b = rng.int(2, 9)
    value = a * b
    part = [a, '×', b]
  }
  const plus = rng.chance(0.5)
  const max = d.twoOpsAddMax
  if (rng.chance(0.5)) {
    // 乘除在前：P + c、P − c（c 不超過 P）
    const c = plus ? rng.int(2, max) : rng.int(1, Math.min(max, value))
    return [...part, plus ? '+' : '−', c]
  }
  // 乘除在後：c + P、c − P（c 比 P 大）
  const c = plus ? rng.int(2, max) : rng.int(value + 1, value + max)
  return [c, plus ? '+' : '−', ...part]
}

function expression(rng: Rng, d: Difficulty): Token[] {
  return d.twoOps > 0 && rng.chance(d.twoOps) ? twoOps(rng, d) : oneOp(rng, d)
}

/** 看錯運算子時會算成什麼：加減互換、乘看成加、除看成減。 */
function confusedOp(a: number, op: Op, b: number): number | null {
  switch (op) {
    case '+':
      return Math.abs(a - b)
    case '−':
      return a + b
    case '×':
      return a + b
    case '÷':
      return apply(a, '−', b)
  }
}

interface WrongCandidate {
  kind: WrongKind
  values: number[]
  weight: number
}

/** 做出一個看起來很像對的錯誤答案：一定是非負整數，而且不等於正確答案。 */
export function wrongAnswer(rng: Rng, tokens: readonly Token[], answer: number): { kind: WrongKind; value: number } {
  const ok = (v: number | null): v is number => v !== null && Number.isInteger(v) && v >= 0 && v !== answer
  const unique = (values: (number | null)[]) => [...new Set(values.filter(ok))]
  const candidates: WrongCandidate[] = []

  // ±10 是加減進位、借位的錯；商只有一兩位數，差 10 一眼就看穿，所以除法不用。
  // 減 10 只用在 20 以上，免得位數變少露出破綻。
  const division = tokens.length === 3 && tokens[1] === '÷'
  const offsets = [1, -1, 2, -2]
  if (!division && answer >= 10) offsets.push(10)
  if (!division && answer >= 20) offsets.push(-10)
  candidates.push({ kind: 'offset', values: unique(offsets.map((o) => answer + o)), weight: 3 })

  const swapped = swapDigits(answer)
  if (ok(swapped)) candidates.push({ kind: 'swap', values: [swapped], weight: 1.5 })

  if (tokens.length === 3) {
    const [a, op, b] = tokens as [number, Op, number]
    if (op === '×') {
      // 背錯一格：a × (b ± 1) 或 (a ± 1) × b，但不退到 × 1（太好認）
      const table = [answer + a, answer + b, b > 2 ? answer - a : null, a > 2 ? answer - b : null]
      candidates.push({ kind: 'table', values: unique(table), weight: 2.5 })
    }
    // 看錯運算子是真的會犯的錯，但數字一大，大小差太多就很好認，所以權重壓低
    const confused = confusedOp(a, op, b)
    const small = a < 10 && b < 10
    if (ok(confused)) {
      candidates.push({ kind: 'operator', values: [confused], weight: (op === '+' || op === '−') && small ? 1 : 0.4 })
    }
  } else {
    const leftToRight = ignorePrecedence(tokens)
    if (ok(leftToRight)) candidates.push({ kind: 'precedence', values: [leftToRight], weight: 4 })
  }

  const chosen = pickWeighted(
    rng,
    candidates.filter((c) => c.values.length > 0),
  )
  return { kind: chosen.kind, value: rng.pick(chosen.values) }
}

export function makeQuestion(rng: Rng, tokens: Token[], correct: boolean): Question {
  const answer = evaluate(tokens)
  if (answer === null) throw new Error(`算式不合法：${tokens.join(' ')}`)
  if (correct) return { tokens, answer, shown: answer, correct: true, wrong: null }
  const { kind, value } = wrongAnswer(rng, tokens, answer)
  return { tokens, answer, shown: value, correct: false, wrong: kind }
}

/** 每題對或錯各一半的機率，但同一個答案最多連續 3 題，避免一直按同一邊也能過。 */
function verdicts(rng: Rng, count: number): boolean[] {
  const out: boolean[] = []
  for (let i = 0; i < count; i++) {
    const streak = i >= 3 && out[i - 1] === out[i - 2] && out[i - 2] === out[i - 3]
    out.push(streak ? !out[i - 1] : rng.chance(0.5))
  }
  return out
}

/** 出一整關的題目；同一關裡不會出現重複的算式。 */
export function generateStage(rng: Rng, stage: number, count: number = QUESTIONS_PER_STAGE): Question[] {
  const d = difficulty(stage)
  const seen = new Set<string>()
  return verdicts(rng, count).map((correct) => {
    let tokens = expression(rng, d)
    for (let tries = 0; tries < 24 && seen.has(tokens.join(' ')); tries++) tokens = expression(rng, d)
    seen.add(tokens.join(' '))
    return makeQuestion(rng, tokens, correct)
  })
}

// ── 倒數與計分 ───────────────────────────────────────

/** 每題的倒數毫秒數：第 1 關 5 秒，逐關接近 3 秒；兩個運算子多 1 秒，「多想一下」每層多 1 秒。 */
export function timeLimitMs(stage: number, moreTimeStacks = 0, twoOpsQuestion = false): number {
  const s = Math.max(1, Math.floor(stage))
  const base = Math.round((MIN_TIME_MS + EXTRA_TIME_MS * TIME_DECAY ** (s - 1)) / 100) * 100
  return base + (twoOpsQuestion ? TWO_OPS_BONUS_MS : 0) + Math.max(0, moreTimeStacks) * MORE_TIME_MS
}

/** 速度加分：剩下的時間比例 × 10，四捨五入。 */
export function speedBonus(remainingMs: number, limitMs: number): number {
  if (!(limitMs > 0)) return 0
  const ratio = Math.min(1, Math.max(0, remainingMs / limitMs))
  return Math.round(SPEED_BONUS_MAX * ratio)
}

export interface ScoreInput {
  remainingMs: number
  limitMs: number
  /** 答對這題之後的連擊數。 */
  combo: number
  /** 是否在「雙倍分數」期間。 */
  doubled: boolean
}

/** 答對一題的分數：10 + 速度加分（0–10）+ 2 × 連擊（最多算到 10），雙倍期間再乘 2。 */
export function scoreFor({ remainingMs, limitMs, combo, doubled }: ScoreInput): number {
  const points =
    BASE_POINTS + speedBonus(remainingMs, limitMs) + COMBO_POINTS * Math.min(Math.max(0, combo), COMBO_CAP)
  return doubled ? points * 2 : points
}
