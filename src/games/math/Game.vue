<script setup lang="ts">
// 神機妙算：算式出現就判斷對或錯。每關 8 題，每題有自己的倒數；
// 答錯或超時扣一顆心並亮出正確答案，然後換下一題（超時、跳過也算一題）。
import { gsap } from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue'
import Icon from '../../components/Icon.vue'
import { useGsap } from '../../composables/useGsap'
import type { GameHandle, GameHost } from '../../core/game'
import { t } from '../../i18n/zh-Hant'
import Mark from './Mark.vue'
import {
  DOUBLE_QUESTIONS,
  FREEZE_MS,
  QUESTIONS_PER_STAGE,
  generateStage,
  isTwoOps,
  scoreFor,
  timeLimitMs,
  type Op,
  type Question,
  type Token,
} from './logic'
import type { MathPerk } from './meta'

const props = defineProps<{ host: GameHost<MathPerk> }>()
const ui = t.games.math.ui

const TOTAL = QUESTIONS_PER_STAGE
/** 每幀最多算這麼多毫秒，避免卡頓後倒數一口氣跳完。 */
const MAX_FRAME_MS = 100
/** 最後這段時間倒數條逐漸轉紅。 */
const URGENT_MS = 1000
/** 答對後停多久再飛走；連對里程碑多停一下讓慶祝動畫跑完。 */
const RIGHT_HOLD_MS = 320
const STREAK_HOLD_MS = 640
/** 答錯或超時後停多久，讓玩家看清楚正確答案。 */
const MISS_HOLD_MS = 1150
const SKIP_HOLD_MS = 80
/** 卡片離場的時間，離場完才出下一題。 */
const EXIT_MS = 240
/** 每連對幾題慶祝一次。 */
const STREAK_STEP = 5

type Mode = 'idle' | 'ask' | 'reveal'
type OutcomeKind = 'right' | 'wrong' | 'timeout' | 'skip'
type Pip = 'pending' | 'right' | 'wrong' | 'skip'
type Exit = 'up' | 'down' | 'left'
interface Outcome {
  kind: OutcomeKind
  points: number
  /** 達到連對里程碑時的連擊數，其他時候是 0。 */
  streak: number
}
interface Timer {
  left: number
  fn: () => void
}

const OP_WORDS: Record<Op, string> = { '+': ui.plus, '−': ui.minus, '×': ui.times, '÷': ui.divide }
const KEYS: Record<string, 'no' | 'yes' | 'skip'> = {
  ArrowLeft: 'no',
  KeyF: 'no',
  ArrowRight: 'yes',
  KeyJ: 'yes',
  ArrowDown: 'skip',
  KeyS: 'skip',
}

const board = ref<HTMLElement | null>(null)
const cardEl = ref<HTMLElement | null>(null)
const fillEl = ref<HTMLElement | null>(null)
const stampEl = ref<HTMLElement | null>(null)
const fixEl = ref<HTMLElement | null>(null)
const ringEl = ref<HTMLElement | null>(null)
const { run: animate } = useGsap(board)

const mode = ref<Mode>('idle')
const question = shallowRef<Question | null>(null)
const index = ref(0)
const pips = ref<Pip[]>(freshPips())
const outcome = ref<Outcome | null>(null)
/** 玩家按了哪一邊（true = 對）；超時或跳過是 null。 */
const picked = ref<boolean | null>(null)
const skipsLeft = ref(0)
const doubleLeft = ref(0)
const frozen = ref(false)
const freezeSeconds = ref(0)
const live = ref('')

let running = false
let stage = 1
let questions: Question[] = []
let moreTime = 0
let limit = 0
let remaining = 0
let freezeLeft = 0
let timers: Timer[] = []
/** 每次 start／destroy 加一，讓延後執行的第一題知道自己是否已經過期。 */
let generation = 0

const canAnswer = computed(() => mode.value === 'ask')
/** 畫面上的算式是錯的：亮出時劃掉錯的數字，在上面寫上正確答案。 */
const showFix = computed(
  () => !!question.value && !!outcome.value && outcome.value.kind !== 'skip' && !question.value.correct,
)
/** 依算式長度挑字級，長算式也不會超出卡片。 */
const sizeClass = computed(() => {
  const q = question.value
  if (!q) return 'size-l'
  const chars = q.tokens.reduce<number>((n, tok) => n + String(tok).length, 0) + 1 + String(q.shown).length
  return chars <= 7 ? 'size-l' : chars <= 9 ? 'size-m' : 'size-s'
})
const feedback = computed(() => {
  const q = question.value
  if (!q) return ''
  return outcome.value ? describe(q, outcome.value) : ui.ask
})

