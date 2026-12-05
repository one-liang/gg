<script setup lang="ts">
// 一氣呵成：從起點一筆畫過每一格，不能重複。每題一關；超時扣一顆心，換同一關的另一題。
// 題目生成、走法判定與提示都在 logic.ts；這裡只管畫面、輸入、計時與動畫。
import { useElementSize } from '@vueuse/core'
import { gsap } from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, watch } from 'vue'
import Icon from '../../components/Icon.vue'
import { useGsap } from '../../composables/useGsap'
import type { GameHandle, GameHost } from '../../core/game'
import type { Rng } from '../../core/rng'
import { t } from '../../i18n/zh-Hant'
import {
  classifyMove,
  findHint,
  generatePuzzle,
  solveScore,
  stepFrom,
  stepsToward,
  timeLimitMs,
  type Direction,
  type Puzzle,
} from './logic'
import type { PathPerk } from './meta'

const props = defineProps<{ host: GameHost<PathPerk> }>()
const copy = t.games.path.ui

/** SVG 座標裡一格（含間隙）的邊長。 */
const U = 100
/** 格子四周留的間隙（SVG 單位）。 */
const GAP = 5
/** 一格最大幾 px，桌機上也不要大得誇張。 */
const MAX_PITCH = 72
/** 盤面外框的內距（px）。 */
const TRAY_PAD = 8
/** 拖曳時要進到格子內這個比例才算數，避免在格線上來回抖動。 */
const DRAG_MARGIN = 0.14
/** 「跳過一題」自動走一步的間隔。 */
const AUTO_STEP_MS = 55
/** 解開後停多久才回報過關，讓掃光動畫看得到。 */
const SOLVED_HOLD_MS = 750
const NOTICE_MS = 1800
const LOW_SECONDS = 5
/**
 * SVG 元素的縮放中心。fromTo 的起點和終點都要寫：只寫在終點的話，
 * GSAP 會為了「不跳動」補一段位移，動畫結束後格子就歪了。
 */
const ORIGIN = '50% 50%'

/** play：可以畫；auto：跳過一題自動畫；solved：解開後的停頓；swap：超時換題中；done：等平台叫下一關。 */
type Mode = 'idle' | 'play' | 'auto' | 'solved' | 'swap' | 'done'

const KEY_DIRS: Record<string, Direction> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
}

const root = ref<HTMLElement | null>(null)
const area = ref<HTMLElement | null>(null)
const tray = ref<HTMLElement | null>(null)
const gridEl = ref<SVGSVGElement | null>(null)
const fill = ref<HTMLElement | null>(null)
const ring = ref<SVGCircleElement | null>(null)
const headInner = ref<SVGGElement | null>(null)
const sweep = ref<SVGPolylineElement | null>(null)
const { width: areaW, height: areaH } = useElementSize(area)
const { run: animate } = useGsap(root)

const puzzle = shallowRef<Puzzle | null>(null)
const puzzleId = ref(0)
const path = ref<number[]>([])
const hint = ref<{ prefix: number[]; cells: number[] } | null>(null)
const hintId = ref(0)
const hintsLeft = ref(0)
const hasHint = ref(false)
const hasUndo = ref(false)
const secondsLeft = ref(0)
const mode = ref<Mode>('idle')
const notice = ref('')
const showIntro = ref(false)
const solvedFx = ref(false)

let running = false
let destroyed = false
let stage = 1
let rng: Rng | null = null
let puzzleNo = 0
let moreTime = 0
let hintStacks = 0
let timeLeft = 0
let timeTotal = 0
/** 連續退了幾步；沒有「悔一步」時只能退一步，要先往前走才能再退。 */
let retractStreak = 0
let autoAcc = 0
let holdMs = 0
let dragging = false
let dragPointer = -1
let lastPoint: { x: number; y: number } | null = null
let lastDragCell = -1
let lastTapSound = 0
let noticeTimer: ReturnType<typeof setTimeout> | null = null
let pulse: gsap.core.Tween | null = null
let pendingIntro = false

