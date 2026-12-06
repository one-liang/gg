import { describe, expect, it } from 'vitest'
import { createRng, hashSeed, isSeedCode, normalizeSeedCode, randomSeedCode } from './rng'

const take = (seed: string, n: number) => {
  const rng = createRng(seed)
  return Array.from({ length: n }, () => rng.next())
}

describe('hashSeed', () => {
  it('同一個字串得到同一個 32 位元無號整數', () => {
    expect(hashSeed('4F2A-91C0')).toBe(hashSeed('4F2A-91C0'))
    expect(hashSeed('a')).not.toBe(hashSeed('b'))
    const h = hashSeed('anything')
    expect(Number.isInteger(h)).toBe(true)
    expect(h).toBeGreaterThanOrEqual(0)
    expect(h).toBeLessThan(2 ** 32)
  })
})

describe('createRng', () => {
  it('同一個種子產生同一串數字，不同種子不同', () => {
    expect(take('seed-1', 20)).toEqual(take('seed-1', 20))
    expect(take('seed-1', 20)).not.toEqual(take('seed-2', 20))
  })

  it('next() 落在 [0, 1)', () => {
    for (const v of take('range', 2000)) {
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
  })

  it('int() 是整數且包含兩端', () => {
    const rng = createRng('int')
    const seen = new Set<number>()
    for (let i = 0; i < 2000; i++) {
      const v = rng.int(1, 6)
      expect(Number.isInteger(v)).toBe(true)
      expect(v).toBeGreaterThanOrEqual(1)
      expect(v).toBeLessThanOrEqual(6)
      seen.add(v)
    }
    expect([...seen].sort()).toEqual([1, 2, 3, 4, 5, 6])
    expect(rng.int(4, 4)).toBe(4)
  })

  it('int() 拒絕不合理的範圍', () => {
    const rng = createRng('bad')
    expect(() => rng.int(5, 1)).toThrow(RangeError)
    expect(() => rng.int(0.5, 2)).toThrow(RangeError)
  })

  it('pick() 可重現，空陣列會丟錯', () => {
    const items = ['a', 'b', 'c', 'd']
    expect(createRng('p').pick(items)).toBe(createRng('p').pick(items))
    expect(() => createRng('p').pick([])).toThrow(RangeError)
  })

  it('shuffle() 是原陣列的排列、不改動原陣列、可重現', () => {
    const items = [1, 2, 3, 4, 5, 6, 7, 8]
    const a = createRng('s').shuffle(items)
    expect(a).toEqual(createRng('s').shuffle(items))
    expect([...a].sort((x, y) => x - y)).toEqual(items)
    expect(items).toEqual([1, 2, 3, 4, 5, 6, 7, 8])
  })

  it('sample() 不重複', () => {
    const picked = createRng('sample').sample([1, 2, 3, 4, 5], 3)
    expect(picked).toHaveLength(3)
    expect(new Set(picked).size).toBe(3)
    expect(createRng('sample').sample([1, 2], 5)).toHaveLength(2)
  })

  it('fork() 不受父序列已抽了多少次影響', () => {
    const a = createRng('root')
    const b = createRng('root')
    for (let i = 0; i < 37; i++) b.next()
    expect(a.fork('level').next()).toBe(b.fork('level').next())
    expect(a.fork('level').next()).not.toBe(a.fork('other').next())
    expect(a.fork('level').seed).toBe('root/level')
  })
})

describe('本局編號', () => {
  it('randomSeedCode() 產生 XXXX-XXXX 大寫十六進位', () => {
    for (let i = 0; i < 50; i++) expect(isSeedCode(randomSeedCode())).toBe(true)
    expect(randomSeedCode(() => 0)).toBe('0000-0000')
    expect(randomSeedCode(() => 0.999999999)).toMatch(/^FFFF-FFF/)
  })

  it('normalizeSeedCode() 整理使用者輸入', () => {
    expect(normalizeSeedCode('4f2a91c0')).toBe('4F2A-91C0')
    expect(normalizeSeedCode(' 4F2A-91C0 ')).toBe('4F2A-91C0')
    expect(normalizeSeedCode('4F2A 91C0')).toBe('4F2A-91C0')
    expect(normalizeSeedCode('123')).toBeNull()
    expect(normalizeSeedCode('ZZZZ-ZZZZ')).toBeNull()
  })
})
