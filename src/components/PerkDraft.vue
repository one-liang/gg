<script setup lang="ts">
// 招牌互動：三張強化卡從牌堆發出、翻成正面；選一張後，沒選的兩張翻回去收走。
import { gsap } from 'gsap'
import { computed, onMounted, ref } from 'vue'
import type { PerkDefinition } from '../core/game'
import { useGsap } from '../composables/useGsap'
import { t } from '../i18n/zh-Hant'
import Icon from './Icon.vue'
import { perkIcon } from './perkIcons'

const props = defineProps<{
  stage: number
  offers: PerkDefinition[]
  stacks: Record<string, number>
  reducedMotion?: boolean
}>()
const emit = defineEmits<{ pick: [id: string] }>()

const root = ref<HTMLElement | null>(null)
const ready = ref(false)
const picked = ref<string | null>(null)
const { run } = useGsap(root)

const cards = computed(() =>
  props.offers.map((p) => ({
    ...p,
    icon: perkIcon(p.id),
    owned: props.stacks[p.id] ?? 0,
  })),
)

onMounted(() => {
  const el = root.value
  if (!el) return
  const hand = el.querySelectorAll<HTMLElement>('.perk')
  const inners = el.querySelectorAll<HTMLElement>('.inner')
  if (props.reducedMotion) {
    ready.value = true
    return
  }
  run(() => {
    gsap.set(inners, { rotationY: 180 })
    const tl = gsap.timeline({ onComplete: () => void (ready.value = true) })
    tl.from(el.querySelector('.scrim'), { opacity: 0, duration: 0.3, ease: 'power1.out' })
      .from(el.querySelector('.head'), { y: 12, opacity: 0, duration: 0.4, ease: 'expo.out' }, '<0.05')
      .from(
        hand,
        {
          y: 260,
          rotation: (i: number) => [-16, 0, 16][i] ?? 0,
          scale: 0.6,
          opacity: 0,
          duration: 0.6,
          ease: 'expo.out',
          stagger: 0.08,
        },
        '<0.1',
      )
      .to(inners, { rotationY: 0, duration: 0.55, ease: 'back.out(1.6)', stagger: 0.1 }, '-=0.3')
  })
})

function choose(id: string) {
  if (!ready.value || picked.value) return
  picked.value = id
  const el = root.value
  if (!el || props.reducedMotion) {
    emit('pick', id)
    return
  }
  const hand = Array.from(el.querySelectorAll<HTMLElement>('.perk'))
  const mine = hand.find((c) => c.dataset.id === id)
  const others = hand.filter((c) => c !== mine)
  run(() => {
    // GSAP 會在這個元件的動畫 context 裡執行 onComplete；若在裡面直接 emit，
    // 遊戲的 start() 建立的動畫會被記進這裡，選卡畫面關掉時跟著被還原。所以延到下一個 microtask。
    const tl = gsap.timeline({ onComplete: () => queueMicrotask(() => emit('pick', id)) })
    tl.to(mine ?? [], { y: -18, scale: 1.08, duration: 0.35, ease: 'back.out(2.2)' })
      .to(others.map((c) => c.querySelector('.inner')), { rotationY: 180, duration: 0.35, ease: 'power2.inOut' }, '<')
      .to(others, { y: 240, opacity: 0, duration: 0.35, ease: 'power2.in', stagger: 0.05 }, '>-0.05')
      .to(mine ?? [], { y: -60, scale: 0.85, opacity: 0, duration: 0.35, ease: 'power2.in' }, '>0.15')
      .to(el.querySelector('.scrim'), { opacity: 0, duration: 0.25 }, '<')
  })
}
</script>