function freshPips(): Pip[] {
  return Array.from({ length: TOTAL }, (): Pip => 'pending')
}

// ── 文字 ─────────────────────────────────────────────

function spoken(tokens: readonly Token[], result: number): string {
  const words = tokens.map((tok) => (typeof tok === 'number' ? String(tok) : OP_WORDS[tok]))
  return [...words, ui.equals, String(result)].join(' ')
}

/** 帶正確答案的算式：畫面用符號，報讀器用唸得出來的字。 */
function solved(q: Question, words: boolean): string {
  return words ? spoken(q.tokens, q.answer) : [...q.tokens, '=', q.answer].join(' ')
}

function describe(q: Question, o: Outcome, words = false): string {
  switch (o.kind) {
    case 'right':
      return o.streak ? ui.streak(o.streak, o.points) : ui.right(o.points)
    case 'wrong':
      return ui.wrong(solved(q, words), q.correct)
    case 'timeout':
      return ui.timeout(solved(q, words), q.correct)
    case 'skip':
      return ui.skipped
  }
}

function announce(q: Question, o: Outcome): string {
  return describe(q, o, true)
}

function answerState(saysTrue: boolean): string | undefined {
  const q = question.value
  const o = outcome.value
  if (mode.value !== 'reveal' || !q || !o || o.kind === 'skip') return undefined
  if (saysTrue === q.correct) return 'is-answer'
  if (picked.value === saysTrue) return 'is-wrong'
  return undefined
}

// ── 計時：全部用 gsap.ticker 的時間差，暫停時真的停住 ──────

function after(ms: number, fn: () => void) {
  timers.push({ left: ms, fn })
}

function runTimers(dt: number) {
  const due: (() => void)[] = []
  timers = timers.filter((timer) => {
    timer.left -= dt
    if (timer.left > 0) return true
    due.push(timer.fn)
    return false
  })
  for (const fn of due) {
    // 前一個回呼可能讓這局結束（destroy），後面的就不要再跑
    if (!running) return
    fn()
  }
}

function tick(_time: number, deltaMs: number) {
  if (!running) return
  const dt = Math.min(deltaMs, MAX_FRAME_MS)
  if (timers.length) runTimers(dt)
  if (!running || mode.value !== 'ask') return

  let spend = dt
  if (freezeLeft > 0) {
    const used = Math.min(freezeLeft, spend)
    freezeLeft -= used
    spend -= used
    const seconds = Math.ceil(freezeLeft / 1000)
    if (seconds !== freezeSeconds.value) freezeSeconds.value = seconds
    if (freezeLeft <= 0) frozen.value = false
  }
  if (spend <= 0) return
  remaining = Math.max(0, remaining - spend)
  drawTimer()
  if (remaining <= 0) timeUp()
}

/** 倒數條每幀直接改 DOM，不經過 Vue 重新渲染。 */
function drawTimer() {
  const el = fillEl.value
  if (!el) return
  const ratio = limit > 0 ? Math.min(1, Math.max(0, remaining / limit)) : 1
  const urgency = limit > 0 ? Math.min(1, Math.max(0, 1 - remaining / URGENT_MS)) : 0
  el.style.transform = `scaleX(${ratio.toFixed(4)})`
  el.style.setProperty('--u', urgency.toFixed(3))
}

// ── 流程 ─────────────────────────────────────────────

function showQuestion(i: number) {
  const q = questions[i]
  if (!q) return
  const { host } = props
  index.value = i
  question.value = q
  outcome.value = null
  picked.value = null
  limit = timeLimitMs(stage, moreTime, isTwoOps(q))
  remaining = limit
  // 「時間暫停」在下一題開始時用掉：這一題的倒數先停住 5 秒
  freezeLeft = host.run.hasPerk('freeze') && host.run.consumePerk('freeze') ? FREEZE_MS : 0
  frozen.value = freezeLeft > 0
  freezeSeconds.value = Math.ceil(freezeLeft / 1000)
  mode.value = 'ask'
  drawTimer()
  enterCard()
  const say = ui.say(spoken(q.tokens, q.shown))
  live.value = frozen.value ? `${ui.frozen(freezeSeconds.value)}。${say}` : say
}

