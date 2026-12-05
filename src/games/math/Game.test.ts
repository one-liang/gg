import { flushPromises, mount } from '@vue/test-utils'
import { gsap } from 'gsap'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createGameHost, type GameHandle } from '../../core/game'
import { Run, type PerkSpec } from '../../core/run'
import { createSound } from '../../core/sound'
import Game from './Game.vue'
import { generateStage, timeLimitMs, type Question } from './logic'
import { mathMeta, type MathPerk } from './meta'

const SEED = '4F2A-91C0'

// 不讓 GSAP 自己的 ticker 推進遊戲時間：抓下遊戲註冊的回呼，測試裡手動推進。
let tick: ((time: number, deltaMs: number) => void) | null = null

beforeEach(() => {
  tick = null
  vi.spyOn(gsap.ticker, 'add').mockImplementation((fn) => {
    tick = fn as typeof tick
    return fn
  })
  vi.spyOn(gsap.ticker, 'remove').mockImplementation(() => undefined)
})

afterEach(() => {
  vi.restoreAllMocks()
  document.body.innerHTML = ''
})

function advance(ms: number, step = 16) {
  for (let t = 0; t < ms; t += step) tick?.(0, step)
}

function press(code: string) {
  window.dispatchEvent(new KeyboardEvent('keydown', { code }))
}

/** 一格一格推進，直到第 i 題出現（進度點變成目前這題）。 */
async function waitForQuestion(wrapper: { findAll: (s: string) => { classes: () => string[] }[] }, i: number) {
  for (let n = 0; n < 200; n++) {
    await flushPromises()
    if (wrapper.findAll('.pip')[i]?.classes().includes('now')) return
    advance(16)
  }
  throw new Error(`第 ${i + 1} 題沒有出現`)
}

/** 建一局並進到指定關卡；perk 會在進關前選好。 */
async function setup(options: { stage?: number; perk?: MathPerk; hearts?: number } = {}) {
  const pool: PerkSpec<MathPerk>[] = options.perk
    ? mathMeta.perks.filter((p) => p.id === options.perk)
    : [...mathMeta.perks]
  const run = new Run<MathPerk>({ seed: SEED, perks: pool, startHearts: options.hearts })
  run.startCountdown()
  run.begin()
  const stage = options.stage ?? 1
  while (run.snapshot.stage < stage) {
    run.clearStage()
    if (run.openDraft()) run.pickPerk(options.perk ?? run.snapshot.offers[0]!)
  }
  const host = createGameHost<MathPerk>({ gameId: 'math', run, sound: createSound({ AudioContext: null }) })
  const wrapper = mount(Game, { props: { host }, attachTo: document.body })
  const game = wrapper.vm as unknown as GameHandle
  const questions: Question[] = generateStage(run.stageRng(stage), stage)
  game.start(stage)
  await flushPromises()
  return { run, wrapper, game, questions }
}

const answerKey = (q: Question, right = true) => ((q.correct === right) ? 'ArrowRight' : 'ArrowLeft')

