<script setup lang="ts">
// 眼明手快：圓靶在畫面各處冒出來並慢慢縮小，消失前點掉；別點到炸彈。一波一關。
// 整波的時間、種類、存活時間和位置都在 start() 用關卡亂數一次排好（見 logic.ts）；
// 時間只靠 gsap.ticker 推進（每格最多 50ms），暫停時出現、縮小、消失和特效全部停住。
import { useElementSize } from '@vueuse/core'
import { gsap } from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, ref, watch, type ComponentPublicInstance } from 'vue'
import { useGsap } from '../../composables/useGsap'
import type { GameHandle, GameHost } from '../../core/game'
import { t } from '../../i18n/zh-Hant'
import {
  TIMER_GAP,
  TIMER_PAD,
  buildWave,
  chainVictims,
  effectiveLife,
  hitPoints,
  hitRadius,
  pickNearest,
  placeSpawns,
  visualRadius,
  type Field,
  type Placed,
  type SpawnKind,
} from './logic'
import type { TapPerk } from './meta'

const props = defineProps<{ host: GameHost<TapPerk> }>()
const ui = t.games.tap.ui

/** 每格最多推進的時間（秒），卡頓時不會一口氣跳太多。 */
const MAX_STEP = 0.05
/** 最後一個目標處理完之後，再等這麼久（秒）才回報過關，讓最後的回饋播完。 */
const CLEAR_DELAY = 0.45
/** 剩不到三成時間時，倒數環轉紅。 */
const URGENT_AT = 0.7
/** 炸彈元素的邊長（px）；引線和火花可以畫出框外。 */
const BOMB_BOX = 88
/** 火花在炸彈座標裡的位置（引線末端）。 */
const SPARK_X = 33
const SPARK_Y = -36
const BURST_DOTS = 8
const BOOM_SHARDS = 6

type ItemState = 'live' | 'hit' | 'expired' | 'boom' | 'saved' | 'fade'

/** 畫面要的資料（reactive）。 */
interface ItemView {
  id: number
  kind: SpawnKind
  /** 中心位置佔場地寬、高的比例，場地大小改變時跟著縮放。 */
  fx: number
  fy: number
  size: number
  box: number
  state: ItemState
  urgent: boolean
}

/** 遊戲迴圈要的資料（不是 reactive，每格直接改 DOM）。 */
interface Live {
  id: number
  kind: SpawnKind
  size: number
  /** 出現時的波次時鐘（秒）。 */
  born: number
  /** 存活秒數（已含「放慢」）。 */
  life: number
  done: boolean
  view: ItemView
  el: HTMLElement | null
  body: HTMLElement | null
  core: SVGGElement | null
  rings: SVGCircleElement[]
  timer: SVGCircleElement | null
  spark: SVGGElement | null
}

/** 點擊時算出來的候選。 */
interface Candidate {
  id: number
  x: number
  y: number
  r: number
  hitR: number
  kind: SpawnKind
  progress: number
  live: Live
}

type FxKind = 'burst' | 'boom' | 'shield' | 'float' | 'link'
type FxTone = 'score' | 'gold' | 'miss' | 'safe'
interface Fx {
  id: number
  kind: FxKind
  x: number
  y: number
  x2?: number
  y2?: number
  size?: number
  text?: string
  tone?: FxTone
}

const boardEl = ref<HTMLElement | null>(null)
const worldEl = ref<HTMLElement | null>(null)
const fieldEl = ref<HTMLElement | null>(null)
const { width: fieldW, height: fieldH } = useElementSize(fieldEl)
const { run: animate } = useGsap(boardEl)

const items = ref<ItemView[]>([])
const effects = ref<Fx[]>([])
const total = ref(0)
const resolved = ref(0)
const targetsTotal = ref(0)
const targetsDone = ref(0)
const showHint = ref(props.host.run.snapshot.stage === 1)
const announcement = ref('')
const measured = ref<Field>({ w: 0, h: 0 })

const W = computed(() => fieldW.value || measured.value.w)
const H = computed(() => fieldH.value || measured.value.h)
const progressPct = computed(() => (total.value ? (resolved.value / total.value) * 100 : 0))
const targetsLeft = computed(() => targetsTotal.value - targetsDone.value)
const links = computed(() => effects.value.filter((f) => f.kind === 'link'))
const floats = computed(() => effects.value.filter((f) => f.kind === 'float'))
const marks = computed(() => effects.value.filter((f) => f.kind !== 'link' && f.kind !== 'float'))
const reduced = computed(() => props.host.reducedMotion)