function settle(kind: OutcomeKind, points = 0, streak = 0) {
  const q = question.value
  mode.value = 'reveal'
  frozen.value = false
  freezeLeft = 0
  pips.value[index.value] = kind === 'timeout' ? 'wrong' : kind
  // 「雙倍分數」不論對錯，每出完一題就少一題
  if (doubleLeft.value > 0) doubleLeft.value -= 1
  const o = { kind, points, streak }
  outcome.value = o
  if (q) live.value = announce(q, o)
  if (kind !== 'skip') popStamp()
}

function answer(saysTrue: boolean) {
  const q = question.value
  if (!running || mode.value !== 'ask' || !q) return
  picked.value = saysTrue
  if (saysTrue === q.correct) onRight()
  else onMiss('wrong')
}

function onRight() {
  const { host } = props
  host.report({ type: 'hit' })
  const combo = host.run.snapshot.combo
  const points = scoreFor({ remainingMs: remaining, limitMs: limit, combo, doubled: doubleLeft.value > 0 })
  host.report({ type: 'score', points })
  host.sound.play('success')
  const milestone = combo > 0 && combo % STREAK_STEP === 0
  settle('right', points, milestone ? combo : 0)
  if (milestone) celebrate()
  after(milestone ? STREAK_HOLD_MS : RIGHT_HOLD_MS, () => leave('up'))
}

function onMiss(kind: 'wrong' | 'timeout') {
  const { host } = props
  settle(kind)
  shake()
  host.report({ type: 'heart-lost', reason: kind })
  // 心扣光時平台會結束這局並呼叫 destroy()，不要再排下一題
  if (host.run.snapshot.phase !== 'playing') return
  after(MISS_HOLD_MS, () => leave('down'))
}

function timeUp() {
  picked.value = null
  onMiss('timeout')
}

function skip() {
  const { host } = props
  if (!running || mode.value !== 'ask' || skipsLeft.value <= 0) return
  if (!host.run.consumePerk('skip')) {
    skipsLeft.value = 0
    return
  }
  skipsLeft.value = host.run.perkStacks('skip')
  host.sound.play('tap')
  picked.value = null
  settle('skip')
  after(SKIP_HOLD_MS, () => leave('left'))
}

/** 這一題結束：最後一題就過關（卡片留著給玩家看），否則卡片離場、出下一題。 */
function leave(dir: Exit) {
  if (index.value >= TOTAL - 1) {
    finishStage()
    return
  }
  exitCard(dir)
  after(EXIT_MS, () => showQuestion(index.value + 1))
}

function finishStage() {
  const { host } = props
  if (host.run.snapshot.phase !== 'playing') return
  host.report({ type: 'stage-clear' })
}

// ── 動畫 ─────────────────────────────────────────────

function enterCard() {
  const el = cardEl.value
  if (!el) return
  animate(() => {
    gsap.killTweensOf(el)
    if (props.host.reducedMotion) {
      gsap.fromTo(
        el,
        { opacity: 0, x: 0, y: 0, scale: 1, rotation: 0 },
        { opacity: 1, duration: 0.18, ease: 'power1.out' },
      )
    } else {
      gsap.fromTo(
        el,
        { opacity: 0, x: 0, y: 36, scale: 0.96, rotation: 0 },
        { opacity: 1, y: 0, scale: 1, duration: 0.4, ease: 'expo.out' },
      )
    }
  })
}

function exitCard(dir: Exit) {
  const el = cardEl.value
  if (!el) return
  let vars: gsap.TweenVars
  if (props.host.reducedMotion) vars = { opacity: 0 }
  else if (dir === 'up') vars = { y: -72, scale: 0.98, opacity: 0 }
  else if (dir === 'down') vars = { y: 28, opacity: 0 }
  else vars = { x: -80, rotation: -4, opacity: 0 }
  animate(() => gsap.to(el, { ...vars, duration: EXIT_MS / 1000, ease: 'power2.in', overwrite: 'auto' }))
}

