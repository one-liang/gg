<script setup lang="ts">
// 疊高塔：板子左右移動，點一下落下；超出下層的部分被切掉，越疊越窄。
// 每 10 層一關；完全沒疊到扣一顆心（有「保險」就不扣），然後重放這一塊。
import { useElementSize } from '@vueuse/core'
import { gsap } from 'gsap'
import { computed, nextTick, onMounted, onUnmounted, reactive, ref } from 'vue'
import { useGsap } from '../../composables/useGsap'
import type { GameHandle, GameHost } from '../../core/game'
import type { Rng } from '../../core/rng'
import { t } from '../../i18n/zh-Hant'
import type { StackPerk } from './meta'

const props = defineProps<{ host: GameHost<StackPerk> }>()

const FLOORS_PER_STAGE = 10
const SLAB_H = 26
const GROUND_H = 28
const BASE_SPEED = 210
const MAX_SPEED = 520
/** 板子移到最邊邊時，畫面上至少還露出這麼多，讓它整塊移出塔外也看得到。 */
const EDGE_PEEK = 14
const MIN_OVERLAP = 3

interface Slab {
  id: number
  x: number
  w: number
  floor: number
}
interface Debris {
  id: number
  x: number
  w: number
  floor: number
  side: -1 | 1
}
interface Floater {
  id: number
  text: string
  x: number
  floor: number
}

const arena = ref<HTMLElement | null>(null)
const world = ref<HTMLElement | null>(null)
const moverEl = ref<HTMLElement | null>(null)
const moverInner = ref<HTMLElement | null>(null)
const { width: W, height: H } = useElementSize(arena)
const { run: animate } = useGsap(arena)

const slabs = ref<Slab[]>([])
const debris = ref<Debris[]>([])
const floaters = ref<Floater[]>([])
const floor = ref(0)
const stageTarget = ref(FLOORS_PER_STAGE)
const dropped = ref(false)
const falling = ref(false)
const moving = reactive({ x: 0, w: 0, dir: 1 as -1 | 1, speed: BASE_SPEED, active: false })

let running = false
let stage = 1
let tolerance = 5
let slowFloors = 0
let pendingWide = false
let baseWidth = 0
let rng: Rng | null = null
let nextId = 1
let respawnPending = false

const top = computed(() => slabs.value[slabs.value.length - 1])
const left = computed(() => Math.max(0, stageTarget.value - floor.value))
const markers = computed(() => {
  const list: { stage: number; bottom: number }[] = []
  const upTo = Math.ceil((floor.value + 4) / FLOORS_PER_STAGE)
  for (let s = 1; s <= upTo; s++) list.push({ stage: s, bottom: bottomOf(s * FLOORS_PER_STAGE + 1) })
  return list
})

function bottomOf(f: number) {
  return GROUND_H + f * SLAB_H
}

function tone(f: number) {
  // 每層深淺交錯，每關換一次底色比例，塔越高越有層次
  const mix = 100 - ((f % FLOORS_PER_STAGE) * 5 + (f % 2) * 12)
  return `color-mix(in oklab, var(--g) ${mix}%, var(--g-strong))`
}

function ensureBase() {
  if (slabs.value.length) return
  baseWidth = Math.round(Math.min(W.value * 0.6, 260))
  slabs.value = [{ id: nextId++, x: Math.round((W.value - baseWidth) / 2), w: baseWidth, floor: 0 }]
}

function speedFor() {
  const s = Math.min(MAX_SPEED, BASE_SPEED * (1 + 0.12 * (stage - 1)) * (rng?.float(0.94, 1.06) ?? 1))
  return slowFloors > 0 ? s * 0.5 : s
}

// 移動範圍比塔寬得多，板子能整塊錯開，才有「完全沒疊到」的可能
function minX() {
  return EDGE_PEEK - moving.w
}

function maxX() {
  return W.value - EDGE_PEEK
}

function placeMover() {
  if (moverEl.value) moverEl.value.style.transform = `translate3d(${moving.x}px, 0, 0)`
}

function spawn() {
  const t0 = top.value
  if (!t0) return
  const w = pendingWide ? baseWidth : t0.w
  pendingWide = false
  moving.w = w
  moving.dir = floor.value % 2 === 0 ? 1 : -1
  moving.x = moving.dir > 0 ? minX() : maxX()
  moving.speed = speedFor()
  moving.active = true
  placeMover()
  falling.value = false
  if (moverInner.value) gsap.set(moverInner.value, { clearProps: 'transform,opacity' })
  followCamera()
}

function followCamera() {
  const el = world.value
  if (!el) return
  const moverTop = bottomOf(floor.value + 2)
  const offset = Math.max(0, moverTop - H.value * 0.58)
  animate(() => gsap.to(el, { y: offset, duration: 0.45, ease: 'expo.out' }))
}

function tick(_time: number, deltaMs: number) {
  if (!running || !moving.active) return
  const dt = Math.min(deltaMs, 50) / 1000
  moving.x += moving.dir * moving.speed * dt
  const min = minX()
  const max = maxX()
  if (moving.x < min) {
    moving.x = min
    moving.dir = 1
  } else if (moving.x > max) {
    moving.x = max
    moving.dir = -1
  }
  placeMover()
}

