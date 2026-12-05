/**
 * 每款遊戲都要遵守的約定。
 *
 * - 平台（PlayView）負責建立一局 Run、顯示心／關卡／分數、過關選卡、結算與存檔。
 * - 遊戲元件只負責「這一關怎麼玩」：收到 `host` prop，透過 `host.report()`
 *   回報發生了什麼事，並用 `defineExpose<GameHandle>()` 讓平台控制開始、暫停、恢復、結束。
 * - 新增第七款遊戲：在 src/games/<id>/ 放 meta.ts 與 Game.vue，再到 registry.ts 註冊一次。
 */
import type { Component } from 'vue'
import type { Rng } from './rng'
import type { PerkSpec, Run, RunSnapshot } from './run'
import type { Sound } from './sound'

export type GameId = 'stack' | 'eye' | 'cards' | 'path' | 'math' | 'tap'

export type SkillId = 'timing' | 'perception' | 'memory' | 'puzzle' | 'math' | 'reaction'

/** 強化卡：引擎規格加上顯示用的名稱與說明。 */
export interface PerkDefinition<P extends string = string> extends PerkSpec<P> {
  name: string
  description: string
}

/** 遊戲回報給平台的事件。 */
export type GameEvent =
  /** 得分（已含遊戲自己的加成計算）。 */
  | { type: 'score'; points: number }
  /** 成功一次：連擊 +1。 */
  | { type: 'hit' }
  /** 失誤但不扣心：只中斷連擊。 */
  | { type: 'miss' }
  /** 扣一顆心，reason 由遊戲自訂（例如 'timeout'、'bomb'）。 */
  | { type: 'heart-lost'; reason?: string }
  /** 這一關完成。 */
  | { type: 'stage-clear' }
  /** 遊戲自己判定整局結束（例如疊高塔完全沒疊到）。 */
  | { type: 'over' }

/** 平台交給遊戲元件的東西（遊戲元件的 `host` prop）。 */
export interface GameHost<P extends string = string> {
  readonly gameId: GameId
  /** 這一局；遊戲可以讀 snapshot、hasPerk、perkStacks，或 consumePerk。 */
  readonly run: Run<P>
  /** 目前關卡專用的亂數，同一個種子同一關永遠一樣。 */
  stageRng(): Rng
  readonly sound: Sound
  /** 使用者是否偏好減少動態。 */
  readonly reducedMotion: boolean
  report(event: GameEvent): void
}

/** 遊戲元件用 defineExpose 公開的控制方法。平台在對應時機呼叫。 */
export interface GameHandle {
  /** 每一關開始時呼叫（包含第一關）。 */
  start(stage: number): void
  pause(): void
  resume(): void
  /** 離開或整局結束時呼叫，清掉計時器與動畫。 */
  destroy(): void
}

/** 每款遊戲在 src/games/<id>/meta.ts 宣告的規格（文字在 i18n）。 */
export interface GameMeta<P extends string = string> {
  id: GameId
  skill: SkillId
  rulesVersion: number
  perks: readonly PerkSpec<P>[]
}

/** 一款遊戲的完整定義。 */
export interface GameModule<P extends string = string> {
  id: GameId
  name: string
  skill: SkillId
  /** 規則版本；規則改了就加一，分數才不會混在一起比。 */
  rulesVersion: number
  /** 說明畫面的規則文字。 */
  rule: string
  perks: readonly PerkDefinition<P>[]
  /** 按需載入遊戲元件。 */
  load: () => Promise<Component | { default: Component }>
}

export interface GameHostOptions<P extends string = string> {
  gameId: GameId
  run: Run<P>
  sound: Sound
  reducedMotion?: boolean
}

/** 把遊戲事件轉成 Run 的動作。 */
export function createGameHost<P extends string = string>(options: GameHostOptions<P>): GameHost<P> {
  const { run, sound } = options
  return {
    gameId: options.gameId,
    run,
    sound,
    reducedMotion: options.reducedMotion ?? false,
    stageRng: () => run.stageRng(),
    report(event) {
      const phase = run.snapshot.phase
      if (phase !== 'playing') return
      switch (event.type) {
        case 'score':
          run.addScore(event.points)
          break
        case 'hit':
          run.bumpCombo()
          break
        case 'miss':
          run.resetCombo()
          break
        case 'heart-lost':
          run.loseHeart(event.reason)
          break
        case 'stage-clear':
          run.clearStage()
          break
        case 'over':
          run.end()
          break
      }
    },
  }
}

/** 給說明畫面用：這局目前的狀態摘要。 */
export type RunState<P extends string = string> = RunSnapshot<P>
