<script setup lang="ts">
// 遊戲頁：串起 Run、遊戲元件、說明、倒數、暫停、過關選卡與結算。
import { useDocumentVisibility } from '@vueuse/core'
import { gsap } from 'gsap'
import { computed, defineAsyncComponent, onUnmounted, ref, shallowRef, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import GameCover from '../components/GameCover.vue'
import HeartMeter from '../components/HeartMeter.vue'
import Icon from '../components/Icon.vue'
import PerkDraft from '../components/PerkDraft.vue'
import ResultPanel from '../components/ResultPanel.vue'
import { perkIcon } from '../components/perkIcons'
import { useGsap } from '../composables/useGsap'
import { createGameHost, type GameHandle, type GameHost, type PerkDefinition } from '../core/game'
import { getGame } from '../core/registry'
import { normalizeSeedCode, randomSeedCode } from '../core/rng'
import { Run, type RunEvent, type RunPhase, type RunSnapshot } from '../core/run'
import { t } from '../i18n/zh-Hant'
import { useScoresStore } from '../stores/scores'
import { getSound, useSettingsStore } from '../stores/settings'

const COUNTDOWN_SECONDS = 3
const CLEAR_PAUSE_MS = 900

const route = useRoute()
const settings = useSettingsStore()
const scores = useScoresStore()
const sound = getSound()

const game = computed(() => getGame(String(route.params.id)))
const GameComponent = computed(() => (game.value ? defineAsyncComponent(game.value.load) : null))

const shell = ref<HTMLElement | null>(null)
const scoreEl = ref<HTMLElement | null>(null)
const countEl = ref<HTMLElement | null>(null)
const handle = ref<GameHandle | null>(null)
const state = shallowRef<RunSnapshot | null>(null)
const host = shallowRef<GameHost | null>(null)
const countdown = ref(COUNTDOWN_SECONDS)
const result = ref<{ score: number; isBest: boolean; best: number } | null>(null)
const shareMessage = ref('')
/** 每開一局加一，當作遊戲元件的 key：再來一局時重新掛載，不會沿用上一局的畫面。 */
const runId = ref(0)
const { run: animate } = useGsap(shell)

let run: Run | null = null
/** 遊戲元件已經 start() 過的關卡；用來分辨「恢復」和「這關還沒開始」。 */
let startedStage = 0
let unsubscribe: (() => void) | null = null
let countdownTimer: ReturnType<typeof setInterval> | null = null
let clearTimer: ReturnType<typeof setTimeout> | null = null
let quitBySelf = false

const perkInfo = computed(() => new Map(game.value?.perks.map((p) => [p.id, p]) ?? []))
const offers = computed<PerkDefinition[]>(() =>
  (state.value?.offers ?? []).map((id) => perkInfo.value.get(id)).filter((p): p is PerkDefinition => !!p),
)
const stacks = computed<Record<string, number>>(() =>
  Object.fromEntries((state.value?.active ?? []).map((a) => [a.id, a.stacks])),
)
const pickSummary = computed(() => {
  const counts = new Map<string, number>()
  for (const id of state.value?.picks ?? []) counts.set(id, (counts.get(id) ?? 0) + 1)
  return [...counts].map(([id, count]) => ({
    id,
    count,
    name: perkInfo.value.get(id)?.name ?? id,
    icon: perkIcon(id),
  }))
})
const best = computed(() => (game.value ? scores.best(game.value.id)?.score : undefined))
const plays = computed(() => (game.value ? scores.plays(game.value.id) : 0))
const phase = computed(() => state.value?.phase ?? 'idle')
const showGame = computed(() => !!host.value && !!GameComponent.value && phase.value !== 'idle')

function setupRun(useQuerySeed = true) {
  teardownRun()
  const g = game.value
  if (!g) return
  const fromQuery =
    useQuerySeed && typeof route.query.seed === 'string' ? normalizeSeedCode(route.query.seed) : null
  run = new Run({ seed: fromQuery ?? randomSeedCode(), perks: g.perks })
  runId.value += 1
  startedStage = 0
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
  if (event.type === 'stage-clear') {
    sound.play('stageClear')
    clearTimer = setTimeout(() => {
      if (run?.snapshot.phase === 'stage-clear') run.openDraft()
    }, CLEAR_PAUSE_MS)
  }
  if (event.type === 'perk') sound.play('perk')
  if (event.type === 'heart' && (event.delta ?? 0) < 0) sound.play('fail')
  if (event.type !== 'phase') return
  const now = snapshot.phase
  if (now === 'playing') startOrResume(snapshot.stage, previous === 'paused')
  else if (now === 'paused') handle.value?.pause()
  else if (now === 'over') finish()
}

// 暫停前遊戲元件可能還沒載入完：那時這關根本沒開始，恢復時要改叫 start()
function startOrResume(stage: number, fromPause: boolean) {
  const h = handle.value
  if (!h) return
  if (fromPause && startedStage === stage) {
    h.resume()
    return
  }
  startedStage = stage
  h.start(stage)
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

function playAgain() {
  setupRun(false)
  startRun()
}

function clearCountdown() {
  if (countdownTimer) clearInterval(countdownTimer)
  countdownTimer = null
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
  const { isBest: storedBest } = scores.add({
    gameId: g.id,
    score: snap.score,
    durationMs: Math.round(snap.elapsedMs),
    seed: snap.seed,
    rulesVersion: g.rulesVersion,
    playedAt: Date.now(),
  })
  // 0 分照樣存檔，但不值得慶祝「新紀錄」
  const isBest = storedBest && snap.score > 0
  if (isBest) sound.play('success')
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
  if (clearTimer) clearTimeout(clearTimer)
  clearTimer = null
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
  if (h && state.value?.phase === 'playing' && startedStage !== state.value.stage) startOrResume(state.value.stage, false)
})

// 分數變動時跳一下。
watch(
  () => state.value?.score,
  (now, before) => {
    if (settings.reducedMotion || before === undefined || now === undefined || now <= before) return
    const el = scoreEl.value
    if (el) animate(() => gsap.fromTo(el, { scale: 1.25 }, { scale: 1, duration: 0.4, ease: 'back.out(3)' }))
  },
)

// 倒數數字每換一次就彈出來。
watch(countdown, () => {
  if (settings.reducedMotion) return
  const el = countEl.value
  if (el) animate(() => gsap.fromTo(el, { scale: 1.8, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'expo.out' }))
})

// 切到別的分頁就自動暫停。
const visibility = useDocumentVisibility()
watch(visibility, (v) => {
  if (v === 'hidden') run?.pause()
})

// 換遊戲或換本局編號（例如在同一頁打開別人分享的連結）都重新開一局
watch([() => route.params.id, () => route.query.seed], () => setupRun(), { immediate: true })
onUnmounted(teardownRun)
</script>

<template>
  <main v-if="!game" class="missing">
    <h1>{{ t.play.notFound }}</h1>
    <RouterLink to="/" class="btn btn-secondary">{{ t.play.backHome }}</RouterLink>
  </main>

  <div v-else-if="state" class="play-page" :data-game="game.id">
    <div ref="shell" class="play">
      <header class="bar">
        <RouterLink to="/" class="icon-btn" :aria-label="t.play.backLabel">
          <Icon name="back" />
        </RouterLink>
        <div class="title">
          <span class="name">{{ game.name }}</span>
          <span v-if="phase !== 'idle'" class="stage">{{ t.play.stage(state.stage) }}</span>
        </div>
        <button
          v-if="phase === 'playing'"
          type="button"
          class="icon-btn"
          :aria-label="t.play.pauseLabel"
          @click="run?.pause()"
        >
          <Icon name="pause" />
        </button>
        <span v-else class="bar-spacer" aria-hidden="true"></span>
      </header>

      <div v-if="phase !== 'idle'" class="hud">
        <HeartMeter :hearts="state.hearts" :max="state.maxHearts" :reduced-motion="settings.reducedMotion" />
        <div class="score" aria-live="polite">
          <span v-if="state.combo > 1" class="combo">{{ t.play.combo(state.combo) }}</span>
          <span class="score-label">{{ t.play.score }}</span>
          <span ref="scoreEl" class="score-value num">{{ state.score }}</span>
        </div>
      </div>

      <div class="arena">
        <component :is="GameComponent" v-if="showGame" :key="runId" ref="handle" class="game" :host="host" />

        <section v-if="phase === 'idle'" class="intro" aria-labelledby="intro-title">
          <div class="intro-cover"><GameCover :id="game.id" /></div>
          <h1 id="intro-title">{{ game.name }}</h1>
          <p class="pill">{{ t.skills[game.skill] }}</p>
          <p class="rule">{{ game.rule }}</p>

          <div class="pool">
            <h2>{{ t.play.perkPool }}</h2>
            <ul>
              <li v-for="p in game.perks" :key="p.id">
                <Icon :name="perkIcon(p.id)" :size="16" />
                {{ p.name }}
              </li>
            </ul>
          </div>

          <p class="record">
            <span>{{ t.play.yourBest }}</span>
            <span v-if="best !== undefined" class="num">{{ best }}</span>
            <span v-else>{{ t.play.notPlayed }}</span>
            <span v-if="plays" class="sep">・{{ t.home.plays(plays) }}</span>
          </p>

          <button type="button" class="btn btn-primary start" @click="startRun">
            <Icon name="play" :size="20" />
            {{ t.play.start }}
          </button>
          <p class="seed">
            {{ t.play.seed }} <span class="num">{{ state.seed }}</span>
            <span class="seed-hint">{{ t.play.seedHint }}</span>
          </p>
        </section>

        <div v-if="phase === 'countdown'" class="overlay countdown" aria-live="assertive">
          <span class="visually-hidden">{{ t.play.countdown }}</span>
          <span ref="countEl" class="count num">{{ countdown }}</span>
        </div>

        <div v-if="phase === 'stage-clear'" class="overlay clear" aria-live="polite">
          <span class="clear-badge"><Icon name="trophy" :size="28" /></span>
          <p class="clear-text">{{ t.play.stageCleared(state.stage) }}</p>
        </div>

        <div v-if="phase === 'paused'" class="overlay paused" role="dialog" aria-modal="true" aria-labelledby="pause-title">
          <div class="pause-card">
            <h2 id="pause-title">{{ t.play.paused }}</h2>
            <button type="button" class="btn btn-primary" @click="run?.resume()">
              <Icon name="play" :size="20" />
              {{ t.play.resume }}
            </button>
            <RouterLink to="/" class="btn btn-secondary">{{ t.play.quit }}</RouterLink>
            <p class="hint">{{ t.play.quitHint }}</p>
          </div>
        </div>

        <PerkDraft
          v-if="phase === 'drafting'"
          :key="state.stage"
          :stage="state.stage"
          :offers="offers"
          :stacks="stacks"
          :reduced-motion="settings.reducedMotion"
          @pick="pick"
        />
      </div>

      <ResultPanel
        v-if="phase === 'over' && result"
        :game-name="game.name"
        :score="result.score"
        :best="result.best"
        :is-best="result.isBest"
        :stage="state.stage"
        :elapsed-ms="state.elapsedMs"
        :seed="state.seed"
        :picks="pickSummary"
        :share-message="shareMessage"
        :reduced-motion="settings.reducedMotion"
        @again="playAgain"
        @share="share"
      />
    </div>
  </div>
</template>

<style scoped>
.missing {
  display: grid;
  place-items: center;
  gap: var(--sp-16);
  min-height: 100dvh;
  padding: var(--sp-24);
  text-align: center;
}

/* 包住遊戲欄位的整頁；桌機時鋪上這款遊戲的淺色，像遊戲的開場畫面 */
.play-page {
  display: flow-root;
  min-height: 100dvh;
}

.play {
  position: relative;
  display: flex;
  flex-direction: column;
  width: 100%;
  max-width: 560px;
  height: 100dvh;
  margin: 0 auto;
  padding-top: env(safe-area-inset-top);
  overflow: hidden;
  background: var(--ground);
}

.bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-8);
  padding: var(--sp-8) var(--sp-8) 0;
}

