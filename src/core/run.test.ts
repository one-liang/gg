import { describe, expect, it } from 'vitest'
import { Run, RunError, type PerkSpec, type RunEvent } from './run'

type P = 'a' | 'b' | 'c' | 'd' | 'e' | 'heal'

const POOL: PerkSpec<P>[] = [
  { id: 'a' },
  { id: 'b', maxStacks: 2 },
  { id: 'c', durationStages: 2 },
  { id: 'd', maxStacks: 3 },
  { id: 'e' },
  { id: 'heal', instant: true, heal: 1 },
]

function clock() {
  let t = 1000
  return { now: () => t, advance: (ms: number) => (t += ms) }
}

function started(seed = 'TEST-0001', perks: PerkSpec<P>[] = POOL, now?: () => number) {
  const run = new Run<P>({ seed, perks, now })
  run.startCountdown()
  run.begin()
  return run
}

/** 依固定策略（每次選第一張）玩 n 關，回傳每關的選項。 */
function draftPath(seed: string, stages: number) {
  const run = started(seed)
  const offers: P[][] = []
  for (let i = 0; i < stages; i++) {
    offers.push(run.clearStage())
    if (run.openDraft()) run.pickPerk(run.snapshot.offers[0]!)
  }
  return offers
}

describe('Run 初始狀態', () => {
  it('三顆心、第 1 關、0 分、idle', () => {
    const s = new Run<P>({ seed: 'X', perks: POOL }).snapshot
    expect(s).toMatchObject({ phase: 'idle', stage: 1, hearts: 3, maxHearts: 3, score: 0, combo: 0, offers: [], picks: [] })
  })

  it('可以設定心的上限與開局心數', () => {
    const s = new Run<P>({ seed: 'X', perks: POOL, maxHearts: 5, startHearts: 2 }).snapshot
    expect(s.maxHearts).toBe(5)
    expect(s.hearts).toBe(2)
  })

  it('強化卡 id 重複會丟錯', () => {
    expect(() => new Run<P>({ seed: 'X', perks: [{ id: 'a' }, { id: 'a' }] })).toThrow(RunError)
  })
})

describe('流程', () => {
  it('idle → countdown → playing', () => {
    const run = new Run<P>({ seed: 'X', perks: POOL })
    run.startCountdown()
    expect(run.snapshot.phase).toBe('countdown')
    run.begin()
    expect(run.snapshot.phase).toBe('playing')
  })

  it('不合法的流程呼叫會丟 RunError', () => {
    const run = new Run<P>({ seed: 'X', perks: POOL })
    expect(() => run.clearStage()).toThrow(RunError)
    expect(() => run.openDraft()).toThrow(RunError)
    expect(() => run.pickPerk('a')).toThrow(RunError)
    run.begin()
    expect(() => run.startCountdown()).toThrow(RunError)
  })

  it('暫停後恢復回到原本的狀態', () => {
    const run = new Run<P>({ seed: 'X', perks: POOL })
    run.startCountdown()
    expect(run.pause()).toBe(true)
    expect(run.snapshot.phase).toBe('paused')
    expect(run.resume()).toBe(true)
    expect(run.snapshot.phase).toBe('countdown')
    run.begin()
    run.pause()
    run.resume()
    expect(run.snapshot.phase).toBe('playing')
    expect(run.resume()).toBe(false)
  })

  it('只有在玩的時候計時，暫停與選卡不算', () => {
    const c = clock()
    const run = new Run<P>({ seed: 'X', perks: POOL, now: c.now })
    run.startCountdown()
    c.advance(3000)
    run.begin()
    c.advance(1000)
    run.pause()
    c.advance(5000)
    run.resume()
    c.advance(500)
    run.clearStage()
    c.advance(9999)
    expect(run.snapshot.elapsedMs).toBe(1500)
  })
})

