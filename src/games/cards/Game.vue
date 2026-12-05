<script setup lang="ts">
// 翻牌配對：一盤一關。翻開兩張一樣的就配對成功；翻錯超過上限扣一顆心，次數歸零、這一盤繼續。
// 所有「等一下再做」的事（翻錯蓋回、偷看、發牌時鎖住輸入）都用 gsap.ticker 的 delta 計時，
// 暫停時計時器和動畫一起停住；暫停時牌面也會糊掉，不能趁暫停偷記牌。
import { useResizeObserver } from '@vueuse/core'
import { gsap } from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import Icon from '../../components/Icon.vue'
import { useGsap } from '../../composables/useGsap'
import type { GameHandle, GameHost } from '../../core/game'
import { t } from '../../i18n/zh-Hant'
import CardSymbol from './CardSymbol.vue'
import {
  autoMatch,
  coverOpen,
  createBoard,
  dealBoard,
  fitCards,
  flipCard,
  matchPoints,
  mistakeLimit,
  mistakesLeft,
  moveFocus,
  peekSeconds,
  type Board,
  type CardState,
  type Face,
} from './logic'
import type { CardsPerk } from './meta'

const props = defineProps<{ host: GameHost<CardsPerk> }>()
const ui = t.games.cards.ui

/** 翻一次牌的秒數。 */
const FLIP_S = 0.28
/** 翻錯的兩張完整亮出來之後，再停多久才蓋回去。 */
const MISMATCH_HOLD_S = 0.6
/** 每張牌從牌堆飛到定位的秒數。 */
const DEAL_S = 0.5
/** 牌的寬高比（寬 / 高）。 */
const CARD_ASPECT = 0.8
const CARD_MAX_W = 112
/** 配好的牌面底色（--g-soft 和白色之間），用 GSAP 漸變過去。 */
const FACE_MATCHED = '#f4f7fe'
/** 計時器每一幀最多前進的毫秒數，避免卡頓後一口氣跳過太多時間（低幀率時仍接近真實時間）。 */
const MAX_TICK_MS = 250
const NAV_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'])

interface Timer {
  left: number
  fn: () => void
}
interface Floater {
  id: number
  text: string
  x: number
  y: number
  tone: 'gain' | 'warn'
}

const root = ref<HTMLElement | null>(null)
const field = ref<HTMLElement | null>(null)
const mistakesPill = ref<HTMLElement | null>(null)
const { run: animate } = useGsap(root)

const board = ref<Board | null>(null)
const serial = ref(0)
const focusIndex = ref(0)
const wrong = ref<number[]>([])
const peeking = ref(false)
const paused = ref(false)
const message = ref('')
const floaters = ref<Floater[]>([])
const fieldSize = shallowRef({ width: 0, height: 0 })

let running = false
let locked = true
let reducedMotion = false
let timers: Timer[] = []
let pointerIndex = -1
let nextId = 1
/** 這個元件建立的動畫；暫停時一起停、恢復時一起走。 */
const live = new Set<gsap.core.Animation>()
let frozen: gsap.core.Animation[] = []

const gap = computed(() => (fieldSize.value.width < 420 ? 8 : 10))
const box = computed(() => {
  const b = board.value
  if (!b) return { width: 0, height: 0 }
  const { width, height } = fieldSize.value
  return fitCards(width, height, b.cols, b.rows, gap.value, CARD_ASPECT, CARD_MAX_W)
})
const gridStyle = computed(() => ({
  gridTemplateColumns: `repeat(${board.value?.cols ?? 1}, ${box.value.width}px)`,
  gridAutoRows: `${box.value.height}px`,
  gap: `${gap.value}px`,
  '--cw': `${box.value.width}px`,
}))
const limit = computed(() => board.value?.limit ?? 0)
const left = computed(() => (board.value ? mistakesLeft(board.value) : 0))
const cards = computed(() => {
  const b = board.value
  if (!b) return []
  return b.faces.map((face, index) => {
    const state = b.states[index]!
    return {
      key: `${serial.value}-${index}`,
      index,
      face,
      state,
      wrong: wrong.value.includes(index),
      label: labelOf(index, b.cols, state, face),
    }
  })
})