/** 打勾或打叉的印章蓋下去；算式是錯的，正確答案從劃掉的數字上方浮出來。 */
function popStamp() {
  void nextTick(() => {
    const stamp = stampEl.value
    const fix = fixEl.value
    const reduced = props.host.reducedMotion
    animate(() => {
      if (stamp) {
        if (reduced) gsap.fromTo(stamp, { opacity: 0 }, { opacity: 1, duration: 0.15 })
        else
          gsap.fromTo(
            stamp,
            { opacity: 0, scale: 1.9, rotation: -24 },
            { opacity: 1, scale: 1, rotation: -8, duration: 0.3, ease: 'back.out(2.2)' },
          )
      }
      if (fix) {
        if (reduced) gsap.fromTo(fix, { opacity: 0 }, { opacity: 1, duration: 0.15, delay: 0.1 })
        else gsap.fromTo(fix, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, delay: 0.12, ease: 'back.out(2)' })
      }
    })
  })
}

function shake() {
  const el = cardEl.value
  if (!el || props.host.reducedMotion) return
  animate(() =>
    gsap.fromTo(
      el,
      { x: 0 },
      {
        keyframes: [
          { x: -12, duration: 0.07 },
          { x: 10, duration: 0.07 },
          { x: -7, duration: 0.07 },
          { x: 4, duration: 0.07 },
          { x: 0, duration: 0.08 },
        ],
        ease: 'power1.out',
      },
    ),
  )
}

/** 連對 5、10…題：卡片彈一下，外圈擴散一道光環。 */
function celebrate() {
  const card = cardEl.value
  const ring = ringEl.value
  const reduced = props.host.reducedMotion
  animate(() => {
    if (ring) {
      gsap.fromTo(ring, { opacity: 0.9, scale: 1 }, { opacity: 0, scale: reduced ? 1 : 1.12, duration: 0.7, ease: 'expo.out' })
    }
    if (card && !reduced) {
      gsap.fromTo(
        card,
        { scale: 1 },
        {
          keyframes: [
            { scale: 1.06, duration: 0.14, ease: 'power2.out' },
            { scale: 1, duration: 0.4, ease: 'back.out(3)' },
          ],
          overwrite: 'auto',
        },
      )
    }
  })
}

// ── 輸入 ─────────────────────────────────────────────

function onKey(e: KeyboardEvent) {
  if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
  const action = KEYS[e.code]
  if (!action || !running || mode.value !== 'ask') return
  if (action === 'skip' && skipsLeft.value <= 0) return
  const target = e.target
  if (target instanceof Element && target.closest('input, textarea, [contenteditable="true"]')) return
  e.preventDefault()
  if (action === 'skip') skip()
  else answer(action === 'yes')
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
    stage = n
    questions = generateStage(host.stageRng(), n)
    moreTime = host.run.perkStacks('moreTime')
    skipsLeft.value = host.run.perkStacks('skip')
    // 「雙倍分數」在關卡開始時用掉：接下來 5 題分數加倍
    doubleLeft.value = host.run.hasPerk('double') && host.run.consumePerk('double') ? DOUBLE_QUESTIONS : 0
    pips.value = freshPips()
    timers = []
    running = true
    // 過關選卡後，平台是在選卡動畫的 onComplete 裡呼叫 start，那時 GSAP 的「目前 context」是選卡元件的；
    // 直接在這裡建動畫，整個遊戲的 context 會被收進選卡元件，等它卸載時連我們的動畫一起 revert。
    // 所以等這段呼叫結束（microtask）再出第一題。
    const token = ++generation
    queueMicrotask(() => {
      if (token === generation) showQuestion(0)
    })
  },
  pause() {
    running = false
  },
  resume() {
    running = true
  },
  destroy() {
    running = false
    generation += 1
    timers = []
  },
})
</script>

