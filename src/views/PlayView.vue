<script setup lang="ts">
// 佔位遊戲頁：串起 Run、遊戲元件、過關選卡與結算存檔。視覺之後再做。
import { useDocumentVisibility } from '@vueuse/core'
import { computed, defineAsyncComponent, onUnmounted, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { createGameHost, type GameHandle, type GameHost } from '../core/game'
import { getGame } from '../core/registry'
import { normalizeSeedCode, randomSeedCode } from '../core/rng'
import { Run, type RunEvent, type RunPhase, type RunSnapshot } from '../core/run'
import { t } from '../i18n/zh-Hant'
import { useScoresStore } from '../stores/scores'
import { getSound, useSettingsStore } from '../stores/settings'

const COUNTDOWN_SECONDS = 3

const route = useRoute()
const settings = useSettingsStore()
const scores = useScoresStore()
const sound = getSound()

const game = computed(() => getGame(String(route.params.id)))
const GameComponent = computed(() => (game.value ? defineAsyncComponent(game.value.load) : null))

const handle = ref<GameHandle | null>(null)
const state = shallowRef<RunSnapshot | null>(null)
const host = shallowRef<GameHost | null>(null)
const countdown = ref(COUNTDOWN_SECONDS)
const result = ref<{ score: number; isBest: boolean; best: number } | null>(null)
const shareMessage = ref('')

let run: Run | null = null
let unsubscribe: (() => void) | null = null
let countdownTimer: ReturnType<typeof setInterval> | null = null
let quitBySelf = false

const perkInfo = computed(() => new Map(game.value?.perks.map((p) => [p.id, p]) ?? []))

function setupRun() {
  teardownRun()
  const g = game.value
  if (!g) return
  const fromQuery = typeof route.query.seed === 'string' ? normalizeSeedCode(route.query.seed) : null
  run = new Run({ seed: fromQuery ?? randomSeedCode(), perks: g.perks })
  quitBySelf = false
  result.value = null
  shareMessage.value = ''
  state.value = run.snapshot
  host.value = createGameHost({ gameId: g.id, run, sound, reducedMotion: settings.reducedMotion })
  let previous: RunPhase = run.snapshot.phase
  unsubscribe = run.subscribe((snapshot, event) => {
    state.value = snapshot
    onEvent(snapshot, event, previous)
    if (event.type === 'phase') previous = snapshot.phase
  })
}

function onEvent(snapshot: RunSnapshot, event: RunEvent, previous: RunPhase) {
  if (event.type === 'stage-clear') sound.play('stageClear')
  if (event.type === 'perk') sound.play('perk')
  if (event.type !== 'phase') return
  const now = snapshot.phase
  if (now === 'playing' && previous === 'paused') handle.value?.resume()
  else if (now === 'playing') handle.value?.start(snapshot.stage)
  else if (now === 'paused') handle.value?.pause()
  else if (now === 'over') finish()
}

function startRun() {
  if (!run) return
  sound.unlock()
  run.startCountdown()
  countdown.value = COUNTDOWN_SECONDS
  countdownTimer = setInterval(() => {
    if (!run || run.snapshot.phase !== 'countdown') return
    countdown.value -= 1
    if (countdown.value <= 0) {
      clearCountdown()
      run.begin()
    }
  }, 1000)
}

function clearCountdown() {
  if (countdownTimer) clearInterval(countdownTimer)
  countdownTimer = null
}

function openDraft() {
  run?.openDraft()
}

function pick(id: string) {
  run?.pickPerk(id)
}

function finish() {
  clearCountdown()
  handle.value?.destroy()
  const g = game.value
  if (!run || !g || quitBySelf) return
  const snap = run.snapshot
  const { isBest } = scores.add({
    gameId: g.id,
    score: snap.score,
    durationMs: Math.round(snap.elapsedMs),
    seed: snap.seed,
    rulesVersion: g.rulesVersion,
    playedAt: Date.now(),
  })
  result.value = { score: snap.score, isBest, best: scores.best(g.id)?.score ?? snap.score }
}

async function share() {
  const g = game.value
  if (!g || !state.value) return
  const text = t.play.shareText(g.name, state.value.score, state.value.seed)
  try {
    if (navigator.share) {
      await navigator.share({ text })
      return
    }
    await navigator.clipboard.writeText(text)
    shareMessage.value = t.play.copied
  } catch {
    // 使用者取消分享或瀏覽器不允許：不用處理。
  }
}

function teardownRun() {
  clearCountdown()
  unsubscribe?.()
  unsubscribe = null
  if (run && !run.isOver) {
    quitBySelf = true
    run.end()
  }
  handle.value?.destroy()
  run = null
}

// 遊戲元件是按需載入的：若載入完成時已經在玩，補叫一次 start。
watch(handle, (h) => {
  if (h && state.value?.phase === 'playing') h.start(state.value.stage)
})

// 切到別的分頁就自動暫停。
const visibility = useDocumentVisibility()
watch(visibility, (v) => {
  if (v === 'hidden') run?.pause()
})

watch(() => route.params.id, setupRun, { immediate: true })
onUnmounted(teardownRun)
</script>

<template>
  <main v-if="!game">
    <h1>{{ t.play.notFound }}</h1>
    <RouterLink to="/">{{ t.play.backHome }}</RouterLink>
  </main>

  <main v-else-if="state">
    <header>
      <RouterLink to="/">{{ t.play.backHome }}</RouterLink>
      <h1>{{ game.name }}</h1>
      <p>{{ t.play.stage(state.stage) }}・{{ t.play.hearts(state.hearts, state.maxHearts) }}</p>
      <p>{{ t.play.score }} {{ state.score }}<span v-if="state.combo > 1">・{{ t.play.combo(state.combo) }}</span></p>
      <p>{{ t.play.seed }} {{ state.seed }}</p>
    </header>

    <section v-if="state.phase === 'idle'">
      <p>{{ game.rule }}</p>
      <button type="button" @click="startRun">{{ t.play.start }}</button>
    </section>

    <p v-if="state.phase === 'countdown'" aria-live="assertive">{{ t.play.countdown }} {{ countdown }}</p>

    <div v-if="state.phase === 'playing'">
      <button type="button" @click="run?.pause()">{{ t.play.pause }}</button>
    </div>
    <div v-if="state.phase === 'paused'">
      <p>{{ t.play.paused }}</p>
      <button type="button" @click="run?.resume()">{{ t.play.resume }}</button>
      <p>{{ t.play.quitHint }}</p>
      <RouterLink to="/">{{ t.play.quit }}</RouterLink>
    </div>

    <component
      :is="GameComponent"
      v-if="host && GameComponent && state.phase !== 'idle' && state.phase !== 'over'"
      ref="handle"
      :host="host"
    />

    <section v-if="state.phase === 'stage-clear'" aria-live="polite">
      <h2>{{ t.play.stageClear }}</h2>
      <button type="button" @click="openDraft">
        {{ state.offers.length ? t.play.draftTitle : t.play.nextStage(state.stage + 1) }}
      </button>
    </section>

    <section v-if="state.phase === 'drafting'">
      <h2>{{ t.play.draftTitle }}</h2>
      <p>{{ t.play.draftHint }}</p>
      <ul>
        <li v-for="id in state.offers" :key="id">
          <button type="button" @click="pick(id)">
            <strong>{{ perkInfo.get(id)?.name }}</strong>：{{ perkInfo.get(id)?.description }}
          </button>
        </li>
      </ul>
    </section>

    <section v-if="state.phase === 'over'" aria-live="polite">
      <h2>{{ t.play.over }}</h2>
      <p>{{ t.play.score }} {{ state.score }}</p>
      <p v-if="result?.isBest">{{ t.play.newBest }}</p>
      <p v-else-if="result">{{ t.play.best }} {{ result.best }}</p>
      <button type="button" @click="setupRun">{{ t.play.playAgain }}</button>
      <button type="button" @click="share">{{ t.play.share }}</button>
      <p v-if="shareMessage" role="status">{{ shareMessage }}</p>
      <RouterLink to="/">{{ t.play.backHome }}</RouterLink>
    </section>
  </main>
</template>
