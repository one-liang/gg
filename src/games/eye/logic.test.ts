import { describe, expect, it } from 'vitest'
import { createRng } from '../../core/rng'
import {
  carryFocus,
  cellPosition,
  COMBO_CAP,
  COMBO_POINTS,
  DELTA_FLOOR,
  DELTA_START,
  deltaFor,
  EXTRA_TIME_MS,
  generateStage,
  gridSizeFor,
  halveTargets,
  hexToOklch,
  inSrgbGamut,
  makeQuestion,
  MAX_GRID,
  maxChroma,
  MIN_GRID,
  MIN_HUE_STEP,
  moveFocus,
  ODD_LIGHTNESS_MAX,
  ODD_LIGHTNESS_MIN,
  oklchToHex,
  pickSwatch,
  pointsFor,
  progressIndex,
  QUESTIONS_PER_STAGE,
  speedBonus,
  TIME_FLOOR_MS,
  TIME_START_MS,
  timeLimitFor,
} from './logic'

function hueDistance(a: number, b: number) {
  const d = Math.abs(a - b) % 360
  return Math.min(d, 360 - d)
}

describe('同一個種子出同樣的題目', () => {
  it('同種子同關卡完全相同', () => {
    const a = generateStage(createRng('4F2A-91C0/level/3'), 3)
    const b = generateStage(createRng('4F2A-91C0/level/3'), 3)
    expect(a).toEqual(b)
  })

  it('不同種子題目不同', () => {
    const a = generateStage(createRng('AAAA-0000'), 1)
    const b = generateStage(createRng('BBBB-1111'), 1)
    expect(a.map((q) => [q.answer, q.base])).not.toEqual(b.map((q) => [q.answer, q.base]))
  })

  it('每關都是 5 題，題號 0–4', () => {
    const qs = generateStage(createRng('S'), 2)
    expect(qs).toHaveLength(QUESTIONS_PER_STAGE)
    expect(qs.map((q) => q.index)).toEqual([0, 1, 2, 3, 4])
  })
})

describe('難度曲線', () => {
  it('整局題號從 0 起算，每關 5 題', () => {
    expect(progressIndex(1, 0)).toBe(0)
    expect(progressIndex(1, 4)).toBe(4)
    expect(progressIndex(2, 0)).toBe(5)
    expect(progressIndex(4, 2)).toBe(17)
  })

  it('格子從 2×2 開始，每升一級多撐一題，最大 7×7', () => {
    const sizes = Array.from({ length: 30 }, (_, p) => gridSizeFor(p))
    expect(sizes.slice(0, 20)).toEqual([2, 2, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 5, 6, 6, 6, 6, 6, 6])
    expect(sizes.slice(20).every((s) => s === MAX_GRID)).toBe(true)
    expect(gridSizeFor(10_000)).toBe(MAX_GRID)
    expect(gridSizeFor(0)).toBe(MIN_GRID)
  })

  it('格子只增不減', () => {
    for (let p = 1; p < 60; p++) expect(gridSizeFor(p)).toBeGreaterThanOrEqual(gridSizeFor(p - 1))
  })

  it('色差從大到小，最後停在下限', () => {
    expect(deltaFor(0)).toBeCloseTo(DELTA_START)
    for (let p = 1; p < 60; p++) expect(deltaFor(p)).toBeLessThanOrEqual(deltaFor(p - 1))
    expect(deltaFor(25)).toBe(DELTA_FLOOR)
    expect(deltaFor(1000)).toBe(DELTA_FLOOR)
    // 第 1 關最後一題仍然明顯，第 3 關已經要仔細看
    expect(deltaFor(4)).toBeGreaterThan(0.1)
    expect(deltaFor(14)).toBeLessThan(0.06)
  })

  it('倒數每關少一點，不低於下限', () => {
    expect(timeLimitFor(1)).toBe(TIME_START_MS)
    expect(timeLimitFor(2)).toBeLessThan(timeLimitFor(1))
    expect(timeLimitFor(50)).toBe(TIME_FLOOR_MS)
    for (let s = 2; s < 20; s++) expect(timeLimitFor(s)).toBeLessThanOrEqual(timeLimitFor(s - 1))
  })

  it('同一關的倒數一樣，題目跟著關卡變難', () => {
    const s1 = generateStage(createRng('X'), 1)
    const s6 = generateStage(createRng('X'), 6)
    expect(new Set(s1.map((q) => q.timeMs))).toEqual(new Set([TIME_START_MS]))
    expect(s6[0]!.size).toBeGreaterThan(s1[4]!.size)
    expect(s6[0]!.delta).toBeLessThan(s1[4]!.delta)
  })

  it('關卡數不合理時當作第 1 關', () => {
    expect(timeLimitFor(0)).toBe(TIME_START_MS)
    expect(timeLimitFor(Number.NaN)).toBe(TIME_START_MS)
    expect(progressIndex(-3, 0)).toBe(0)
    expect(generateStage(createRng('Z'), 0)[0]!.size).toBe(MIN_GRID)
  })
})

