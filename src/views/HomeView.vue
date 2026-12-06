<script setup lang="ts">
// 首頁：打開就是遊戲牆，點封面就進遊戲。
import { gsap } from 'gsap'
import { Flip } from 'gsap/Flip'
import { computed, nextTick, ref } from 'vue'
import { RouterLink } from 'vue-router'
import GameCover from '../components/GameCover.vue'
import Icon from '../components/Icon.vue'
import { useGsap } from '../composables/useGsap'
import type { SkillId } from '../core/game'
import { games, getGame, skills } from '../core/registry'
import { t } from '../i18n/zh-Hant'
import { useScoresStore } from '../stores/scores'
import { useSettingsStore } from '../stores/settings'

gsap.registerPlugin(Flip)

const settings = useSettingsStore()
const scores = useScoresStore()
const filter = ref<SkillId | 'all'>('all')
const root = ref<HTMLElement | null>(null)

const filters = computed(() => [{ id: 'all' as const, label: t.skills.all }, ...skills])
const recent = computed(() =>
  scores
    .recentlyPlayed()
    .slice(0, 4)
    .map((id) => getGame(id))
    .filter((g) => g !== undefined),
)

function bestOf(id: string) {
  return scores.best(id)?.score
}

// GSAP 只動外層的 .slot，CSS 的懸停、按下效果只動裡面的 .card：
// 兩邊同時改同一個 transform，動畫結束時卡片會先彈開再滑回來。
const { run } = useGsap(root, () => {
  if (settings.reducedMotion) return
  gsap.from('.slot', {
    y: 18,
    opacity: 0,
    duration: 0.5,
    ease: 'expo.out',
    stagger: 0.05,
    clearProps: 'transform,opacity',
  })
})

async function choose(id: SkillId | 'all') {
  if (id === filter.value) return
  // 下面兩個區塊也一起記：卡片變少時它們會往上移，跟著滑過去，不會瞬間跳位
  const targets = root.value?.querySelectorAll('.slot, .recent, .how')
  if (!targets || settings.reducedMotion) {
    filter.value = id
    return
  }
  const state = Flip.getState(targets)
  filter.value = id
  await nextTick()
  run(() =>
    Flip.from(state, {
      duration: 0.45,
      ease: 'expo.out',
      // 留下的卡片留在格線裡，牆面一開始就是篩選後的高度；只有離場的卡片抽出來淡出。
      // 全部設成 absolute 的話牆面會先塌掉，下面的區塊跳上來，動畫結束才又跳回去。
      absoluteOnLeave: true,
      onEnter: (els) => gsap.fromTo(els, { opacity: 0, scale: 0.92 }, { opacity: 1, scale: 1, duration: 0.35, ease: 'expo.out' }),
      onLeave: (els) => gsap.to(els, { opacity: 0, scale: 0.92, duration: 0.2, ease: 'power2.in' }),
    }),
  )
}
</script>

<template>
  <div ref="root" class="home">
    <header class="top">
      <div class="brand">
        <h1 class="wordmark num">{{ t.app.name }}</h1>
        <p class="tagline">{{ t.app.tagline }}</p>
      </div>
      <button
        type="button"
        class="icon-btn"
        :aria-label="settings.muted ? t.settings.unmute : t.settings.mute"
        :aria-pressed="settings.muted"
        @click="settings.toggleMuted()"
      >
        <Icon :name="settings.muted ? 'mute' : 'sound'" />
      </button>
    </header>

    <nav class="filters" :aria-label="t.home.filterLabel">
      <button
        v-for="f in filters"
        :key="f.id"
        type="button"
        class="chip"
        :aria-pressed="filter === f.id"
        @click="choose(f.id)"
      >
        {{ f.label }}
      </button>
    </nav>

    <main class="wall">
      <div v-for="g in games" v-show="filter === 'all' || g.skill === filter" :key="g.id" class="slot">
        <RouterLink
          :to="{ name: 'play', params: { id: g.id } }"
          class="card"
          :data-game="g.id"
          :aria-label="`${g.name}，${t.skills[g.skill]}，${bestOf(g.id) !== undefined ? `${t.home.best} ${bestOf(g.id)}` : t.home.noBest}`"
        >
          <span class="cover-wrap"><GameCover :id="g.id" /></span>
          <span class="card-body">
            <span class="card-name">{{ g.name }}</span>
            <span class="card-meta">
              <span class="skill">{{ t.skills[g.skill] }}</span>
              <span v-if="bestOf(g.id) !== undefined" class="best">
                <span>{{ t.home.best }}</span>
                <span class="num">{{ bestOf(g.id) }}</span>
              </span>
              <span v-else class="best muted">{{ t.home.noBest }}</span>
            </span>
          </span>
        </RouterLink>
      </div>
    </main>

    <section v-if="recent.length" class="recent" aria-labelledby="recent-title">
      <h2 id="recent-title">{{ t.home.recentlyPlayed }}</h2>
      <ul>
        <li v-for="g in recent" :key="g.id" :data-game="g.id">
          <RouterLink :to="{ name: 'play', params: { id: g.id } }" class="recent-link">
            <span class="dot" aria-hidden="true"></span>
            <span>{{ g.name }}</span>
            <span class="num recent-plays">{{ t.home.plays(scores.plays(g.id)) }}</span>
          </RouterLink>
        </li>
      </ul>
    </section>

    <section class="how" aria-labelledby="how-title">
      <h2 id="how-title">{{ t.home.howToTitle }}</h2>
      <p>{{ t.home.howTo }}</p>
    </section>
  </div>
</template>