<template>
  <div ref="board" class="board" role="application" :aria-label="ui.aria">
    <div class="status">
      <ol class="pips" aria-hidden="true">
        <li
          v-for="(p, i) in pips"
          :key="i"
          class="pip"
          :class="[p, { now: mode === 'ask' && i === index }]"
        ></li>
      </ol>
      <p class="progress">
        <span class="num" aria-hidden="true">{{ ui.progressShort(index + 1, TOTAL) }}</span>
        <span class="visually-hidden">{{ ui.progress(index + 1, TOTAL) }}</span>
      </p>
      <p v-if="doubleLeft > 0" class="badge num">
        <span aria-hidden="true">{{ ui.doubleLeft(doubleLeft) }}</span>
        <span class="visually-hidden">{{ ui.doubleLabel(doubleLeft) }}</span>
      </p>
    </div>

    <div class="stage">
      <div ref="cardEl" class="card" :class="[sizeClass, outcome?.kind, { frozen }]">
        <span ref="ringEl" class="ring" aria-hidden="true"></span>
        <p v-if="frozen" class="frost" aria-hidden="true">
          <Icon name="snow" :size="14" :stroke="2.25" />
          {{ ui.frozen(freezeSeconds) }}
        </p>
        <div class="timer" aria-hidden="true"><div ref="fillEl" class="fill"></div></div>

        <p v-if="question" class="equation num" aria-hidden="true">
          <span v-for="(tok, k) in question.tokens" :key="k" :class="typeof tok === 'number' ? 'n' : 'op'">{{ tok }}</span>
          <span class="op">=</span>
          <span class="n shown" :class="{ struck: showFix }"
            >{{ question.shown }}<span v-if="showFix" ref="fixEl" class="fix">{{ question.answer }}</span></span
          >
        </p>
        <p v-else class="equation num placeholder" aria-hidden="true">
          <span class="op">+</span><span class="op">−</span><span class="op">×</span><span class="op">÷</span>
        </p>

        <p class="feedback" aria-hidden="true">{{ feedback }}</p>

        <span v-if="outcome && outcome.kind !== 'skip'" ref="stampEl" class="stamp" :class="outcome.kind" aria-hidden="true">
          <Icon v-if="outcome.kind === 'timeout'" name="clock" :size="28" :stroke="2.5" />
          <Mark v-else :kind="outcome.kind === 'right' ? 'check' : 'cross'" :size="30" :stroke="3" />
        </span>
      </div>

      <div class="skip-slot">
        <button
          v-if="skipsLeft > 0"
          type="button"
          class="skip-btn"
          :aria-label="ui.skipLabel(skipsLeft)"
          :aria-disabled="!canAnswer"
          aria-keyshortcuts="ArrowDown S"
          @click="skip"
        >
          <Icon name="skip" :size="18" />
          {{ ui.skip(skipsLeft) }}
          <kbd class="kbd" aria-hidden="true">S</kbd>
        </button>
      </div>
    </div>

    <div class="answers">
      <button
        type="button"
        class="answer no"
        :class="answerState(false)"
        :aria-label="ui.noLabel"
        :aria-disabled="!canAnswer"
        aria-keyshortcuts="ArrowLeft F"
        @click="answer(false)"
      >
        <span class="disc"><Mark kind="cross" :size="22" :stroke="3" /></span>
        <span class="label">{{ ui.no }}</span>
        <kbd class="kbd" aria-hidden="true">←</kbd>
      </button>
      <button
        type="button"
        class="answer yes"
        :class="answerState(true)"
        :aria-label="ui.yesLabel"
        :aria-disabled="!canAnswer"
        aria-keyshortcuts="ArrowRight J"
        @click="answer(true)"
      >
        <span class="disc"><Mark kind="check" :size="22" :stroke="3" /></span>
        <span class="label">{{ ui.yes }}</span>
        <kbd class="kbd" aria-hidden="true">→</kbd>
      </button>
    </div>

    <p class="visually-hidden" aria-live="polite" aria-atomic="true">{{ live }}</p>
  </div>
</template>

<style scoped>
.board {
  position: absolute;
  inset: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: var(--sp-12);
  padding: var(--sp-8) var(--sp-20) calc(env(safe-area-inset-bottom) + var(--sp-16));
  background: var(--g-soft);
  container-type: inline-size;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
}

/* ── 進度與狀態 ── */

.status {
  display: flex;
  align-items: center;
  gap: var(--sp-12);
  min-height: 32px;
}

