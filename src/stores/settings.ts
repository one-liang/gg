import { usePreferredReducedMotion, useStorage } from '@vueuse/core'
import { defineStore } from 'pinia'
import { computed, watch } from 'vue'
import { createSound, type Sound } from '../core/sound'

let sharedSound: Sound | null = null

/** 整個 App 共用一個音效實例。 */
export function getSound(): Sound {
  if (!sharedSound) sharedSound = createSound()
  return sharedSound
}

export const useSettingsStore = defineStore('settings', () => {
  const muted = useStorage('pkgg:settings:muted', false)
  const motion = usePreferredReducedMotion()
  const reducedMotion = computed(() => motion.value === 'reduce')

  const sound = getSound()
  watch(muted, (value) => sound.setMuted(value), { immediate: true })

  function toggleMuted() {
    muted.value = !muted.value
  }

  return { muted, reducedMotion, toggleMuted }
})