describe('分數、連擊與心', () => {
  it('只有 playing 時加分', () => {
    const run = new Run<P>({ seed: 'X', perks: POOL })
    expect(run.addScore(10)).toBe(false)
    run.begin()
    expect(run.addScore(10)).toBe(true)
    run.addScore(5)
    expect(run.snapshot.score).toBe(15)
    run.pause()
    run.addScore(100)
    expect(run.snapshot.score).toBe(15)
  })

  it('分數維持整數且不會小於 0', () => {
    const run = started()
    run.addScore(2.6)
    expect(run.snapshot.score).toBe(3)
    run.addScore(-50)
    expect(run.snapshot.score).toBe(0)
  })

  it('連擊與最佳連擊，扣心會中斷連擊', () => {
    const run = started()
    run.bumpCombo()
    run.bumpCombo()
    expect(run.bumpCombo()).toBe(3)
    run.loseHeart()
    expect(run.snapshot.combo).toBe(0)
    expect(run.snapshot.bestCombo).toBe(3)
  })

  it('心扣到 0 就結束，不會變負數', () => {
    const run = started()
    expect(run.loseHeart()).toBe(false)
    expect(run.loseHeart()).toBe(false)
    expect(run.loseHeart('timeout')).toBe(true)
    expect(run.snapshot).toMatchObject({ hearts: 0, phase: 'over' })
    expect(run.loseHeart()).toBe(false)
    expect(run.snapshot.hearts).toBe(0)
  })

  it('回心不超過上限', () => {
    const run = started()
    run.loseHeart()
    run.gainHeart(5)
    expect(run.snapshot.hearts).toBe(3)
  })

  it('end() 主動結束', () => {
    const run = started()
    run.end()
    expect(run.isOver).toBe(true)
    run.end()
    expect(run.isOver).toBe(true)
  })
})

