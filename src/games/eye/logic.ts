/**
 * 火眼金睛的純邏輯：出題、難度曲線、計分與顏色換算。
 * 不碰 DOM、不碰時間，所以可以用 Vitest 直接測。
 *
 * 難度靠三件事一起往上：格子變多、色差變小、倒數變短。
 * 色差只改「亮度」（OKLCH 的 L），彩度與色相不變：
 * 對色覺差異的玩家也比較公平，而且 OKLCH 的亮度接近人眼感受，同樣的差距在每種色相看起來差不多難。
 */
import type { Rng } from '../../core/rng'

// ── 規格 ──────────────────────────────────────────────

/** 每關幾題。 */
export const QUESTIONS_PER_STAGE = 5

/** 最小與最大邊長。7×7 在 360px 寬的手機上每格仍有約 45px，超過 44px 的點擊下限。 */
export const MIN_GRID = 2
export const MAX_GRID = 7

/** 第一題的亮度差（OKLab L，0–1），一眼就看得出來。 */
export const DELTA_START = 0.16
/** 每題乘上這個比例，色差越來越小。 */
export const DELTA_DECAY = 0.92
/** 色差下限：再小在手機螢幕和戶外光線下就不公平了。 */
export const DELTA_FLOOR = 0.025

/** 第 1 關每題的秒數，之後每關少一點，直到下限。 */
export const TIME_START_MS = 7000
export const TIME_STEP_MS = 300
export const TIME_FLOOR_MS = 4500
/** 「多想一下」每層加的時間。 */
export const EXTRA_TIME_MS = 2000

/** 計分：答對基本分 + 速度加分（最多 10）+ 連擊加成（每連擊 2 分，最多算到 10 連擊）。 */
export const BASE_POINTS = 10
export const SPEED_BONUS_MAX = 10
export const COMBO_POINTS = 2
export const COMBO_CAP = 10

/** 一般色相的底色亮度範圍；黃綠一帶在中等亮度會發灰發髒，改用比較亮的範圍。 */
export const LIGHTNESS_RANGE: readonly [number, number] = [0.6, 0.76]
export const YELLOW_LIGHTNESS_RANGE: readonly [number, number] = [0.76, 0.84]
export const YELLOW_HUES: readonly [number, number] = [75, 125]
/** 彩度範圍；超出 sRGB 色域時會往下收。 */
export const CHROMA_RANGE: readonly [number, number] = [0.09, 0.15]
/** 不同色那一格的亮度上下限，避免太接近白底或太暗。 */
export const ODD_LIGHTNESS_MIN = 0.42
export const ODD_LIGHTNESS_MAX = 0.9
/** 相鄰兩題的色相至少差這麼多度，題目才有變化。 */
export const MIN_HUE_STEP = 60

// ── 難度曲線 ──────────────────────────────────────────

/** 關卡數整理成從 1 開始的整數。 */
export function normalizeStage(stage: number): number {
  return Number.isFinite(stage) ? Math.max(1, Math.floor(stage)) : 1
}

/** 整局的第幾題（從 0 起算）。 */
export function progressIndex(stage: number, question: number): number {
  const q = Number.isFinite(question) ? Math.max(0, Math.floor(question)) : 0
  return (normalizeStage(stage) - 1) * QUESTIONS_PER_STAGE + q
}

/**
 * 邊長：2×2 兩題、3×3 三題、4×4 四題、5×5 五題、6×6 六題，之後一直是 7×7。
 * 也就是第 k 次升級發生在第 k(k+3)/2 題。
 */
export function gridSizeFor(progress: number): number {
  const p = Math.max(0, Math.floor(progress))
  let k = 0
  while (MIN_GRID + k < MAX_GRID && ((k + 1) * (k + 4)) / 2 <= p) k++
  return MIN_GRID + k
}

/** 這一題的亮度差。 */
export function deltaFor(progress: number): number {
  const p = Math.max(0, progress)
  return Math.max(DELTA_FLOOR, DELTA_START * DELTA_DECAY ** p)
}

/** 這一關每題的基本秒數（不含強化卡）。 */
export function timeLimitFor(stage: number): number {
  return Math.max(TIME_FLOOR_MS, TIME_START_MS - TIME_STEP_MS * (normalizeStage(stage) - 1))
}

