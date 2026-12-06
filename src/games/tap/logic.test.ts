import { describe, expect, it } from 'vitest'
import { createRng } from '../../core/rng'
import {
  BOMB_LIFE_FLOOR,
  CHAIN_REACH,
  GOLD_LIFE_FLOOR,
  LIFE_FLOOR,
  MIN_HIT_RADIUS,
  MIN_TARGET_SIZE,
  buildWave,
  chainVictims,
  effectiveLife,
  extentRadius,
  hitPoints,
  hitRadius,
  pickNearest,
  placeSpawns,
  visualRadius,
  waveConfig,
  waveDuration,
  type Field,
  type Placed,
} from './logic'

const waveFor = (seed: string, stage: number) => buildWave(createRng(seed).fork(String(stage)), stage)
const SEEDS = ['4F2A-91C0', '0000-0000', 'FFFF-FFFF', 'A1B2-C3D4', '1234-ABCD']
const PHONE: Field = { w: 390, h: 560 }

describe('waveConfig', () => {
  it('第一關：12 個目標、少量炸彈、沒有星星靶、存活約 1.8 秒', () => {
    const c = waveConfig(1)
    expect(c.targets).toBe(12)
    expect(c.bombs).toBeGreaterThanOrEqual(1)
    expect(c.bombs).toBeLessThanOrEqual(3)
    expect(c.golds).toBe(0)
    expect(c.life).toBeCloseTo(1.8)
    expect(c.size).toBeGreaterThanOrEqual(MIN_TARGET_SIZE)
  })

  it('越後面越難：目標變多、存活變短（不低於下限）、炸彈比例變高、出現星星靶', () => {
    let prev = waveConfig(1)
    for (let s = 2; s <= 15; s++) {
      const c = waveConfig(s)
      expect(c.targets).toBeGreaterThanOrEqual(prev.targets)
      expect(c.life).toBeLessThanOrEqual(prev.life)
      expect(c.life).toBeGreaterThanOrEqual(LIFE_FLOOR)
      expect(c.goldLife).toBeGreaterThanOrEqual(GOLD_LIFE_FLOOR)
      expect(c.bombLife).toBeGreaterThanOrEqual(BOMB_LIFE_FLOOR)
      expect(c.bombs).toBeGreaterThanOrEqual(prev.bombs)
      expect(c.golds).toBeGreaterThanOrEqual(1)
      expect(c.size).toBeGreaterThanOrEqual(MIN_TARGET_SIZE)
      prev = c
    }
    expect(waveConfig(10).life).toBe(LIFE_FLOOR)
    const share = (s: number) => waveConfig(s).bombs / (waveConfig(s).bombs + waveConfig(s).targets)
    expect(share(1)).toBeLessThan(share(4))
    expect(share(4)).toBeLessThan(share(7))
  })

  it('關卡數不合理時當成第一關', () => {
    expect(waveConfig(0)).toEqual(waveConfig(1))
    expect(waveConfig(-3).stage).toBe(1)
  })
})

