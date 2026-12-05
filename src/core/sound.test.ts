import { describe, expect, it, vi } from 'vitest'
import { createSound, installSoundUnlock } from './sound'

describe('createSound', () => {
  it('沒有 AudioContext 的環境也能安全建立與呼叫', () => {
    const sound = createSound({ AudioContext: null })
    expect(() => {
      sound.unlock()
      sound.play('tap')
      sound.play('stageClear')
    }).not.toThrow()
  })

  it('靜音開關', () => {
    const sound = createSound({ AudioContext: null, muted: true })
    expect(sound.muted).toBe(true)
    sound.setMuted(false)
    expect(sound.muted).toBe(false)
  })

  it('AudioContext 建立失敗也不會丟錯', () => {
    const Broken = function () {
      throw new Error('not allowed')
    } as unknown as new () => AudioContext
    const sound = createSound({ AudioContext: Broken })
    expect(() => {
      sound.unlock()
      sound.play('fail')
    }).not.toThrow()
  })

  it('第一次使用者操作時解鎖，之後移除監聽', () => {
    const sound = createSound({ AudioContext: null })
    const unlock = vi.spyOn(sound, 'unlock')
    const target = new EventTarget()
    installSoundUnlock(sound, target)
    target.dispatchEvent(new Event('pointerdown'))
    target.dispatchEvent(new Event('keydown'))
    expect(unlock).toHaveBeenCalledTimes(1)
  })
})
