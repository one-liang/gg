/**
 * 眼明手快的純邏輯：波次排程、位置安排、命中判定與計分。
 * 不碰 DOM、不讀時間，全部由傳進來的種子亂數決定，所以同一個種子同一關永遠排出同一波。
 */
import type { Rng } from '../../core/rng'

/** target：一般圓靶；gold：又小又快的星星靶（分數三倍，漏掉不扣心）；bomb：炸彈。 */
export type SpawnKind = 'target' | 'gold' | 'bomb'

// ── 調校數字 ─────────────────────────────────────────

/** 第一個目標在開局後幾秒出現，給玩家一點反應時間。 */
export const LEAD_IN = 0.6
/** 一般目標存活時間的下限（秒）。 */
export const LIFE_FLOOR = 0.9
/** 星星靶存活時間的下限（秒）。 */
export const GOLD_LIFE_FLOOR = 0.75
/** 炸彈停留時間的下限（秒）。 */
export const BOMB_LIFE_FLOOR = 1.4
/** 目標起始直徑的下限（px）。 */
export const MIN_TARGET_SIZE = 56
/** 星星靶起始直徑（px）。 */
export const GOLD_SIZE = 56
/** 炸彈本體直徑（px）。 */
export const BOMB_SIZE = 56
/** 目標在存活期間會縮到起始大小的 (1 - SHRINK)。 */
export const SHRINK = 0.5
/** 倒數環中心線離目標邊緣的距離（px）。 */
export const TIMER_GAP = 5
/** 目標外框比起始半徑多出的部分（倒數環加筆畫），用來排位置和決定元素大小。 */
export const TIMER_PAD = 9
/** 炸彈外框比本體半徑多出的部分（引線和火花）。 */
export const BOMB_PAD = 10
/** 判定半徑的下限（px）：直徑 44px，再小的目標也點得到。 */
export const MIN_HIT_RADIUS = 22
/** 目標判定比畫出來的半徑多寬（px）。 */
export const HIT_SLACK = 6
/** 每層「大範圍」讓目標判定半徑多 25%。 */
export const BIG_HIT_STEP = 0.25
/** 炸彈的判定比畫出來的小一點，擦邊不算點到。 */
export const BOMB_HIT_FACTOR = 0.85
/** 「連鎖」：和被點中的目標邊緣相距這麼近（px）的目標一起消掉。 */
export const CHAIN_REACH = 90
/** 點得越早，速度加分越多，最多這麼多分。 */
export const SPEED_BONUS = 10
export const BASE_POINTS = 10
export const COMBO_STEP = 2
export const COMBO_CAP = 10
export const GOLD_MULTIPLIER = 3

/** 一關的整體規格；個別目標的存活時間與大小會在這個基準附近小幅浮動。 */
export interface WaveConfig {
  stage: number
  /** 目標總數（含星星靶）。 */
  targets: number
  golds: number
  bombs: number
  /** 一般目標的基準存活秒數。 */
  life: number
  goldLife: number
  bombLife: number
  /** 第一個到最後一個出現之間的秒數。 */
  span: number
  /** 某個間隔變成「幾乎同時冒出來」的機率。 */
  burstChance: number
  /** 一般目標的起始直徑（px）。 */
  size: number
}

const round2 = (n: number) => Math.round(n * 100) / 100
const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

export function waveConfig(stage: number): WaveConfig {
  const s = Math.max(1, Math.floor(stage))
  const k = s - 1
  const targets = Math.min(12 + 3 * k, 36)
  const bombs = Math.max(2, Math.floor(targets * Math.min(0.15 + 0.07 * k, 0.5)))
  const golds = s < 2 ? 0 : Math.min(4, 1 + Math.floor((s - 2) / 2))
  const life = Math.max(LIFE_FLOOR, round2(1.8 - 0.15 * k))
  return {
    stage: s,
    targets,
    golds,
    bombs,
    life,
    goldLife: Math.max(GOLD_LIFE_FLOOR, round2(life * 0.7)),
    bombLife: Math.max(BOMB_LIFE_FLOOR, round2(2.2 - 0.12 * k)),
    span: Math.min(20 + 1.5 * k, 27),
    burstChance: Math.min(0.06 * k, 0.3),
    size: Math.max(64, 88 - 4 * k),
  }
}

// ── 波次排程 ─────────────────────────────────────────

export interface Spawn {
  /** 在這一波裡的順序。 */
  index: number
  /** 開局後第幾秒出現。 */
  at: number
  kind: SpawnKind
  /** 存活秒數（還沒套用「放慢」）。 */
  life: number
  /** 起始直徑（px）；炸彈是本體直徑。 */
  size: number
}

/** 「幾乎同時」的間隔範圍（秒）。 */
const BURST_GAP: readonly [number, number] = [0.14, 0.3]