let running = false
let started = false
let clock = 0
let field: Field = { w: 360, h: 560 }
let wave: Placed[] = []
let nextSpawn = 0
let clearAt: number | null = null
let lifeScale = 1
let bigHitStacks = 0
let chain = false
let nextId = 1
let announceFlip = false
const lives = new Map<number, Live>()
/** 這一關所有進行中的動畫，暫停時一起停、恢復時一起走。 */
const anims = new Set<gsap.core.Animation>()

const clamp01 = (n: number) => Math.min(1, Math.max(0, n))

function progressOf(live: Live) {
  return clamp01((clock - live.born) / live.life)
}

function starPath(outer: number) {
  const pts: string[] = []
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outer : outer * 0.47
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    pts.push(`${(Math.cos(a) * r).toFixed(2)} ${(Math.sin(a) * r).toFixed(2)}`)
  }
  return `M${pts.join('L')}Z`
}

// 特效碎片的方向固定，不用亂數，也就不影響種子。
function spokeAngle(i: number, count: number, offset = 0) {
  return offset + (i * Math.PI * 2) / count
}

// ── 動畫管理 ─────────────────────────────────────────

function track(anim: gsap.core.Animation | undefined, done?: () => void) {
  if (!anim) {
    done?.()
    return
  }
  anims.add(anim)
  anim.eventCallback('onComplete', () => {
    anims.delete(anim)
    done?.()
  })
  anim.eventCallback('onInterrupt', () => void anims.delete(anim))
}

function killAnims() {
  for (const anim of [...anims]) anim.kill()
  anims.clear()
}

// ── 出現與每格更新 ───────────────────────────────────

function spawn(s: Placed) {
  const id = nextId++
  const box = s.kind === 'bomb' ? BOMB_BOX : Math.ceil(s.size + 2 * TIMER_PAD)
  items.value.push({
    id,
    kind: s.kind,
    fx: s.x / field.w,
    fy: s.y / field.h,
    size: s.size,
    box,
    state: 'live',
    urgent: false,
  })
  const view = items.value[items.value.length - 1]!
  lives.set(id, {
    id,
    kind: s.kind,
    size: s.size,
    born: s.at,
    life: effectiveLife(s, lifeScale),
    done: false,
    view,
    el: null,
    body: null,
    core: null,
    rings: [],
    timer: null,
    spark: null,
  })
}

/** 元素掛上去時記下要每格更新的節點，並播進場動畫。 */
function bindItem(id: number, el: Element | ComponentPublicInstance | null) {
  const live = lives.get(id)
  if (!live || !(el instanceof HTMLElement) || live.el === el) return
  live.el = el
  live.body = el.querySelector<HTMLElement>('.body')
  live.core = el.querySelector<SVGGElement>('.core')
  live.rings = [...el.querySelectorAll<SVGCircleElement>('.ring')]
  live.timer = el.querySelector<SVGCircleElement>('.timer')
  live.spark = el.querySelector<SVGGElement>('.spark')
  draw(live)
  popIn(live)
}

function draw(live: Live) {
  const p = progressOf(live)
  if (live.kind === 'bomb') {
    if (live.spark && !reduced.value) {
      const s = 1 + 0.22 * Math.sin(clock * 26 + live.id * 1.7)
      live.spark.setAttribute('transform', `translate(${SPARK_X} ${SPARK_Y}) scale(${s.toFixed(3)})`)
    }
    return
  }
  const r0 = live.size / 2
  const r = visualRadius(live.kind, live.size, p)
  live.core?.setAttribute('transform', `scale(${(r / r0).toFixed(4)})`)
  const ringR = (r + TIMER_GAP).toFixed(2)
  for (const ring of live.rings) ring.setAttribute('r', ringR)
  if (live.timer) live.timer.style.strokeDashoffset = (p * 100).toFixed(2)
  if (!live.view.urgent && p >= URGENT_AT) live.view.urgent = true
}

function tick(_time: number, deltaMs: number) {
  if (!running) return
  clock += Math.min(deltaMs / 1000, MAX_STEP)
  while (nextSpawn < wave.length && wave[nextSpawn]!.at <= clock) spawn(wave[nextSpawn++]!)
  for (const live of lives.values()) {
    if (live.done) continue
    if (clock - live.born >= live.life) {
      expire(live)
      if (!running) return
    } else if (live.el) {
      draw(live)
    }
  }
  if (clearAt === null) checkClear()
  else if (clock >= clearAt) finishWave()
}

