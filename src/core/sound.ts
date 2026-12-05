/**
 * 用 Web Audio 即時合成的短音效，不放任何音檔。
 * 瀏覽器規定要使用者先操作過才能出聲，所以 AudioContext 在第一次點擊時才建立。
 */

export type SoundName = 'tap' | 'success' | 'fail' | 'perk' | 'stageClear'

export interface Sound {
  readonly muted: boolean
  setMuted(muted: boolean): void
  /** 在使用者操作（點擊、按鍵）時呼叫，建立或喚醒 AudioContext。 */
  unlock(): void
  play(name: SoundName): void
}

interface Note {
  freq: number
  /** 相對開始時間（秒）。 */
  at: number
  /** 長度（秒）。 */
  dur: number
  type: OscillatorType
  gain: number
}

const PATTERNS: Record<SoundName, Note[]> = {
  tap: [{ freq: 660, at: 0, dur: 0.05, type: 'square', gain: 0.05 }],
  success: [
    { freq: 660, at: 0, dur: 0.08, type: 'sine', gain: 0.12 },
    { freq: 990, at: 0.07, dur: 0.12, type: 'sine', gain: 0.12 },
  ],
  fail: [
    { freq: 220, at: 0, dur: 0.12, type: 'triangle', gain: 0.16 },
    { freq: 146, at: 0.1, dur: 0.2, type: 'triangle', gain: 0.16 },
  ],
  perk: [
    { freq: 523, at: 0, dur: 0.09, type: 'sine', gain: 0.1 },
    { freq: 659, at: 0.08, dur: 0.09, type: 'sine', gain: 0.1 },
    { freq: 784, at: 0.16, dur: 0.16, type: 'sine', gain: 0.1 },
  ],
  stageClear: [
    { freq: 523, at: 0, dur: 0.1, type: 'triangle', gain: 0.12 },
    { freq: 659, at: 0.09, dur: 0.1, type: 'triangle', gain: 0.12 },
    { freq: 784, at: 0.18, dur: 0.1, type: 'triangle', gain: 0.12 },
    { freq: 1047, at: 0.27, dur: 0.22, type: 'triangle', gain: 0.12 },
  ],
}

type AudioContextCtor = new () => AudioContext

export interface SoundOptions {
  muted?: boolean
  /** 測試時可注入；不填就用瀏覽器的 AudioContext（沒有就安靜地不出聲）。 */
  AudioContext?: AudioContextCtor | null
}

function defaultCtor(): AudioContextCtor | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { AudioContext?: AudioContextCtor; webkitAudioContext?: AudioContextCtor }
  return w.AudioContext ?? w.webkitAudioContext ?? null
}

export function createSound(options: SoundOptions = {}): Sound {
  const Ctor = options.AudioContext === undefined ? defaultCtor() : options.AudioContext
  let ctx: AudioContext | null = null
  let muted = options.muted ?? false

  const ensure = (): AudioContext | null => {
    if (ctx || !Ctor) return ctx
    try {
      ctx = new Ctor()
    } catch {
      ctx = null
    }
    return ctx
  }

  return {
    get muted() {
      return muted
    },
    setMuted(value) {
      muted = value
    },
    unlock() {
      const c = ensure()
      if (c && c.state === 'suspended') void c.resume().catch(() => {})
    },
    play(name) {
      if (muted) return
      const c = ensure()
      if (!c || c.state !== 'running') return
      const start = c.currentTime
      for (const note of PATTERNS[name]) {
        try {
          const osc = c.createOscillator()
          const gain = c.createGain()
          osc.type = note.type
          osc.frequency.setValueAtTime(note.freq, start + note.at)
          gain.gain.setValueAtTime(0.0001, start + note.at)
          gain.gain.exponentialRampToValueAtTime(note.gain, start + note.at + 0.01)
          gain.gain.exponentialRampToValueAtTime(0.0001, start + note.at + note.dur)
          osc.connect(gain).connect(c.destination)
          osc.start(start + note.at)
          osc.stop(start + note.at + note.dur + 0.02)
        } catch {
          // 音效失敗不影響遊戲。
        }
      }
    },
  }
}

/** 在第一次使用者操作時喚醒音效；回傳取消監聽的函式。 */
export function installSoundUnlock(sound: Sound, target: EventTarget = window): () => void {
  const handler = () => {
    sound.unlock()
    remove()
  }
  const events = ['pointerdown', 'keydown', 'touchstart'] as const
  const remove = () => events.forEach((e) => target.removeEventListener(e, handler))
  events.forEach((e) => target.addEventListener(e, handler, { passive: true }))
  return remove
}
