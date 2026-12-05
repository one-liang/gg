import { defineStore } from 'pinia'
import { ref } from 'vue'
import { LocalScoreStore, type ScoreRecord, type ScoreStore } from '../core/score'

/**
 * 包住 ScoreStore 的 Pinia store。version 每次寫入後加一，
 * 讓讀取它的 computed 會跟著重新計算。
 */
export const useScoresStore = defineStore('scores', () => {
  const backend: ScoreStore = new LocalScoreStore()
  const version = ref(0)

  function add(record: ScoreRecord) {
    const result = backend.add(record)
    version.value++
    return result
  }

  function best(gameId: string) {
    void version.value
    return backend.best(gameId)
  }

  function plays(gameId: string) {
    void version.value
    return backend.plays(gameId)
  }

  function recent(gameId: string, n = 5) {
    void version.value
    return backend.recent(gameId, n)
  }

  function recentlyPlayed() {
    void version.value
    return backend.recentlyPlayed()
  }

  return { version, add, best, plays, recent, recentlyPlayed }
})