// ── 結果 ─────────────────────────────────────────────

function resolve(live: Live) {
  live.done = true
  resolved.value += 1
  if (live.kind !== 'bomb') targetsDone.value += 1
}

function centerOf(live: Live) {
  return { x: live.view.fx * W.value, y: live.view.fy * H.value }
}

function expire(live: Live) {
  const { host } = props
  resolve(live)
  if (live.kind === 'bomb') {
    // 炸彈時間到就無害地淡出
    leave(live, 'fade')
    return
  }
  if (live.kind === 'gold') {
    leave(live, 'fade')
    announce(ui.goldGone)
    host.report({ type: 'miss' })
    return
  }
  const { x, y } = centerOf(live)
  leave(live, 'expired')
  float(ui.missed, x, y - visualRadius(live.kind, live.size, 1) - 8, 'miss')
  announce(ui.missedAnnounce)
  host.report({ type: 'heart-lost', reason: 'expired' })
  if (host.run.snapshot.phase !== 'playing') running = false
}

function onPointer(e: PointerEvent) {
  const el = fieldEl.value
  if (!running || !el) return
  const rect = el.getBoundingClientRect()
  const px = e.clientX - rect.left
  const py = e.clientY - rect.top
  const candidates: Candidate[] = []
  for (const live of lives.values()) {
    if (live.done || !live.el) continue
    const progress = progressOf(live)
    const r = visualRadius(live.kind, live.size, progress)
    candidates.push({
      id: live.id,
      x: live.view.fx * rect.width,
      y: live.view.fy * rect.height,
      r,
      hitR: hitRadius(live.kind, r, bigHitStacks),
      kind: live.kind,
      progress,
      live,
    })
  }
  const picked = pickNearest(candidates, px, py)
  // 點到空白處：什麼都不做，不扣分
  if (!picked) return
  if (picked.kind === 'bomb') hitBomb(picked)
  else hitTargets(picked, candidates)
}

function hitTargets(picked: Candidate, candidates: Candidate[]) {
  const { host } = props
  const victims = chain ? chainVictims(picked, candidates) : []
  for (const v of victims) link(picked.x, picked.y, v.x, v.y)
  for (const c of [picked, ...victims]) {
    const gold = c.kind === 'gold'
    resolve(c.live)
    host.report({ type: 'hit' })
    const points = hitPoints(gold ? 'gold' : 'target', c.progress, host.run.snapshot.combo)
    host.report({ type: 'score', points })
    leave(c.live, 'hit')
    burst(c.x, c.y, c.r, gold)
    float(ui.points(points), c.x, c.y - c.r - 6, gold ? 'gold' : 'score')
  }
  host.sound.play(victims.length > 0 || picked.kind === 'gold' ? 'success' : 'tap')
  showHint.value = false
}

function hitBomb(c: Candidate) {
  const { host } = props
  resolve(c.live)
  const saved = host.run.hasPerk('bombGuard') && host.run.consumePerk('bombGuard')
  if (saved) {
    leave(c.live, 'saved')
    shieldPop(c.x, c.y)
    float(ui.shield, c.x, c.y - c.r - 18, 'safe')
    announce(ui.shieldAnnounce)
    host.report({ type: 'miss' })
    return
  }
  leave(c.live, 'boom')
  boom(c.x, c.y)
  shake()
  announce(ui.bombAnnounce)
  host.report({ type: 'heart-lost', reason: 'bomb' })
  if (host.run.snapshot.phase !== 'playing') running = false
}

function checkClear() {
  if (nextSpawn < wave.length || targetsDone.value < targetsTotal.value) return
  // 目標都處理完了：場上剩下的炸彈直接收掉，不讓玩家乾等
  for (const live of lives.values()) {
    if (live.done) continue
    resolve(live)
    leave(live, 'fade')
  }
  clearAt = clock + CLEAR_DELAY
}

function finishWave() {
  running = false
  clearAt = null
  showHint.value = false
  const { host } = props
  if (host.run.snapshot.phase === 'playing') host.report({ type: 'stage-clear' })
}