function float(text: string, x: number, f: number) {
  const item = { id: nextId++, text, x, floor: f }
  floaters.value.push(item)
  void nextTick(() => {
    const el = arena.value?.querySelector(`[data-float="${item.id}"]`)
    if (!el) return
    animate(() =>
      gsap.fromTo(
        el,
        { y: 0, opacity: 0, scale: 0.8 },
        {
          keyframes: [
            { y: -18, opacity: 1, scale: 1, duration: 0.25, ease: 'back.out(2)' },
            { y: -46, opacity: 0, duration: 0.6, ease: 'power1.in', delay: 0.25 },
          ],
          onComplete: () => void (floaters.value = floaters.value.filter((x) => x.id !== item.id)),
        },
      ),
    )
  })
}

function drop() {
  if (!running || !moving.active) return
  const t0 = top.value
  if (!t0) return
  dropped.value = true
  moving.active = false
  const mx = moving.x
  const mw = moving.w
  const perfect = Math.abs(mx - t0.x) <= tolerance && Math.abs(mw - t0.w) < 1
  const l = perfect ? t0.x : Math.max(mx, t0.x)
  const r = perfect ? t0.x + t0.w : Math.min(mx + mw, t0.x + t0.w)
  const overlap = r - l

  if (overlap < MIN_OVERLAP) {
    missed()
    return
  }

  const f = floor.value + 1
  slabs.value.push({ id: nextId++, x: l, w: overlap, floor: f })
  if (!perfect) {
    const pieces: Debris[] = []
    if (mx < l) pieces.push({ id: nextId++, x: mx, w: l - mx, floor: f, side: -1 })
    if (mx + mw > r) pieces.push({ id: nextId++, x: r, w: mx + mw - r, floor: f, side: 1 })
    dropDebris(pieces)
  }
  floor.value = f
  if (slowFloors > 0) slowFloors -= 1

  const { host } = props
  if (perfect) {
    host.report({ type: 'hit' })
    const combo = host.run.snapshot.combo
    host.report({ type: 'score', points: 10 + 5 * Math.min(combo, 6) })
    host.sound.play('success')
    float(combo > 1 ? `${t.games.stack.ui.perfect} ×${combo}` : t.games.stack.ui.perfect, l + overlap / 2, f)
  } else {
    host.report({ type: 'miss' })
    host.report({ type: 'score', points: 10 })
    host.sound.play('tap')
  }
  bumpTop()

  if (floor.value >= stageTarget.value) {
    running = false
    host.report({ type: 'stage-clear' })
    return
  }
  spawn()
}

function bumpTop() {
  void nextTick(() => {
    const id = top.value?.id
    const el = id ? arena.value?.querySelector(`[data-slab="${id}"]`) : null
    if (el && !props.host.reducedMotion) {
      animate(() => gsap.fromTo(el, { scaleY: 0.7, y: -4 }, { scaleY: 1, y: 0, duration: 0.35, ease: 'back.out(3)' }))
    }
  })
}

function dropDebris(pieces: Debris[]) {
  if (!pieces.length) return
  debris.value.push(...pieces)
  void nextTick(() => {
    for (const piece of pieces) {
      const el = arena.value?.querySelector(`[data-debris="${piece.id}"]`)
      if (!el) continue
      animate(() =>
        gsap.to(el, {
          y: H.value + 200,
          x: piece.side * 40,
          rotation: piece.side * 35,
          opacity: 0,
          duration: 0.9,
          ease: 'power2.in',
          onComplete: () => void (debris.value = debris.value.filter((d) => d.id !== piece.id)),
        }),
      )
    }
  })
}

function missed() {
  const { host } = props
  host.report({ type: 'miss' })
  const saved = host.run.hasPerk('insurance') && host.run.consumePerk('insurance')
  if (saved) float(t.games.stack.ui.saved, moving.x + moving.w / 2, floor.value + 1)
  const inner = moverInner.value
  falling.value = true
  // 暫停中掉落結束的話，等恢復時再補一塊
  const respawn = () => {
    if (host.run.snapshot.phase !== 'playing') return
    if (running) spawn()
    else respawnPending = true
  }
  if (inner && !host.reducedMotion) {
    animate(() =>
      gsap.to(inner, {
        y: H.value,
        rotation: moving.dir * 24,
        opacity: 0,
        duration: 0.6,
        ease: 'power2.in',
        onComplete: respawn,
      }),
    )
  } else {
    setTimeout(respawn, 300)
  }
  if (!saved) host.report({ type: 'heart-lost', reason: 'miss' })
}