.bar-spacer {
  width: var(--tap);
}

.title {
  display: flex;
  align-items: baseline;
  gap: var(--sp-8);
  min-width: 0;
}

.name {
  font-size: var(--fs-17);
  font-weight: 900;
}

.stage {
  font-size: var(--fs-13);
  font-weight: 700;
  color: var(--g-strong);
}

.hud {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: var(--sp-4) var(--sp-16) var(--sp-8);
}

.score {
  display: flex;
  align-items: baseline;
  gap: var(--sp-8);
}

.score-label {
  font-size: var(--fs-13);
  color: var(--ink-3);
}

.score-value {
  display: inline-block;
  min-width: 2ch;
  font-size: var(--fs-32);
  font-weight: 700;
  line-height: 1;
  text-align: right;
  transform-origin: 100% 60%;
}

.combo {
  padding: 2px var(--sp-8);
  border-radius: var(--r-pill);
  background: var(--g-soft);
  color: var(--g-strong);
  font-size: var(--fs-12);
  font-weight: 700;
}

.arena {
  position: relative;
  flex: 1;
  min-height: 0;
}

.game {
  position: absolute;
  inset: 0;
}

.intro {
  position: absolute;
  inset: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-12);
  padding: var(--sp-8) var(--sp-20) calc(env(safe-area-inset-bottom) + var(--sp-24));
  text-align: center;
}