function announce(text: string) {
  // 同一句話連續出現時加個不換行空白，螢幕報讀器才會再念一次
  announceFlip = !announceFlip
  announcement.value = announceFlip ? text : `${text} `
}

// ── 動畫 ─────────────────────────────────────────────

function popIn(live: Live) {
  const body = live.body
  if (!body) return
  track(
    animate(() =>
      reduced.value
        ? gsap.fromTo(body, { opacity: 0 }, { opacity: 1, duration: 0.12, ease: 'none' })
        : gsap.fromTo(body, { scale: 0.4, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.24, ease: 'back.out(2.2)' }),
    ),
  )
}

function leaveVars(state: ItemState): gsap.TweenVars {
  const still = reduced.value
  switch (state) {
    case 'hit':
      return still ? { opacity: 0, duration: 0.14 } : { scale: 1.25, opacity: 0, duration: 0.2, ease: 'power2.out' }
    case 'expired':
      return still
        ? { opacity: 0, duration: 0.3, delay: 0.12 }
        : { scale: 0.82, opacity: 0, duration: 0.36, delay: 0.1, ease: 'power1.in' }
    case 'boom':
      return still ? { opacity: 0, duration: 0.16 } : { scale: 1.4, opacity: 0, duration: 0.22, ease: 'power2.out' }
    case 'saved':
      return still ? { opacity: 0, duration: 0.3 } : { scale: 0.85, opacity: 0, duration: 0.3, ease: 'power1.out' }
    default:
      return still ? { opacity: 0, duration: 0.3 } : { scale: 0.9, opacity: 0, duration: 0.3, ease: 'power1.out' }
  }
}

/** 換成離場的樣子，播完動畫後從畫面移除。 */
function leave(live: Live, state: ItemState) {
  live.view.state = state
  const remove = () => {
    lives.delete(live.id)
    const i = items.value.findIndex((v) => v.id === live.id)
    if (i >= 0) items.value.splice(i, 1)
  }
  const body = live.body
  if (!body) {
    remove()
    return
  }
  gsap.killTweensOf(body)
  track(
    animate(() => gsap.to(body, leaveVars(state))),
    remove,
  )
}

/** 加一個短暫的特效，等它畫出來再播動畫，播完就拿掉。 */
function addFx(fx: Omit<Fx, 'id'>, play: (el: Element) => gsap.core.Animation) {
  const id = nextId++
  effects.value.push({ id, ...fx })
  void nextTick(() => {
    const drop = () => {
      const i = effects.value.findIndex((f) => f.id === id)
      if (i >= 0) effects.value.splice(i, 1)
    }
    const el = boardEl.value?.querySelector(`[data-fx="${id}"]`)
    if (!el) {
      drop()
      return
    }
    track(
      animate(() => play(el)),
      drop,
    )
  })
}

function burst(x: number, y: number, r: number, gold: boolean) {
  // 點中的爆開是裝飾，減少動態時省略（目標本身仍會淡出）
  if (reduced.value) return
  addFx({ kind: 'burst', x, y, size: Math.round(r * 2 + 12), tone: gold ? 'gold' : 'score' }, (el) => {
    const tl = gsap.timeline()
    const offset = (x + y) % 1
    tl.fromTo(el.querySelector('.fx-ring'), { scale: 0.6, opacity: 0.9 }, { scale: 1.6, opacity: 0, duration: 0.45, ease: 'expo.out' }, 0)
    tl.fromTo(
      el.querySelectorAll('.fx-dot'),
      { x: 0, y: 0, scale: 1, opacity: 1 },
      {
        x: (i: number) => Math.cos(spokeAngle(i, BURST_DOTS, offset)) * (r + 26),
        y: (i: number) => Math.sin(spokeAngle(i, BURST_DOTS, offset)) * (r + 26),
        scale: 0.3,
        opacity: 0,
        duration: 0.5,
        ease: 'expo.out',
      },
      0,
    )
    return tl
  })
}

