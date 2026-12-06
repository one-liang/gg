<script setup lang="ts">
// 火眼金睛：一格顏色稍微不同，點中它。每 5 題一關，每題有自己的倒數。
// 點錯或超時扣一顆心並揭曉答案，接著換下一題（仍算在 5 題裡）；
// 有「失手保護」時點錯不扣心，那一格淡掉，繼續找。
// 所有等待都用 gsap.ticker 的時間累加，暫停時真的停住；暫停時也會蓋住顏色，不能趁暫停慢慢找。
import { useElementSize } from '@vueuse/core'
import { gsap } from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import Icon from '../../components/Icon.vue'
import type { IconName } from '../../components/icons'
import { useGsap } from '../../composables/useGsap'
import type { GameHandle, GameHost } from '../../core/game'
import { t } from '../../i18n/zh-Hant'
import {
  carryFocus,
  cellPosition,
  EXTRA_TIME_MS,
  generateStage,
  halveTargets,
  moveFocus,
  pointsFor,
  QUESTIONS_PER_STAGE,
  type Direction,
  type Question,
} from './logic'
import type { EyePerk } from './meta'

const props = defineProps<{ host: GameHost<EyePerk> }>()
const ui = t.games.eye.ui

/** 格子彈出後才開始倒數（毫秒）；彈出時已經可以點。 */
const INTRO_MS = 380
const INTRO_MS_REDUCED = 120
/** 答對後停一下再出下一題。 */
const CORRECT_MS = 560
/** 點錯或超時：揭曉答案，停久一點。 */
const REVEAL_MS = 1150
/** 剩這麼多時間時倒數變紅。 */
const LOW_TIME_MS = 2000
/** 盤面最大邊長，以及上方題數與倒數那一列的高度、間距。 */
const MAX_SIDE = 420
const PANEL_H = 40
const GROUP_GAP = 12

type Phase = 'idle' | 'intro' | 'answering' | 'feedback' | 'done'
type Outcome = 'hit' | 'miss'

interface Floater {
  id: number
  kind: 'points' | 'guard'
  text: string
  /** 在盤面上的位置（百分比）。 */
  x: number
  y: number
}

interface Notice {
  icon: IconName
  text: string
}

const ARROWS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

const boardEl = ref<HTMLElement | null>(null)
const gridEl = ref<HTMLElement | null>(null)
const barEl = ref<HTMLElement | null>(null)
const { width: boardW, height: boardH } = useElementSize(boardEl)
const { run: animate } = useGsap(boardEl)

const questions = shallowRef<Question[]>([])
const qIndex = ref(0)
const phase = ref<Phase>('idle')
const outcomes = ref<(Outcome | null)[]>([])
const dimmed = ref<number[]>([])
const eliminated = ref<number[]>([])
const revealed = ref(false)
const wrongIndex = ref<number | null>(null)
const burstIndex = ref<number | null>(null)
const hintIndex = ref<number | null>(null)
const focusIndex = ref(0)
const concealed = ref(false)
const seconds = ref(0)
const lowTime = ref(false)
const notices = ref<Notice[]>([])
const status = ref('')
const floaters = ref<Floater[]>([])

let running = false
/** 目前階段（彈出、作答、回饋）已經過的毫秒數。 */
let phaseMs = 0
let feedbackMs = 0
/** 這題的總時間（含「多想一下」）與基本時間（算速度加分用）。 */
let limitMs = 0
let baseLimitMs = 0
let extraMs = 0
/** 開始作答後已用的時間。 */
let answerMs = 0
let hintPending = false
let lastSize = 0
let nextId = 1

const question = computed(() => questions.value[qIndex.value] ?? null)
const size = computed(() => question.value?.size ?? 2)
const cells = computed(() => Array.from({ length: size.value * size.value }, (_, i) => i))
const labels = computed(() =>
  cells.value.map((i) => {
    const { row, col } = cellPosition(i, size.value)
    return ui.cell(row, col)
  }),
)
const dimmedSet = computed(() => new Set(dimmed.value))
const eliminatedSet = computed(() => new Set(eliminated.value))
const accepting = computed(() => phase.value === 'intro' || phase.value === 'answering')