.intro-cover {
  width: 100%;
  max-width: 340px;
  aspect-ratio: 4 / 3;
  border-radius: var(--r-24);
  overflow: hidden;
  box-shadow: var(--shadow-1);
}

.intro h1 {
  margin-top: var(--sp-8);
  font-size: var(--fs-32);
  font-weight: 900;
}

.pill {
  padding: 2px var(--sp-12);
  border-radius: var(--r-pill);
  background: var(--g-soft);
  color: var(--g-strong);
  font-size: var(--fs-13);
  font-weight: 700;
}

.rule {
  max-width: 34em;
  font-size: var(--fs-15);
  color: var(--ink-2);
}

.pool {
  width: 100%;
  max-width: 34em;
  padding: var(--sp-12) var(--sp-16);
  border-radius: var(--r-16);
  background: var(--surface);
  box-shadow: inset 0 0 0 1.5px var(--line);
}

.pool h2 {
  font-size: var(--fs-13);
  font-weight: 700;
  color: var(--ink-3);
  margin-bottom: var(--sp-8);
}

.pool ul {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px;
  margin: 0;
  padding: 0;
  list-style: none;
}

.pool li {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 10px;
  border-radius: var(--r-pill);
  background: var(--g-soft);
  color: var(--g-strong);
  font-size: var(--fs-13);
  font-weight: 700;
}

