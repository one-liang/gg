import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../App.vue'
import HomeView from './HomeView.vue'
import PlayView from './PlayView.vue'

function makeRouter() {
  return createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', name: 'home', component: HomeView },
      { path: '/play/:id', name: 'play', component: PlayView },
    ],
  })
}

async function mountAt(path: string) {
  const router = makeRouter()
  router.push(path)
  await router.isReady()
  const wrapper = mount(App, { global: { plugins: [createPinia(), router] } })
  await flushPromises()
  return { wrapper, router }
}

describe('接線', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => vi.useRealTimers())

  it('首頁列出六款遊戲的連結', async () => {
    const { wrapper } = await mountAt('/')
    const links = wrapper.findAll('a').map((a) => a.text())
    expect(links).toEqual(['疊高塔', '火眼金睛', '翻牌配對', '一氣呵成', '神機妙算', '眼明手快'])
  })

  it('遊戲頁：開始 → 倒數 → 玩 → 過關選卡 → 扣光心結束並存分數', async () => {
    vi.useFakeTimers()
    const { wrapper } = await mountAt('/play/stack?seed=4F2A-91C0')
    expect(wrapper.text()).toContain('本局編號 4F2A-91C0')

    await wrapper.find('button').trigger('click') // 開始這一局
    expect(wrapper.text()).toContain('準備 3')
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()

    const byText = (label: string) => wrapper.findAll('button').find((b) => b.text().includes(label))!
    // 遊戲元件是按需載入的，等它出現並收到 start()
    await vi.waitFor(() => {
      expect(byText('得分')?.attributes('disabled')).toBeUndefined()
      expect(wrapper.text()).toContain('進行中')
    })
    await byText('得分').trigger('click')
    expect(wrapper.text()).toContain('分數 11') // 10 分 + 連擊 1

    await byText('過關').trigger('click')
    await byText('選一張強化卡').trigger('click')
    const offers = wrapper.findAll('li button')
    expect(offers).toHaveLength(3)
    await offers[0]!.trigger('click')
    expect(wrapper.text()).toContain('第 2 關')

    for (let i = 0; i < 3; i++) await byText('扣一顆心').trigger('click')
    expect(wrapper.text()).toContain('這局結束')
    expect(wrapper.text()).toContain('新紀錄')
    expect(JSON.parse(localStorage.getItem('pkgg:scores:v1')!).best.stack.score).toBe(11)
  })

  it('找不到的遊戲顯示提示', async () => {
    const { wrapper } = await mountAt('/play/nope')
    expect(wrapper.text()).toContain('找不到這款遊戲')
  })
})