describe('計分', () => {
  it('越快加分越多，最多 10 分', () => {
    expect(speedBonus(0, 7000)).toBe(10)
    expect(speedBonus(3500, 7000)).toBe(5)
    expect(speedBonus(7000, 7000)).toBe(0)
  })

  it('超過基本秒數（多想一下）不倒扣，也不會變負', () => {
    expect(speedBonus(9000, 7000)).toBe(0)
    expect(speedBonus(-50, 7000)).toBe(10)
    expect(speedBonus(100, 0)).toBe(0)
  })

  it('答對分數 = 10 + 速度加分 + 2 × 連擊（最多 10 連擊）', () => {
    expect(pointsFor({ elapsedMs: 0, limitMs: 7000, combo: 1 })).toBe(10 + 10 + 2)
    expect(pointsFor({ elapsedMs: 7000, limitMs: 7000, combo: 0 })).toBe(10)
    expect(pointsFor({ elapsedMs: 0, limitMs: 7000, combo: 99 })).toBe(10 + 10 + COMBO_POINTS * COMBO_CAP)
    expect(pointsFor({ elapsedMs: 1400, limitMs: 7000, combo: 3 })).toBe(10 + 8 + 6)
  })

  it('加時常數是 2 秒', () => {
    expect(EXTRA_TIME_MS).toBe(2000)
  })
})