const cols = computed(() => puzzle.value?.cols ?? 4)
const rows = computed(() => puzzle.value?.rows ?? 4)
/** 一格（含間隙）幾 px：塞得進可用空間，但不超過上限。 */
const pitch = computed(() => {
  const w = (areaW.value - TRAY_PAD * 2) / cols.value
  const h = (areaH.value - TRAY_PAD * 2) / rows.value
  const size = Math.floor(Math.min(w, h, MAX_PITCH))
  return size > 0 ? size : 0
})
const tiles = computed(() => {
  const p = puzzle.value
  if (!p) return []
  return p.blocked.map((blocked, i) => ({ i, x: (i % p.cols) * U, y: Math.floor(i / p.cols) * U, blocked }))
})
const visited = computed(() => new Set(path.value))
const endCell = computed(() => path.value[path.value.length - 1] ?? -1)
const remaining = computed(() => (puzzle.value ? puzzle.value.open - path.value.length : 0))
const points = computed(() =>
  path.value
    .map((i) => {
      const c = centerOf(i)
      return `${c.x},${c.y}`
    })
    .join(' '),
)
const head = computed(() => centerOf(Math.max(0, endCell.value)))
const origin = computed(() => centerOf(puzzle.value?.start ?? 0))
const sweepDash = computed(() => `${U * 1.6} ${Math.max(0, path.value.length - 1) * U + U * 4}`)
const low = computed(() => mode.value === 'play' && secondsLeft.value <= LOW_SECONDS)
const canAct = computed(() => mode.value === 'play')
const noticeText = computed(() => notice.value || (showIntro.value ? copy.start : ''))
/** 還沒走到的提示格；線的前段和給提示時不同、或沒照提示走，就不再顯示。 */
const marks = computed(() => {
  const h = hint.value
  if (!h) return []
  const p = path.value
  const base = h.prefix.length
  for (let i = 0; i < Math.min(p.length, base); i++) if (p[i] !== h.prefix[i]) return []
  const walked = Math.max(0, p.length - base)
  for (let j = 0; j < Math.min(walked, h.cells.length); j++) if (p[base + j] !== h.cells[j]) return []
  return h.cells.map((cell, j) => ({ cell, n: j + 1, ...centerOf(cell) })).slice(walked)
})

function centerOf(cell: number) {
  return { x: (cell % cols.value) * U + U / 2, y: Math.floor(cell / cols.value) * U + U / 2 }
}

function canPlay() {
  return running && !destroyed && mode.value === 'play'
}

// ── 計時（gsap.ticker，暫停時不跑）────────────────────

function tick(_time: number, deltaMs: number) {
  if (!running || destroyed) return
  const dt = Math.min(deltaMs, 50)
  if (mode.value === 'play') {
    timeLeft = Math.max(0, timeLeft - dt)
    paintTimer()
    if (timeLeft <= 0) timeout()
  } else if (mode.value === 'auto') {
    autoAcc += dt
    while (autoAcc >= AUTO_STEP_MS && mode.value === 'auto') {
      autoAcc -= AUTO_STEP_MS
      autoStep()
    }
  } else if (mode.value === 'solved') {
    holdMs -= dt
    if (holdMs <= 0) {
      mode.value = 'done'
      props.host.report({ type: 'stage-clear' })
    }
  }
}

/** 時間條每格直接改 style，不經過 Vue；秒數只在換秒時更新。 */
function paintTimer() {
  const ratio = timeTotal > 0 ? timeLeft / timeTotal : 0
  if (fill.value) fill.value.style.transform = `scaleX(${ratio})`
  const s = Math.ceil(timeLeft / 1000)
  if (s !== secondsLeft.value) secondsLeft.value = s
}

// ── 題目 ─────────────────────────────────────────────

function loadPuzzle() {
  if (!rng) return
  const p = generatePuzzle(stage, rng.fork(`puzzle/${puzzleNo++}`))
  puzzle.value = p
  puzzleId.value++
  path.value = [p.start]
  hint.value = null
  hintsLeft.value = hintStacks
  retractStreak = 0
  solvedFx.value = false
  timeTotal = timeLimitMs(stage, p.open, moreTime)
  timeLeft = timeTotal
  paintTimer()
  if (sweep.value) gsap.set(sweep.value, { opacity: 0 })
  pendingIntro = true
  void nextTick(playIntro)
}