const side = computed(() => Math.floor(Math.min(boardW.value, boardH.value - PANEL_H - GROUP_GAP, MAX_SIDE)))
const groupStyle = computed(() => (side.value > 0 ? { width: `${side.value}px` } : undefined))
const gridStyle = computed(() => {
  const n = size.value
  const gap = n <= 3 ? 12 : n <= 5 ? 8 : 6
  const radius = n <= 2 ? 20 : n <= 3 ? 16 : n <= 5 ? 12 : 9
  return { '--n': String(n), '--half-gap': `${gap / 2}px`, '--tile-r': `${radius}px` }
})

function isGhost(i: number) {
  return dimmedSet.value.has(i) || eliminatedSet.value.has(i)
}

function tileStyle(i: number) {
  const q = question.value
  if (!q || concealed.value || isGhost(i)) return undefined
  return { background: i === q.answer ? q.odd : q.base }
}

function pipState(i: number) {
  const o = outcomes.value[i]
  if (o) return o
  return i === qIndex.value && (phase.value === 'intro' || phase.value === 'answering' || phase.value === 'feedback')
    ? 'current'
    : 'todo'
}

function tileEls(): HTMLElement[] {
  return Array.from(gridEl.value?.querySelectorAll<HTMLElement>('.tile') ?? [])
}

// ── 流程 ─────────────────────────────────────────────

function beginQuestion() {
  const q = question.value
  if (!q) return
  const { run } = props.host
  const hadFocus = !!gridEl.value && gridEl.value.contains(document.activeElement)
  focusIndex.value = carryFocus(focusIndex.value, lastSize || q.size, q.size)
  lastSize = q.size

  const halve = run.hasPerk('halve') && run.consumePerk('halve')
  hintPending = run.hasPerk('hint') && run.consumePerk('hint')
  dimmed.value = halve ? halveTargets(q) : []
  const list: Notice[] = []
  if (halve) list.push({ icon: 'half', text: ui.halveOn })
  if (hintPending) list.push({ icon: 'eye', text: ui.hintOn })
  notices.value = list

  eliminated.value = []
  revealed.value = false
  wrongIndex.value = null
  burstIndex.value = null
  hintIndex.value = null
  baseLimitMs = q.timeMs
  limitMs = q.timeMs + extraMs
  answerMs = 0
  phaseMs = 0
  phase.value = 'intro'
  paintTimer()
  status.value = [ui.question(q.index + 1, QUESTIONS_PER_STAGE), ...list.map((n) => n.text)].join('。')

  void nextTick(() => {
    popIn()
    if (hadFocus) focusTile()
  })
}

function enterAnswering() {
  phase.value = 'answering'
  phaseMs = 0
  const q = question.value
  if (hintPending && q) {
    hintPending = false
    pulseHint(q.answer)
  }
}

function enterFeedback(ms: number) {
  phase.value = 'feedback'
  phaseMs = 0
  feedbackMs = ms
}

function advance() {
  if (props.host.run.snapshot.phase !== 'playing') {
    running = false
    return
  }
  if (qIndex.value >= questions.value.length - 1) {
    running = false
    phase.value = 'done'
    props.host.report({ type: 'stage-clear' })
    return
  }
  qIndex.value += 1
  beginQuestion()
}

function tick(_time: number, deltaMs: number) {
  if (!running) return
  const dt = Math.min(deltaMs, 50)
  phaseMs += dt
  if (phase.value === 'intro') {
    if (phaseMs >= (props.host.reducedMotion ? INTRO_MS_REDUCED : INTRO_MS)) enterAnswering()
  } else if (phase.value === 'answering') {
    answerMs += dt
    paintTimer()
    if (answerMs >= limitMs) timeout()
  } else if (phase.value === 'feedback') {
    if (phaseMs >= feedbackMs) advance()
  }
}

/** 倒數條每格畫面直接改 DOM，不讓整個盤面跟著重繪；秒數只在整數改變時更新。 */
function paintTimer() {
  const remaining = Math.max(0, limitMs - answerMs)
  const frac = limitMs > 0 ? remaining / limitMs : 0
  if (barEl.value) barEl.value.style.transform = `scaleX(${frac})`
  const s = Math.ceil(remaining / 1000)
  if (s !== seconds.value) seconds.value = s
  const low = remaining <= LOW_TIME_MS
  if (low !== lowTime.value) lowTime.value = low
}

