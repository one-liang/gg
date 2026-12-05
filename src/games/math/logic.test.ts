import { describe, expect, it } from 'vitest'
import { createRng } from '../../core/rng'
import { Run } from '../../core/run'
import {
  COMBO_CAP,
  QUESTIONS_PER_STAGE,
  apply,
  difficulty,
  evaluate,
  generateStage,
  ignorePrecedence,
  isTwoOps,
  scoreFor,
  speedBonus,
  swapDigits,
  timeLimitMs,
  type Op,
  type Question,
} from './logic'
import { mathMeta } from './meta'

const SEEDS = Array.from({ length: 160 }, (_, i) => `M${i.toString(16).toUpperCase().padStart(3, '0')}-TEST`)

function stage(seed: string, n: number): Question[] {
  return generateStage(createRng(seed).fork(String(n)), n)
}

/** 很多種子、某一關的所有題目。 */
function sample(n: number, seeds = SEEDS): Question[] {
  return seeds.flatMap((seed) => stage(seed, n))
}

const opsOf = (q: Question) => q.tokens.filter((t): t is Op => typeof t === 'string')
const numsOf = (q: Question) => q.tokens.filter((t): t is number => typeof t === 'number')
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length

describe('計算', () => {
  it('先乘除後加減', () => {
    expect(evaluate([3, '+', 4, '×', 5])).toBe(23)
    expect(evaluate([18, '−', 12, '÷', 3])).toBe(14)
    expect(evaluate([6, '×', 7, '−', 2])).toBe(40)
    expect(evaluate([7, '×', 6])).toBe(42)
  })

  it('出現負數或除不盡就回傳 null', () => {
    expect(evaluate([3, '−', 5])).toBeNull()
    expect(evaluate([7, '÷', 2])).toBeNull()
    expect(evaluate([7, '÷', 0])).toBeNull()
    expect(apply(2, '−', 3)).toBeNull()
  })

  it('忘了先乘除、從左算到右的答案', () => {
    expect(ignorePrecedence([3, '+', 4, '×', 5])).toBe(35)
    expect(ignorePrecedence([30, '−', 9, '×', 3])).toBe(63)
    // 從左算到右剛好是對的，就不算這種錯
    expect(ignorePrecedence([6, '×', 7, '+', 2])).toBeNull()
    // 從左算到右除不盡
    expect(ignorePrecedence([22, '+', 18, '÷', 6])).toBeNull()
  })

  it('最後兩位數字對調', () => {
    expect(swapDigits(42)).toBe(24)
    expect(swapDigits(132)).toBe(123)
    expect(swapDigits(30)).toBeNull()
    expect(swapDigits(44)).toBeNull()
    expect(swapDigits(7)).toBeNull()
  })
})

describe('出題：可重現', () => {
  it('同一個種子、同一關，題目完全一樣', () => {
    expect(stage('4F2A-91C0', 3)).toEqual(stage('4F2A-91C0', 3))
  })

  it('跟平台的 Run.stageRng 接起來也一樣', () => {
    const a = new Run({ seed: '4F2A-91C0', perks: mathMeta.perks })
    const b = new Run({ seed: '4F2A-91C0', perks: mathMeta.perks })
    expect(generateStage(a.stageRng(5), 5)).toEqual(generateStage(b.stageRng(5), 5))
  })

  it('不同種子或不同關卡會出不同的題目', () => {
    expect(stage('AAAA-0001', 2)).not.toEqual(stage('AAAA-0002', 2))
    expect(stage('AAAA-0001', 2)).not.toEqual(stage('AAAA-0001', 3))
  })
})

