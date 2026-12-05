<script setup lang="ts">
// 佔位玩法：用按鈕模擬遊戲事件，證明平台的關卡、心、強化卡與結算都接得起來。
import { ref } from 'vue'
import type { GameHandle, GameHost } from '../core/game'

const props = defineProps<{ host: GameHost }>()
const running = ref(false)
const stage = ref(1)

function score() {
  props.host.report({ type: 'hit' })
  props.host.report({ type: 'score', points: 10 + props.host.run.snapshot.combo })
  props.host.sound.play('tap')
}

function miss() {
  props.host.report({ type: 'miss' })
}

function loseHeart() {
  props.host.sound.play('fail')
  props.host.report({ type: 'heart-lost', reason: 'placeholder' })
}

function clear() {
  props.host.report({ type: 'stage-clear' })
}

defineExpose<GameHandle>({
  start(n) {
    stage.value = n
    running.value = true
  },
  pause() {
    running.value = false
  },
  resume() {
    running.value = true
  },
  destroy() {
    running.value = false
  },
})
</script>

<template>
  <section aria-label="佔位玩法">
    <p>佔位玩法・{{ host.gameId }}・第 {{ stage }} 關・{{ running ? '進行中' : '停止' }}</p>
    <button type="button" :disabled="!running" @click="score">得分</button>
    <button type="button" :disabled="!running" @click="miss">失誤（不扣心）</button>
    <button type="button" :disabled="!running" @click="loseHeart">扣一顆心</button>
    <button type="button" :disabled="!running" @click="clear">過關</button>
  </section>
</template>