function boom(x: number, y: number) {
  addFx({ kind: 'boom', x, y }, (el) => {
    const tl = gsap.timeline()
    const ring = el.querySelector('.fx-ring')
    if (reduced.value) {
      tl.fromTo(ring, { opacity: 1 }, { opacity: 0, duration: 0.45, ease: 'power1.in' })
      return tl
    }
    tl.fromTo(el.querySelector('.fx-flash'), { scale: 0.4, opacity: 0.95 }, { scale: 1.3, opacity: 0, duration: 0.3, ease: 'power2.out' }, 0)
    tl.fromTo(ring, { scale: 0.4, opacity: 1 }, { scale: 2.1, opacity: 0, duration: 0.5, ease: 'expo.out' }, 0)
    tl.fromTo(
      el.querySelectorAll('.fx-shard'),
      { x: 0, y: 0, rotation: 0, opacity: 1 },
      {
        x: (i: number) => Math.cos(spokeAngle(i, BOOM_SHARDS, 0.4)) * 56,
        y: (i: number) => Math.sin(spokeAngle(i, BOOM_SHARDS, 0.4)) * 56,
        rotation: (i: number) => (i % 2 ? 140 : -140),
        opacity: 0,
        duration: 0.55,
        ease: 'expo.out',
      },
      0,
    )
    return tl
  })
}

function shieldPop(x: number, y: number) {
  addFx({ kind: 'shield', x, y }, (el) => {
    const icon = el.querySelector('.fx-shield')
    const tl = gsap.timeline()
    if (reduced.value) {
      tl.fromTo(icon, { opacity: 0 }, { opacity: 1, duration: 0.12 }).to(icon, { opacity: 0, duration: 0.25, delay: 0.5 })
      return tl
    }
    tl.fromTo(icon, { scale: 0.3, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.35, ease: 'back.out(2.6)' }).to(icon, {
      y: -14,
      opacity: 0,
      duration: 0.3,
      ease: 'power1.in',
      delay: 0.35,
    })
    return tl
  })
}