describe('出題：每一題都合法', () => {
  for (const n of [1, 2, 3, 4, 5, 6, 7, 10]) {
    it(`第 ${n} 關：8 題、不重複、沒有負數、除法都整除`, () => {
      for (const seed of SEEDS.slice(0, 80)) {
        const qs = stage(seed, n)
        expect(qs).toHaveLength(QUESTIONS_PER_STAGE)
        expect(new Set(qs.map((q) => q.tokens.join(' '))).size).toBe(QUESTIONS_PER_STAGE)
        for (const q of qs) {
          expect(evaluate(q.tokens)).toBe(q.answer)
          expect(Number.isInteger(q.answer) && q.answer >= 0).toBe(true)
          expect(Number.isInteger(q.shown) && q.shown >= 0).toBe(true)
          expect(q.correct).toBe(q.shown === q.answer)
          expect(q.wrong === null).toBe(q.correct)
          for (let i = 1; i < q.tokens.length; i += 2) {
            const left = q.tokens[i - 1] as number
            const right = q.tokens[i + 1] as number
            if (q.tokens[i] === '÷') expect(right > 0 && left % right === 0).toBe(true)
            if (q.tokens[i] === '−' && q.tokens.length === 3) expect(left >= right).toBe(true)
          }
        }
      }
    })
  }
})

describe('出題：對錯比例', () => {
  it('整體接近一半一半', () => {
    const all = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => sample(n))
    const ratio = all.filter((q) => q.correct).length / all.length
    expect(ratio).toBeGreaterThan(0.46)
    expect(ratio).toBeLessThan(0.54)
  })

  it('同一個答案最多連續 3 題', () => {
    for (const seed of SEEDS) {
      const verdicts = stage(seed, 4).map((q) => q.correct)
      let run = 1
      for (let i = 1; i < verdicts.length; i++) {
        run = verdicts[i] === verdicts[i - 1] ? run + 1 : 1
        expect(run).toBeLessThanOrEqual(3)
      }
    }
  })
})

describe('出題：錯誤答案像真的', () => {
  const wrongs = [1, 2, 3, 4, 5, 6, 7].flatMap((n) => sample(n)).filter((q) => !q.correct)

  it('每一種錯法都跟正確答案有明確的關係', () => {
    for (const q of wrongs) {
      const diff = q.shown - q.answer
      switch (q.wrong) {
        case 'offset':
          expect([1, 2, 10]).toContain(Math.abs(diff))
          if (Math.abs(diff) === 10) {
            // 差 10 只出現在加減乘，而且不會讓位數變少
            expect(opsOf(q).length === 1 && opsOf(q)[0] === '÷').toBe(false)
            expect(q.answer).toBeGreaterThanOrEqual(diff > 0 ? 10 : 20)
          }
          break
        case 'swap': {
          const s = String(q.answer)
          const swapped = s.slice(0, -2) + s.at(-1) + s.at(-2)
          expect(String(q.shown)).toBe(swapped)
          break
        }
        case 'table': {
          // 背錯一格：(a ± 1) × b 或 a × (b ± 1)，而且不會退到 × 1
          const [a, op, b] = q.tokens as [number, Op, number]
          expect(op).toBe('×')
          const neighbours = [(a + 1) * b, a * (b + 1), a > 2 ? (a - 1) * b : -1, b > 2 ? a * (b - 1) : -1]
          expect(neighbours).toContain(q.shown)
          break
        }
        case 'operator': {
          const [a, op, b] = q.tokens as [number, Op, number]
          const expected = { '+': Math.abs(a - b), '−': a + b, '×': a + b, '÷': a - b }[op]
          expect(q.shown).toBe(expected)
          break
        }
        case 'precedence':
          // 只有「加減在前、乘除在後」才會因為從左算到右而算錯
          expect(isTwoOps(q)).toBe(true)
          expect(['+', '−']).toContain(q.tokens[1])
          expect(q.shown).toBe(ignorePrecedence(q.tokens))
          break
        default:
          throw new Error(`錯誤答案少了來源：${q.tokens.join(' ')} = ${q.shown}`)
      }
    }
  })

  it('大部分只差一點點（±1、±2、±10、背錯一格或數字對調）', () => {
    const close = wrongs.filter((q) => q.wrong === 'offset' || q.wrong === 'table' || q.wrong === 'swap')
    expect(close.length / wrongs.length).toBeGreaterThan(0.6)
  })

  it('每一種錯法都會出現', () => {
    const kinds = new Set(wrongs.map((q) => q.wrong))
    for (const kind of ['offset', 'swap', 'table', 'operator', 'precedence']) expect(kinds).toContain(kind)
  })
})