function labelOf(index: number, cols: number, state: CardState, face: Face): string {
  const row = Math.floor(index / cols) + 1
  const col = (index % cols) + 1
  if (state === 'hidden' && !peeking.value) return ui.cardHidden(row, col)
  const name = ui.face(face)
  return state === 'matched' ? ui.cardMatched(row, col, name) : ui.cardOpen(row, col, name)
}

// ── 版面 ─────────────────────────────────────────────

function measure() {
  const el = field.value
  if (el) fieldSize.value = { width: el.clientWidth, height: el.clientHeight }
}
useResizeObserver(field, measure)

function cardEls(): HTMLElement[] {
  return Array.from(root.value?.querySelectorAll<HTMLElement>('.card') ?? [])
}
function cardEl(i: number): HTMLElement | null {
  return root.value?.querySelector<HTMLElement>(`.card[data-i="${i}"]`) ?? null
}
function innerEls(indices: number[]): HTMLElement[] {
  return indices
    .map((i) => cardEl(i)?.querySelector<HTMLElement>('.inner') ?? null)
    .filter((el): el is HTMLElement => el !== null)
}
function centerOf(el: Element) {
  const r = el.getBoundingClientRect()
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
}
/** 牌堆的位置：遊戲區底部正中央再往下一點，牌從這裡發出、過關時收回這裡。 */
function deckPoint() {
  const r = root.value?.getBoundingClientRect()
  return r ? { x: r.left + r.width / 2, y: r.bottom + 24 } : { x: 0, y: 0 }
}

// ── 計時與動畫 ─────────────────────────────────────────

function after(seconds: number, fn: () => void) {
  timers.push({ left: seconds * 1000, fn })
}

function tick(_time: number, deltaMs: number) {
  if (!running || timers.length === 0) return
  const dt = Math.min(deltaMs, MAX_TICK_MS)
  const due: Timer[] = []
  for (const timer of timers) {
    timer.left -= dt
    if (timer.left <= 0) due.push(timer)
  }
  if (due.length === 0) return
  timers = timers.filter((timer) => timer.left > 0)
  for (const timer of due) {
    if (!running) break
    timer.fn()
  }
}

/** 在 gsap context 裡建立動畫並登記，暫停時才停得住。 */
function fx<T extends gsap.core.Animation>(make: () => T): T | undefined {
  const anim = animate(make)
  if (!anim) return undefined
  for (const old of live) if (!old.parent) live.delete(old)
  live.add(anim)
  return anim
}

function freeze() {
  frozen = [...live].filter((a) => a.parent && !a.paused() && a.progress() < 1)
  for (const a of frozen) a.pause()
}

function thaw() {
  for (const a of frozen) a.resume()
  frozen = []
}

function killAll() {
  for (const a of live) a.kill()
  live.clear()
  frozen = []
}

/** 翻牌：up = true 翻成正面。 */
function turn(indices: number[], up: boolean, delay = 0) {
  const inners = innerEls(indices)
  if (inners.length === 0) return
  fx(() =>
    gsap.to(inners, {
      rotationY: up ? 0 : 180,
      duration: reducedMotion ? 0 : FLIP_S,
      delay,
      ease: up ? 'back.out(1.4)' : 'power2.inOut',
      overwrite: 'auto',
    }),
  )
}

/** 配對成功：兩張一起彈一下。 */
function pop(indices: number[], delay: number) {
  if (reducedMotion) return
  const els = indices.map(cardEl).filter((el): el is HTMLElement => el !== null)
  fx(() =>
    gsap.fromTo(
      els,
      { scale: 1 },
      { scale: 1.12, duration: 0.14, ease: 'power2.out', yoyo: true, repeat: 1, delay, immediateRender: false },
    ),
  )
}