// ── 作答 ─────────────────────────────────────────────

function pick(i: number) {
  const q = question.value
  if (!running || !q || !accepting.value || isGhost(i)) return
  focusIndex.value = i
  const { host } = props

  if (i === q.answer) {
    outcomes.value[q.index] = 'hit'
    enterFeedback(CORRECT_MS)
    host.report({ type: 'hit' })
    const combo = host.run.snapshot.combo
    const points = pointsFor({ elapsedMs: answerMs, limitMs: baseLimitMs, combo })
    host.report({ type: 'score', points })
    host.sound.play('success')
    status.value = ui.correct(points)
    celebrate(i, points)
    return
  }

  // 失手保護：不扣心、只斷連擊，那一格淡掉，繼續找
  if (host.run.hasPerk('guard') && host.run.consumePerk('guard')) {
    host.report({ type: 'miss' })
    eliminated.value = [...eliminated.value, i]
    shake(i)
    float('guard', ui.guarded, i)
    status.value = ui.guardedStatus
    return
  }

  outcomes.value[q.index] = 'miss'
  wrongIndex.value = i
  revealed.value = true
  enterFeedback(REVEAL_MS)
  const { row, col } = cellPosition(q.answer, q.size)
  status.value = ui.wrong(row, col)
  shake(i)
  reveal(q.answer, i)
  // 扣到沒心時平台會立刻呼叫 destroy()，所以放在最後
  host.report({ type: 'heart-lost', reason: 'wrong' })
}

function timeout() {
  const q = question.value
  if (!q) return
  answerMs = limitMs
  paintTimer()
  outcomes.value[q.index] = 'miss'
  revealed.value = true
  enterFeedback(REVEAL_MS)
  const { row, col } = cellPosition(q.answer, q.size)
  status.value = ui.timeout(row, col)
  reveal(q.answer, null)
  props.host.report({ type: 'heart-lost', reason: 'timeout' })
}

function onPointer(i: number, e: PointerEvent) {
  if (e.button !== 0) return
  pick(i)
}

/** 鍵盤或輔助科技觸發的 click（detail 為 0）；滑鼠與觸控已經在 pointerdown 處理過。 */
function onClick(i: number, e: MouseEvent) {
  if (e.detail === 0) pick(i)
}

// ── 鍵盤 ─────────────────────────────────────────────

function focusTile() {
  void nextTick(() => gridEl.value?.querySelector<HTMLElement>(`[data-cell="${focusIndex.value}"]`)?.focus())
}

function onKey(e: KeyboardEvent) {
  if (!running || concealed.value) return
  const target = e.target as HTMLElement | null
  const inGrid = !!target && !!gridEl.value?.contains(target)
  const free = !target || target === document.body || target === boardEl.value
  if (!inGrid && !free) return
  const dir = ARROWS[e.key]
  if (dir) {
    e.preventDefault()
    if (inGrid) focusIndex.value = moveFocus(focusIndex.value, size.value, dir)
    focusTile()
    return
  }
  // 焦點不在格子上時，Enter／空白鍵先把焦點帶進盤面，不直接作答
  if (!inGrid && (e.key === 'Enter' || e.key === ' ')) {
    e.preventDefault()
    focusTile()
  }
}

// ── 動畫 ─────────────────────────────────────────────

function popIn() {
  const els = tileEls()
  if (!els.length) return
  const n = size.value
  animate(() => {
    gsap.killTweensOf(els)
    if (props.host.reducedMotion) {
      gsap.fromTo(els, { opacity: 0, scale: 1, x: 0 }, { opacity: 1, duration: 0.12, ease: 'none' })
      return
    }
    gsap.fromTo(
      els,
      { opacity: 0, scale: 0.5, x: 0 },
      {
        opacity: 1,
        scale: 1,
        duration: 0.32,
        ease: 'back.out(1.8)',
        stagger: { amount: Math.min(0.22, 0.035 * n), grid: [n, n], from: 'center' },
      },
    )
  })
}

