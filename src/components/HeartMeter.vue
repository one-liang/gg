<script setup lang="ts">
// 三顆心：扣心時那顆心彈一下再變空，整排輕微震動。
import { gsap } from 'gsap'
import { ref, watch } from 'vue'
import { useGsap } from '../composables/useGsap'
import { t } from '../i18n/zh-Hant'

const props = defineProps<{ hearts: number; max: number; reducedMotion?: boolean }>()
const root = ref<HTMLElement | null>(null)
const { run } = useGsap(root)

watch(
  () => props.hearts,
  (now, before) => {
    if (props.reducedMotion || before === undefined) return
    const el = root.value
    if (!el) return
    const slots = el.querySelectorAll<HTMLElement>('.heart')
    if (now < before) {
      const lost = slots[now]
      run(() => {
        gsap.fromTo(el, { x: 0 }, { keyframes: { x: [0, -6, 6, -4, 4, 0] }, duration: 0.4, ease: 'none' })
        if (lost) gsap.fromTo(lost, { scale: 1.35 }, { scale: 1, duration: 0.45, ease: 'back.out(3)' })
      })
    } else if (now > before) {
      const gained = slots[now - 1]
      if (gained) run(() => gsap.fromTo(gained, { scale: 0.4 }, { scale: 1, duration: 0.5, ease: 'back.out(2.5)' }))
    }
  },
)
</script>

<template>
  <div ref="root" class="hearts" role="img" :aria-label="t.play.heartsLabel(hearts)">
    <svg
      v-for="i in max"
      :key="i"
      class="heart"
      :class="{ empty: i > hearts }"
      viewBox="0 0 24 24"
      width="26"
      height="26"
      aria-hidden="true"
    >
      <path d="M12 20.5s-8-4.9-8-10.9A4.6 4.6 0 0 1 12 6.8a4.6 4.6 0 0 1 8 2.8c0 6-8 10.9-8 10.9z" />
    </svg>
  </div>
</template>

<style scoped>
.hearts {
  display: inline-flex;
  gap: 2px;
}

.heart {
  fill: #e5484d;
  stroke: #e5484d;
  stroke-width: 1.5;
  transition:
    fill var(--dur-2) var(--ease-out),
    stroke var(--dur-2) var(--ease-out);
}

.heart.empty {
  fill: transparent;
  stroke: var(--line-strong);
}
</style>
