<script setup lang="ts">
// 佔位元件：正式的玩法之後再做。先證明平台與遊戲之間的接線是通的。
import { ref } from 'vue'
import PlaceholderGame from '../../components/PlaceholderGame.vue'
import type { GameHandle, GameHost } from '../../core/game'

defineProps<{ host: GameHost }>()
const inner = ref<GameHandle | null>(null)

defineExpose<GameHandle>({
  start: (stage) => inner.value?.start(stage),
  pause: () => inner.value?.pause(),
  resume: () => inner.value?.resume(),
  destroy: () => inner.value?.destroy(),
})
</script>

<template>
  <PlaceholderGame ref="inner" :host="host" />
</template>