function celebrate(i: number, points: number) {
  if (!props.host.reducedMotion) burstIndex.value = i
  float('points', ui.points(points), i)
  void nextTick(() => {
    const els = tileEls()
    const hit = els[i]
    const others = els.filter((_, k) => k !== i)
    animate(() => {
      if (props.host.reducedMotion) {
        gsap.to(others, { opacity: 0.3, duration: 0.15 })
        return
      }
      gsap.to(others, { opacity: 0.25, scale: 0.9, duration: 0.25, ease: 'power2.out' })
      if (hit) {
        gsap.to(hit, {
          keyframes: [
            { scale: 1.14, duration: 0.14, ease: 'power2.out' },
            { scale: 1, duration: 0.32, ease: 'back.out(3)' },
          ],
        })
      }
      const ring = gridEl.value?.querySelector('.burst')
      if (ring) gsap.fromTo(ring, { scale: 0.8, opacity: 0.9 }, { scale: 1.7, opacity: 0, duration: 0.55, ease: 'expo.out' })
    })
  })
}

function shake(i: number) {
  if (props.host.reducedMotion) return
  void nextTick(() => {
    const el = tileEls()[i]
    if (!el) return
    animate(() => gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -7, 7, -5, 5, -2, 0] }, duration: 0.4, ease: 'power1.inOut' }))
  })
}

/** 揭曉答案：其他格淡掉，答案格加框並跳兩下。 */
function reveal(answer: number, wrong: number | null) {
  void nextTick(() => {
    const els = tileEls()
    const right = els[answer]
    const others = els.filter((_, k) => k !== answer && k !== wrong)
    animate(() => {
      if (props.host.reducedMotion) {
        gsap.to(others, { opacity: 0.3, duration: 0.15 })
        return
      }
      gsap.to(others, { opacity: 0.3, scale: 0.92, duration: 0.25, ease: 'power2.out' })
      if (right) gsap.fromTo(right, { scale: 1 }, { scale: 1.1, duration: 0.2, yoyo: true, repeat: 3, ease: 'power1.inOut' })
    })
  })
}

function pulseHint(i: number) {
  hintIndex.value = i
  void nextTick(() => {
    const ring = gridEl.value?.querySelector('.hint-ring')
    const tile = tileEls()[i]
    const reduced = props.host.reducedMotion
    animate(() => {
      if (ring) {
        gsap.fromTo(
          ring,
          { opacity: 0, scale: reduced ? 1 : 1.3 },
          {
            keyframes: [
              { opacity: 1, scale: 1, duration: 0.25, ease: 'expo.out' },
              { opacity: 0, duration: 0.45, delay: 0.4, ease: 'power1.in' },
            ],
            onComplete: () => {
              if (hintIndex.value === i) hintIndex.value = null
            },
          },
        )
      }
      if (tile && !reduced) gsap.fromTo(tile, { scale: 1 }, { scale: 1.12, duration: 0.2, yoyo: true, repeat: 1, ease: 'power2.out' })
    })
  })
}