/**
 * 排出種類順序：頭尾一定是一般目標，星星靶不會在最前面，炸彈最多連續兩顆。
 * 做法：先排好非炸彈的順序，再把炸彈放進它們之間的空隙，每個空隙最多兩顆。
 */
function orderKinds(rng: Rng, c: WaveConfig): SpawnKind[] {
  const normals = Math.max(0, c.targets - 2 - c.golds)
  const nonBombs = rng.shuffle<SpawnKind>([
    ...Array<SpawnKind>(c.golds).fill('gold'),
    ...Array<SpawnKind>(normals).fill('target'),
  ])
  for (let i = 0; i < Math.min(2, nonBombs.length); i++) {
    if (nonBombs[i] !== 'gold') continue
    const j = nonBombs.findIndex((k, idx) => idx >= 2 && k === 'target')
    if (j < 0) break
    nonBombs[i] = 'target'
    nonBombs[j] = 'gold'
  }
  const slots = new Array<number>(nonBombs.length + 1).fill(0)
  for (let b = 0; b < c.bombs; b++) {
    const open = slots.flatMap((n, i) => (n < 2 ? [i] : []))
    if (open.length === 0) break
    const slot = rng.pick(open)
    slots[slot] = (slots[slot] ?? 0) + 1
  }
  const middle: SpawnKind[] = []
  slots.forEach((n, i) => {
    for (let b = 0; b < n; b++) middle.push('bomb')
    if (i < nonBombs.length) middle.push(nonBombs[i]!)
  })
  return ['target', ...middle, 'target']
}

/** 用關卡亂數排出整波：每個東西什麼時候出現、是什麼、活多久、多大。 */
export function buildWave(rng: Rng, stage: number): Spawn[] {
  const c = waveConfig(stage)
  const kinds = orderKinds(rng, c)
  const n = kinds.length

  // 間隔：一般間隔先抽權重，最後等比例縮放，讓整波剛好跨 span 秒；
  // 「同時冒出」的短間隔不縮放，而且最多連續兩個（一次最多三個一起出現）。
  const gaps: { value: number; burst: boolean }[] = []
  let streak = 0
  for (let i = 1; i < n; i++) {
    const burst = streak < 2 && rng.chance(c.burstChance)
    streak = burst ? streak + 1 : 0
    gaps.push({ value: burst ? rng.float(BURST_GAP[0], BURST_GAP[1]) : rng.float(0.65, 1.35), burst })
  }
  const burstTotal = gaps.reduce((sum, g) => sum + (g.burst ? g.value : 0), 0)
  const regularTotal = gaps.reduce((sum, g) => sum + (g.burst ? 0 : g.value), 0)
  const scale = regularTotal > 0 ? Math.max(0, c.span - burstTotal) / regularTotal : 0

  const spawns: Spawn[] = []
  let at = LEAD_IN
  for (let i = 0; i < n; i++) {
    if (i > 0) {
      const g = gaps[i - 1]!
      at += g.burst ? g.value : g.value * scale
    }
    const kind = kinds[i]!
    const jitter = rng.float(0.92, 1.08)
    let life: number
    let size: number
    if (kind === 'bomb') {
      life = Math.max(BOMB_LIFE_FLOOR, c.bombLife * jitter)
      size = BOMB_SIZE
    } else if (kind === 'gold') {
      life = Math.max(GOLD_LIFE_FLOOR, c.goldLife * jitter)
      size = GOLD_SIZE
    } else {
      life = Math.max(LIFE_FLOOR, c.life * jitter)
      size = Math.max(MIN_TARGET_SIZE, Math.round(c.size * rng.float(0.94, 1.06)))
    }
    spawns.push({ index: i, at: round2(at), kind, life: round2(life), size })
  }
  return spawns
}

/** 實際存活秒數：「放慢」只拉長目標，不拉長炸彈。 */
export function effectiveLife(spawn: Pick<Spawn, 'kind' | 'life'>, lifeScale = 1): number {
  return spawn.kind === 'bomb' ? spawn.life : spawn.life * lifeScale
}

/** 整波從開局到最後一個東西消失的秒數。 */
export function waveDuration(spawns: readonly Spawn[], lifeScale = 1): number {
  return spawns.reduce((max, s) => Math.max(max, s.at + effectiveLife(s, lifeScale)), 0)
}

// ── 位置 ─────────────────────────────────────────────

export interface Field {
  w: number
  h: number
}

export interface Placed extends Spawn {
  /** 在場地裡的中心座標（px）。 */
  x: number
  y: number
}

export interface PlaceOptions {
  /** 「放慢」的倍率；拉長目標存活時間，排位置時也要算進去。 */
  lifeScale?: number
  /** 同時在場上的東西之間至少留多少空隙（px）。 */
  gap?: number
  /** 離場地邊緣至少多遠（px）。 */
  margin?: number
  /** 消失動畫還在跑的時間（秒），這段時間也不讓新東西疊上去。 */
  linger?: number
  tries?: number
}

