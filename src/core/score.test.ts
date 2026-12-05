import { beforeEach, describe, expect, it } from 'vitest'
import { LocalScoreStore, MemoryScoreStore, SCORE_STORAGE_KEY, isScoreRecord, type ScoreRecord } from './score'

const rec = (over: Partial<ScoreRecord> = {}): ScoreRecord => ({
  gameId: 'stack',
  score: 10,
  durationMs: 60_000,
  seed: '4F2A-91C0',
  rulesVersion: 1,
  playedAt: 1_000,
  ...over,
})

describe('isScoreRecord', () => {
  it('接受完整紀錄、拒絕缺欄位或型別錯誤', () => {
    expect(isScoreRecord(rec())).toBe(true)
    expect(isScoreRecord({ ...rec(), score: 1.5 })).toBe(false)
    expect(isScoreRecord({ ...rec(), gameId: '' })).toBe(false)
    expect(isScoreRecord({ ...rec(), seed: 3 })).toBe(false)
    expect(isScoreRecord(null)).toBe(false)
  })
})

describe('MemoryScoreStore', () => {
  it('最高分、遊玩次數、最近紀錄', () => {
    const store = new MemoryScoreStore()
    expect(store.add(rec({ score: 10, playedAt: 1 })).isBest).toBe(true)
    expect(store.add(rec({ score: 30, playedAt: 2 })).isBest).toBe(true)
    expect(store.add(rec({ score: 20, playedAt: 3 })).isBest).toBe(false)
    expect(store.add(rec({ score: 30, playedAt: 4 })).isBest).toBe(false) // 平手不算新紀錄
    expect(store.best('stack')?.score).toBe(30)
    expect(store.best('stack')?.playedAt).toBe(2)
    expect(store.plays('stack')).toBe(4)
    expect(store.recent('stack', 2).map((r) => r.playedAt)).toEqual([4, 3])
    expect(store.best('eye')).toBeUndefined()
    expect(store.plays('eye')).toBe(0)
  })

  it('最近玩過依時間排序且不重複', () => {
    const store = new MemoryScoreStore()
    store.add(rec({ gameId: 'stack', playedAt: 1 }))
    store.add(rec({ gameId: 'eye', playedAt: 2 }))
    store.add(rec({ gameId: 'stack', playedAt: 3 }))
    store.add(rec({ gameId: 'math', playedAt: 0 }))
    expect(store.recentlyPlayed()).toEqual(['stack', 'eye', 'math'])
  })

  it('修剪舊紀錄時保留最高分與遊玩次數', () => {
    const store = new MemoryScoreStore(3)
    store.add(rec({ score: 999, playedAt: 1 }))
    for (let i = 2; i <= 6; i++) store.add(rec({ score: i, playedAt: i }))
    expect(store.recent('stack', 10)).toHaveLength(3)
    expect(store.best('stack')?.score).toBe(999)
    expect(store.plays('stack')).toBe(6)
  })

  it('拒絕格式錯誤的紀錄', () => {
    expect(() => new MemoryScoreStore().add({ ...rec(), score: Number.NaN })).toThrow(TypeError)
  })

  it('回傳的是複本，外部修改不影響內部', () => {
    const store = new MemoryScoreStore()
    store.add(rec())
    store.best('stack')!.score = 0
    expect(store.best('stack')?.score).toBe(10)
  })
})

describe('LocalScoreStore', () => {
  beforeEach(() => localStorage.clear())

  it('寫入 localStorage，重新建立後讀得回來', () => {
    new LocalScoreStore().add(rec({ score: 42, playedAt: 5 }))
    const again = new LocalScoreStore()
    expect(again.best('stack')?.score).toBe(42)
    expect(again.plays('stack')).toBe(1)
    expect(JSON.parse(localStorage.getItem(SCORE_STORAGE_KEY)!).v).toBe(1)
  })

  it('壞掉的 JSON 當作空資料', () => {
    localStorage.setItem(SCORE_STORAGE_KEY, '{not json')
    const store = new LocalScoreStore()
    expect(store.plays('stack')).toBe(0)
    store.add(rec())
    expect(store.plays('stack')).toBe(1)
  })

  it('版本不符當作空資料', () => {
    localStorage.setItem(SCORE_STORAGE_KEY, JSON.stringify({ v: 99, records: [rec()], best: {}, plays: {} }))
    expect(new LocalScoreStore().recent('stack', 5)).toEqual([])
  })

  it('過濾掉格式不對的紀錄', () => {
    localStorage.setItem(
      SCORE_STORAGE_KEY,
      JSON.stringify({
        v: 1,
        records: [rec({ playedAt: 7 }), { gameId: 'stack', score: 'x' }],
        best: { stack: rec({ score: 50 }), eye: rec({ gameId: 'stack' }) },
        plays: { stack: 2, eye: -1 },
      }),
    )
    const store = new LocalScoreStore()
    expect(store.recent('stack', 5)).toHaveLength(1)
    expect(store.best('stack')?.score).toBe(50)
    expect(store.best('eye')).toBeUndefined()
    expect(store.plays('stack')).toBe(2)
    expect(store.plays('eye')).toBe(0)
  })

  it('寫入失敗（例如空間不足）不會中斷', () => {
    const broken = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    } as unknown as Storage
    const store = new LocalScoreStore(broken)
    expect(() => store.add(rec())).not.toThrow()
    expect(store.plays('stack')).toBe(1)
  })

  it('沒有 storage 時照樣可用（只存在記憶體）', () => {
    const store = new LocalScoreStore(null)
    store.add(rec())
    expect(store.best('stack')?.score).toBe(10)
  })
})