.pips {
  display: flex;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

/* 答對實心、答錯空心圈、跳過小點：不只靠顏色分辨 */
.pip {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: color-mix(in oklab, var(--g) 22%, #ffffff);
  transition:
    background-color var(--dur-2) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out),
    transform var(--dur-2) var(--ease-out);
}

.pip.now {
  background: var(--surface);
  box-shadow: 0 0 0 2px var(--g-strong);
  transform: scale(1.15);
}

.pip.right {
  background: var(--success);
}

.pip.wrong {
  background: var(--surface);
  box-shadow: inset 0 0 0 3px var(--danger);
}

.pip.skip {
  background: var(--ink-4);
  transform: scale(0.6);
}

.progress {
  font-size: var(--fs-15);
  font-weight: 700;
  color: var(--ink-2);
  white-space: nowrap;
}

.badge {
  display: inline-flex;
  align-items: center;
  height: 28px;
  margin-left: auto;
  padding: 0 var(--sp-12);
  border-radius: var(--r-pill);
  background: var(--g-strong);
  color: #ffffff;
  font-size: var(--fs-13);
  font-weight: 700;
  white-space: nowrap;
}

/* ── 題目卡 ── */

.stage {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: var(--sp-16);
  /* 視覺重心略高於正中央，離拇指區的按鈕遠一點 */
  padding-bottom: 6%;
}

.card {
  position: relative;
  width: 100%;
  max-width: 440px;
  padding: var(--sp-20) var(--sp-20) var(--sp-16);
  border-radius: var(--r-24);
  background: var(--surface);
  box-shadow: var(--shadow-2);
  text-align: center;
  will-change: transform;
  transition:
    box-shadow var(--dur-2) var(--ease-out),
    background-color var(--dur-2) var(--ease-out);
}

.card.frozen {
  background: linear-gradient(180deg, #f0f9ff 0%, #ffffff 72%);
  box-shadow:
    var(--shadow-2),
    inset 0 0 0 2px #7dd3fc;
}

.card.right {
  box-shadow:
    var(--shadow-2),
    inset 0 0 0 2px color-mix(in oklab, var(--success) 45%, #ffffff);
}

.card.wrong,
.card.timeout {
  box-shadow:
    var(--shadow-2),
    inset 0 0 0 2px color-mix(in oklab, var(--danger) 45%, #ffffff);
}

.ring {
  position: absolute;
  inset: -6px;
  border: 3px solid var(--g);
  border-radius: calc(var(--r-24) + 6px);
  opacity: 0;
  pointer-events: none;
}

.frost {
  position: absolute;
  top: 0;
  left: 50%;
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  padding: 0 10px;
  border-radius: var(--r-pill);
  background: #e0f2fe;
  color: #075985;
  font-size: var(--fs-12);
  font-weight: 700;
  white-space: nowrap;
  box-shadow: 0 0 0 2px var(--surface);
  transform: translate(-50%, -50%);
}

.timer {
  height: 8px;
  border-radius: var(--r-pill);
  background: color-mix(in oklab, var(--g) 12%, #eef2f6);
  overflow: hidden;
}

.fill {
  position: relative;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--g);
  transform-origin: 0 50%;
}

/* 最後一秒疊上一層紅色，透明度跟著 --u 從 0 到 1 */
.fill::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--danger);
  opacity: var(--u, 0);
}

.card.frozen .fill {
  background: #38bdf8;
}

.card.frozen .fill::after {
  opacity: 0;
}

/* 固定高度：不同字級的題目，卡片一樣高，換題時不會跳動 */
.equation {
  display: flex;
  justify-content: center;
  align-items: center;
  gap: 0.26em;
  height: 5rem;
  margin: 28px 0 var(--sp-12);
  font-size: clamp(2.75rem, 15cqi, 4.25rem);
  font-weight: 600;
  line-height: 1.15;
  color: var(--ink);
  white-space: nowrap;
}

/* 字級上限依 320px 寬的最長算式量過：12 × 12 = 144、49 − 63 ÷ 9 = 42 都不會超出卡片 */
.card.size-m .equation {
  font-size: clamp(2rem, 11.5cqi, 3.5rem);
}

.card.size-s .equation {
  font-size: clamp(1.75rem, 10cqi, 3rem);
}

.op {
  color: var(--g-strong);
  font-weight: 500;
}

.placeholder .op {
  color: color-mix(in oklab, var(--g) 30%, #ffffff);
}

.shown {
  position: relative;
  transition: color var(--dur-2) var(--ease-out);
}

.shown.struck {
  color: var(--ink-4);
}

.shown.struck::after {
  content: '';
  position: absolute;
  left: -8%;
  right: -8%;
  top: 52%;
  height: max(3px, 0.07em);
  border-radius: 2px;
  background: var(--danger);
  transform: rotate(-10deg);
}

.fix {
  position: absolute;
  left: -40%;
  right: -40%;
  bottom: 90%;
  font-size: 0.5em;
  font-weight: 700;
  line-height: 1;
  color: var(--success);
  text-align: center;
}

.feedback {
  min-height: 1.6em;
  font-size: var(--fs-15);
  font-weight: 700;
  color: var(--ink-3);
}

.card.right .feedback {
  color: var(--success);
}

.card.wrong .feedback,
.card.timeout .feedback {
  color: var(--danger);
}

.stamp {
  position: absolute;
  top: -16px;
  right: -8px;
  display: grid;
  place-items: center;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  color: #ffffff;
  box-shadow:
    0 0 0 4px var(--surface),
    var(--shadow-1);
  transform: rotate(-8deg);
}

.stamp.right {
  background: var(--success);
}

.stamp.wrong,
.stamp.timeout {
  background: var(--danger);
}

/* ── 跳過 ── */

.skip-slot {
  display: flex;
  justify-content: center;
  min-height: var(--tap);
}

.skip-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--tap);
  padding: 0 var(--sp-16);
  border: 0;
  border-radius: var(--r-pill);
  background: var(--surface);
  color: var(--ink-2);
  font-size: var(--fs-15);
  font-weight: 700;
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  cursor: pointer;
  transition:
    transform var(--dur-1) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out);
}