/** 配好之後：圖案淡下來、右上角打勾（減少動態時直接套用 CSS 的最終樣子）。 */
function settle(indices: number[], delay: number) {
  if (reducedMotion) return
  const els = indices.map(cardEl).filter((el): el is HTMLElement => el !== null)
  const pick = (selector: string) =>
    els.map((el) => el.querySelector(selector)).filter((el): el is Element => el !== null)
  fx(() =>
    gsap
      .timeline({ delay })
      .fromTo(pick('.front'), { '--face': '#ffffff' }, { '--face': FACE_MATCHED, duration: 0.3, ease: 'power1.out' }, 0)
      .fromTo(pick('.sym'), { opacity: 1, scale: 1 }, { opacity: 0.42, scale: 0.9, duration: 0.3, ease: 'power2.out' }, 0)
      .fromTo(pick('.check'), { scale: 0 }, { scale: 1, duration: 0.35, ease: 'back.out(2.5)' }, 0.05),
  )
}

/** 少一次翻錯額度：剛用掉的那顆圓點縮一下。 */
function dropPip() {
  if (reducedMotion) return
  void nextTick(() => {
    const pip = mistakesPill.value?.querySelectorAll('.pip')[left.value]
    if (pip) fx(() => gsap.fromTo(pip, { scale: 1.8 }, { scale: 1, duration: 0.35, ease: 'back.out(2)' }))
  })
}

/** 翻錯：兩張左右搖一下。 */
function shake(indices: number[], delay: number) {
  if (reducedMotion) return
  const els = indices.map(cardEl).filter((el): el is HTMLElement => el !== null)
  fx(() => gsap.to(els, { keyframes: { x: [0, -7, 7, -5, 5, -2, 0] }, duration: 0.42, ease: 'none', delay }))
}

/** 發牌：每張牌從牌堆飛到定位，回傳全部到位需要的秒數。 */
function dealIn(els: HTMLElement[]): number {
  if (els.length === 0) return 0
  if (reducedMotion) {
    fx(() => gsap.from(els, { opacity: 0, duration: 0.2, stagger: 0.008 }))
    return 0.2 + 0.008 * (els.length - 1)
  }
  const deck = deckPoint()
  const each = Math.min(0.045, 0.75 / els.length)
  fx(() =>
    gsap.from(els, {
      x: (_i: number, el: HTMLElement) => deck.x - centerOf(el).x,
      y: (_i: number, el: HTMLElement) => deck.y - centerOf(el).y,
      rotation: (i: number) => ((i * 47) % 31) - 15,
      scale: 0.55,
      opacity: 0,
      duration: DEAL_S,
      ease: 'power3.out',
      stagger: each,
    }),
  )
  return DEAL_S + each * (els.length - 1)
}

/** 過關：所有牌翻回背面、收回牌堆（在過關畫面後面進行）。 */
function gather(delay: number) {
  const els = cardEls()
  if (els.length === 0) return
  if (reducedMotion) {
    fx(() => gsap.to(els, { opacity: 0, duration: 0.25, delay }))
    return
  }
  const deck = deckPoint()
  const inners = els.map((el) => el.querySelector('.inner')).filter((el): el is HTMLElement => el !== null)
  fx(() => gsap.to(inners, { rotationY: 180, duration: 0.3, ease: 'power2.inOut', delay, overwrite: 'auto' }))
  fx(() =>
    gsap.to(els, {
      x: (_i: number, el: HTMLElement) => Number(gsap.getProperty(el, 'x')) + deck.x - centerOf(el).x,
      y: (_i: number, el: HTMLElement) => Number(gsap.getProperty(el, 'y')) + deck.y - centerOf(el).y,
      rotation: (i: number) => ((i * 53) % 25) - 12,
      scale: 0.55,
      opacity: 0,
      duration: 0.4,
      ease: 'power2.in',
      delay: delay + 0.15,
      stagger: { each: Math.min(0.02, 0.3 / els.length), from: 'end' },
    }),
  )
}

