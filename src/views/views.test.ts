import { flushPromises, mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMemoryHistory, createRouter } from 'vue-router'
import App from '../App.vue'
import HomeView from './HomeView.vue'
import PlayView from './PlayView.vue'

// 這裡測的是平台接線，不是玩法：把疊高塔換成用按鈕模擬事件的佔位玩法。
vi.mock('../games/stack/Game.vue', async () => ({
  __esModule: true,
  default: (await import('../components/PlaceholderGame.vue')).default,
}))

// 測試環境模擬「偏好減少動態」：選卡與結算不跑長動畫，流程比較好驗證。
beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    writable: true,
    value: (query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }),
  })
})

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
  const wrapper = mount(App, { global: { plugins: [createPinia(), router] }, attachTo: document.body })
  await flushPromises()
  return { wrapper, router }
}

describe('接線', () => {
  beforeEach(() => localStorage.clear())
  afterEach(() => {
    vi.useRealTimers()
    document.body.innerHTML = ''
  })

  it('首頁列出六款遊戲的封面卡', async () => {
    const { wrapper } = await mountAt('/')
    const names = wrapper.findAll('a.card .card-name').map((a) => a.text())
    expect(names).toEqual(['疊高塔', '火眼金睛', '翻牌配對', '一氣呵成', '神機妙算', '眼明手快'])
    expect(wrapper.find('a.card').attributes('href')).toContain('/play/stack')
  })

  it('首頁篩選只顯示該能力的遊戲', async () => {
    const { wrapper } = await mountAt('/')
    const chip = wrapper.findAll('button.chip').find((b) => b.text() === '記憶')!
    await chip.trigger('click')
    await flushPromises()
    const visible = wrapper.findAll('.slot').filter((s) => (s.element as HTMLElement).style.display !== 'none')
    expect(visible.map((s) => s.find('.card-name').text())).toEqual(['翻牌配對'])
  })

  it('遊戲頁：開始 → 倒數 → 玩 → 過關進下一關 → 扣光心結束並存分數', async () => {
    // 只假造計時器，不假造時鐘：Vue 會忽略時間戳早於監聽器掛上的事件
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const { wrapper } = await mountAt('/play/stack?seed=4F2A-91C0')
    expect(wrapper.text()).toContain('本局編號 4F2A-91C0')

    const byText = (label: string) => wrapper.findAll('button').find((b) => b.text().includes(label))!
    await byText('開始這一局').trigger('click')
    expect(wrapper.find('.count').text()).toBe('3')
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()

    // 遊戲元件是按需載入的，等它出現並收到 start()
    await vi.waitFor(() => {
      expect(byText('得分')?.attributes('disabled')).toBeUndefined()
      expect(wrapper.text()).toContain('進行中')
    })
    await byText('得分').trigger('click')
    expect(wrapper.find('.score-value').text()).toBe('11') // 10 分 + 連擊 1

    await byText('過關').trigger('click')
    expect(wrapper.text()).toContain('第 1 關過關')
    expect(wrapper.text()).toContain('進第 2 關')
    // 過關後稍停一下自動進下一關，不用選任何東西
    await vi.waitFor(() => expect(wrapper.find('.stage').text()).toBe('第 2 關'), { timeout: 2500 })
    expect(wrapper.text()).not.toContain('第 1 關過關')
    await vi.waitFor(() => expect(wrapper.text()).toContain('第 2 關・進行中'))

    for (let i = 0; i < 3; i++) await byText('扣一顆心').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('這局結束')
    expect(wrapper.text()).toContain('新紀錄')
    expect(JSON.parse(localStorage.getItem('pkgg:scores:v1')!).best.stack.score).toBe(11)

    // 再來一局要換一個新的遊戲元件，不能沿用上一局的畫面狀態
    const before = wrapper.findComponent({ name: 'PlaceholderGame' }).element
    await byText('再來一局').trigger('click')
    await vi.waitFor(() => expect(wrapper.find('.count').exists()).toBe(true))
    await flushPromises()
    expect(wrapper.findComponent({ name: 'PlaceholderGame' }).element).not.toBe(before)
    expect(wrapper.find('.score-value').text()).toBe('0')
  })

  it('0 分結束不顯示新紀錄', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
    const { wrapper } = await mountAt('/play/stack?seed=4F2A-91C0')
    const byText = (label: string) => wrapper.findAll('button').find((b) => b.text().includes(label))!
    await byText('開始這一局').trigger('click')
    await vi.advanceTimersByTimeAsync(3000)
    vi.useRealTimers()
    await vi.waitFor(() => expect(wrapper.text()).toContain('進行中'))

    for (let i = 0; i < 3; i++) await byText('扣一顆心').trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('這局結束')
    expect(wrapper.text()).not.toContain('新紀錄')
  })

  it('同一款遊戲換本局編號會重新開局', async () => {
    const { wrapper, router } = await mountAt('/play/stack?seed=4F2A-91C0')
    expect(wrapper.text()).toContain('本局編號 4F2A-91C0')
    await router.push('/play/stack?seed=1234-ABCD')
    await flushPromises()
    expect(wrapper.text()).toContain('本局編號 1234-ABCD')
  })

  it('找不到的遊戲顯示提示', async () => {
    const { wrapper } = await mountAt('/play/nope')
    expect(wrapper.text()).toContain('找不到這款遊戲')
  })
})