/**
 * 格子從起點向外依序彈出。盤面還沒量到尺寸時，等 watch(gridEl) 再補。
 * 每題只跑一次；用 fromTo 寫死終點，重複呼叫也不會卡在透明。
 */
function playIntro() {
  const svg = gridEl.value
  const p = puzzle.value
  if (!pendingIntro || !svg || !p) return
  pendingIntro = false
  startPulse()
  if (props.host.reducedMotion) return
  const els = svg.querySelectorAll('.tile')
  const dot = headInner.value
  animate(() => {
    gsap.fromTo(
      els,
      { scale: 0.4, opacity: 0, transformOrigin: ORIGIN },
      {
        scale: 1,
        opacity: 1,
        duration: 0.42,
        ease: 'back.out(2)',
        transformOrigin: ORIGIN,
        stagger: { each: 0.022, grid: [p.rows, p.cols], from: p.start },
      },
    )
    if (dot) {
      gsap.fromTo(
        dot,
        { scale: 0, transformOrigin: ORIGIN },
        { scale: 1, duration: 0.45, delay: 0.12, ease: 'back.out(3)', transformOrigin: ORIGIN },
      )
    }
  })
}

/** 線頭外圈一直往外擴散，提醒從哪裡接著畫。 */
function startPulse() {
  const el = ring.value
  if (pulse || !el || props.host.reducedMotion) return
  pulse =
    animate(() =>
      gsap.fromTo(
        el,
        { scale: 1, opacity: 0.55, transformOrigin: ORIGIN },
        { scale: 1.9, opacity: 0, duration: 1.2, ease: 'power2.out', repeat: -1, transformOrigin: ORIGIN },
      ),
    ) ?? null
}

watch(gridEl, (el) => {
  pulse?.kill()
  pulse = null
  if (!el) return
  void nextTick(() => {
    playIntro()
    startPulse()
  })
})

// ── 動作 ─────────────────────────────────────────────

function tapSound() {
  const now = performance.now()
  if (now - lastTapSound < 60) return
  lastTapSound = now
  props.host.sound.play('tap')
}

function say(text: string, ms = NOTICE_MS) {
  notice.value = text
  if (noticeTimer) clearTimeout(noticeTimer)
  noticeTimer = null
  if (text && ms > 0) {
    noticeTimer = setTimeout(() => {
      notice.value = ''
      noticeTimer = null
    }, ms)
  }
}

function popHead() {
  const el = headInner.value
  if (!el || props.host.reducedMotion) return
  animate(() =>
    gsap.fromTo(
      el,
      { scale: 1.3, transformOrigin: ORIGIN },
      { scale: 1, duration: 0.28, ease: 'back.out(3)', transformOrigin: ORIGIN, overwrite: 'auto' },
    ),
  )
}

/** 點了不能走的格子：線頭左右晃一下，告訴玩家要從這裡接。 */
function nudge() {
  const el = headInner.value
  if (!el || props.host.reducedMotion) return
  animate(() => gsap.to(el, { keyframes: { x: [0, -9, 9, -6, 6, 0] }, duration: 0.35, ease: 'none', overwrite: 'auto' }))
}

function extend(cell: number) {
  const p = puzzle.value
  if (!p) return
  path.value.push(cell)
  retractStreak = 0
  showIntro.value = false
  if (path.value.length >= p.open) {
    solve(false)
    return
  }
  tapSound()
  popHead()
}

function retract(): boolean {
  if (path.value.length <= 1) return false
  if (!hasUndo.value && retractStreak >= 1) {
    say(copy.oneStepOnly)
    nudge()
    return false
  }
  path.value.pop()
  retractStreak++
  tapSound()
  popHead()
  return true
}

