import { describe, expect, it } from 'vitest'
import { createRng } from '../../core/rng'
import {
  ALLOWANCE_PER_STACK,
  BOARD_SIZES,
  FACES,
  MIN_BASE_LIMIT,
  autoMatch,
  boardSize,
  coverOpen,
  createBoard,
  dealBoard,
  fitCards,
  flipCard,
  matchPoints,
  mistakeLimit,
  mistakesLeft,
  moveFocus,
  pairsOf,
  peekSeconds,
  type Board,
} from './logic'

/** 找出某張牌的另一半。 */
function partnerOf(board: Board, index: number): number {
  return board.faces.findIndex((f, i) => i !== index && f === board.faces[index])
}

/** 找一張和 index 不同圖案、還蓋著的牌。 */
function strangerOf(board: Board, index: number): number {
  return board.faces.findIndex((f, i) => board.states[i] === 'hidden' && f !== board.faces[index])
}

describe('盤面大小', () => {
  it('依關卡變大，最後停在 5×6', () => {
    expect(boardSize(1)).toEqual({ cols: 3, rows: 4 })
    expect(boardSize(2)).toEqual({ cols: 4, rows: 4 })
    expect(boardSize(3)).toEqual({ cols: 4, rows: 5 })
    expect(boardSize(4)).toEqual({ cols: 4, rows: 6 })
    expect(boardSize(5)).toEqual({ cols: 5, rows: 6 })
    expect(boardSize(12)).toEqual({ cols: 5, rows: 6 })
    expect(boardSize(0)).toEqual({ cols: 3, rows: 4 })
  })

  it('每個盤面都是偶數張，而且圖案夠用', () => {
    for (const size of BOARD_SIZES) {
      expect((size.cols * size.rows) % 2).toBe(0)
      expect(pairsOf(size)).toBeLessThanOrEqual(FACES.length)
    }
  })
})

describe('發牌', () => {
  it('每個圖案剛好兩張，張數符合盤面', () => {
    for (let stage = 1; stage <= 6; stage++) {
      const deal = dealBoard(createRng(`seed/${stage}`), stage)
      expect(deal.faces).toHaveLength(deal.cols * deal.rows)
      const counts = new Map<string, number>()
      for (const f of deal.faces) counts.set(f, (counts.get(f) ?? 0) + 1)
      expect(counts.size).toBe(deal.pairs)
      expect([...counts.values()].every((n) => n === 2)).toBe(true)
    }
  })

  it('同一個種子發出一樣的牌，不同種子通常不一樣', () => {
    const a = dealBoard(createRng('4F2A-91C0/level/3'), 3)
    const b = dealBoard(createRng('4F2A-91C0/level/3'), 3)
    const c = dealBoard(createRng('0000-0001/level/3'), 3)
    expect(a.faces).toEqual(b.faces)
    expect(a.faces).not.toEqual(c.faces)
  })
})

describe('翻錯上限', () => {
  it('組數 / 2 進位再加 2', () => {
    expect(mistakeLimit(6, 1)).toBe(5)
    expect(mistakeLimit(8, 2)).toBe(6)
    expect(mistakeLimit(10, 3)).toBe(7)
    expect(mistakeLimit(12, 4)).toBe(8)
    expect(mistakeLimit(15, 5)).toBe(10)
  })

  it('盤面封頂後每關少 1，最低到下限', () => {
    expect(mistakeLimit(15, 6)).toBe(9)
    expect(mistakeLimit(15, 8)).toBe(7)
    expect(mistakeLimit(15, 30)).toBe(MIN_BASE_LIMIT)
  })

  it('「多一次機會」每層 +2', () => {
    expect(mistakeLimit(6, 1, 1)).toBe(5 + ALLOWANCE_PER_STACK)
    expect(mistakeLimit(15, 30, 3)).toBe(MIN_BASE_LIMIT + 3 * ALLOWANCE_PER_STACK)
  })
})

describe('計分', () => {
  it('第一次配對 10 分，之後每級連擊 +5，最多 6 級', () => {
    expect(matchPoints(1)).toBe(10)
    expect(matchPoints(2)).toBe(15)
    expect(matchPoints(4)).toBe(25)
    expect(matchPoints(7)).toBe(40)
    expect(matchPoints(20)).toBe(40)
  })

  it('「連擊加成」每層讓每級多 3 分', () => {
    expect(matchPoints(1, 2)).toBe(10)
    expect(matchPoints(2, 1)).toBe(18)
    expect(matchPoints(7, 2)).toBe(10 + 11 * 6)
  })

  it('偷看每層 1 秒', () => {
    expect(peekSeconds(0)).toBe(0)
    expect(peekSeconds(2)).toBe(2)
  })
})