<style scoped>
.home {
  width: 100%;
  max-width: 1080px;
  margin: 0 auto;
  padding: max(env(safe-area-inset-top), var(--sp-16)) var(--sp-16) calc(env(safe-area-inset-bottom) + var(--sp-32));
}

.top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--sp-12);
  padding: var(--sp-4) 0 var(--sp-8);
}

/* 按鈕是 44px 的點擊範圍，圖示只有 24px：往外推，讓圖示對齊下面卡片的右緣 */
.top .icon-btn {
  margin-right: calc((var(--tap) - 24px) / -2);
}

.brand {
  display: flex;
  align-items: baseline;
  gap: var(--sp-12);
}

.wordmark {
  font-size: var(--fs-32);
  font-weight: 800;
  letter-spacing: -0.02em;
  line-height: 1;
  color: var(--brand);
}

.tagline {
  font-size: var(--fs-15);
  font-weight: 700;
  color: var(--ink-3);
}

.filters {
  display: flex;
  gap: var(--sp-8);
  margin: 0 calc(var(--sp-16) * -1);
  padding: var(--sp-8) var(--sp-16) var(--sp-12);
  overflow-x: auto;
  scrollbar-width: none;
}

.filters::-webkit-scrollbar {
  display: none;
}

.chip {
  flex: none;
  min-height: var(--tap);
  padding: 0 var(--sp-16);
  border: 0;
  border-radius: var(--r-pill);
  background: var(--brand-soft);
  color: var(--brand-ink);
  font-size: var(--fs-15);
  font-weight: 700;
  cursor: pointer;
  transition:
    background-color var(--dur-2) var(--ease-out),
    color var(--dur-2) var(--ease-out),
    transform var(--dur-1) var(--ease-out);
}

.chip:active {
  transform: scale(0.96);
}

.chip[aria-pressed='true'] {
  background: var(--brand);
  color: #ffffff;
}

.wall {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--sp-12);
}

/* 格線裡的一格，篩選動畫只動它；卡片撐滿整格，同一列的卡片一樣高 */
.slot {
  display: grid;
}

.card {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: var(--r-16);
  background: var(--surface);
  color: var(--ink);
  text-decoration: none;
  overflow: hidden;
  transition: transform var(--dur-2) var(--ease-out);
}

/* 細框線疊在封面上面，白色卡身在淺底上才有邊；用墨色調透明度，壓在彩色封面上也自然 */
.card::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1.5px rgb(15 23 42 / 0.08);
  pointer-events: none;
  transition: box-shadow var(--dur-2) var(--ease-out);
}

.card:hover {
  transform: translateY(-3px);
}

.card:hover::after {
  box-shadow: inset 0 0 0 1.5px rgb(15 23 42 / 0.2);
}

.card:active {
  transform: scale(0.98);
}

.cover-wrap {
  display: block;
  aspect-ratio: 4 / 3;
  overflow: hidden;
}

.cover-wrap :deep(.cover) {
  transition: transform var(--dur-3) var(--ease-out);
}

.card:hover .cover-wrap :deep(.cover) {
  transform: scale(1.05);
}

.card-body {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: var(--sp-8) var(--sp-12) var(--sp-12);
}

.card-name {
  font-size: var(--fs-17);
  font-weight: 900;
  line-height: 1.35;
}

.card-meta {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: var(--sp-8);
  font-size: var(--fs-13);
  color: var(--ink-3);
}

.skill {
  color: var(--g-strong);
  font-weight: 700;
}

.best {
  display: inline-flex;
  align-items: baseline;
  gap: var(--sp-4);
}

.best .num {
  font-size: var(--fs-15);
  font-weight: 600;
  color: var(--ink);
}

.muted {
  color: var(--ink-4);
}

.recent {
  margin-top: var(--sp-32);
}

.recent h2,
.how h2 {
  font-size: var(--fs-17);
  font-weight: 900;
  margin-bottom: var(--sp-8);
}

.recent ul {
  display: flex;
  flex-wrap: wrap;
  gap: var(--sp-8);
  margin: 0;
  padding: 0;
  list-style: none;
}

.recent-link {
  display: inline-flex;
  align-items: center;
  gap: var(--sp-8);
  min-height: var(--tap);
  padding: 0 var(--sp-16) 0 var(--sp-12);
  border-radius: var(--r-pill);
  background: var(--surface);
  box-shadow: inset 0 0 0 1.5px var(--line);
  color: var(--ink);
  font-weight: 700;
  font-size: var(--fs-15);
  text-decoration: none;
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--g);
}

.recent-plays {
  font-size: var(--fs-13);
  font-weight: 500;
  color: var(--ink-4);
}

.how {
  margin-top: var(--sp-32);
  padding: var(--sp-16) var(--sp-20);
  border-radius: var(--r-16);
  background: var(--surface);
  box-shadow: inset 0 0 0 1.5px var(--line);
}

.how p {
  max-width: 60ch;
  font-size: var(--fs-15);
  color: var(--ink-2);
}

@media (min-width: 720px) {
  .home {
    padding-inline: var(--sp-32);
  }

  .wall {
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--sp-20);
  }

  .wordmark {
    font-size: var(--fs-44);
  }

  .card-name {
    font-size: var(--fs-20);
  }

  .card-body {
    padding: var(--sp-12) var(--sp-16) var(--sp-16);
  }

  .filters {
    margin: 0;
    padding-inline: 0;
  }

  /* 文字只有 60ch 寬，框也跟著收窄，不留一大片空白 */
  .how {
    width: fit-content;
  }
}
</style>