/** 有「悔一步」時，點線上的任一格直接退回那裡。 */
function cutTo(cell: number): boolean {
  const at = path.value.indexOf(cell)
  if (at < 0 || at === path.value.length - 1) return false
  retractStreak += path.value.length - 1 - at
  path.value.splice(at + 1)
  tapSound()
  popHead()
  return true
}

function resetPath() {
  const p = puzzle.value
  if (!p || !canPlay() || path.value.length <= 1) return
  path.value = [p.start]
  retractStreak = 0
  tapSound()
  popHead()
}

function undoStep() {
  if (canPlay()) retract()
}

function useHint() {
  const p = puzzle.value
  if (!p || !canPlay() || hintsLeft.value <= 0) return
  const before = path.value.length
  const { keep, steps } = findHint(p, path.value)
  if (!steps.length) return
  // 線已經走不通：先退回最長還解得開的位置
  if (keep < before) path.value.splice(keep)
  retractStreak = 0
  hint.value = { prefix: path.value.slice(), cells: steps }
  hintId.value++
  hintsLeft.value -= 1
  props.host.sound.play('tap')
  say(keep < before ? copy.hintRewound : copy.hintShown)
  if (keep < before) popHead()
  void nextTick(() => {
    const svg = gridEl.value
    if (!svg || props.host.reducedMotion) return
    const els = svg.querySelectorAll('.mark')
    animate(() =>
      gsap.fromTo(
        els,
        { scale: 0.3, opacity: 0, transformOrigin: ORIGIN },
        { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2.5)', transformOrigin: ORIGIN, stagger: 0.08 },
      ),
    )
  })
}

function solve(auto: boolean) {
  const p = puzzle.value
  if (!p) return
  const { host } = props
  mode.value = 'solved'
  endDrag()
  showIntro.value = false
  host.report({ type: 'hit' })
  host.report({ type: 'score', points: solveScore(p.open, auto ? 0 : timeLeft / 1000) })
  host.sound.play('success')
  say(auto ? copy.skipped : copy.solved)
  holdMs = host.reducedMotion ? 350 : SOLVED_HOLD_MS
  celebrate()
}

/** 解開：一道光沿著線從起點掃到終點，格子跟著依序跳一下。 */
function celebrate() {
  solvedFx.value = true
  if (props.host.reducedMotion) return
  void nextTick(() => {
    const svg = gridEl.value
    const line = sweep.value
    if (!svg) return
    const order = path.value
      .map((i) => svg.querySelector(`[data-tile="${i}"]`))
      .filter((el): el is Element => !!el)
    const total = Math.max(0, path.value.length - 1) * U
    animate(() => {
      const tl = gsap.timeline()
      if (line) {
        tl.fromTo(
          line,
          { strokeDashoffset: U * 1.6, opacity: 0.9 },
          { strokeDashoffset: -total, duration: 0.6, ease: 'power1.inOut' },
          0,
        ).to(line, { opacity: 0, duration: 0.15 }, '>-0.1')
      }
      tl.fromTo(
        order,
        { scale: 1, transformOrigin: ORIGIN },
        {
          scale: 1.1,
          duration: 0.13,
          yoyo: true,
          repeat: 1,
          ease: 'power1.out',
          transformOrigin: ORIGIN,
          stagger: 0.55 / Math.max(1, order.length),
        },
        0,
      )
    })
  })
}

function autoStep() {
  const p = puzzle.value
  if (!p) return
  const next = p.solution[path.value.length]
  if (next === undefined) return
  path.value.push(next)
  if (path.value.length >= p.open) {
    solve(true)
    return
  }
  tapSound()
  popHead()
}