function onKey(e: KeyboardEvent) {
  if (e.code !== 'Space' && e.code !== 'Enter') return
  const target = e.target as HTMLElement | null
  if (target?.closest('button, a, input, textarea')) return
  e.preventDefault()
  drop()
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
    rng = host.stageRng()
    stageTarget.value = n * FLOORS_PER_STAGE
    tolerance = 5 + 4 * host.run.perkStacks('precision')
    if (host.run.hasPerk('widen') && host.run.consumePerk('widen')) pendingWide = true
    if (host.run.hasPerk('slow') && host.run.consumePerk('slow')) slowFloors = 5
    ensureBase()
    running = true
    spawn()
  },
  pause() {
    running = false
  },
  resume() {
    running = true
    if (respawnPending) {
      respawnPending = false
      spawn()
    }
  },
  destroy() {
    running = false
    respawnPending = false
    moving.active = false
  },
})
</script>

<template>
  <div
    ref="arena"
    class="board"
    role="application"
    :aria-label="t.games.stack.ui.aria"
    @pointerdown.prevent="drop"
  >
    <p class="goal" aria-live="polite">
      <span v-if="left > 0">{{ t.games.stack.ui.floorsLeft(left) }}</span>
    </p>
    <p v-if="!dropped" class="hint">{{ t.games.stack.ui.hint }}</p>

    <div ref="world" class="world">
      <div class="ground" :style="{ height: `${GROUND_H}px` }"></div>
      <div
        v-for="m in markers"
        :key="m.stage"
        class="marker"
        :class="{ done: m.stage * FLOORS_PER_STAGE <= floor }"
        :style="{ bottom: `${m.bottom}px` }"
      >
        <span>{{ t.play.stage(m.stage) }}</span>
      </div>
      <div
        v-for="s in slabs"
        :key="s.id"
        class="slab"
        :data-slab="s.id"
        :style="{ left: `${s.x}px`, width: `${s.w}px`, bottom: `${bottomOf(s.floor)}px`, height: `${SLAB_H}px`, background: tone(s.floor) }"
      ></div>
      <div
        v-for="d in debris"
        :key="d.id"
        class="slab debris"
        :data-debris="d.id"
        :style="{ left: `${d.x}px`, width: `${d.w}px`, bottom: `${bottomOf(d.floor)}px`, height: `${SLAB_H}px`, background: tone(d.floor) }"
      ></div>
      <div
        ref="moverEl"
        class="mover"
        :style="{ width: `${moving.w}px`, bottom: `${bottomOf(floor + 1)}px`, height: `${SLAB_H}px`, visibility: moving.active || falling ? 'visible' : 'hidden' }"
      >
        <div ref="moverInner" class="mover-inner" :style="{ background: tone(floor + 1) }"></div>
      </div>
      <span
        v-for="fl in floaters"
        :key="fl.id"
        class="floater"
        :data-float="fl.id"
        :style="{ left: `${fl.x}px`, bottom: `${bottomOf(fl.floor + 1) + 6}px` }"
      >{{ fl.text }}</span>
    </div>
  </div>
</template>

<style scoped>
.board {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--g-soft);
  touch-action: manipulation;
  user-select: none;
  -webkit-user-select: none;
  cursor: pointer;
}

.goal {
  position: absolute;
  top: var(--sp-12);
  left: 0;
  right: 0;
  z-index: 2;
  text-align: center;
  font-size: var(--fs-13);
  font-weight: 700;
  color: var(--g-strong);
  pointer-events: none;
}

.hint {
  position: absolute;
  top: 38%;
  left: 0;
  right: 0;
  z-index: 2;
  text-align: center;
  font-size: var(--fs-17);
  font-weight: 700;
  color: var(--ink-2);
  pointer-events: none;
  animation: breathe 1.6s ease-in-out infinite;
}

@keyframes breathe {
  50% {
    opacity: 0.45;
  }
}

.world {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 100%;
  will-change: transform;
}

.ground {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  background: color-mix(in oklab, var(--g-strong) 22%, #e2e8f0);
  box-shadow: inset 0 3px 0 color-mix(in oklab, var(--g-strong) 35%, #cbd5e1);
}

.marker {
  position: absolute;
  left: 0;
  right: 0;
  height: 0;
  border-top: 2px dashed color-mix(in oklab, var(--g-strong) 45%, transparent);
}

.marker span {
  position: absolute;
  left: var(--sp-12);
  bottom: 4px;
  font-size: var(--fs-12);
  font-weight: 700;
  color: var(--g-strong);
}

.marker.done {
  border-top-style: solid;
  opacity: 0.4;
}

.slab {
  position: absolute;
  border-radius: 4px;
  box-shadow:
    inset 0 2px 0 rgb(255 255 255 / 0.35),
    inset 0 -2px 0 rgb(0 0 0 / 0.12);
  transform-origin: 50% 100%;
}

.mover {
  position: absolute;
  left: 0;
  will-change: transform;
}

.mover-inner {
  width: 100%;
  height: 100%;
  border-radius: 4px;
  box-shadow:
    inset 0 2px 0 rgb(255 255 255 / 0.45),
    inset 0 -2px 0 rgb(0 0 0 / 0.12),
    0 6px 14px -6px rgb(15 23 42 / 0.35);
}

.floater {
  position: absolute;
  z-index: 3;
  transform: translateX(-50%);
  white-space: nowrap;
  font-size: var(--fs-15);
  font-weight: 900;
  color: var(--g-strong);
  pointer-events: none;
}
</style>
