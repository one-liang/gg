<script setup lang="ts">
// 自繪的線條圖示：同一個筆畫粗細、同一個 24×24 網格。
import type { IconName } from './icons'

withDefaults(defineProps<{ name: IconName; size?: number; stroke?: number }>(), {
  size: 24,
  stroke: 2,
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
    <path v-if="name === 'back'" d="M15 5l-7 7 7 7" />
    <g v-else-if="name === 'pause'"><path d="M9 5v14" /><path d="M15 5v14" /></g>
    <path v-else-if="name === 'play'" d="M8 5.5v13l10.5-6.5z" />
    <g v-else-if="name === 'sound'"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="M15.5 9a4 4 0 0 1 0 6" /><path d="M18.5 6a8 8 0 0 1 0 12" /></g>
    <g v-else-if="name === 'mute'"><path d="M11 5 6 9H3v6h3l5 4z" /><path d="m16 9 5 6" /><path d="m21 9-5 6" /></g>
    <g v-else-if="name === 'share'"><path d="M12 15V3" /><path d="m7 8 5-5 5 5" /><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" /></g>
    <g v-else-if="name === 'close'"><path d="M6 6l12 12" /><path d="M18 6 6 18" /></g>
    <g v-else-if="name === 'retry'"><path d="M4 12a8 8 0 1 0 2.4-5.7" /><path d="M4 4v4.5h4.5" /></g>
    <g v-else-if="name === 'grid'"><rect x="4" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" /><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" /><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.5" /></g>
    <g v-else-if="name === 'clock'"><circle cx="12" cy="13" r="7.5" /><path d="M12 9.5V13l2.5 2" /><path d="M9.5 3h5" /></g>
    <g v-else-if="name === 'trophy'"><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 3.5M16 6h3a3 3 0 0 1-3 3.5" /><path d="M12 13v4" /><path d="M8.5 20h7" /></g>
  </svg>
</template>