describe('顏色', () => {
  it('OKLCH 轉 hex 再轉回來，亮度幾乎不變', () => {
    for (const color of [
      { l: 0.62, c: 0.12, h: 30 },
      { l: 0.7, c: 0.1, h: 250 },
      { l: 0.8, c: 0.13, h: 100 },
    ]) {
      const back = hexToOklch(oklchToHex(color))
      expect(back.l).toBeCloseTo(color.l, 2)
      expect(hueDistance(back.h, color.h)).toBeLessThan(3)
    }
  })

  it('白與黑換算正確', () => {
    expect(oklchToHex({ l: 1, c: 0, h: 0 })).toBe('#ffffff')
    expect(oklchToHex({ l: 0, c: 0, h: 0 })).toBe('#000000')
    expect(hexToOklch('#ffffff').l).toBeCloseTo(1, 3)
  })

  it('最大彩度落在色域內，再大一點就超出', () => {
    for (const h of [0, 90, 145, 200, 265, 330]) {
      const c = maxChroma(0.7, h)
      expect(inSrgbGamut({ l: 0.7, c, h })).toBe(true)
      expect(inSrgbGamut({ l: 0.7, c: c + 0.01, h })).toBe(false)
    }
  })

  it('hex 格式錯誤會丟錯', () => {
    expect(() => hexToOklch('orange')).toThrow(RangeError)
  })

  it('不同色那一格只差在亮度，差距等於這題的色差', () => {
    const rng = createRng('swatch')
    for (let p = 0; p < 40; p++) {
      const delta = deltaFor(p)
      const s = pickSwatch(rng, delta, null)
      expect(s.base).not.toBe(s.odd)
      expect(Math.abs(s.oddLightness - s.lightness)).toBeCloseTo(delta, 9)
      const a = hexToOklch(s.base)
      const b = hexToOklch(s.odd)
      // 8 位元量化後仍保留大部分的亮度差
      expect(Math.abs(a.l - b.l)).toBeGreaterThan(delta * 0.75)
      expect(Math.abs(a.l - b.l)).toBeLessThan(delta * 1.25)
    }
  })

  it('大量抽樣：亮度在安全範圍、顏色在色域內、彩度不為零', () => {
    const rng = createRng('many')
    let hue: number | null = null
    for (let i = 0; i < 500; i++) {
      const s = pickSwatch(rng, deltaFor(i % 30), hue)
      expect(s.oddLightness).toBeGreaterThanOrEqual(ODD_LIGHTNESS_MIN - 1e-9)
      expect(s.oddLightness).toBeLessThanOrEqual(ODD_LIGHTNESS_MAX + 1e-9)
      expect(inSrgbGamut({ l: s.lightness, c: s.chroma, h: s.hue })).toBe(true)
      expect(inSrgbGamut({ l: s.oddLightness, c: s.chroma, h: s.hue })).toBe(true)
      expect(s.chroma).toBeGreaterThan(0.05)
      expect(s.base).toMatch(/^#[0-9a-f]{6}$/)
      if (hue !== null) expect(hueDistance(s.hue, hue)).toBeGreaterThanOrEqual(MIN_HUE_STEP - 1e-9)
      hue = s.hue
    }
  })

  it('同一關裡相鄰兩題的色相明顯不同', () => {
    const qs = generateStage(createRng('hue'), 4)
    for (let i = 1; i < qs.length; i++) {
      expect(hueDistance(qs[i]!.hue, qs[i - 1]!.hue)).toBeGreaterThanOrEqual(MIN_HUE_STEP - 1e-9)
    }
  })
})

describe('題目', () => {
  it('答案在格子範圍內，錯誤格子剛好是其他所有格', () => {
    for (let stage = 1; stage <= 8; stage++) {
      for (const q of generateStage(createRng(`q/${stage}`), stage)) {
        const cells = q.size * q.size
        expect(q.answer).toBeGreaterThanOrEqual(0)
        expect(q.answer).toBeLessThan(cells)
        expect(q.decoys).toHaveLength(cells - 1)
        expect(q.decoys).not.toContain(q.answer)
        expect(new Set(q.decoys).size).toBe(cells - 1)
      }
    }
  })

  it('答案位置有變化，不會總在同一格', () => {
    const answers = new Set<number>()
    for (let i = 0; i < 20; i++) answers.add(makeQuestion(createRng(`a/${i}`), 6, 0, null).answer)
    expect(answers.size).toBeGreaterThan(5)
  })

  it('挑色抽亂數的次數固定：不管亮度往哪邊調，之後的亂數序列都一樣', () => {
    // 色差很大時會被迫改方向，很小時不會；兩種情況抽完之後的下一個數字要相同
    const a = createRng('fixed')
    pickSwatch(a, 0.01, 120)
    const b = createRng('fixed')
    pickSwatch(b, 0.3, 120)
    expect(a.next()).toBe(b.next())
  })

  it('同一題不受前一題色相以外的東西影響', () => {
    const a = makeQuestion(createRng('m'), 3, 2, 40)
    const b = makeQuestion(createRng('m'), 3, 2, 40)
    expect(a).toEqual(b)
  })

  it('刪去一半：拿掉一半錯誤格子，不含答案', () => {
    const q = makeQuestion(createRng('h'), 1, 0, null) // 2×2：3 個錯誤格刪 1 個
    expect(halveTargets(q)).toHaveLength(1)
    const big = makeQuestion(createRng('h'), 8, 0, null) // 7×7：48 個錯誤格刪 24 個
    const targets = halveTargets(big)
    expect(targets).toHaveLength(24)
    expect(targets).not.toContain(big.answer)
    expect(halveTargets({ decoys: [] })).toEqual([])
  })
})

describe('鍵盤與位置', () => {
  it('索引轉成第幾列第幾格', () => {
    expect(cellPosition(0, 3)).toEqual({ row: 1, col: 1 })
    expect(cellPosition(5, 3)).toEqual({ row: 2, col: 3 })
    expect(cellPosition(48, 7)).toEqual({ row: 7, col: 7 })
  })

  it('方向鍵移動，碰到邊緣停住', () => {
    expect(moveFocus(4, 3, 'up')).toBe(1)
    expect(moveFocus(4, 3, 'down')).toBe(7)
    expect(moveFocus(4, 3, 'left')).toBe(3)
    expect(moveFocus(4, 3, 'right')).toBe(5)
    expect(moveFocus(0, 3, 'up')).toBe(0)
    expect(moveFocus(0, 3, 'left')).toBe(0)
    expect(moveFocus(8, 3, 'down')).toBe(8)
    expect(moveFocus(8, 3, 'right')).toBe(8)
  })

  it('換題時焦點留在差不多的位置', () => {
    expect(carryFocus(3, 2, 3)).toBe(4) // 2×2 右下 → 3×3 第 2 列第 2 格
    expect(carryFocus(8, 3, 2)).toBe(3) // 3×3 右下 → 2×2 右下
    expect(carryFocus(5, 3, 3)).toBe(5)
    expect(carryFocus(5, 0, 3)).toBe(0)
  })
})