describe('神機妙算 Game.vue', () => {
  it('8 題全對就過關，分數照公式加總', async () => {
    const { run, wrapper, questions } = await setup()
    expect(wrapper.find('.equation').text()).toContain(String(questions[0]!.shown))
    for (let i = 0; i < 8; i++) {
      await waitForQuestion(wrapper, i)
      press(answerKey(questions[i]!))
    }
    advance(1000)
    // 每題一出現就作答：10 + 速度 10 + 2 × 連擊
    const expected = questions.reduce((sum, _q, i) => sum + 20 + 2 * Math.min(i + 1, 10), 0)
    expect(run.snapshot).toMatchObject({ phase: 'stage-clear', score: expected, combo: 8, hearts: 3 })
  })

  it('答錯扣一顆心、亮出正確答案，然後換下一題', async () => {
    const { run, wrapper, questions } = await setup()
    press(answerKey(questions[0]!, false))
    await flushPromises()
    expect(run.snapshot.hearts).toBe(2)
    expect(wrapper.find('.feedback').text()).toContain('答錯了')
    expect(wrapper.find('.stamp.wrong').exists()).toBe(true)
    advance(1500)
    await flushPromises()
    expect(wrapper.findAll('.pip')[1]!.classes()).toContain('now')
  })

  it('超時扣一顆心，也算一題', async () => {
    const { run, wrapper } = await setup()
    advance(timeLimitMs(1) + 50)
    await flushPromises()
    expect(run.snapshot.hearts).toBe(2)
    expect(wrapper.find('.feedback').text()).toContain('時間到')
    expect(wrapper.findAll('.pip')[0]!.classes()).toContain('wrong')
  })

  it('暫停時倒數停住，也不接受作答', async () => {
    const { run, game, questions } = await setup()
    game.pause()
    advance(20000)
    press(answerKey(questions[0]!))
    expect(run.snapshot).toMatchObject({ hearts: 3, score: 0 })
    game.resume()
    advance(timeLimitMs(1) + 50)
    expect(run.snapshot.hearts).toBe(2)
  })

  it('心扣光之後不再排下一題', async () => {
    const { run, wrapper, questions } = await setup({ hearts: 1 })
    press(answerKey(questions[0]!, false))
    expect(run.isOver).toBe(true)
    advance(5000)
    await flushPromises()
    expect(wrapper.findAll('.pip')[1]!.classes()).not.toContain('now')
  })

  it('跳過：用掉一層、不扣心、不斷連擊，也算一題', async () => {
    const { run, wrapper, questions } = await setup({ stage: 2, perk: 'skip' })
    expect(run.perkStacks('skip')).toBe(1)
    expect(wrapper.find('button.skip-btn').attributes('aria-label')).toContain('還剩 1 次')
    press(answerKey(questions[0]!))
    advance(1000)
    await flushPromises()
    press('KeyS')
    await flushPromises()
    expect(run.snapshot).toMatchObject({ hearts: 3, combo: 1 })
    expect(run.perkStacks('skip')).toBe(0)
    expect(wrapper.find('.feedback').text()).toBe('跳過這題')
    expect(wrapper.find('button.skip-btn').exists()).toBe(false)
    advance(600)
    await flushPromises()
    expect(wrapper.findAll('.pip')[1]!.classes()).toContain('skip')
    expect(wrapper.findAll('.pip')[2]!.classes()).toContain('now')
  })

  it('雙倍分數：進關時用掉，接下來 5 題分數加倍', async () => {
    const { run, wrapper, questions } = await setup({ stage: 2, perk: 'double' })
    expect(run.hasPerk('double')).toBe(false)
    expect(wrapper.find('.badge').text()).toContain('×2 剩 5 題')
    press(answerKey(questions[0]!))
    await flushPromises()
    expect(run.snapshot.score).toBe((10 + 10 + 2) * 2)
    expect(wrapper.find('.badge').text()).toContain('×2 剩 4 題')
  })

  it('時間暫停：下一題的倒數先停 5 秒', async () => {
    const { run, wrapper } = await setup({ stage: 2, perk: 'freeze' })
    expect(run.hasPerk('freeze')).toBe(false)
    expect(wrapper.find('.card').classes()).toContain('frozen')
    advance(4900)
    expect(run.snapshot.hearts).toBe(3)
    advance(timeLimitMs(2) + 200)
    expect(run.snapshot.hearts).toBe(2)
  })

  it('多想一下：每題倒數多 1 秒', async () => {
    const { run } = await setup({ stage: 2, perk: 'moreTime' })
    advance(timeLimitMs(2) + 300)
    expect(run.snapshot.hearts).toBe(3)
    advance(1000)
    expect(run.snapshot.hearts).toBe(2)
  })
})
