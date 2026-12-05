import { mount } from '@vue/test-utils'
import { gsap } from 'gsap'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { PerkDefinition } from '../core/game'
import PerkDraft from './PerkDraft.vue'

const offers: PerkDefinition[] = [
  { id: 'a', name: '甲', description: '說明甲' },
  { id: 'b', name: '乙', description: '說明乙' },
  { id: 'c', name: '丙', description: '說明丙' },
]

describe('PerkDraft', () => {
  afterEach(() => {
    gsap.globalTimeline.timeScale(1)
    document.body.innerHTML = ''
  })

  it('選卡後才通知，遊戲在通知裡建立的動畫不會隨選卡畫面一起被還原', async () => {
    // 加快 GSAP，讓發牌與收牌動畫很快跑完
    gsap.globalTimeline.timeScale(200)
    const target = document.createElement('div')
    document.body.appendChild(target)

    const onPick = vi.fn(() => {
      // 模擬下一關開始時，遊戲用自己的 gsap.set 設定畫面
      gsap.set(target, { x: 40 })
    })
    const wrapper = mount(PerkDraft, {
      props: { stage: 1, offers, stacks: {}, reducedMotion: false, onPick },
      attachTo: document.body,
    })

    await vi.waitFor(() => expect(wrapper.find('button.perk').attributes('disabled')).toBeUndefined(), { timeout: 3000 })
    await wrapper.find('button.perk[data-id="b"]').trigger('click')
    await vi.waitFor(() => expect(onPick).toHaveBeenCalledWith('b'), { timeout: 3000 })

    // 選卡畫面卸載時會還原它自己的動畫；遊戲設定的位置要留著
    wrapper.unmount()
    expect(gsap.getProperty(target, 'x')).toBe(40)
  })
})