function float(text: string, x: number, y: number, tone: FxTone) {
  addFx({ kind: 'float', x, y, text, tone }, (el) => {
    if (reduced.value) {
      return gsap
        .timeline()
        .fromTo(el, { xPercent: -50, yPercent: -100, opacity: 0 }, { opacity: 1, duration: 0.12 })
        .to(el, { opacity: 0, duration: 0.3, delay: 0.5 })
    }
    return gsap.fromTo(
      el,
      { xPercent: -50, yPercent: -100, y: 0, opacity: 0, scale: 0.8 },
      {
        keyframes: [
          { y: -14, opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' },
          { y: -40, opacity: 0, duration: 0.55, ease: 'power1.in', delay: 0.2 },
        ],
      },
    )
  })
}

function link(x: number, y: number, x2: number, y2: number) {
  addFx({ kind: 'link', x, y, x2, y2 }, (el) => gsap.fromTo(el, { opacity: 1 }, { opacity: 0, duration: 0.4, ease: 'power1.in' }))
}

function shake() {
  const el = worldEl.value
  if (!el || reduced.value) return
  gsap.killTweensOf(el)
  track(
    animate(() =>
      gsap.fromTo(
        el,
        { x: 0 },
        {
          keyframes: [
            { x: -8, duration: 0.05 },
            { x: 7, duration: 0.06 },
            { x: -5, duration: 0.06 },
            { x: 3, duration: 0.06 },
            { x: 0, duration: 0.07 },
          ],
          ease: 'power1.out',
        },
      ),
    ),
  )
}

// ── 生命週期 ─────────────────────────────────────────

function reset() {
  running = false
  killAnims()
  lives.clear()
  items.value = []
  effects.value = []
  clock = 0
  nextSpawn = 0
  clearAt = null
  resolved.value = 0
  targetsDone.value = 0
  if (worldEl.value) gsap.set(worldEl.value, { x: 0 })
}

// 「再來一局」會換一個新的 host 但沿用這個元件：倒數時就先清掉上一局停住的畫面
watch(
  () => props.host,
  () => {
    reset()
    started = false
    total.value = 0
    targetsTotal.value = 0
    showHint.value = true
  },
)

onMounted(() => {
  gsap.ticker.add(tick)
})

onUnmounted(() => {
  gsap.ticker.remove(tick)
  running = false
  killAnims()
})

function start(n: number) {
  const { host } = props
  reset()
  const rect = fieldEl.value?.getBoundingClientRect()
  field = { w: rect?.width || fieldW.value || 360, h: rect?.height || fieldH.value || 560 }
  measured.value = { ...field }
  // 強化卡在每關開始時讀一次
  lifeScale = 1.25 ** host.run.perkStacks('slow')
  bigHitStacks = host.run.perkStacks('bigHit')
  chain = host.run.hasPerk('chain')
  const rng = host.stageRng()
  wave = placeSpawns(buildWave(rng, n), field, rng.fork('place'), { lifeScale })
  total.value = wave.length
  targetsTotal.value = wave.filter((s) => s.kind !== 'bomb').length
  showHint.value = n === 1
  started = true
  running = true
}

function pause() {
  running = false
  for (const anim of anims) anim.pause()
}

function resume() {
  // 元件還沒開始過就被暫停（按需載入的空檔）：恢復時補開這一關
  if (!started) {
    start(props.host.run.snapshot.stage)
    return
  }
  for (const anim of anims) anim.resume()
  running = true
}

function destroy() {
  // 整局結束：停住迴圈，正在播的回饋讓它播完，卸載時 gsap.context 會清掉
  running = false
  clearAt = null
}

defineExpose<GameHandle>({ start, pause, resume, destroy })
</script>

<template>
  <div
    ref="boardEl"
    class="board"
    role="application"
    :aria-label="ui.aria"
    @pointerdown.prevent="onPointer"
  >
    <div class="strip" :class="{ ready: total > 0 }">
      <div
        class="meter"
        role="progressbar"
        :aria-label="ui.progress"
        aria-valuemin="0"
        :aria-valuemax="total"
        :aria-valuenow="resolved"
      >
        <span class="meter-fill" :style="{ transform: `scaleX(${progressPct / 100})` }"></span>
      </div>
      <span class="left num">{{ ui.targetsLeft(targetsLeft) }}</span>
    </div>

    <div ref="worldEl" class="world">
      <p v-if="showHint" class="hint">{{ ui.hint }}</p>

      <div ref="fieldEl" class="field">
        <svg class="links" aria-hidden="true">
          <line
            v-for="l in links"
            :key="l.id"
            class="link"
            :data-fx="l.id"
            :x1="l.x"
            :y1="l.y"
            :x2="l.x2"
            :y2="l.y2"
          />
        </svg>

        <div
          v-for="item in items"
          :key="item.id"
          :ref="(el) => bindItem(item.id, el)"
          class="item"
          :class="[item.kind, item.state, { urgent: item.urgent }]"
          :style="{
            left: `${item.fx * W}px`,
            top: `${item.fy * H}px`,
            width: `${item.box}px`,
            height: `${item.box}px`,
            margin: `${-item.box / 2}px 0 0 ${-item.box / 2}px`,
          }"
          aria-hidden="true"
        >
          <div class="body">
            <svg
              v-if="item.kind === 'bomb'"
              class="art"
              viewBox="-44 -44 88 88"
              :width="item.box"
              :height="item.box"
            >
              <circle class="b-body" :r="item.size / 2" />
              <ellipse class="b-shine" cx="-10" cy="-12" rx="8" ry="4.5" transform="rotate(-38 -10 -12)" />
              <rect class="b-cap" x="-6" y="-4.5" width="12" height="9" rx="2" transform="translate(19.3 -23) rotate(40)" />
              <path class="b-fuse" d="M22.2 -26.5Q25 -37 33 -36" />
              <g class="spark" transform="translate(33 -36)">
                <path class="b-rays" d="M0 -8.5v-3.5M7.4 -4.3l3 -1.7M7.4 4.3l3 1.7M-7.4 -4.3l-3 -1.7" />
                <circle class="b-spark" r="4.5" />
                <circle class="b-core" r="1.8" />
              </g>
            </svg>
            <svg
              v-else
              class="art"
              :viewBox="`${-item.box / 2} ${-item.box / 2} ${item.box} ${item.box}`"
              :width="item.box"
              :height="item.box"
            >
              <circle class="ring track" :r="item.size / 2 + TIMER_GAP" />
              <circle class="ring timer" :r="item.size / 2 + TIMER_GAP" pathLength="100" transform="rotate(-90)" />
              <g class="core">
                <template v-if="item.kind === 'gold'">
                  <circle class="g-disc" :r="item.size / 2" />
                  <circle class="g-rim" :r="item.size / 2 - 5" />
                  <path class="g-star" :d="starPath(item.size * 0.29)" />
                </template>
                <template v-else>
                  <circle class="t-outer" :r="item.size / 2" />
                  <circle class="t-white" :r="item.size * 0.34" />
                  <circle class="t-mid" :r="item.size * 0.22" />
                  <circle class="t-eye" :r="item.size * 0.085" />
                </template>
              </g>
            </svg>
          </div>
        </div>

        <div
          v-for="fx in marks"
          :key="fx.id"
          class="fx"
          :class="[`fx-${fx.kind}`, fx.tone]"
          :data-fx="fx.id"
          :style="{ left: `${fx.x}px`, top: `${fx.y}px` }"
          aria-hidden="true"
        >
          <template v-if="fx.kind === 'burst'">
            <span
              class="fx-ring"
              :style="{ width: `${fx.size}px`, height: `${fx.size}px`, margin: `${-(fx.size ?? 0) / 2}px 0 0 ${-(fx.size ?? 0) / 2}px` }"
            ></span>
            <span v-for="i in BURST_DOTS" :key="i" class="fx-dot"></span>
          </template>
          <template v-else-if="fx.kind === 'boom'">
            <span class="fx-flash"></span>
            <span class="fx-ring"></span>
            <span v-for="i in BOOM_SHARDS" :key="i" class="fx-shard"></span>
          </template>
          <svg v-else-if="fx.kind === 'shield'" class="fx-shield" viewBox="-26 -26 52 52" width="52" height="52">
            <path class="s-body" d="M0 -20L16 -13.5V-2C16 8.5 9 15.5 0 20C-9 15.5 -16 8.5 -16 -2V-13.5Z" />
            <path class="s-check" d="M-7 0L-2 5.5L8 -5" />
          </svg>
        </div>

        <span
          v-for="fx in floats"
          :key="fx.id"
          class="fx-float"
          :class="[fx.tone, { num: fx.tone === 'score' || fx.tone === 'gold' }]"
          :data-fx="fx.id"
          :style="{ left: `${fx.x}px`, top: `${fx.y}px` }"
          aria-hidden="true"
        >{{ fx.text }}</span>
      </div>
    </div>

    <p class="visually-hidden" aria-live="polite">{{ announcement }}</p>
  </div>
