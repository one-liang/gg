<script setup lang="ts">
// 對與錯的記號：跟平台圖示同一套 24×24 線條規格。平台圖示裡沒有打勾，所以在這裡自己畫。
withDefaults(defineProps<{ kind: 'check' | 'cross'; size?: number; stroke?: number }>(), {
  size: 24,
  stroke: 2.5,
})
</script>

<template>
  <svg
    aria-hidden="true"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    :stroke-width="stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
  >
    <path v-if="kind === 'check'" d="M5 12.5l4.5 4.5L19 7.5" />
    <path v-else d="M6.5 6.5l11 11M17.5 6.5l-11 11" />
  </svg>
</template>