function float(text: string, x: number, y: number, tone: Floater['tone'], delay = 0) {
  const item: Floater = { id: nextId++, text, x, y, tone }
  floaters.value.push(item)
  void nextTick(() => {
    const el = root.value?.querySelector(`[data-float="${item.id}"]`)
    if (!el) return
    const remove = () => void (floaters.value = floaters.value.filter((f) => f.id !== item.id))
    const rise = reducedMotion ? 0 : 1
    fx(() =>
      gsap.fromTo(
        el,
        { y: 0, opacity: 0, scale: reducedMotion ? 1 : 0.8 },
        {
          keyframes: [
            { y: -14 * rise, opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' },
            { y: -34 * rise, opacity: 0, duration: 0.5, ease: 'power1.in', delay: tone === 'warn' ? 0.9 : 0.35 },
          ],
          delay,
          onComplete: remove,
        },
      ),
    )
  })
}

/** 在某張牌上方飄字。 */
function floatAtCard(index: number, text: string, delay: number) {
  const el = cardEl(index)
  const base = root.value?.getBoundingClientRect()
  if (!el || !base) return
  const r = el.getBoundingClientRect()
  float(text, r.left - base.left + r.width / 2, r.top - base.top + r.height * 0.3, 'gain', delay)
}

/** 宣告給報讀器；同樣的文字連續出現時也要重念。 */
function say(text: string) {
  message.value = message.value === text ? `${text}​` : text
}

// ── 遊戲流程 ─────────────────────────────────────────

function flip(index: number) {
  const b = board.value
  if (!running || locked || !b) return
  const result = flipCard(b, index)
  switch (result.kind) {
    case 'ignored':
      return
    case 'first':
      props.host.sound.play('tap')
      turn([index], true)
      return
    case 'match':
      onMatch(result.pair, result.cleared)
      return
    case 'mismatch':
      onMismatch(result.pair, result.heartLost)
      return
  }
}

function onMatch(pair: [number, number], cleared: boolean) {
  const { host } = props
  const b = board.value!
  turn([pair[1]], true)
  host.report({ type: 'hit' })
  const points = matchPoints(host.run.snapshot.combo, host.run.perkStacks('streak'))
  host.report({ type: 'score', points })
  host.sound.play('success')
  pop(pair, FLIP_S)
  settle(pair, FLIP_S + 0.12)
  floatAtCard(pair[1], ui.points(points), FLIP_S)
  say(ui.matched(ui.face(b.faces[pair[0]]!)))
  if (!cleared) return
  running = false
  locked = true
  host.report({ type: 'stage-clear' })
  gather(FLIP_S + 0.4)
}

function onMismatch(pair: [number, number], heartLost: boolean) {
  const { host } = props
  const b = board.value!
  locked = true
  host.sound.play('tap')
  turn([pair[1]], true)
  wrong.value = [...pair]
  shake(pair, FLIP_S)
  host.report({ type: 'miss' })
  if (heartLost) {
    say(ui.heartLostDetail)
    alarm()
    host.report({ type: 'heart-lost', reason: 'mistakes' })
  } else {
    say(ui.mismatched(ui.face(b.faces[pair[0]]!), ui.face(b.faces[pair[1]]!)))
    dropPip()
  }
  // 扣到沒心時平台已經結束這局並呼叫 destroy()，不要再排後續。
  if (!running || host.run.snapshot.phase !== 'playing') return
  after(FLIP_S + MISMATCH_HOLD_S, () => {
    const current = board.value
    if (!current) return
    wrong.value = []
    turn(coverOpen(current), false)
    after(reducedMotion ? 0 : FLIP_S, unlock)
  })
}

/** 翻錯超過上限：額度條閃紅、搖一下，提示扣心的原因；圓點重新補滿。 */
function alarm() {
  const el = mistakesPill.value
  const base = root.value?.getBoundingClientRect()
  if (base && el) {
    const r = el.getBoundingClientRect()
    float(ui.heartLost, base.width / 2, r.bottom - base.top + 22, 'warn', FLIP_S)
  }
  if (!el) return
  fx(() =>
    gsap.fromTo(
      el,
      { backgroundColor: '#fee2e2' },
      { backgroundColor: '#ffffff', duration: 1, ease: 'power1.in', clearProps: 'backgroundColor' },
    ),
  )
  if (reducedMotion) return
  fx(() => gsap.to(el, { keyframes: { x: [0, -6, 6, -4, 4, 0] }, duration: 0.4, ease: 'none' }))
  void nextTick(() => {
    const pips = el.querySelectorAll('.pip')
    fx(() => gsap.from(pips, { scale: 0.2, duration: 0.3, ease: 'back.out(3)', stagger: 0.03, delay: 0.2 }))
  })
}

function unlock() {
  locked = false
}

function setupBoard(auto: [number, number] | null, peek: number, hadFocus: boolean) {
  const b = board.value
  if (!b) return
  const els = cardEls()
  const all = b.faces.map((_f, i) => i)
  // 一開始全部蓋著（自動配好的那組也先蓋著，發完牌再翻開）
  animate(() => gsap.set(innerEls(all), { rotationY: 180 }))
  if (hadFocus) els[focusIndex.value]?.focus({ preventScroll: true })
  const dealt = dealIn(els)
  after(dealt, () => {
    // 報讀器一次只念最後一句，兩個強化卡同時生效時合成一句
    const notes: string[] = []
    if (auto) {
      turn(auto, true)
      pop(auto, FLIP_S)
      settle(auto, FLIP_S + 0.12)
      notes.push(ui.autoPaired(ui.face(b.faces[auto[0]]!)))
    }
    if (peek > 0) notes.push(ui.peek(peek))
    if (notes.length) say(notes.join('。'))
    if (peek <= 0) {
      unlock()
      return
    }
    const hidden = all.filter((i) => b.states[i] === 'hidden')
    peeking.value = true
    turn(hidden, true)
    after(FLIP_S + peek, () => {
      peeking.value = false
      turn(
        hidden.filter((i) => b.states[i] === 'hidden'),
        false,
      )
      after(reducedMotion ? 0 : FLIP_S, unlock)
    })
  })
}

// ── 輸入 ─────────────────────────────────────────────

function onPointerDown(index: number, e: PointerEvent) {
  if (!e.isPrimary || e.button > 0) return
  pointerIndex = index
  focusIndex.value = index
  flip(index)
}

// 鍵盤（Enter／空白鍵）和報讀器的點擊走 click；指標已經在 pointerdown 翻過了就略過。
function onClick(index: number) {
  if (pointerIndex === index) {
    pointerIndex = -1
    return
  }
  pointerIndex = -1
  focusIndex.value = index
  flip(index)
}

function onGridKey(e: KeyboardEvent) {
  const b = board.value
  if (!b || !NAV_KEYS.has(e.key)) return
  e.preventDefault()
  const next = moveFocus(focusIndex.value, e.key, b.cols, b.faces.length)
  if (next === focusIndex.value) return
  focusIndex.value = next
  cardEl(next)?.focus()
}

// 焦點不在任何元素上時，按方向鍵、Enter 或空白鍵先把焦點帶到牌上。
function onWindowKey(e: KeyboardEvent) {
  pointerIndex = -1
  if (!running || !board.value) return
  const target = e.target as HTMLElement | null
  if (target && target !== document.body && target !== root.value) return
  if (!NAV_KEYS.has(e.key) && e.key !== 'Enter' && e.key !== ' ') return
  e.preventDefault()
  cardEl(focusIndex.value)?.focus()
}

onMounted(() => {
  gsap.ticker.add(tick)
  window.addEventListener('keydown', onWindowKey)
})

onUnmounted(() => {
  gsap.ticker.remove(tick)
  window.removeEventListener('keydown', onWindowKey)
  running = false
  timers = []
  live.clear()
})

defineExpose<GameHandle>({
  start(n) {
    const { host } = props
    reducedMotion = host.reducedMotion
    const rng = host.stageRng()
    const deal = dealBoard(rng, n)
    const next = createBoard(deal, mistakeLimit(deal.pairs, n, host.run.perkStacks('allowance')))
    const auto = host.run.hasPerk('autoPair') && host.run.consumePerk('autoPair') ? autoMatch(next, rng.fork('auto')) : null
    const peek = peekSeconds(host.run.perkStacks('peek'))
    const hadFocus = !!root.value && root.value.contains(document.activeElement)

    killAll()
    timers = []
    wrong.value = []
    floaters.value = []
    peeking.value = false
    paused.value = false
    // 先量好牌桌大小，第一次畫出來的牌就是正確尺寸，發牌的起點才算得準
    measure()
    board.value = next
    serial.value += 1
    focusIndex.value = Math.min(focusIndex.value, next.faces.length - 1)
    running = true
    locked = true
    say(ui.boardStart(next.pairs, next.limit))
    void nextTick(() => setupBoard(auto, peek, hadFocus))
  },
  pause() {
    running = false
    paused.value = true
    freeze()
  },
  resume() {
    paused.value = false
    running = true
    thaw()
  },
  destroy() {
    running = false
    locked = true
    timers = []
  },
})
</script>

<template>
  <div ref="root" class="board" :class="{ paused }" role="application" :aria-label="ui.aria">
    <div class="strip">
      <p class="pill pairs">
        <template v-if="peeking">
          <Icon name="eye" :size="16" />
          <span>{{ ui.peeking }}</span>
        </template>
        <template v-else>
          <span>{{ ui.pairs }}</span>
          <span class="num count">{{ board?.matched ?? 0 }}/{{ board?.pairs ?? 0 }}</span>
        </template>
      </p>
      <p ref="mistakesPill" class="pill mistakes" :class="{ last: board && left === 0, dense: limit > 10 }">
        <span aria-hidden="true">{{ board && left === 0 ? ui.lastChance : ui.mistakes }}</span>
        <span class="pips" aria-hidden="true">
          <span v-for="k in limit" :key="k" class="pip" :class="{ used: k > left }"></span>
        </span>
        <span class="visually-hidden">{{ ui.mistakesLeft(left) }}</span>
      </p>
    </div>

    <div class="field-wrap">
      <div ref="field" class="field">
        <div v-if="board" class="grid" :style="gridStyle" @keydown="onGridKey">
          <button
            v-for="card in cards"
            :key="card.key"
            type="button"
            class="card"
            :class="[`is-${card.state}`, { wrong: card.wrong }]"
            :data-i="card.index"
            :tabindex="card.index === focusIndex ? 0 : -1"
            :aria-label="card.label"
            :aria-disabled="card.state !== 'hidden' || undefined"
            @pointerdown="onPointerDown(card.index, $event)"
            @click="onClick(card.index)"
            @focus="focusIndex = card.index"
          >
            <span class="inner">
              <span class="face front" aria-hidden="true">
                <CardSymbol class="sym" :face="card.face" />
                <span class="check">
                  <svg viewBox="0 0 24 24"><path d="M6.5 12.5l3.5 3.5 7.5-8" /></svg>
                </span>
              </span>
              <span class="face back" aria-hidden="true">
                <span class="mark num">PK</span>
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>

    <span
      v-for="f in floaters"
      :key="f.id"
      class="floater"
      :class="f.tone"
      :style="{ left: `${f.x}px`, top: `${f.y}px` }"
      aria-hidden="true"
    >
      <span class="floater-text" :class="{ num: f.tone === 'gain' }" :data-float="f.id">{{ f.text }}</span>
    </span>

    <p class="visually-hidden" aria-live="polite">{{ message }}</p>
  </div>
</template>

<style scoped>
.board {
  position: absolute;
  inset: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  background: var(--g-soft);
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

/* ── 上方狀態列：配對進度與翻錯額度 ── */
.strip {
  position: relative;
  z-index: 2;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-8);
  padding: var(--sp-12) var(--sp-16) var(--sp-4);
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-8);
  min-height: 34px;
  padding: 0 var(--sp-12);
  border-radius: var(--r-pill);
  background: var(--surface);
  box-shadow: var(--shadow-1);
  font-size: var(--fs-13);
  font-weight: 700;
  line-height: 1;
  color: var(--ink-2);
  white-space: nowrap;
}