describe('出題：難度逐關上升', () => {
  it('第 1 關只有個位數加減', () => {
    for (const q of sample(1)) {
      expect(isTwoOps(q)).toBe(false)
      expect(['+', '−']).toContain(opsOf(q)[0])
      for (const n of numsOf(q)) expect(n).toBeLessThanOrEqual(9)
    }
  })

  it('第 2 關是兩位數加減', () => {
    for (const q of sample(2)) {
      expect(isTwoOps(q)).toBe(false)
      expect(['+', '−']).toContain(opsOf(q)[0])
      expect(Math.max(...numsOf(q))).toBeGreaterThanOrEqual(10)
    }
  })

  it('第 3 關加入乘法、第 4 關加入除法', () => {
    const s3 = sample(3).flatMap(opsOf)
    expect(s3).toContain('×')
    expect(s3).not.toContain('÷')
    const s4 = sample(4).flatMap(opsOf)
    expect(s4).toContain('÷')
    for (const q of [...sample(3), ...sample(4)]) expect(isTwoOps(q)).toBe(false)
  })

  it('第 5 關開始偶爾有兩個運算子，越後面越常見', () => {
    const share = (n: number) => sample(n).filter(isTwoOps).length / (SEEDS.length * QUESTIONS_PER_STAGE)
    expect(share(4)).toBe(0)
    expect(share(5)).toBeGreaterThan(0.15)
    expect(share(7)).toBeGreaterThan(share(5))
    expect(share(7)).toBeLessThan(0.6)
  })

  it('數字逐關變大', () => {
    const avg = (n: number) => mean(sample(n).map((q) => Math.max(q.answer, ...numsOf(q))))
    expect(avg(2)).toBeGreaterThan(avg(1))
    expect(avg(7)).toBeGreaterThan(avg(4))
  })

  it('第 7 關以後難度封頂', () => {
    expect(difficulty(12)).toBe(difficulty(7))
    expect(difficulty(0)).toBe(difficulty(1))
  })
})

describe('倒數', () => {
  it('第 1 關 5 秒，逐關縮短但不低於 3 秒', () => {
    expect(timeLimitMs(1)).toBe(5000)
    let previous = Infinity
    for (let n = 1; n <= 30; n++) {
      const ms = timeLimitMs(n)
      expect(ms).toBeLessThanOrEqual(previous)
      expect(ms).toBeGreaterThanOrEqual(3000)
      previous = ms
    }
    expect(timeLimitMs(20)).toBeLessThanOrEqual(3100)
  })

  it('多想一下每層加 1 秒，兩個運算子多 1 秒', () => {
    expect(timeLimitMs(3, 2)).toBe(timeLimitMs(3) + 2000)
    expect(timeLimitMs(5, 0, true)).toBe(timeLimitMs(5) + 1000)
  })
})

describe('計分', () => {
  it('速度加分 0 到 10', () => {
    expect(speedBonus(5000, 5000)).toBe(10)
    expect(speedBonus(2500, 5000)).toBe(5)
    expect(speedBonus(0, 5000)).toBe(0)
    expect(speedBonus(-100, 5000)).toBe(0)
    expect(speedBonus(9000, 5000)).toBe(10)
  })

  it('10 + 速度加分 + 2 × 連擊（最多算到 10）', () => {
    expect(scoreFor({ remainingMs: 5000, limitMs: 5000, combo: 1, doubled: false })).toBe(22)
    expect(scoreFor({ remainingMs: 0, limitMs: 5000, combo: 0, doubled: false })).toBe(10)
    expect(scoreFor({ remainingMs: 0, limitMs: 5000, combo: 25, doubled: false })).toBe(10 + 2 * COMBO_CAP)
  })

  it('雙倍分數期間乘 2', () => {
    expect(scoreFor({ remainingMs: 2500, limitMs: 5000, combo: 3, doubled: true })).toBe((10 + 5 + 6) * 2)
  })
})