/** 超時：扣一顆心；還活著的話，盤面晃一下淡出，換同一關的下一題。 */
function timeout() {
  const { host } = props
  mode.value = 'swap'
  endDrag()
  host.report({ type: 'heart-lost', reason: 'timeout' })
  if (host.run.snapshot.phase !== 'playing') return
  say(copy.timeout)
  const next = () => {
    if (destroyed) return
    const phase = host.run.snapshot.phase
    if (phase !== 'playing' && phase !== 'paused') return
    loadPuzzle()
    mode.value = 'play'
  }
  const el = tray.value
  const tl = el
    ? animate(() => {
        const timeline = gsap.timeline()
        if (!host.reducedMotion) {
          timeline.to(el, { keyframes: { x: [0, -10, 10, -7, 7, -3, 0] }, duration: 0.42, ease: 'none' })
        }
        return timeline
          .to(el, { opacity: 0, scale: host.reducedMotion ? 1 : 0.94, duration: 0.22, ease: 'power2.in' })
          .add(next)
          .to(el, { opacity: 1, scale: 1, duration: 0.25, ease: 'power2.out' })
      })
    : undefined
  if (!tl) next()
}

// ── 指標輸入：按住拖曳，或一格一格點 ─────────────────────

function cellAt(x: number, y: number, margin = 0): number | null {
  const svg = gridEl.value
  const p = puzzle.value
  if (!svg || !p) return null
  const rect = svg.getBoundingClientRect()
  if (!rect.width || !rect.height) return null
  const u = ((x - rect.left) / rect.width) * p.cols
  const v = ((y - rect.top) / rect.height) * p.rows
  const c = Math.floor(u)
  const r = Math.floor(v)
  if (c < 0 || r < 0 || c >= p.cols || r >= p.rows) return null
  if (margin > 0) {
    const fu = u - c
    const fv = v - r
    if (fu < margin || fu > 1 - margin || fv < margin || fv > 1 - margin) return null
  }
  return r * p.cols + c
}

/** 按下某一格；回傳之後能不能從這裡接著拖。 */
function pressCell(cell: number): boolean {
  const p = puzzle.value
  if (!p) return false
  if (cell === endCell.value) return true
  const kind = classifyMove(p, path.value, cell)
  if (kind === 'extend') {
    extend(cell)
    return canPlay()
  }
  if (kind === 'retract') return retract()
  if (hasUndo.value && visited.value.has(cell)) return cutTo(cell)
  nudge()
  return false
}

function onPointerDown(e: PointerEvent) {
  if (!canPlay() || e.button > 0) return
  const cell = cellAt(e.clientX, e.clientY)
  if (cell === null) return
  e.preventDefault()
  if (!pressCell(cell)) return
  dragging = true
  dragPointer = e.pointerId
  lastPoint = { x: e.clientX, y: e.clientY }
  lastDragCell = cell
  try {
    gridEl.value?.setPointerCapture(e.pointerId)
  } catch {
    // 有些瀏覽器在指標已經放開時會丟錯：不影響拖曳。
  }
}

function onPointerMove(e: PointerEvent) {
  if (!dragging || e.pointerId !== dragPointer) return
  if (!canPlay()) {
    endDrag()
    return
  }
  const list = typeof e.getCoalescedEvents === 'function' ? e.getCoalescedEvents() : []
  for (const pt of list.length ? list : [e]) {
    followTo(pt.clientX, pt.clientY)
    if (!dragging) break
  }
}

/** 沿著上一點到這一點的線段取樣，拖得再快也不會漏格。 */
function followTo(x: number, y: number) {
  const from = lastPoint ?? { x, y }
  lastPoint = { x, y }
  const step = Math.max(4, pitch.value / 4)
  const n = Math.max(1, Math.ceil(Math.hypot(x - from.x, y - from.y) / step))
  for (let k = 1; k <= n; k++) {
    const cell = cellAt(from.x + ((x - from.x) * k) / n, from.y + ((y - from.y) * k) / n, DRAG_MARGIN)
    if (cell === null || cell === lastDragCell) continue
    lastDragCell = cell
    dragOnto(cell)
    if (!canPlay()) {
      endDrag()
      return
    }
  }
}