.skip-btn:active:not([aria-disabled='true']) {
  transform: scale(0.97);
}

/* ── 對／錯 ── */

.answers {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: var(--sp-12);
}

.answer {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: var(--sp-12);
  min-height: 84px;
  padding: 0 var(--sp-16);
  border: 0;
  border-radius: var(--r-24);
  background: var(--surface);
  color: var(--ink);
  font-size: var(--fs-24);
  font-weight: 900;
  line-height: 1;
  box-shadow:
    var(--shadow-1),
    inset 0 0 0 1.5px var(--line);
  cursor: pointer;
  touch-action: manipulation;
  transition:
    transform var(--dur-1) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out),
    background-color var(--dur-2) var(--ease-out);
}

.answer:active:not([aria-disabled='true']) {
  transform: scale(0.96);
}

.answer[aria-disabled='true'] {
  cursor: default;
}

.disc {
  display: grid;
  place-items: center;
  flex: none;
  width: 40px;
  height: 40px;
  border-radius: 50%;
}

.no .disc {
  color: var(--g-strong);
  box-shadow: inset 0 0 0 2.5px var(--g);
}

.yes .disc {
  background: var(--g-strong);
  color: #ffffff;
}

.answer.is-answer {
  background: color-mix(in oklab, var(--success) 8%, #ffffff);
  box-shadow:
    var(--shadow-1),
    inset 0 0 0 3px var(--success);
}

.answer.is-wrong {
  background: color-mix(in oklab, var(--danger) 7%, #ffffff);
  box-shadow:
    var(--shadow-1),
    inset 0 0 0 3px var(--danger);
}

/* 鍵盤提示只在有滑鼠的裝置上出現 */
.kbd {
  display: none;
  min-width: 22px;
  height: 22px;
  padding: 0 5px;
  border-radius: 6px;
  background: var(--ground);
  color: var(--ink-3);
  font: 600 var(--fs-12) / 22px var(--font-num);
  text-align: center;
  box-shadow: inset 0 0 0 1px var(--line-strong);
}

.answer .kbd {
  position: absolute;
  bottom: 10px;
}

.no .kbd {
  left: 12px;
}

.yes .kbd {
  right: 12px;
}

@media (hover: hover) and (pointer: fine) {
  .kbd {
    display: inline-block;
  }

  .answer:not(.is-answer):not(.is-wrong):hover {
    box-shadow:
      var(--shadow-2),
      inset 0 0 0 1.5px var(--line-strong);
  }

  .skip-btn:hover {
    box-shadow: inset 0 0 0 1.5px var(--ink-4);
  }
}
</style>