.record {
  display: flex;
  gap: var(--sp-8);
  align-items: baseline;
  font-size: var(--fs-15);
  color: var(--ink-3);
}

.record .num {
  font-size: var(--fs-20);
  font-weight: 700;
  color: var(--ink);
}

.start {
  width: 100%;
  max-width: 340px;
  min-height: 56px;
  font-size: var(--fs-20);
}

.seed {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: var(--fs-13);
  color: var(--ink-3);
}

.seed .num {
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--ink-2);
}

.seed-hint {
  font-size: var(--fs-12);
  color: var(--ink-4);
}

.overlay {
  position: absolute;
  inset: 0;
  z-index: 10;
  display: grid;
  place-items: center;
}

.countdown {
  background: rgb(247 247 251 / 0.72);
}

.count {
  font-size: 7rem;
  font-weight: 800;
  line-height: 1;
  color: var(--g-strong);
}

.clear {
  align-content: center;
  gap: var(--sp-8);
  background: rgb(247 247 251 / 0.6);
}

.clear-badge {
  display: grid;
  place-items: center;
  width: 64px;
  height: 64px;
  margin: 0 auto;
  border-radius: 50%;
  background: var(--g-strong);
  color: #ffffff;
  box-shadow: 0 12px 28px -12px var(--g-strong);
}

.clear-text {
  font-size: var(--fs-24);
  font-weight: 900;
}

.paused {
  background: rgb(15 23 42 / 0.45);
  padding: var(--sp-20);
}

.pause-card {
  display: flex;
  flex-direction: column;
  gap: var(--sp-12);
  width: 100%;
  max-width: 320px;
  padding: var(--sp-24);
  border-radius: var(--r-24);
  background: var(--surface);
  box-shadow: var(--shadow-3);
  text-align: center;
}

.pause-card h2 {
  font-size: var(--fs-24);
  font-weight: 900;
}

.hint {
  font-size: var(--fs-13);
  color: var(--ink-3);
}

@media (min-width: 720px) {
  .play-page {
    background: var(--g-soft);
  }

  /* 桌機：置中的直式欄位，上下留白，不貼齊視窗邊緣 */
  .play {
    height: min(calc(100dvh - 48px), 920px);
    /* 只設上邊距：下方自然留出同樣的空間，整頁不會多出捲軸 */
    margin-top: max(24px, calc((100dvh - 920px) / 2));
    border-radius: var(--r-24);
    box-shadow: var(--shadow-2);
  }
}
</style>