</template>

<style scoped>
.board {
  /* 文字用的深紅（在淺底上對比 ≥ 4.5:1）；圖形用 --danger */
  --miss: #b91c1c;
  position: absolute;
  inset: 0;
  overflow: hidden;
  background-color: var(--g-soft);
  background-image: radial-gradient(circle, color-mix(in oklab, var(--g-strong) 14%, transparent) 1.2px, transparent 1.6px);
  background-size: 24px 24px;
  background-position: 12px 12px;
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  cursor: crosshair;
}

/* 頂端 48px：這一波的進度 */
.strip {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  gap: var(--sp-12);
  height: 48px;
  padding: 0 var(--sp-16);
  pointer-events: none;
  opacity: 0;
  transition: opacity var(--dur-2) var(--ease-out);
}

.strip.ready {
  opacity: 1;
}

.meter {
  flex: 1;
  height: 6px;
  border-radius: var(--r-pill);
  background: color-mix(in oklab, var(--g-strong) 16%, transparent);
  overflow: hidden;
}

.meter-fill {
  display: block;
  width: 100%;
  height: 100%;
  border-radius: inherit;
  background: var(--g-strong);
  /* 用 scaleX 而不是 width，避免每次更新都重新排版 */
  transform-origin: 0 50%;
  transition: transform var(--dur-2) var(--ease-out);
}

.left {
  min-width: 6.5em;
  text-align: right;
  font-size: var(--fs-13);
  font-weight: 700;
  color: var(--g-strong);
}

.world {
  position: absolute;
  inset: 0;
}

.field {
  position: absolute;
  top: 48px;
  left: 0;
  right: 0;
  bottom: env(safe-area-inset-bottom, 0px);
}

.hint {
  position: absolute;
  left: 0;
  right: 0;
  bottom: calc(env(safe-area-inset-bottom, 0px) + var(--sp-24));
  text-align: center;
  font-size: var(--fs-15);
  font-weight: 700;
  color: var(--ink-3);
  pointer-events: none;
}

.links {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}

.link {
  stroke: var(--g-strong);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-dasharray: 1 9;
}

/* ── 目標與炸彈 ── */

.item {
  position: absolute;
  z-index: 2;
  pointer-events: none;
}

.body {
  width: 100%;
  height: 100%;
  will-change: transform, opacity;
}

.target .body,
.gold .body {
  filter: drop-shadow(0 6px 10px rgb(122 61 0 / 0.22));
}

