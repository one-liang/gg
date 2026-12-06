import { describe, expect, it } from 'vitest'
import { createGameHost } from './game'
import { Run } from './run'
import { createSound } from './sound'

const setup = () => {
  const run = new Run<'a' | 'b' | 'c'>({ seed: 'HOST', perks: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] })
  const host = createGameHost({ gameId: 'stack', run, sound: createSound({ AudioContext: null }) })
  return { run, host }
}

describe('createGameHost', () => {
  it('把遊戲事件轉成 Run 的動作', () => {
    const { run, host } = setup()
    run.begin()
    host.report({ type: 'hit' })
    host.report({ type: 'score', points: 12 })
    expect(run.snapshot).toMatchObject({ score: 12, combo: 1 })
    host.report({ type: 'miss' })
    expect(run.snapshot.combo).toBe(0)
    host.report({ type: 'heart-lost', reason: 'timeout' })
    expect(run.snapshot.hearts).toBe(2)
    host.report({ type: 'stage-clear' })
    expect(run.snapshot.phase).toBe('stage-clear')
  })

  it('不在 playing 時忽略事件', () => {
    const { run, host } = setup()
    host.report({ type: 'score', points: 99 })
    host.report({ type: 'stage-clear' })
    expect(run.snapshot).toMatchObject({ score: 0, phase: 'idle' })
  })

  it('遊戲回報 over 時結束這局', () => {
    const { run, host } = setup()
    run.begin()
    host.report({ type: 'over' })
    expect(run.isOver).toBe(true)
  })

  it('stageRng 對應目前關卡', () => {
    const { run, host } = setup()
    expect(host.stageRng().next()).toBe(run.stageRng(1).next())
  })
})