<template>
  <div ref="root" class="draft" role="dialog" aria-modal="true" aria-labelledby="draft-title">
    <div class="scrim" aria-hidden="true"></div>
    <div class="panel">
      <div class="head">
        <h2 id="draft-title">{{ t.play.draftTitle }}</h2>
        <p>{{ t.play.draftStatus(stage) }}</p>
      </div>
      <div class="hand">
        <button
          v-for="card in cards"
          :key="card.id"
          type="button"
          class="perk"
          :data-id="card.id"
          :disabled="!ready && !reducedMotion"
          :aria-label="`${card.name}：${card.description}`"
          @click="choose(card.id)"
        >
          <span class="inner">
            <span class="face front">
              <span class="art">
                <span class="badge"><Icon :name="card.icon" :size="24" /></span>
                <span v-if="card.owned" class="owned">{{ t.play.perkStacks(card.owned + 1) }}</span>
              </span>
              <span class="copy">
                <span class="name">{{ card.name }}</span>
                <span class="desc">{{ card.description }}</span>
              </span>
            </span>
            <span class="face back" aria-hidden="true">
              <span class="back-mark num">PK</span>
            </span>
          </span>
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.draft {
  position: absolute;
  inset: 0;
  z-index: 20;
  display: grid;
  place-items: center;
  padding: var(--sp-16);
}

.scrim {
  position: absolute;
  inset: 0;
  background: rgb(15 23 42 / 0.7);
  backdrop-filter: blur(3px);
}

.panel {
  position: relative;
  width: 100%;
  max-width: 560px;
  display: flex;
  flex-direction: column;
  gap: var(--sp-20);
}

.head {
  text-align: center;
  color: #ffffff;
}

.head h2 {
  font-size: var(--fs-24);
  font-weight: 900;
}

.head p {
  font-size: var(--fs-15);
  color: #e2e8f0;
}

.hand {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: var(--sp-12);
}

.perk {
  position: relative;
  aspect-ratio: 5 / 8;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
  perspective: 900px;
  border-radius: var(--r-16);
}

.perk:disabled {
  cursor: default;
}

.inner {
  position: relative;
  display: block;
  width: 100%;
  height: 100%;
  transform-style: preserve-3d;
}

.face {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  border-radius: var(--r-16);
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
  box-shadow: var(--shadow-3);
}

/* 正面跟背面是同一張牌：上半是遊戲色的條紋圖框，下半是牌名和效果 */
.front {
  overflow: hidden;
  background: var(--surface);
  color: var(--ink);
  text-align: center;
  transition: box-shadow var(--dur-2) var(--ease-out);
}

.art {
  position: relative;
  display: grid;
  place-items: center;
  width: 100%;
  padding: var(--sp-12) 0;
  background:
    repeating-linear-gradient(45deg, rgb(255 255 255 / 0.18) 0 6px, transparent 6px 14px),
    var(--g);
}

.copy {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: var(--sp-4);
  padding: var(--sp-8) var(--sp-8) var(--sp-12);
}

.perk:not(:disabled):hover .front {
  box-shadow: 0 0 0 3px var(--g), var(--shadow-3);
}

.badge {
  display: grid;
  place-items: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: var(--surface);
  color: var(--g-strong);
  box-shadow: 0 4px 10px -4px rgb(15 23 42 / 0.35);
}

.name {
  font-size: var(--fs-17);
  font-weight: 900;
  line-height: 1.3;
}

.desc {
  font-size: var(--fs-13);
  line-height: 1.55;
  color: var(--ink-2);
}

.owned {
  position: absolute;
  top: 6px;
  right: 6px;
  padding: 0 6px;
  border-radius: var(--r-pill);
  background: var(--surface);
  color: var(--g-strong);
  font-size: var(--fs-12);
  font-weight: 700;
  line-height: 1.6;
}

.back {
  justify-content: center;
  transform: rotateY(180deg);
  background:
    repeating-linear-gradient(45deg, rgb(255 255 255 / 0.14) 0 6px, transparent 6px 14px),
    var(--g-strong);
}

.back-mark {
  font-size: var(--fs-32);
  font-weight: 800;
  color: rgb(255 255 255 / 0.9);
  letter-spacing: -0.02em;
}

@media (min-width: 720px) {
  .hand {
    gap: var(--sp-20);
  }

  .art {
    padding: var(--sp-20) 0;
  }

  .badge {
    width: 56px;
    height: 56px;
  }

  .copy {
    gap: var(--sp-8);
    padding: var(--sp-12) var(--sp-16) var(--sp-16);
  }

  .desc {
    font-size: var(--fs-15);
  }
}
</style>