.bomb .body {
  filter: drop-shadow(0 6px 10px rgb(15 23 42 / 0.3));
}

.art {
  display: block;
  overflow: visible;
}

.ring {
  fill: none;
  stroke-width: 3.5;
}

.track {
  stroke: color-mix(in oklab, var(--g-strong) 18%, transparent);
}

.timer {
  stroke: var(--g-strong);
  stroke-linecap: round;
  stroke-dasharray: 100 100;
  stroke-dashoffset: 0;
  transition: stroke var(--dur-1) linear;
}

.urgent .timer {
  stroke: var(--danger);
}

.t-outer {
  fill: var(--g);
  stroke: var(--g-strong);
  stroke-width: 2.5;
}

.t-white {
  fill: #ffffff;
}

.t-mid {
  fill: var(--g);
}

.t-eye {
  fill: var(--g-strong);
}

.g-disc {
  fill: var(--g-strong);
}

.g-rim {
  fill: none;
  stroke: var(--g);
  stroke-width: 2.5;
}

.g-star {
  fill: #ffffff;
  stroke: #ffffff;
  stroke-width: 2;
  stroke-linejoin: round;
}

/* 漏掉：快速轉紅再淡出 */
.expired .t-outer,
.expired .t-mid {
  fill: #fecaca;
  stroke: var(--danger);
}

.expired .t-eye {
  fill: var(--danger);
}

.expired .ring {
  visibility: hidden;
}

.b-body {
  fill: #2b2118;
}

.b-shine {
  fill: #ffffff;
  opacity: 0.22;
}

.b-cap {
  fill: #5c4a3b;
}

.b-fuse {
  fill: none;
  stroke: #5c4a3b;
  stroke-width: 3;
  stroke-linecap: round;
}

.b-spark {
  fill: var(--g);
}

.b-core {
  fill: #ffffff;
}

.b-rays {
  stroke: var(--g);
  stroke-width: 2;
  stroke-linecap: round;
}

/* ── 特效 ── */

.fx {
  position: absolute;
  z-index: 3;
  width: 0;
  height: 0;
  pointer-events: none;
}

.fx-ring {
  position: absolute;
  left: 0;
  top: 0;
  border-radius: 50%;
  border: 3px solid var(--g-strong);
}

.fx-dot {
  position: absolute;
  left: -4px;
  top: -4px;
  width: 8px;
  height: 8px;
  border-radius: 50%;
  background: var(--g);
}

.fx-dot:nth-child(odd) {
  background: var(--g-strong);
}

.gold .fx-ring {
  border-width: 4px;
}

.gold .fx-dot {
  width: 9px;
  height: 9px;
  background: var(--g-strong);
}

.fx-boom .fx-ring {
  left: -36px;
  top: -36px;
  width: 72px;
  height: 72px;
  border: 4px solid var(--danger);
}

.fx-flash {
  position: absolute;
  left: -38px;
  top: -38px;
  width: 76px;
  height: 76px;
  border-radius: 50%;
  background: var(--g);
}

.fx-shard {
  position: absolute;
  left: -4px;
  top: -6px;
  width: 8px;
  height: 12px;
  border-radius: 2px;
  background: #2b2118;
}

.fx-shield {
  position: absolute;
  left: -26px;
  top: -26px;
  overflow: visible;
}

.s-body {
  fill: var(--success);
  stroke: #ffffff;
  stroke-width: 2.5;
  stroke-linejoin: round;
}

.s-check {
  fill: none;
  stroke: #ffffff;
  stroke-width: 3.5;
  stroke-linecap: round;
  stroke-linejoin: round;
}

.fx-float {
  position: absolute;
  z-index: 4;
  transform: translate(-50%, -100%);
  white-space: nowrap;
  font-size: var(--fs-17);
  font-weight: 800;
  line-height: 1.2;
  color: var(--g-strong);
  text-shadow:
    0 0 2px #ffffff,
    0 0 8px #ffffff;
  pointer-events: none;
}

.fx-float.gold {
  font-size: var(--fs-24);
}

.fx-float.miss {
  font-size: var(--fs-15);
  color: var(--miss);
}

.fx-float.safe {
  padding: 2px var(--sp-12);
  border-radius: var(--r-pill);
  background: var(--surface);
  box-shadow: var(--shadow-1);
  font-size: var(--fs-13);
  font-weight: 700;
  color: var(--success);
  text-shadow: none;
}
</style>