function dragOnto(cell: number, depth = 0) {
  const p = puzzle.value
  if (!p || cell === endCell.value || depth > p.open) return
  const kind = classifyMove(p, path.value, cell)
  if (kind === 'extend') {
    extend(cell)
    return
  }
  if (kind === 'retract') {
    retract()
    return
  }
  // 滑過線上其他的格子：不處理
  if (visited.value.has(cell)) return
  // 斜切過格子的角：朝那一格補一步再試
  for (const mid of stepsToward(p.cols, endCell.value, cell)) {
    if (classifyMove(p, path.value, mid) !== 'extend') continue
    extend(mid)
    if (canPlay()) dragOnto(cell, depth + 1)
    return
  }
}

function endDrag() {
  const id = dragPointer
  dragging = false
  dragPointer = -1
  lastPoint = null
  lastDragCell = -1
  const svg = gridEl.value
  if (id >= 0 && svg?.hasPointerCapture?.(id)) svg.releasePointerCapture(id)
}

function onPointerUp(e: PointerEvent) {
  if (e.pointerId === dragPointer) endDrag()
}

// ── 鍵盤：方向鍵從線尾延伸或退回，退格鍵退一步 ──────────

function onKey(e: KeyboardEvent) {
  const dir = KEY_DIRS[e.key]
  if (!dir && e.key !== 'Backspace') return
  const target = e.target
  if (target instanceof Element && target.closest('input, textarea, select, [contenteditable="true"]')) return
  const p = puzzle.value
  if (!p || !canPlay()) return
  e.preventDefault()
  if (!dir) {
    retract()
    return
  }
  const next = stepFrom(p.cols, p.rows, endCell.value, dir)
  const kind = next === null ? 'invalid' : classifyMove(p, path.value, next)
  if (kind === 'extend') extend(next!)
  else if (kind === 'retract') retract()
  else nudge()
}

onMounted(() => {
  gsap.ticker.add(tick)
  window.addEventListener('keydown', onKey)
})

onUnmounted(() => {
  gsap.ticker.remove(tick)
  window.removeEventListener('keydown', onKey)
  if (noticeTimer) clearTimeout(noticeTimer)
})

defineExpose<GameHandle>({
  start(n) {
    const { host } = props
    destroyed = false
    stage = n
    rng = host.stageRng()
    puzzleNo = 0
    moreTime = host.run.perkStacks('moreTime')
    hintStacks = host.run.perkStacks('hint')
    hasHint.value = hintStacks > 0
    hasUndo.value = host.run.hasPerk('undo')
    const skip = host.run.hasPerk('skip') && host.run.consumePerk('skip')
    endDrag()
    say('')
    loadPuzzle()
    autoAcc = 0
    running = true
    if (skip) {
      mode.value = 'auto'
      showIntro.value = false
      say(copy.skipped, 0)
    } else {
      mode.value = 'play'
      showIntro.value = n === 1
    }
  },
  pause() {
    running = false
    endDrag()
  },
  resume() {
    running = true
  },
  destroy() {
    destroyed = true
    running = false
    mode.value = 'done'
    endDrag()
    pulse?.kill()
    pulse = null
    if (noticeTimer) clearTimeout(noticeTimer)
    noticeTimer = null
  },
})
</script>

