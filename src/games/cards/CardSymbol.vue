<script setup lang="ts">
// 牌面圖案：依 symbols.ts 的資料畫出實心圖形；細節線用牌面底色（--face）挖出來。
import { computed } from 'vue'
import type { Face } from './logic'
import { SYMBOLS } from './symbols'

const props = defineProps<{ face: Face }>()
const symbol = computed(() => SYMBOLS[props.face])
</script>

<template>
  <svg class="symbol" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <template v-for="(part, i) in symbol.parts" :key="i">
      <path
        v-if="part.kind === 'main'"
        :d="part.d"
        :fill="symbol.color"
        :fill-rule="part.evenodd ? 'evenodd' : undefined"
        :stroke="part.soft ? symbol.color : undefined"
        :stroke-width="part.soft ? 3 : undefined"
        stroke-linejoin="round"
      />
      <path
        v-else-if="part.kind === 'ray'"
        :d="part.d"
        fill="none"
        :stroke="symbol.color"
        stroke-width="4"
        stroke-linecap="round"
      />
      <path v-else-if="part.kind === 'dot'" :d="part.d" class="cut-fill" />
      <path v-else :d="part.d" class="cut-line" fill="none" stroke-width="2.6" stroke-linecap="round" />
    </template>
  </svg>
</template>

<style scoped>
.symbol {
  display: block;
  width: 100%;
  height: 100%;
  overflow: visible;
}

.cut-fill {
  fill: var(--face, #ffffff);
}

.cut-line {
  stroke: var(--face, #ffffff);
}
</style>
