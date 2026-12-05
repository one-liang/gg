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
    <path v-else-if="name === 'heart'" d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7.2a4.3 4.3 0 0 1 7.5 2.6C19.5 15.4 12 20 12 20z" />
    <g v-else-if="name === 'clock'"><circle cx="12" cy="13" r="7.5" /><path d="M12 9.5V13l2.5 2" /><path d="M9.5 3h5" /></g>
    <path v-else-if="name === 'shield'" d="M12 3.5 5 6v5.5c0 4.3 3 7.4 7 9 4-1.6 7-4.7 7-9V6z" />
    <g v-else-if="name === 'eye'"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z" /><circle cx="12" cy="12" r="3" /></g>
    <g v-else-if="name === 'skip'"><path d="M5 5.5v13l8.5-6.5z" /><path d="M18 5.5v13" /></g>
    <g v-else-if="name === 'widen'"><path d="M3 12h18" /><path d="m7 8-4 4 4 4" /><path d="m17 8 4 4-4 4" /></g>
    <g v-else-if="name === 'slow'"><circle cx="12" cy="12" r="8" /><path d="M12 7.5V12h3.5" /><path d="M4 4l2 2" /></g>
    <g v-else-if="name === 'double'"><path d="m4 8 6 8" /><path d="m10 8-6 8" /><path d="M14 9.5a2.5 2.5 0 1 1 4.6 1.4L14 16h5" /></g>
    <g v-else-if="name === 'link'"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></g>
    <g v-else-if="name === 'target'"><circle cx="12" cy="12" r="8.5" /><circle cx="12" cy="12" r="4.5" /><circle cx="12" cy="12" r="0.8" fill="currentColor" /></g>
    <g v-else-if="name === 'plus'"><path d="M12 5v14" /><path d="M5 12h14" /></g>
    <path v-else-if="name === 'flame'" d="M12 21c-3.6 0-6-2.4-6-5.7 0-3.6 3.2-5.3 3.6-9.3 2.4 1.4 3.4 3.4 3.4 5 1-.6 1.6-1.8 1.8-3 1.9 1.6 3.2 4.3 3.2 7.1 0 3.4-2.4 5.9-6 5.9z" />
    <g v-else-if="name === 'undo'"><path d="M9 14 4 9l5-5" /><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" /></g>
    <g v-else-if="name === 'snow'"><path d="M12 3v18" /><path d="M4.2 7.5l15.6 9" /><path d="M19.8 7.5l-15.6 9" /><path d="m9.5 4.5 2.5 2 2.5-2" /><path d="m9.5 19.5 2.5-2 2.5 2" /></g>
    <g v-else-if="name === 'half'"><circle cx="12" cy="12" r="8.5" /><path d="M12 3.5v17" /><path d="M12 7l4.5-2.2M12 11.5l7.5-2M12 16l7-.8" /></g>
    <g v-else-if="name === 'aim'"><circle cx="12" cy="12" r="7" /><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4" /></g>
    <g v-else-if="name === 'cards'"><rect x="3.5" y="6" width="10" height="14" rx="2" /><path d="M9 4.5 10.2 4a2 2 0 0 1 2.5 1.1l4.6 11a2 2 0 0 1-1.1 2.6l-2.2.9" /></g>
    <g v-else-if="name === 'trophy'"><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 3.5M16 6h3a3 3 0 0 1-3 3.5" /><path d="M12 13v4" /><path d="M8.5 20h7" /></g>
    <path v-else d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z" />
  </svg>
</template>