describe('buildWave', () => {
  it('同一個種子同一關排出一模一樣的一波', () => {
    expect(waveFor('4F2A-91C0', 3)).toEqual(waveFor('4F2A-91C0', 3))
  })

  it('不同關卡或不同種子排出不同的一波', () => {
    expect(waveFor('4F2A-91C0', 3)).not.toEqual(waveFor('4F2A-91C0', 4))
    expect(waveFor('4F2A-91C0', 3)).not.toEqual(waveFor('0000-0000', 3))
  })

  it('數量符合規格、頭尾都是一般目標、炸彈不會連續三顆、星星靶不會一開始就出現', () => {
    for (const seed of SEEDS) {
      for (let stage = 1; stage <= 12; stage++) {
        const c = waveConfig(stage)
        const wave = waveFor(seed, stage)
        const count = (k: string) => wave.filter((s) => s.kind === k).length
        expect(count('target') + count('gold')).toBe(c.targets)
        expect(count('gold')).toBe(c.golds)
        expect(count('bomb')).toBe(c.bombs)
        expect(wave[0]!.kind).toBe('target')
        expect(wave[wave.length - 1]!.kind).toBe('target')
        expect(wave.slice(0, 3).some((s) => s.kind === 'gold')).toBe(false)
        for (let i = 2; i < wave.length; i++) {
          const run = [wave[i - 2]!, wave[i - 1]!, wave[i]!].every((s) => s.kind === 'bomb')
          expect(run).toBe(false)
        }
        wave.forEach((s, i) => expect(s.index).toBe(i))
      }
    }
  })

  it('時間依序排好，一波大約 20 到 30 秒', () => {
    for (const seed of SEEDS) {
      for (let stage = 1; stage <= 12; stage++) {
        const wave = waveFor(seed, stage)
        for (let i = 1; i < wave.length; i++) expect(wave[i]!.at).toBeGreaterThanOrEqual(wave[i - 1]!.at)
        expect(wave[0]!.at).toBeGreaterThan(0)
        const total = waveDuration(wave)
        expect(total).toBeGreaterThanOrEqual(20)
        expect(total).toBeLessThanOrEqual(30)
      }
    }
  })

  it('存活時間不低於下限、目標起始直徑至少 56px', () => {
    for (const seed of SEEDS) {
      for (let stage = 1; stage <= 12; stage++) {
        for (const s of waveFor(seed, stage)) {
          const floor = s.kind === 'bomb' ? BOMB_LIFE_FLOOR : s.kind === 'gold' ? GOLD_LIFE_FLOOR : LIFE_FLOOR
          expect(s.life).toBeGreaterThanOrEqual(floor)
          expect(s.size).toBeGreaterThanOrEqual(MIN_TARGET_SIZE)
        }
      }
    }
  })

  it('後面的關卡會有幾乎同時冒出來的目標', () => {
    const wave = waveFor('4F2A-91C0', 8)
    const tight = wave.slice(1).filter((s, i) => s.at - wave[i]!.at < 0.35)
    expect(tight.length).toBeGreaterThan(0)
  })

  it('「放慢」只拉長目標，不拉長炸彈', () => {
    expect(effectiveLife({ kind: 'target', life: 1 }, 1.25)).toBeCloseTo(1.25)
    expect(effectiveLife({ kind: 'gold', life: 1 }, 1.5625)).toBeCloseTo(1.5625)
    expect(effectiveLife({ kind: 'bomb', life: 2 }, 1.25)).toBe(2)
  })
})

describe('placeSpawns', () => {
  const overlaps = (placed: Placed[], lifeScale: number, gap: number) => {
    const bad: [number, number][] = []
    for (let i = 0; i < placed.length; i++) {
      for (let j = 0; j < i; j++) {
        const a = placed[i]!
        const b = placed[j]!
        if (b.at + effectiveLife(b, lifeScale) <= a.at) continue
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (d < extentRadius(a.kind, a.size) + extentRadius(b.kind, b.size) + gap - 0.5) bad.push([j, i])
      }
    }
    return bad
  }

  it('同一個種子、同樣的場地排出同樣的位置', () => {
    const wave = waveFor('4F2A-91C0', 4)
    const a = placeSpawns(wave, PHONE, createRng('x').fork('place'))
    const b = placeSpawns(wave, PHONE, createRng('x').fork('place'))
    expect(a).toEqual(b)
  })

  it('每個東西都完整待在場地裡', () => {
    for (const seed of SEEDS) {
      for (const stage of [1, 4, 8]) {
        const wave = waveFor(seed, stage)
        const placed = placeSpawns(wave, PHONE, createRng(seed).fork('place'))
        expect(placed).toHaveLength(wave.length)
        for (const p of placed) {
          const r = extentRadius(p.kind, p.size)
          expect(p.x - r).toBeGreaterThanOrEqual(0)
          expect(p.y - r).toBeGreaterThanOrEqual(0)
          expect(p.x + r).toBeLessThanOrEqual(PHONE.w)
          expect(p.y + r).toBeLessThanOrEqual(PHONE.h)
        }
      }
    }
  })

  it('同時在場上的東西不會互相重疊（含放慢後拉長的時間）', () => {
    for (const seed of SEEDS) {
      for (const stage of [1, 3, 6, 9]) {
        for (const lifeScale of [1, 1.5625]) {
          const wave = waveFor(seed, stage)
          const placed = placeSpawns(wave, PHONE, createRng(seed).fork('place'), { lifeScale })
          expect(overlaps(placed, lifeScale, 12)).toEqual([])
        }
      }
    }
  })

  it('不會改動時間、種類與存活時間', () => {
    const wave = waveFor('A1B2-C3D4', 5)
    const placed = placeSpawns(wave, PHONE, createRng('p'))
    expect(placed.map(({ x: _x, y: _y, ...rest }) => rest)).toEqual(wave)
  })

  it('場地太小時退而求其次放在中間，不會丟錯', () => {
    const wave = waveFor('4F2A-91C0', 1)
    const placed = placeSpawns(wave, { w: 40, h: 40 }, createRng('tiny'))
    for (const p of placed) {
      expect(p.x).toBe(20)
      expect(p.y).toBe(20)
    }
  })
})