function float(kind: Floater['kind'], text: string, i: number) {
  const n = size.value
  const { row, col } = cellPosition(i, n)
  const item: Floater = { id: nextId++, kind, text, x: ((col - 0.5) / n) * 100, y: ((row - 0.5) / n) * 100 }
  floaters.value.push(item)
  const remove = () => void (floaters.value = floaters.value.filter((f) => f.id !== item.id))
  void nextTick(() => {
    const el = gridEl.value?.querySelector(`[data-float="${item.id}"]`)
    if (!el) return remove()
    const rise = props.host.reducedMotion ? 0 : 1
    const tween = animate(() =>
      gsap.fromTo(
        el,
        { y: 0, opacity: 0, scale: rise ? 0.8 : 1 },
        {
          keyframes: [
            { y: -22 * rise, opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(2)' },
            { y: -48 * rise, opacity: 0, duration: 0.5, ease: 'power1.in', delay: 0.35 },
          ],
          onComplete: remove,
        },
      ),
    )
    if (!tween) remove()
  })
}

onMounted(() => {
  gsap.ticker.add(tick)
  window.addEventListener('keydown', onKey)
})

onUnmounted(() => {
  gsap.ticker.remove(tick)
  window.removeEventListener('keydown', onKey)
})

defineExpose<GameHandle>({
  start(n) {
    const { host } = props
    // 題目只在開關時用關卡亂數產生一次，之後怎麼點都不會改變
    questions.value = generateStage(host.stageRng(), n)
    extraMs = EXTRA_TIME_MS * host.run.perkStacks('moreTime')
    qIndex.value = 0
    outcomes.value = Array.from({ length: QUESTIONS_PER_STAGE }, () => null)
    floaters.value = []
    concealed.value = false
    running = true
    beginQuestion()
  },
  pause() {
    running = false
    if (phase.value !== 'idle' && phase.value !== 'done') concealed.value = true
  },
  resume() {
    concealed.value = false
    if (phase.value === 'idle' || phase.value === 'done') return
    running = true
  },
  destroy() {
    running = false
    hintPending = false
    phase.value = 'done'
  },
})
</script>

<template>
  <div ref="boardEl" class="board" role="application" :aria-label="ui.aria">
    <div class="group" :style="groupStyle">
      <div class="panel" aria-hidden="true">
        <div class="meta">
          <ol class="pips">
            <li v-for="i in QUESTIONS_PER_STAGE" :key="i" class="pip" :class="pipState(i - 1)"></li>
          </ol>
          <div class="notices">
            <span v-for="n in notices" :key="n.text" class="notice">
              <Icon :name="n.icon" :size="14" :stroke="2.2" />
              {{ n.text }}
            </span>
          </div>
          <span class="clock" :class="{ low: lowTime }">
            <Icon name="clock" :size="16" />
            <span class="num">{{ seconds }}</span>
          </span>
        </div>
        <div class="timer" :class="{ low: lowTime }">
          <div ref="barEl" class="timer-fill"></div>
        </div>
      </div>

      <div
        ref="gridEl"
        class="grid"
        :class="{ concealed }"
        :style="gridStyle"
        role="group"
        :aria-label="ui.grid(size)"
      >
        <button
          v-for="i in cells"
          :key="i"
          type="button"
          class="cell"
          :class="{
            ghost: isGhost(i),
            answer: revealed && i === question?.answer,
          }"
          :data-cell="i"
          :tabindex="i === focusIndex ? 0 : -1"
          :aria-label="labels[i]"
          :aria-disabled="isGhost(i) || !accepting ? 'true' : undefined"
          @pointerdown.prevent="onPointer(i, $event)"
          @click="onClick(i, $event)"
        >
          <span class="tile" :style="tileStyle(i)"></span>
          <span
            v-if="burstIndex === i && question"
            class="burst"
            :style="{ borderColor: question.odd }"
          ></span>
          <span v-if="hintIndex === i && !concealed" class="hint-ring"></span>
          <span v-if="revealed && wrongIndex === i" class="badge">
            <span class="badge-dot"><Icon name="close" :size="16" :stroke="3" /></span>
          </span>
        </button>

        <span
          v-for="f in floaters"
          :key="f.id"
          class="float-anchor"
          :style="{ left: `${f.x}%`, top: `${f.y}%` }"
        >
          <span class="floater" :class="f.kind" :data-float="f.id">
            <Icon v-if="f.kind === 'guard'" name="shield" :size="16" :stroke="2.4" />
            <span :class="{ num: f.kind === 'points' }">{{ f.text }}</span>
          </span>
        </span>
      </div>
    </div>

    <p class="visually-hidden" aria-live="polite">{{ status }}</p>
  </div>
</template>

<style scoped>
.board {
  position: absolute;
  inset: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: var(--sp-8) var(--sp-12) calc(env(safe-area-inset-bottom) + var(--sp-24));
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
}

.group {
  display: flex;
  flex-direction: column;
  gap: 12px;
  width: min(100%, 420px);
}

/* 題數與倒數 */
.panel {
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  gap: 8px;
  height: 40px;
  padding: 0 var(--sp-4);
}

