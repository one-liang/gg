<script setup lang="ts">
// 佔位首頁：只有結構與接線，視覺之後由設計階段處理。
import { computed, ref } from 'vue'
import { RouterLink } from 'vue-router'
import type { SkillId } from '../core/game'
import { games, getGame, skills } from '../core/registry'
import { t } from '../i18n/zh-Hant'
import { useScoresStore } from '../stores/scores'
import { useSettingsStore } from '../stores/settings'

const settings = useSettingsStore()
const scores = useScoresStore()
const filter = ref<SkillId | 'all'>('all')

const visible = computed(() =>
  games.filter((g) => filter.value === 'all' || g.skill === filter.value),
)
const recent = computed(() =>
  scores
    .recentlyPlayed()
    .map((id) => getGame(id))
    .filter((g) => g !== undefined),
)
</script>

<template>
  <main>
    <header>
      <h1>{{ t.app.name }}</h1>
      <p>{{ t.app.tagline }}</p>
      <button type="button" :aria-pressed="settings.muted" @click="settings.toggleMuted()">
        {{ settings.muted ? t.settings.unmute : t.settings.mute }}
      </button>
    </header>

    <fieldset>
      <legend>{{ t.home.filterLabel }}</legend>
      <label><input v-model="filter" type="radio" value="all" /> {{ t.skills.all }}</label>
      <label v-for="s in skills" :key="s.id">
        <input v-model="filter" type="radio" :value="s.id" /> {{ s.label }}
      </label>
    </fieldset>

    <ul>
      <li v-for="g in visible" :key="g.id">
        <RouterLink :to="{ name: 'play', params: { id: g.id } }">{{ g.name }}</RouterLink>
        <span>（{{ t.skills[g.skill] }}）</span>
        <span>
          {{ scores.best(g.id) ? `${t.home.best} ${scores.best(g.id)?.score}` : t.home.noBest }}
        </span>
        <span v-if="scores.plays(g.id)">・{{ t.home.plays(scores.plays(g.id)) }}</span>
      </li>
    </ul>

    <section v-if="recent.length">
      <h2>{{ t.home.recentlyPlayed }}</h2>
      <ul>
        <li v-for="g in recent" :key="g.id">
          <RouterLink :to="{ name: 'play', params: { id: g.id } }">{{ g.name }}</RouterLink>
        </li>
      </ul>
    </section>

    <p>{{ t.home.howTo }}</p>
  </main>
</template>
