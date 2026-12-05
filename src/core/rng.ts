/**
 * 可重現的亂數。
 *
 * 同一個種子字串永遠產生同一串數字，所以兩個玩家用同一個本局編號，
 * 會遇到一樣的關卡和一樣的強化卡。`fork(label)` 依「種子 + 標籤」產生
 * 獨立的子序列，關卡生成和強化卡抽選互不干擾。
 */

export interface Rng {
  /** 建立這個亂數器的種子字串。 */
  readonly seed: string
  /** [0, 1) 的浮點數。 */
  next(): number
  /** [min, max] 的整數，兩端都包含。 */
  int(min: number, max: number): number
  /** [min, max) 的浮點數。 */
  float(min: number, max: number): number
  /** 以機率 p 回傳 true。 */
  chance(p: number): boolean
  /** 從陣列中挑一個。 */
  pick<T>(items: readonly T[]): T
  /** 回傳洗牌後的新陣列，不改動原陣列。 */
  shuffle<T>(items: readonly T[]): T[]
  /** 不重複地挑 n 個（n 大於長度時回傳全部，順序隨機）。 */
  sample<T>(items: readonly T[], n: number): T[]
  /** 依「種子 + 標籤」派生獨立的子亂數器，不受本身已抽了多少次影響。 */
  fork(label: string): Rng
}

/** 把字串雜湊成 32 位元無號整數（FNV-1a 再做一次混合）。 */
export function hashSeed(seed: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  h ^= h >>> 16
  h = Math.imul(h, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  h ^= h >>> 16
  return h >>> 0
}

function mulberry32(state: number): () => number {
  let a = state >>> 0
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export function createRng(seed: string): Rng {
  const next = mulberry32(hashSeed(seed))

  const int = (min: number, max: number): number => {
    if (!Number.isInteger(min) || !Number.isInteger(max)) {
      throw new RangeError(`int() 需要整數範圍，收到 ${min}..${max}`)
    }
    if (max < min) throw new RangeError(`int() 範圍顛倒：${min}..${max}`)
    return min + Math.floor(next() * (max - min + 1))
  }

  const shuffle = <T>(items: readonly T[]): T[] => {
    const out = items.slice()
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1))
      const tmp = out[i]!
      out[i] = out[j]!
      out[j] = tmp
    }
    return out
  }

  return {
    seed,
    next,
    int,
    float: (min, max) => min + next() * (max - min),
    chance: (p) => next() < p,
    pick: (items) => {
      if (items.length === 0) throw new RangeError('pick() 不能從空陣列挑選')
      return items[Math.floor(next() * items.length)]!
    },
    shuffle,
    sample: (items, n) => shuffle(items).slice(0, Math.max(0, n)),
    fork: (label) => createRng(`${seed}/${label}`),
  }
}

const SEED_CODE = /^[0-9A-F]{4}-[0-9A-F]{4}$/

/** 產生像 `4F2A-91C0` 的本局編號。 */
export function randomSeedCode(source?: () => number): string {
  let value: number
  if (source) {
    value = Math.floor(source() * 0x100000000) >>> 0
  } else if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    value = crypto.getRandomValues(new Uint32Array(1))[0]!
  } else {
    value = Math.floor(Math.random() * 0x100000000) >>> 0
  }
  const hex = value.toString(16).toUpperCase().padStart(8, '0')
  return `${hex.slice(0, 4)}-${hex.slice(4)}`
}

/** 把使用者輸入的編號整理成標準格式；格式不對時回傳 null。 */
export function normalizeSeedCode(input: string): string | null {
  const compact = input.trim().toUpperCase().replace(/[^0-9A-F]/g, '')
  if (compact.length !== 8) return null
  const code = `${compact.slice(0, 4)}-${compact.slice(4)}`
  return SEED_CODE.test(code) ? code : null
}

export function isSeedCode(input: string): boolean {
  return SEED_CODE.test(input)
}