// ── 計分 ──────────────────────────────────────────────

/** 速度加分：用掉的時間佔基本秒數越少越高，0–10。 */
export function speedBonus(elapsedMs: number, limitMs: number): number {
  if (!(limitMs > 0)) return 0
  const used = Math.min(1, Math.max(0, elapsedMs / limitMs))
  return Math.round(SPEED_BONUS_MAX * (1 - used))
}

export interface ScoreInput {
  /** 從開始作答到點中花了多久。 */
  elapsedMs: number
  /** 基本秒數（不含「多想一下」，加時不會讓分數變多）。 */
  limitMs: number
  /** 這次答對之後的連擊數。 */
  combo: number
}

export function pointsFor({ elapsedMs, limitMs, combo }: ScoreInput): number {
  const c = Math.min(COMBO_CAP, Math.max(0, Math.floor(combo)))
  return BASE_POINTS + speedBonus(elapsedMs, limitMs) + COMBO_POINTS * c
}

// ── 顏色 ──────────────────────────────────────────────

export interface Oklch {
  /** 亮度 0–1。 */
  l: number
  /** 彩度，大約 0–0.37。 */
  c: number
  /** 色相，角度 0–360。 */
  h: number
}

type Vec3 = [number, number, number]

function oklabToLinearSrgb(L: number, a: number, b: number): Vec3 {
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b
  const s_ = L - 0.0894841775 * a - 1.291485548 * b
  const l = l_ ** 3
  const m = m_ ** 3
  const s = s_ ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
}

function linearSrgbToOklab(r: number, g: number, b: number): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ]
}

function toLinear({ l, c, h }: Oklch): Vec3 {
  const rad = (h * Math.PI) / 180
  return oklabToLinearSrgb(l, c * Math.cos(rad), c * Math.sin(rad))
}

const GAMUT_EPSILON = 1e-6

/** 這個顏色是否落在 sRGB 色域內（螢幕畫得出來）。 */
export function inSrgbGamut(color: Oklch): boolean {
  return toLinear(color).every((v) => v >= -GAMUT_EPSILON && v <= 1 + GAMUT_EPSILON)
}

/** 指定亮度與色相下，不超出 sRGB 的最大彩度（二分搜尋）。 */
export function maxChroma(l: number, h: number): number {
  let lo = 0
  let hi = 0.4
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2
    if (inSrgbGamut({ l, c: mid, h })) lo = mid
    else hi = mid
  }
  return lo
}

function encode(v: number): number {
  const x = Math.min(1, Math.max(0, v))
  return x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055
}

function decode(v: number): number {
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

/** OKLCH 轉成 #rrggbb；超出色域的部分直接截斷。 */
export function oklchToHex(color: Oklch): string {
  return (
    '#' +
    toLinear(color)
      .map((v) => Math.round(encode(v) * 255).toString(16).padStart(2, '0'))
      .join('')
  )
}

/** #rrggbb 轉回 OKLCH（測試與除錯用）。 */
export function hexToOklch(hex: string): Oklch {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) throw new RangeError(`不是 #rrggbb 格式：${hex}`)
  const [r, g, b] = [m[1]!, m[2]!, m[3]!].map((x) => decode(parseInt(x, 16) / 255)) as Vec3
  const [L, a, bb] = linearSrgbToOklab(r, g, b)
  const c = Math.hypot(a, bb)
  const h = ((Math.atan2(bb, a) * 180) / Math.PI + 360) % 360
  return { l: L, c, h }
}

/** 色相是否落在容易發灰的黃綠帶。 */
export function isYellowish(h: number): boolean {
  return h >= YELLOW_HUES[0] && h <= YELLOW_HUES[1]
}

export interface Swatch {
  hue: number
  /** 底色（其他格）的亮度。 */
  lightness: number
  /** 不同色那一格的亮度。 */
  oddLightness: number
  chroma: number
  base: string
  odd: string
}

/**
 * 挑一組底色與不同色。
 * 亂數抽取的次數固定（色相、亮度、方向、彩度各一次），同一個種子永遠同一組顏色。
 */