/** 一個東西在場上佔的半徑：目標含倒數環，炸彈含引線。 */
export function extentRadius(kind: SpawnKind, size: number): number {
  return kind === 'bomb' ? size / 2 + BOMB_PAD : size / 2 + TIMER_PAD
}

/**
 * 依出現順序替每個東西找位置，避開出現當下還在場上的東西。
 * 用獨立的亂數（建議 rng.fork('place')），這樣不同螢幕尺寸只影響位置，不影響時間和種類。
 * 試了 tries 次都擠不下時，選離其他東西最遠的那個候選位置。
 */
export function placeSpawns(
  spawns: readonly Spawn[],
  field: Field,
  rng: Rng,
  options: PlaceOptions = {},
): Placed[] {
  const lifeScale = options.lifeScale ?? 1
  const gap = options.gap ?? 12
  const margin = options.margin ?? 6
  const linger = options.linger ?? 0.35
  const tries = options.tries ?? 40
  const out: Placed[] = []

  for (const s of spawns) {
    const r = extentRadius(s.kind, s.size)
    const live = out.filter((p) => p.at + effectiveLife(p, lifeScale) + linger > s.at)
    const loX = r + margin
    const hiX = field.w - r - margin
    const loY = r + margin
    const hiY = field.h - r - margin
    let bestX = field.w / 2
    let bestY = field.h / 2
    let bestClearance = -Infinity
    for (let t = 0; t < tries; t++) {
      const x = hiX > loX ? rng.float(loX, hiX) : field.w / 2
      const y = hiY > loY ? rng.float(loY, hiY) : field.h / 2
      let clearance = Infinity
      for (const p of live) {
        const d = Math.hypot(p.x - x, p.y - y) - r - extentRadius(p.kind, p.size) - gap
        if (d < clearance) clearance = d
      }
      if (clearance > bestClearance) {
        bestClearance = clearance
        bestX = x
        bestY = y
      }
      if (clearance >= 0) break
    }
    out.push({ ...s, x: Math.round(bestX * 10) / 10, y: Math.round(bestY * 10) / 10 })
  }
  return out
}

// ── 判定與計分 ───────────────────────────────────────

/** 目前畫出來的半徑：目標隨時間縮小，炸彈不變。 */
export function visualRadius(kind: SpawnKind, size: number, progress: number): number {
  if (kind === 'bomb') return size / 2
  return (size / 2) * (1 - SHRINK * clamp01(progress))
}

/** 判定半徑：目標比畫的寬一點、不小於 22px，再乘上「大範圍」；炸彈比畫的窄一點。 */
export function hitRadius(kind: SpawnKind, visualR: number, bigHitStacks = 0): number {
  if (kind === 'bomb') return visualR * BOMB_HIT_FACTOR
  return Math.max(MIN_HIT_RADIUS, visualR + HIT_SLACK) * (1 + BIG_HIT_STEP * Math.max(0, bigHitStacks))
}

export interface Hittable {
  id: number
  x: number
  y: number
  /** 判定半徑。 */
  hitR: number
}

/** 點擊位置落在誰的判定範圍內；同時落在好幾個裡面時，選中心最近的。 */
export function pickNearest<T extends Hittable>(items: readonly T[], x: number, y: number): T | null {
  let best: T | null = null
  let bestD = Infinity
  for (const item of items) {
    const d = Math.hypot(item.x - x, item.y - y)
    if (d <= item.hitR && d < bestD) {
      best = item
      bestD = d
    }
  }
  return best
}

export interface Round {
  id: number
  x: number
  y: number
  /** 畫出來的半徑。 */
  r: number
  kind: SpawnKind
}

/** 「連鎖」會一起消掉的目標：邊緣和起點相距 reach 以內，不含炸彈、不含起點自己，也不會再往外傳。 */
export function chainVictims<T extends Round>(origin: Round, items: readonly T[], reach = CHAIN_REACH): T[] {
  return items.filter(
    (item) =>
      item.id !== origin.id &&
      item.kind !== 'bomb' &&
      Math.hypot(item.x - origin.x, item.y - origin.y) - origin.r - item.r <= reach,
  )
}

/**
 * 點中一個目標的分數：基本 10 分，加上速度分（越早點越多，最多 10 分），
 * 再加上 2 × 連擊（最多算到 10 連擊）。星星靶整筆乘三。
 * progress 是存活時間已經過了多少（0 剛出現、1 消失），combo 是這次命中之後的連擊數。
 */
export function hitPoints(kind: Exclude<SpawnKind, 'bomb'>, progress: number, combo: number): number {
  const speed = Math.round(SPEED_BONUS * (1 - clamp01(progress)))
  const points = BASE_POINTS + speed + COMBO_STEP * Math.min(Math.max(0, Math.floor(combo)), COMBO_CAP)
  return kind === 'gold' ? points * GOLD_MULTIPLIER : points
}