describe('visualRadius / hitRadius', () => {
  it('目標隨時間縮小到一半，炸彈不變', () => {
    expect(visualRadius('target', 80, 0)).toBe(40)
    expect(visualRadius('target', 80, 1)).toBe(20)
    expect(visualRadius('target', 80, 2)).toBe(20)
    expect(visualRadius('bomb', 56, 0.9)).toBe(28)
  })

  it('目標的判定半徑永遠不小於 22px（直徑 44px）', () => {
    for (const size of [56, 64, 88]) {
      for (let p = 0; p <= 1; p += 0.1) {
        expect(hitRadius('gold', visualRadius('gold', size, p))).toBeGreaterThanOrEqual(MIN_HIT_RADIUS)
        expect(hitRadius('target', visualRadius('target', size, p))).toBeGreaterThanOrEqual(MIN_HIT_RADIUS)
      }
    }
  })

  it('「大範圍」每層讓目標判定半徑多 25%，炸彈不受影響', () => {
    const base = hitRadius('target', 40)
    expect(hitRadius('target', 40, 1)).toBeCloseTo(base * 1.25)
    expect(hitRadius('target', 40, 2)).toBeCloseTo(base * 1.5)
    expect(hitRadius('bomb', 28, 2)).toBe(hitRadius('bomb', 28, 0))
    expect(hitRadius('bomb', 28)).toBeLessThan(28)
  })
})

describe('pickNearest', () => {
  const items = [
    { id: 1, x: 100, y: 100, hitR: 30 },
    { id: 2, x: 150, y: 100, hitR: 30 },
    { id: 3, x: 300, y: 300, hitR: 22 },
  ]

  it('落在判定範圍內就選中', () => {
    expect(pickNearest(items, 300, 318)?.id).toBe(3)
  })

  it('落在好幾個範圍內時選中心最近的', () => {
    expect(pickNearest(items, 120, 100)?.id).toBe(1)
    expect(pickNearest(items, 130, 100)?.id).toBe(2)
  })

  it('點空白處什麼都沒選到', () => {
    expect(pickNearest(items, 10, 10)).toBeNull()
    expect(pickNearest(items, 300, 323)).toBeNull()
    expect(pickNearest([], 0, 0)).toBeNull()
  })
})

describe('chainVictims', () => {
  const origin = { id: 1, x: 100, y: 100, r: 30, kind: 'target' as const }

  it('附近的目標一起消掉，炸彈和遠的目標不算', () => {
    const items = [
      origin,
      { id: 2, x: 100 + 30 + CHAIN_REACH + 25, y: 100, r: 25, kind: 'target' as const },
      { id: 3, x: 100, y: 100 + 30 + CHAIN_REACH + 20 + 1, r: 20, kind: 'gold' as const },
      { id: 4, x: 160, y: 100, r: 28, kind: 'bomb' as const },
      { id: 5, x: 400, y: 400, r: 40, kind: 'target' as const },
    ]
    expect(chainVictims(origin, items).map((i) => i.id)).toEqual([2])
  })
})

describe('hitPoints', () => {
  it('越早點分數越高', () => {
    expect(hitPoints('target', 0, 1)).toBeGreaterThan(hitPoints('target', 0.5, 1))
    expect(hitPoints('target', 0.5, 1)).toBeGreaterThan(hitPoints('target', 1, 1))
  })

  it('10 + 速度分 + 2 × 連擊（最多算到 10）', () => {
    expect(hitPoints('target', 0, 1)).toBe(10 + 10 + 2)
    expect(hitPoints('target', 1, 0)).toBe(10)
    expect(hitPoints('target', 0.5, 4)).toBe(10 + 5 + 8)
    expect(hitPoints('target', 1, 10)).toBe(30)
    expect(hitPoints('target', 1, 50)).toBe(30)
  })

  it('星星靶整筆乘三', () => {
    expect(hitPoints('gold', 0.2, 3)).toBe(hitPoints('target', 0.2, 3) * 3)
  })
})