describe('過關與強化卡', () => {
  it('過關給 3 張不重複的卡，選了之後進下一關', () => {
    const run = started()
    const offers = run.clearStage()
    expect(run.snapshot.phase).toBe('stage-clear')
    expect(offers).toHaveLength(3)
    expect(new Set(offers).size).toBe(3)
    expect(offers).not.toContain('heal') // 心是滿的，不會抽到補心
    expect(run.openDraft()).toBe(true)
    expect(run.snapshot.phase).toBe('drafting')
    run.pickPerk(offers[1]!)
    expect(run.snapshot).toMatchObject({ phase: 'playing', stage: 2, offers: [], picks: [offers[1]] })
    expect(run.hasPerk(offers[1]!)).toBe(true)
  })

  it('不能選沒有提供的卡', () => {
    const run = started()
    const offers = run.clearStage()
    run.openDraft()
    const missing = POOL.map((p) => p.id).find((id) => !offers.includes(id))!
    expect(() => run.pickPerk(missing)).toThrow(RunError)
  })

  it('同一個種子、同樣的選擇，每關抽到一樣的卡', () => {
    expect(draftPath('SEED-AAAA', 6)).toEqual(draftPath('SEED-AAAA', 6))
  })

  it('不同種子通常抽到不同的卡', () => {
    const paths = ['S1', 'S2', 'S3', 'S4', 'S5'].map((s) => JSON.stringify(draftPath(s, 4)))
    expect(new Set(paths).size).toBeGreaterThan(1)
  })

  it('疊層有上限，到上限就不會再被抽到', () => {
    const pool: PerkSpec<P>[] = [{ id: 'a' }, { id: 'b', maxStacks: 2 }, { id: 'e' }]
    const run = started('STACKS', pool)
    // 一直選 b，直到不再出現
    for (let i = 0; i < 6; i++) {
      const offers = run.clearStage()
      if (!run.openDraft()) break
      run.pickPerk(offers.includes('b') ? 'b' : offers[0]!)
    }
    expect(run.perkStacks('b')).toBe(2)
  })

  it('可選的卡少於 3 張時只給剩下的，沒有卡時直接進下一關', () => {
    const run = started('FEW', [{ id: 'a' }, { id: 'e' }])
    expect(run.clearStage()).toHaveLength(2)
    run.openDraft()
    run.pickPerk('a')
    expect(run.clearStage()).toEqual(['e'])
    run.openDraft()
    run.pickPerk('e')
    expect(run.clearStage()).toEqual([])
    expect(run.openDraft()).toBe(false)
    expect(run.snapshot).toMatchObject({ phase: 'playing', stage: 4 })
  })

  it('持續型強化卡每過一關少一關，用完就移除並可再次被抽到', () => {
    const run = started('DUR', [{ id: 'c', durationStages: 2 }])
    expect(run.clearStage()).toEqual(['c'])
    run.openDraft()
    run.pickPerk('c')
    expect(run.snapshot.active).toEqual([{ id: 'c', stacks: 1, stagesLeft: 2 }])

    // 還在身上且已達疊層上限，這次沒有卡可選
    expect(run.clearStage()).toEqual([])
    expect(run.snapshot.active).toEqual([{ id: 'c', stacks: 1, stagesLeft: 1 }])
    expect(run.openDraft()).toBe(false)

    // 用完移除，又能被抽到
    expect(run.clearStage()).toEqual(['c'])
    expect(run.hasPerk('c')).toBe(false)
  })

  it('持續 1 關的卡在下一次過關時移除', () => {
    const run = started('DUR2', [{ id: 'c', durationStages: 1 }, { id: 'a' }])
    expect(run.clearStage()).toContain('c')
    run.openDraft()
    run.pickPerk('c')
    expect(run.hasPerk('c')).toBe(true)
    run.clearStage()
    expect(run.hasPerk('c')).toBe(false)
  })

  it('補心只在少了心時出現，選了立刻回心且不留在身上', () => {
    const run = started('HEAL', [{ id: 'heal', instant: true, heal: 1 }, { id: 'a' }])
    run.loseHeart()
    const offers = run.clearStage()
    expect(offers).toContain('heal')
    run.openDraft()
    run.pickPerk('heal')
    expect(run.snapshot.hearts).toBe(3)
    expect(run.hasPerk('heal')).toBe(false)
  })

  it('eligible 條件會過濾卡片', () => {
    const run = started('ELIG', [{ id: 'a', eligible: (s) => s.stage >= 2 }, { id: 'e' }])
    expect(run.clearStage()).toEqual(['e'])
    run.openDraft()
    run.pickPerk('e')
    expect(run.clearStage()).toEqual(['a'])
  })

  it('consumePerk 一次消耗一層', () => {
    const run = started('USE', [{ id: 'd', maxStacks: 3 }])
    for (let i = 0; i < 2; i++) {
      run.clearStage()
      run.openDraft()
      run.pickPerk('d')
    }
    expect(run.perkStacks('d')).toBe(2)
    expect(run.consumePerk('d')).toBe(true)
    expect(run.perkStacks('d')).toBe(1)
    expect(run.consumePerk('d')).toBe(true)
    expect(run.hasPerk('d')).toBe(false)
    expect(run.consumePerk('d')).toBe(false)
  })

  it('stageRng 每關固定，不受強化卡選擇影響', () => {
    const a = started('LEVEL')
    const b = started('LEVEL')
    const firstA = a.stageRng().next()
    expect(b.stageRng().next()).toBe(firstA)
    a.clearStage()
    a.openDraft()
    a.pickPerk(a.snapshot.offers[0]!)
    b.clearStage()
    b.openDraft()
    b.pickPerk(b.snapshot.offers[2]!)
    expect(a.stageRng().next()).toBe(b.stageRng().next())
    expect(a.stageRng(2).next()).not.toBe(firstA)
  })
})

describe('事件', () => {
  it('訂閱者收到事件，取消訂閱後不再收到', () => {
    const run = new Run<P>({ seed: 'EVT', perks: POOL })
    const events: RunEvent<P>['type'][] = []
    const off = run.subscribe((_s, e) => events.push(e.type))
    run.begin()
    run.addScore(5)
    run.bumpCombo()
    run.loseHeart('x')
    off()
    run.addScore(5)
    expect(events).toEqual(['phase', 'score', 'combo', 'combo', 'heart'])
  })

  it('扣心事件帶有原因與變化量', () => {
    const run = started()
    let seen: RunEvent<P> | null = null
    run.subscribe((_s, e) => {
      if (e.type === 'heart') seen = e
    })
    run.loseHeart('bomb')
    expect(seen).toEqual({ type: 'heart', delta: -1, reason: 'bomb' })
  })

  it('結束時發出 over 事件', () => {
    const run = started()
    const types: string[] = []
    run.subscribe((_s, e) => types.push(e.type))
    run.end()
    expect(types).toContain('over')
  })
})
