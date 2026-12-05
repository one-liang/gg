<script setup lang="ts">
// 每款遊戲的封面：畫的是那款遊戲真正會出現的畫面元素。
// 顏色讀父層 [data-game] 的 --g / --g-strong / --g-soft。
import type { GameId } from '../core/game'

defineProps<{ id: GameId }>()
</script>

<template>
  <svg class="cover" viewBox="0 0 200 150" role="img" aria-hidden="true" preserveAspectRatio="xMidYMid slice">
    <rect width="200" height="150" fill="var(--g-soft)" />

    <!-- 疊高塔：越疊越窄的塔、正在移動的板子、被切掉的碎塊 -->
    <g v-if="id === 'stack'">
      <rect x="62" y="122" width="76" height="12" rx="2.5" fill="var(--g-strong)" />
      <rect x="62" y="108" width="76" height="12" rx="2.5" fill="var(--g)" />
      <rect x="66" y="94" width="70" height="12" rx="2.5" fill="var(--g-strong)" />
      <rect x="66" y="80" width="64" height="12" rx="2.5" fill="var(--g)" />
      <rect x="70" y="66" width="60" height="12" rx="2.5" fill="var(--g-strong)" />
      <rect x="72" y="52" width="54" height="12" rx="2.5" fill="var(--g)" />
      <rect x="96" y="26" width="54" height="12" rx="2.5" fill="#ffffff" stroke="var(--g-strong)" stroke-width="2.5" />
      <path d="M156 32h18M160 26h10M160 38h10" stroke="var(--g)" stroke-width="2.5" stroke-linecap="round" opacity="0.6" />
      <rect x="130" y="60" width="16" height="10" rx="2" fill="var(--g)" transform="rotate(28 138 65)" opacity="0.75" />
    </g>

    <!-- 火眼金睛：一格顏色稍微不同 -->
    <g v-else-if="id === 'eye'">
      <g fill="var(--g)">
        <rect x="46" y="17" width="23" height="23" rx="5" /><rect x="73" y="17" width="23" height="23" rx="5" /><rect x="100" y="17" width="23" height="23" rx="5" /><rect x="127" y="17" width="23" height="23" rx="5" />
        <rect x="46" y="44" width="23" height="23" rx="5" /><rect x="73" y="44" width="23" height="23" rx="5" /><rect x="127" y="44" width="23" height="23" rx="5" />
        <rect x="46" y="71" width="23" height="23" rx="5" /><rect x="73" y="71" width="23" height="23" rx="5" /><rect x="100" y="71" width="23" height="23" rx="5" /><rect x="127" y="71" width="23" height="23" rx="5" />
        <rect x="46" y="98" width="23" height="23" rx="5" /><rect x="73" y="98" width="23" height="23" rx="5" /><rect x="100" y="98" width="23" height="23" rx="5" /><rect x="127" y="98" width="23" height="23" rx="5" />
      </g>
      <rect x="100" y="44" width="23" height="23" rx="5" fill="var(--g)" opacity="0.72" />
      <rect x="96" y="40" width="31" height="31" rx="8" fill="none" stroke="var(--g-strong)" stroke-width="2.5" stroke-dasharray="5 4" />
    </g>

    <!-- 翻牌配對：一張背面、兩張相同的正面 -->
    <g v-else-if="id === 'cards'">
      <g transform="rotate(-12 64 80)">
        <rect x="40" y="42" width="48" height="66" rx="8" fill="var(--g)" />
        <path d="M48 52l32 46M58 52l22 32M48 66l22 32" stroke="#ffffff" stroke-width="2" opacity="0.35" />
      </g>
      <g>
        <rect x="76" y="36" width="48" height="66" rx="8" fill="#ffffff" stroke="var(--g)" stroke-width="2.5" />
        <circle cx="100" cy="69" r="12" fill="var(--g-strong)" />
      </g>
      <g transform="rotate(12 136 80)">
        <rect x="112" y="42" width="48" height="66" rx="8" fill="#ffffff" stroke="var(--g)" stroke-width="2.5" />
        <circle cx="136" cy="75" r="12" fill="var(--g-strong)" />
      </g>
      <path d="M90 120l7 7 14-14" stroke="var(--g-strong)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" />
    </g>

    <!-- 一氣呵成：一筆走過每一格的路線 -->
    <g v-else-if="id === 'path'">
      <g fill="#ffffff" stroke="var(--g)" stroke-width="1.5" opacity="0.9">
        <rect x="45" y="15" width="26" height="26" rx="5" /><rect x="74" y="15" width="26" height="26" rx="5" /><rect x="103" y="15" width="26" height="26" rx="5" /><rect x="132" y="15" width="26" height="26" rx="5" />
        <rect x="45" y="44" width="26" height="26" rx="5" /><rect x="74" y="44" width="26" height="26" rx="5" /><rect x="103" y="44" width="26" height="26" rx="5" /><rect x="132" y="44" width="26" height="26" rx="5" />
        <rect x="45" y="73" width="26" height="26" rx="5" /><rect x="103" y="73" width="26" height="26" rx="5" /><rect x="132" y="73" width="26" height="26" rx="5" />
        <rect x="45" y="102" width="26" height="26" rx="5" /><rect x="74" y="102" width="26" height="26" rx="5" /><rect x="103" y="102" width="26" height="26" rx="5" /><rect x="132" y="102" width="26" height="26" rx="5" />
      </g>
      <rect x="74" y="73" width="26" height="26" rx="5" fill="var(--g-strong)" opacity="0.85" />
      <path d="M58 115V86V57V28H87H116H145V57H116V86H145V115H116H87" stroke="var(--g)" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="58" cy="115" r="7" fill="var(--g-strong)" />
      <circle cx="87" cy="115" r="5" fill="#ffffff" stroke="var(--g-strong)" stroke-width="3" />
    </g>

    <!-- 神機妙算：算式卡加上對錯兩顆鈕 -->
    <g v-else-if="id === 'math'">
      <rect x="38" y="22" width="124" height="66" rx="12" fill="#ffffff" />
      <text x="100" y="65" text-anchor="middle" font-family="Rubik Variable, sans-serif" font-size="27" font-weight="700" fill="var(--g-strong)">7 × 6 = 42</text>
      <circle cx="74" cy="114" r="18" fill="var(--g-strong)" />
      <path d="M66 114l6 6 11-12" stroke="#ffffff" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round" />
      <circle cx="126" cy="114" r="18" fill="#ffffff" stroke="var(--g)" stroke-width="2.5" />
      <path d="M119 107l14 14M133 107l-14 14" stroke="var(--g)" stroke-width="4" stroke-linecap="round" />
    </g>

    <!-- 眼明手快：大小不一的目標、炸彈、點擊波紋 -->
    <g v-else>
      <circle cx="62" cy="52" r="22" fill="var(--g)" />
      <circle cx="62" cy="52" r="30" fill="none" stroke="var(--g)" stroke-width="2" opacity="0.4" />
      <circle cx="138" cy="44" r="13" fill="var(--g)" />
      <circle cx="120" cy="104" r="17" fill="var(--g)" />
      <circle cx="120" cy="104" r="8" fill="#ffffff" opacity="0.5" />
      <g>
        <circle cx="70" cy="110" r="15" fill="#2b2118" />
        <path d="M78 98c4-6 9-7 13-5" stroke="#2b2118" stroke-width="3" fill="none" stroke-linecap="round" />
        <circle cx="93" cy="93" r="3" fill="var(--g)" />
      </g>
      <circle cx="160" cy="88" r="7" fill="var(--g)" opacity="0.8" />
      <path d="M150 64l6 -6M162 70l8 -2M146 52l-2 -8" stroke="var(--g-strong)" stroke-width="3" stroke-linecap="round" />
    </g>
  </svg>
</template>

<style scoped>
.cover {
  display: block;
  width: 100%;
  height: 100%;
}
</style>