<template>
  <div ref="root" class="board" role="application" :aria-label="copy.aria">
    <div class="top" :style="{ visibility: puzzle ? 'visible' : 'hidden' }">
      <span class="left">{{ copy.cellsLeft(remaining) }}</span>
      <div class="meter" :class="{ low }" aria-hidden="true">
        <div ref="fill" class="fill"></div>
      </div>
      <span class="time num" :class="{ low }">
        <span class="visually-hidden">{{ copy.timeLabel }}</span>{{ copy.seconds(secondsLeft) }}
      </span>
    </div>

    <div ref="area" class="area">
      <div v-if="puzzle && pitch" ref="tray" class="tray" :style="{ padding: `${TRAY_PAD}px` }">
        <svg
          ref="gridEl"
          class="grid"
          :width="cols * pitch"
          :height="rows * pitch"
          :viewBox="`0 0 ${cols * U} ${rows * U}`"
          @pointerdown="onPointerDown"
          @pointermove="onPointerMove"
          @pointerup="onPointerUp"
          @pointercancel="onPointerUp"
          @lostpointercapture="onPointerUp"
        >
          <g :key="puzzleId">
            <g v-for="tile in tiles" :key="tile.i" class="tile" :data-tile="tile.i">
              <template v-if="tile.blocked">
                <rect
                  class="block"
                  :x="tile.x + GAP"
                  :y="tile.y + GAP"
                  :width="U - GAP * 2"
                  :height="U - GAP * 2"
                  rx="16"
                />
                <rect
                  class="block-shine"
                  :x="tile.x + GAP + 14"
                  :y="tile.y + GAP + 10"
                  :width="U - GAP * 2 - 28"
                  height="9"
                  rx="4.5"
                />
              </template>
              <rect
                v-else
                class="cell"
                :class="{ on: visited.has(tile.i) }"
                :x="tile.x + GAP"
                :y="tile.y + GAP"
                :width="U - GAP * 2"
                :height="U - GAP * 2"
                rx="16"
              />
            </g>
          </g>

          <g v-for="m in marks" :key="`${hintId}-${m.cell}`" class="mark">
            <rect class="mark-box" :x="m.x - 34" :y="m.y - 34" width="68" height="68" rx="14" />
            <text class="mark-n num" :x="m.x" :y="m.y">{{ m.n }}</text>
          </g>

          <polyline class="line" :class="{ done: solvedFx }" :points="points" />
          <polyline ref="sweep" class="sweep" :points="points" :stroke-dasharray="sweepDash" />

          <g v-if="path.length > 1" :transform="`translate(${origin.x} ${origin.y})`">
            <circle class="origin-dot" r="17" />
            <circle class="origin-core" r="6" />
          </g>

          <g :transform="`translate(${head.x} ${head.y})`">
            <circle ref="ring" class="ring" r="20" />
            <g ref="headInner">
              <circle class="head-dot" r="19" />
            </g>
          </g>
        </svg>
      </div>

      <Transition name="notice">
        <p v-if="noticeText" :key="noticeText" class="notice" aria-hidden="true">{{ noticeText }}</p>
      </Transition>
    </div>

    <div class="foot" :style="{ visibility: puzzle ? 'visible' : 'hidden' }">
      <button type="button" class="tool" :disabled="!canAct || path.length <= 1" @click="resetPath">
        <Icon name="retry" :size="18" />
        {{ copy.reset }}
      </button>
      <button v-if="hasUndo" type="button" class="tool" :disabled="!canAct || path.length <= 1" @click="undoStep">
        <Icon name="undo" :size="18" />
        {{ copy.undo }}
      </button>
      <button
        v-if="hasHint"
        type="button"
        class="tool"
        :disabled="!canAct || hintsLeft <= 0"
        :aria-label="copy.hintLabel(hintsLeft)"
        @click="useHint"
      >
        <Icon name="eye" :size="18" />
        {{ copy.hint }}
        <span class="count num" aria-hidden="true">{{ hintsLeft }}</span>
      </button>
    </div>

    <p class="visually-hidden" aria-live="polite">{{ notice }}</p>
  </div>
</template>

<style scoped>
.board {
  position: absolute;
  inset: 0;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  gap: var(--sp-8);
  padding: var(--sp-4) var(--sp-16) calc(env(safe-area-inset-bottom) + var(--sp-12));
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}

/* 上方：剩幾格、時間條、秒數 */
.top {
  display: flex;
  align-items: center;
  gap: var(--sp-12);
  min-height: 28px;
}

.left {
  min-width: 5.5em;
  font-size: var(--fs-13);
  font-weight: 700;
  color: var(--ink-2);
  white-space: nowrap;
}

.meter {
  position: relative;
  flex: 1;
  height: 8px;
  border-radius: var(--r-pill);
  background: rgb(15 23 42 / 0.08);
  overflow: hidden;
}

.fill {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  background: var(--g);
  transform-origin: 0 50%;
  will-change: transform;
  transition: background-color var(--dur-2) var(--ease-out);
}

.meter.low .fill {
  background: var(--danger);
}

