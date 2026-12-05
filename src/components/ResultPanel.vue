<script setup lang="ts">
// 結算：分數跳上來、新紀錄蓋章、這局拿到的卡、本局編號、再來一局／分享／換一款。
import { gsap } from 'gsap'
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { useGsap } from '../composables/useGsap'
import { t } from '../i18n/zh-Hant'
import Icon from './Icon.vue'
import type { IconName } from './icons'

const props = defineProps<{
  gameName: string
  score: number
  best: number
  isBest: boolean
  stage: number
  elapsedMs: number
  seed: string
  picks: { id: string; name: string; icon: IconName; count: number }[]
  shareMessage: string
  reducedMotion?: boolean
}>()
const emit = defineEmits<{ again: []; share: [] }>()

const root = ref<HTMLElement | null>(null)
const shown = ref(props.reducedMotion ? props.score : 0)
const { run } = useGsap(root)

const duration = computed(() => {
  const total = Math.max(0, Math.round(props.elapsedMs / 1000))
  const m = Math.floor(total / 60)
  const s = String(total % 60).padStart(2, '0')
  return `${m}:${s}`
})

onMounted(() => {
  const el = root.value
  if (!el || props.reducedMotion) return
  run(() => {
    const counter = { v: 0 }
    const tl = gsap.timeline()
    tl.from(el.querySelector('.sheet'), { y: 60, opacity: 0, duration: 0.5, ease: 'expo.out' })
      .to(counter, {
        v: props.score,
        duration: Math.min(1.2, 0.4 + props.score / 400),
        ease: 'expo.out',
        onUpdate: () => void (shown.value = Math.round(counter.v)),
      }, '<0.1')
      .from(el.querySelectorAll('.stat, .picks, .seed, .actions'), { y: 10, opacity: 0, duration: 0.4, ease: 'expo.out', stagger: 0.05 }, '<0.15')
    const stamp = el.querySelector('.stamp')
    if (stamp) tl.from(stamp, { scale: 2.2, rotation: -24, opacity: 0, duration: 0.5, ease: 'back.out(2.5)' }, '-=0.3')
  })
})
</script>

<template>
  <div ref="root" class="result" role="dialog" aria-modal="true" aria-labelledby="result-title">
    <div class="scrim" aria-hidden="true"></div>
    <section class="sheet">
      <h2 id="result-title">{{ t.play.over }}</h2>
      <p class="game">{{ gameName }}</p>

      <div class="score-row">
        <p class="score num" :aria-label="`${t.play.score} ${score}`">{{ shown }}</p>
        <span v-if="isBest" class="stamp">{{ t.play.newBest }}</span>
      </div>

      <dl class="stats">
        <div class="stat">
          <dt>{{ t.play.reached }}</dt>
          <dd>{{ t.play.stage(stage) }}</dd>
        </div>
        <div class="stat">
          <dt>{{ t.play.yourBest }}</dt>
          <dd class="num">{{ best }}</dd>
        </div>
        <div class="stat">
          <dt>{{ t.play.duration }}</dt>
          <dd class="num">{{ duration }}</dd>
        </div>
      </dl>

      <div class="picks">
        <h3>{{ t.play.picksTitle }}</h3>
        <ul v-if="picks.length">
          <li v-for="p in picks" :key="p.id">
            <Icon :name="p.icon" :size="16" />
            <span>{{ p.name }}</span>
            <span v-if="p.count > 1" class="num">×{{ p.count }}</span>
          </li>
        </ul>
        <p v-else class="none">{{ t.play.noPicks }}</p>
      </div>

      <p class="seed">
        {{ t.play.seed }} <span class="num">{{ seed }}</span>
      </p>

      <div class="actions">
        <button type="button" class="btn btn-primary again" @click="emit('again')">
          <Icon name="retry" :size="20" />
          {{ t.play.playAgain }}
        </button>
        <div class="row">
          <button type="button" class="btn btn-secondary" @click="emit('share')">
            <Icon name="share" :size="20" />
            {{ t.play.share }}
          </button>
          <RouterLink to="/" class="btn btn-secondary">
            <Icon name="grid" :size="20" />
            {{ t.play.otherGame }}
          </RouterLink>
        </div>
        <p v-if="shareMessage" class="status" role="status">{{ shareMessage }}</p>
      </div>
    </section>
  </div>
</template>

<style scoped>
.result {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: flex-end;
  justify-content: center;
}

.scrim {
  position: absolute;
  inset: 0;
  background: rgb(15 23 42 / 0.45);
}

.sheet {
  position: relative;
  width: 100%;
  max-width: 480px;
  max-height: 100%;
  overflow-y: auto;
  padding: var(--sp-24) var(--sp-20) calc(env(safe-area-inset-bottom) + var(--sp-20));
  border-radius: var(--r-24) var(--r-24) 0 0;
  background: var(--surface);
  box-shadow: var(--shadow-3);
  text-align: center;
}

h2 {
  font-size: var(--fs-20);
  font-weight: 900;
}

.game {
  font-size: var(--fs-15);
  color: var(--g-strong);
  font-weight: 700;
}

.score-row {
  position: relative;
  display: flex;
  justify-content: center;
  align-items: center;
  margin: var(--sp-8) 0 var(--sp-16);
}

.score {
  font-size: var(--fs-64);
  font-weight: 700;
  line-height: 1.05;
  letter-spacing: -0.02em;
}

.stamp {
  position: absolute;
  top: 0;
  right: calc(50% - 150px);
  padding: 4px 10px;
  border-radius: var(--r-8);
  background: var(--g-strong);
  color: #ffffff;
  font-size: var(--fs-13);
  font-weight: 900;
  transform: rotate(8deg);
  box-shadow: 0 6px 14px -6px var(--g-strong);
}

.stats {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  margin: 0;
  border-block: 1px solid var(--line);
}

.stat {
  padding: var(--sp-12) var(--sp-4);
}

.stat + .stat {
  border-left: 1px solid var(--line);
}

dt {
  font-size: var(--fs-12);
  color: var(--ink-3);
}

dd {
  margin: 0;
  font-size: var(--fs-17);
  font-weight: 700;
}

.picks {
  margin-top: var(--sp-16);
}

.picks h3 {
  font-size: var(--fs-13);
  font-weight: 700;
  color: var(--ink-3);
  margin-bottom: var(--sp-8);
}

.picks ul {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: var(--sp-8);
  margin: 0;
  padding: 0;
  list-style: none;
}

.picks li {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: var(--r-pill);
  background: var(--g-soft);
  color: var(--g-strong);
  font-size: var(--fs-13);
  font-weight: 700;
}

.none {
  font-size: var(--fs-13);
  color: var(--ink-4);
}

.seed {
  margin-top: var(--sp-16);
  font-size: var(--fs-13);
  color: var(--ink-3);
}

.seed .num {
  font-weight: 600;
  color: var(--ink-2);
  letter-spacing: 0.04em;
}

.actions {
  display: flex;
  flex-direction: column;
  gap: var(--sp-8);
  margin-top: var(--sp-20);
}

.again {
  width: 100%;
}

.row {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-8);
}

.row .btn {
  padding: 0 var(--sp-12);
  font-size: var(--fs-15);
}

.status {
  font-size: var(--fs-13);
  color: var(--success);
  font-weight: 700;
}

@media (min-width: 720px) {
  .result {
    align-items: center;
  }

  .sheet {
    border-radius: var(--r-24);
    padding: var(--sp-32);
  }
}
</style>
