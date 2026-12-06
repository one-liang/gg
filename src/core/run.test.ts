import { describe, expect, it } from 'vitest'
import { Run, RunError, type RunEvent } from './run'

function clock() {
  let t = 1000
  return { now: () => t, advance: (ms: number) => (t += ms) }
}

function started(seed = 'TEST-0001', now?: () => number) {
  const run = new Run({ seed, now })
  run.startCountdown()
  run.begin()
  return run
}

describe('Run 初始狀態', () => {
  it('三顆心、第 1 關、0 分、idle', () => {
    const s = new Run({ seed: 'X' }).snapshot
    expect(s).toEqual({ phase: 'idle', seed: 'X', stage: 1, hearts: 3, maxHearts: 3, score: 0, combo: 0, bestCombo: 0, elapsedMs: 0 })
  })

  it('可以設定心的上限與開局心數', () => {
    const s = new Run({ seed: 'X', maxHearts: 5, startHearts: 2 }).snapshot
    expect(s.maxHearts).toBe(5)
    expect(s.hearts).toBe(2)
  })
})

describe('流程', () => {
  it('idle → countdown → playing', () => {
    const run = new Run({ seed: 'X' })
    run.startCountdown()
    expect(run.snapshot.phase).toBe('countdown')
    run.begin()
    expect(run.snapshot.phase).toBe('playing')
  })

  it('不合法的流程呼叫會丟 RunError', () => {
    const run = new Run({ seed: 'X' })
    expect(() => run.clearStage()).toThrow(RunError)
    expect(() => run.nextStage()).toThrow(RunError)
    run.begin()
    expect(() => run.nextStage()).toThrow(RunError)
    expect(() => run.startCountdown()).toThrow(RunError)
  })

  it('暫停後恢復回到原本的狀態', () => {
    const run = new Run({ seed: 'X' })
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

  it('只有在玩的時候計時，暫停與過關的停頓不算', () => {
    const c = clock()
    const run = new Run({ seed: 'X', now: c.now })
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
    run.nextStage()
    c.advance(200)
    expect(run.snapshot.elapsedMs).toBe(1700)
  })
})

describe('分數、連擊與心', () => {
  it('只有 playing 時加分', () => {
    const run = new Run({ seed: 'X' })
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

  it('end() 主動結束', () => {
    const run = started()
    run.end()
    expect(run.isOver).toBe(true)
    run.end()
    expect(run.isOver).toBe(true)
  })
})

describe('過關', () => {
  it('過關先停在 stage-clear，接著直接進下一關，不用選任何東西', () => {
    const run = started()
    run.addScore(10)
    run.loseHeart()
    run.clearStage()
    expect(run.snapshot.phase).toBe('stage-clear')
    run.nextStage()
    expect(run.snapshot).toMatchObject({ phase: 'playing', stage: 2, score: 10, hearts: 2 })
  })

  it('過關的停頓中不能得分，也不會扣心', () => {
    const run = started()
    run.clearStage()
    expect(run.addScore(10)).toBe(false)
    expect(run.loseHeart()).toBe(false)
    expect(run.snapshot).toMatchObject({ score: 0, hearts: 3 })
  })

  it('stageRng 每關固定，同一個種子每關的關卡都一樣', () => {
    const a = started('LEVEL')
    const b = started('LEVEL')
    const firstA = a.stageRng().next()
    expect(b.stageRng().next()).toBe(firstA)
    a.clearStage()
    a.nextStage()
    b.clearStage()
    b.nextStage()
    expect(a.stageRng().next()).toBe(b.stageRng().next())
    expect(a.stageRng(2).next()).not.toBe(firstA)
  })

  it('不同種子的關卡不一樣', () => {
    const firsts = ['S1', 'S2', 'S3', 'S4'].map((seed) => new Run({ seed }).stageRng(1).next())
    expect(new Set(firsts).size).toBe(4)
  })
})

describe('事件', () => {
  it('訂閱者收到事件，取消訂閱後不再收到', () => {
    const run = new Run({ seed: 'EVT' })
    const events: RunEvent['type'][] = []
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
    let seen: RunEvent | null = null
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