.time {
  min-width: 3.5em;
  font-size: var(--fs-15);
  font-weight: 700;
  color: var(--ink-2);
  text-align: right;
  white-space: nowrap;
}

.time.low {
  color: var(--danger);
}

/* 盤面 */
.area {
  position: relative;
  flex: 1;
  min-height: 0;
  display: grid;
  place-items: center;
}

.tray {
  border-radius: var(--r-16);
  background: var(--surface);
  box-shadow: var(--shadow-1);
}

.grid {
  display: block;
  overflow: visible;
  touch-action: none;
  cursor: pointer;
}

.cell {
  fill: #f1f5f9;
  stroke: var(--line);
  stroke-width: 2;
  transition:
    fill var(--dur-1) var(--ease-out),
    stroke var(--dur-1) var(--ease-out);
}

.cell.on {
  fill: var(--g-soft);
  stroke: color-mix(in oklab, var(--g) 35%, transparent);
}

.block {
  fill: color-mix(in oklab, var(--ink-4) 50%, var(--line-strong));
}

.block-shine {
  fill: rgb(255 255 255 / 0.3);
}

.line {
  fill: none;
  stroke: var(--g);
  stroke-width: 30;
  stroke-linecap: round;
  stroke-linejoin: round;
  transition: stroke var(--dur-2) var(--ease-out);
}

.line.done {
  stroke: var(--g-strong);
}

.sweep {
  fill: none;
  stroke: #ffffff;
  stroke-width: 12;
  stroke-linecap: round;
  stroke-linejoin: round;
  opacity: 0;
}

.origin-dot {
  fill: var(--g-strong);
}

.origin-core {
  fill: #ffffff;
}

.ring {
  fill: none;
  stroke: var(--g);
  stroke-width: 6;
  opacity: 0;
}

.head-dot {
  fill: #ffffff;
  stroke: var(--g-strong);
  stroke-width: 9;
}

.mark-box {
  fill: rgb(255 255 255 / 0.75);
  stroke: var(--g-strong);
  stroke-width: 4;
  stroke-dasharray: 11 8;
}

.mark-n {
  fill: var(--g-strong);
  font-size: 38px;
  font-weight: 700;
  text-anchor: middle;
  dominant-baseline: central;
}

/* 短暫的提示訊息：深色膠囊，浮在盤面下緣 */
.notice {
  position: absolute;
  left: 50%;
  bottom: 2px;
  z-index: 2;
  translate: -50% 0;
  max-width: calc(100% - var(--sp-16));
  padding: 6px 14px;
  border-radius: var(--r-pill);
  background: var(--ink);
  color: #ffffff;
  font-size: var(--fs-13);
  font-weight: 700;
  line-height: 1.4;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: var(--shadow-2);
  pointer-events: none;
}

.notice-enter-active,
.notice-leave-active {
  transition:
    opacity var(--dur-2) var(--ease-out),
    transform var(--dur-2) var(--ease-out);
}

.notice-enter-from,
.notice-leave-to {
  opacity: 0;
  transform: translateY(6px);
}

/* 下方工具列 */
.foot {
  display: flex;
  justify-content: center;
  gap: var(--sp-8);
}

.tool {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  min-height: var(--tap);
  padding: 0 var(--sp-16);
  border: 0;
  border-radius: var(--r-pill);
  background: var(--surface);
  color: var(--ink);
  font-size: var(--fs-15);
  font-weight: 700;
  box-shadow: inset 0 0 0 1.5px var(--line-strong);
  cursor: pointer;
  transition:
    transform var(--dur-1) var(--ease-out),
    box-shadow var(--dur-2) var(--ease-out);
}

.tool:hover:not(:disabled) {
  box-shadow: inset 0 0 0 1.5px var(--ink-4);
}

.tool:active:not(:disabled) {
  transform: scale(0.96);
}

.tool:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.count {
  display: inline-grid;
  place-items: center;
  min-width: 1.6em;
  height: 1.6em;
  padding: 0 4px;
  border-radius: var(--r-pill);
  background: var(--g-soft);
  color: var(--g-strong);
  font-size: var(--fs-13);
}
</style>