describe('翻牌判定', () => {
  const fresh = (limit = 2) => createBoard(dealBoard(createRng('flip'), 1), limit)

  it('翻到一樣的就配對，配完整盤回報過關', () => {
    const board = fresh()
    const done = new Set<number>()
    let last = null as ReturnType<typeof flipCard> | null
    for (let i = 0; i < board.faces.length; i++) {
      if (done.has(i)) continue
      const j = partnerOf(board, i)
      expect(flipCard(board, i)).toEqual({ kind: 'first', index: i })
      last = flipCard(board, j)
      expect(last.kind).toBe('match')
      done.add(i).add(j)
    }
    expect(last).toEqual(expect.objectContaining({ kind: 'match', cleared: true }))
    expect(board.matched).toBe(board.pairs)
    expect(board.states.every((s) => s === 'matched')).toBe(true)
  })

  it('翻錯累加次數；兩張翻開時不能再翻，蓋回去才可以', () => {
    const board = fresh()
    const a = 0
    const b = strangerOf(board, a)
    flipCard(board, a)
    expect(flipCard(board, b)).toEqual({ kind: 'mismatch', pair: [a, b], heartLost: false })
    expect(board.mistakes).toBe(1)
    expect(mistakesLeft(board)).toBe(1)
    const c = board.states.findIndex((s) => s === 'hidden')
    expect(flipCard(board, c)).toEqual({ kind: 'ignored' })
    expect(coverOpen(board)).toEqual([a, b])
    expect(board.states[a]).toBe('hidden')
    expect(flipCard(board, c).kind).toBe('first')
  })

  it('超過上限才扣心，扣完歸零、盤面繼續', () => {
    const board = fresh(2)
    const miss = () => {
      const a = board.states.findIndex((s) => s === 'hidden')
      const b = strangerOf(board, a)
      flipCard(board, a)
      const r = flipCard(board, b)
      coverOpen(board)
      return r
    }
    expect(miss()).toEqual(expect.objectContaining({ heartLost: false }))
    expect(miss()).toEqual(expect.objectContaining({ heartLost: false }))
    expect(mistakesLeft(board)).toBe(0)
    expect(miss()).toEqual(expect.objectContaining({ kind: 'mismatch', heartLost: true }))
    expect(board.mistakes).toBe(0)
    expect(mistakesLeft(board)).toBe(2)
  })

  it('已翻開、已配對或超出範圍的牌不能翻', () => {
    const board = fresh()
    flipCard(board, 0)
    expect(flipCard(board, 0)).toEqual({ kind: 'ignored' })
    flipCard(board, partnerOf(board, 0))
    expect(flipCard(board, 0)).toEqual({ kind: 'ignored' })
    expect(flipCard(board, -1)).toEqual({ kind: 'ignored' })
    expect(flipCard(board, 99)).toEqual({ kind: 'ignored' })
  })
})

describe('自動配對', () => {
  it('配好一組，同一個種子選到同一組', () => {
    const deal = dealBoard(createRng('auto'), 2)
    const a = createBoard(deal, 6)
    const b = createBoard(deal, 6)
    const pa = autoMatch(a, createRng('auto/x'))
    const pb = autoMatch(b, createRng('auto/x'))
    expect(pa).toEqual(pb)
    const [i, j] = pa!
    expect(a.faces[i]).toBe(a.faces[j])
    expect(a.states[i]).toBe('matched')
    expect(a.matched).toBe(1)
  })

  it('不會直接替你配完最後一組', () => {
    const board = createBoard(dealBoard(createRng('last'), 1), 5)
    while (board.matched < board.pairs - 1) autoMatch(board, createRng(`n${board.matched}`))
    expect(autoMatch(board, createRng('z'))).toBeNull()
  })
})

describe('排版', () => {
  it('375×550 放得下 5×6，而且每張牌至少 44px', () => {
    const box = fitCards(375 - 24, 550, 5, 6, 8, 0.8, 112)
    expect(box.width).toBeGreaterThanOrEqual(44)
    expect(box.width * 5 + 8 * 4).toBeLessThanOrEqual(351)
    expect(box.height * 6 + 8 * 5).toBeLessThanOrEqual(550)
  })

  it('空間很大時不超過上限寬度', () => {
    expect(fitCards(2000, 2000, 3, 4, 10, 0.8, 112)).toEqual({ width: 112, height: 140 })
  })
})

describe('方向鍵', () => {
  it('在格子內移動，不繞回', () => {
    // 4 欄 × 4 列
    expect(moveFocus(0, 'ArrowLeft', 4, 16)).toBe(0)
    expect(moveFocus(0, 'ArrowRight', 4, 16)).toBe(1)
    expect(moveFocus(3, 'ArrowRight', 4, 16)).toBe(3)
    expect(moveFocus(1, 'ArrowDown', 4, 16)).toBe(5)
    expect(moveFocus(13, 'ArrowDown', 4, 16)).toBe(13)
    expect(moveFocus(5, 'ArrowUp', 4, 16)).toBe(1)
    expect(moveFocus(6, 'Home', 4, 16)).toBe(4)
    expect(moveFocus(6, 'End', 4, 16)).toBe(7)
    expect(moveFocus(6, 'a', 4, 16)).toBe(6)
  })
})