export function pickSwatch(rng: Rng, delta: number, previousHue: number | null): Swatch {
  const hue =
    previousHue === null
      ? rng.float(0, 360)
      : (previousHue + rng.float(MIN_HUE_STEP, 360 - MIN_HUE_STEP)) % 360
  const [lMin, lMax] = isYellowish(hue) ? YELLOW_LIGHTNESS_RANGE : LIGHTNESS_RANGE
  const lightness = rng.float(lMin, lMax)
  let dir = rng.chance(0.5) ? 1 : -1
  if (lightness + delta > ODD_LIGHTNESS_MAX) dir = -1
  else if (lightness - delta < ODD_LIGHTNESS_MIN) dir = 1
  const oddLightness = lightness + dir * delta
  const wanted = rng.float(CHROMA_RANGE[0], CHROMA_RANGE[1])
  // 兩格用同一個彩度，差別才只在亮度
  const chroma = Math.min(wanted, maxChroma(lightness, hue), maxChroma(oddLightness, hue))
  return {
    hue,
    lightness,
    oddLightness,
    chroma,
    base: oklchToHex({ l: lightness, c: chroma, h: hue }),
    odd: oklchToHex({ l: oddLightness, c: chroma, h: hue }),
  }
}

// ── 出題 ──────────────────────────────────────────────

export interface Question extends Swatch {
  /** 本關第幾題，從 0 起算。 */
  index: number
  /** 邊長（size × size 格）。 */
  size: number
  /** 答案格的索引：row * size + col。 */
  answer: number
  /** 這一題的亮度差。 */
  delta: number
  /** 基本秒數（不含強化卡）。 */
  timeMs: number
  /** 錯誤格子的隨機順序；「刪去一半」從前面拿。 */
  decoys: number[]
}

export function makeQuestion(rng: Rng, stage: number, index: number, previousHue: number | null): Question {
  const p = progressIndex(stage, index)
  const size = gridSizeFor(p)
  const delta = deltaFor(p)
  const swatch = pickSwatch(rng, delta, previousHue)
  const cells = size * size
  const answer = rng.int(0, cells - 1)
  const wrong: number[] = []
  for (let i = 0; i < cells; i++) if (i !== answer) wrong.push(i)
  return {
    ...swatch,
    index,
    size,
    answer,
    delta,
    timeMs: timeLimitFor(stage),
    decoys: rng.shuffle(wrong),
  }
}

/** 一關的全部題目。只在開關時用關卡亂數產生，玩家怎麼點都不影響題目。 */
export function generateStage(rng: Rng, stage: number): Question[] {
  const s = normalizeStage(stage)
  const list: Question[] = []
  let hue: number | null = null
  for (let i = 0; i < QUESTIONS_PER_STAGE; i++) {
    const q = makeQuestion(rng, s, i, hue)
    hue = q.hue
    list.push(q)
  }
  return list
}

/** 「刪去一半」要淡掉的格子：錯誤格子的一半（無條件捨去）。 */
export function halveTargets(question: Pick<Question, 'decoys'>): number[] {
  return question.decoys.slice(0, Math.floor(question.decoys.length / 2))
}

// ── 鍵盤與位置 ────────────────────────────────────────

export type Direction = 'up' | 'down' | 'left' | 'right'

/** 索引轉成第幾列、第幾格（都從 1 開始，給無障礙標籤用）。 */
export function cellPosition(index: number, size: number): { row: number; col: number } {
  return { row: Math.floor(index / size) + 1, col: (index % size) + 1 }
}

/** 方向鍵移動焦點，碰到邊緣就停住。 */
export function moveFocus(index: number, size: number, dir: Direction): number {
  const row = Math.floor(index / size)
  const col = index % size
  const r = dir === 'up' ? row - 1 : dir === 'down' ? row + 1 : row
  const c = dir === 'left' ? col - 1 : dir === 'right' ? col + 1 : col
  const max = size - 1
  return Math.min(max, Math.max(0, r)) * size + Math.min(max, Math.max(0, c))
}

/** 換題時格子數改變，把焦點留在差不多的位置。 */
export function carryFocus(index: number, fromSize: number, toSize: number): number {
  if (fromSize <= 0) return 0
  const max = toSize - 1
  const row = Math.min(max, Math.floor(index / fromSize))
  const col = Math.min(max, index % fromSize)
  return Math.max(0, row) * toSize + Math.max(0, col)
}