.pairs {
  gap: 6px;
  color: var(--g-strong);
}

.count {
  font-size: var(--fs-15);
  font-weight: 600;
  color: var(--ink);
}

.pips {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.pip {
  width: 9px;
  height: 9px;
  border-radius: 50%;
  background: var(--g);
}

.pip.used {
  background: transparent;
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
}

.dense .pips {
  gap: 3px;
}

.dense .pip {
  width: 6px;
  height: 6px;
}

.mistakes.last {
  color: var(--danger);
}

.mistakes.last .pip.used {
  box-shadow: inset 0 0 0 1.5px var(--danger);
}

/* ── 牌桌 ── */
.field-wrap {
  flex: 1;
  min-height: 0;
  padding: var(--sp-8) var(--sp-12) calc(var(--sp-16) + env(safe-area-inset-bottom));
}

.field {
  position: relative;
  width: 100%;
  height: 100%;
  display: grid;
  place-items: center;
}

.grid {
  --card-r: clamp(8px, calc(var(--cw) * 0.14), 14px);
  display: grid;
  justify-content: center;
  transition: filter var(--dur-2) var(--ease-out);
}

/* 暫停時牌面糊掉，不能趁暫停記牌 */
.board.paused .grid {
  filter: blur(14px);
}

.card {
  position: relative;
  display: block;
  padding: 0;
  border: 0;
  border-radius: var(--card-r);
  background: none;
  cursor: pointer;
  perspective: 700px;
  -webkit-tap-highlight-color: transparent;
}

.card[aria-disabled='true'] {
  cursor: default;
}

.card:focus-visible {
  outline: 3px solid var(--ink);
  outline-offset: 3px;
}

.inner {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
}

.face {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border-radius: var(--card-r);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

.front {
  --face: #ffffff;
  background: var(--face);
  box-shadow:
    0 1px 2px rgb(15 23 42 / 0.08),
    0 8px 18px -10px rgb(15 23 42 / 0.35);
}

.sym {
  width: 64%;
  height: auto;
}

.check {
  position: absolute;
  top: 6%;
  right: 6%;
  display: grid;
  place-items: center;
  width: max(16px, calc(var(--cw) * 0.26));
  aspect-ratio: 1;
  border-radius: 50%;
  background: var(--success);
  color: #ffffff;
  transform: scale(0);
}

.check svg {
  width: 72%;
  height: 72%;
  fill: none;
  stroke: currentColor;
  stroke-width: 3;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.card.wrong .front {
  box-shadow:
    0 0 0 3px var(--danger),
    0 8px 18px -10px rgb(15 23 42 / 0.35);
}

/* 配好的牌：淡下來、打勾，留在原位 */
.card.is-matched .front {
  --face: #f4f7fe;
  box-shadow: inset 0 0 0 1.5px color-mix(in oklab, var(--g) 22%, transparent);
}

.card.is-matched .sym {
  opacity: 0.42;
  transform: scale(0.9);
}

.card.is-matched .check {
  transform: scale(1);
}

/* 背面：和強化卡同一款斜紋，加一圈細框 */
.back {
  transform: rotateY(180deg);
  background:
    repeating-linear-gradient(45deg, rgb(255 255 255 / 0.14) 0 6px, transparent 6px 14px),
    var(--g-strong);
  box-shadow:
    0 1px 2px rgb(15 23 42 / 0.1),
    0 8px 18px -10px rgb(15 23 42 / 0.45);
  transition:
    transform var(--dur-1) var(--ease-out),
    filter var(--dur-1) var(--ease-out);
}

.back::after {
  content: '';
  position: absolute;
  inset: max(3px, calc(var(--cw) * 0.06));
  border-radius: calc(var(--card-r) - 3px);
  box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.28);
}

.mark {
  font-size: calc(var(--cw) * 0.26);
  font-weight: 800;
  line-height: 1;
  color: rgb(255 255 255 / 0.92);
  letter-spacing: -0.02em;
}

.card.is-hidden:active .back {
  transform: rotateY(180deg) scale(0.95);
}

@media (hover: hover) {
  .card.is-hidden:hover .back {
    filter: brightness(1.12);
  }
}

/* ── 飄字 ── */
.floater {
  position: absolute;
  z-index: 3;
  transform: translate(-50%, -50%);
  pointer-events: none;
  white-space: nowrap;
}

.floater-text {
  display: block;
  padding: 3px 10px;
  border-radius: var(--r-pill);
  background: var(--surface);
  box-shadow: var(--shadow-1);
  font-size: var(--fs-17);
  font-weight: 700;
  line-height: 1.2;
  color: var(--g-strong);
}

.floater.warn .floater-text {
  padding: 6px 12px;
  font-size: var(--fs-13);
  color: var(--danger);
}
</style>