.meta {
  display: flex;
  align-items: center;
  gap: var(--sp-8);
  min-height: 24px;
}

.pips {
  display: flex;
  align-items: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pip {
  width: 10px;
  height: 10px;
  border-radius: var(--r-pill);
  background: var(--line-strong);
  transition:
    width var(--dur-2) var(--ease-out),
    background-color var(--dur-2) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out);
}

.pip.current {
  width: 26px;
  background: var(--g-strong);
}

.pip.hit {
  background: var(--g);
}

/* 答錯用空心圈：不只靠顏色分辨 */
.pip.miss {
  background: transparent;
  box-shadow: inset 0 0 0 2px var(--danger);
}

.notices {
  display: flex;
  flex: 1;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  overflow: hidden;
}

.notice {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px 10px;
  border-radius: var(--r-pill);
  background: var(--g-soft);
  color: var(--g-strong);
  font-size: var(--fs-12);
  font-weight: 700;
  white-space: nowrap;
}

.clock {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  margin-left: auto;
  color: var(--ink-3);
  font-size: var(--fs-17);
  font-weight: 700;
  line-height: 1;
  transition: color var(--dur-2) var(--ease-out);
}

.clock .num {
  min-width: 1.2ch;
  text-align: right;
}

.clock.low {
  color: var(--danger);
}

.timer {
  height: 8px;
  border-radius: var(--r-pill);
  background: var(--line);
  overflow: hidden;
}

.timer-fill {
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--g);
  transform-origin: 0 50%;
  will-change: transform;
  transition: background-color var(--dur-2) var(--ease-out);
}

.timer.low .timer-fill {
  background: var(--danger);
}

/* 盤面：白色卡片裡的方格 */
.grid {
  position: relative;
  display: grid;
  grid-template-columns: repeat(var(--n), minmax(0, 1fr));
  grid-template-rows: repeat(var(--n), minmax(0, 1fr));
  width: 100%;
  aspect-ratio: 1 / 1;
  padding: 6px;
  border-radius: var(--r-24);
  background: var(--surface);
  box-shadow: inset 0 0 0 1.5px var(--line);
}

/* 整格都是點擊範圍（含間隙），色塊畫在內側 */
.cell {
  position: relative;
  display: block;
  min-width: 0;
  min-height: 0;
  margin: 0;
  padding: var(--half-gap);
  border: 0;
  border-radius: calc(var(--tile-r) + var(--half-gap));
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.cell:focus-visible {
  z-index: 2;
  outline: 3px solid var(--ink);
  outline-offset: -2px;
}

.cell.ghost {
  cursor: default;
}

.tile {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: var(--tile-r);
  background: var(--line);
  will-change: transform, opacity;
}

.cell.ghost .tile {
  background: var(--ground);
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
}

/* 揭曉答案：白邊加深色外框，淺色或深色的格子上都看得到 */
.cell.answer {
  z-index: 1;
}

.cell.answer .tile {
  box-shadow:
    0 0 0 3px var(--surface),
    0 0 0 6px var(--ink);
}

.burst {
  position: absolute;
  inset: var(--half-gap);
  border: 3px solid;
  border-radius: var(--tile-r);
  pointer-events: none;
}

.hint-ring {
  position: absolute;
  inset: calc(var(--half-gap) - 4px);
  border-radius: calc(var(--tile-r) + 4px);
  box-shadow:
    0 0 0 3px var(--g-strong),
    inset 0 0 0 2px var(--surface);
  opacity: 0;
  pointer-events: none;
}

.badge {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  pointer-events: none;
}

.badge-dot {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--surface);
  color: var(--danger);
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
}

.float-anchor {
  position: absolute;
  z-index: 3;
  transform: translate(-50%, -50%);
  pointer-events: none;
}

.floater {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 4px 12px;
  border-radius: var(--r-pill);
  background: var(--surface);
  color: var(--g-strong);
  font-size: var(--fs-17);
  font-weight: 800;
  line-height: 1.2;
  white-space: nowrap;
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
}

.floater.guard {
  color: var(--ink);
  font-size: var(--fs-15);
}

.floater.guard :deep(svg) {
  color: var(--success);
}
</style>
