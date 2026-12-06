/**
 * 所有遊戲共用的一局：
 * 三顆心、關卡越來越難，心用完就結束；沒有強化卡，也沒有永久成長，每局都從同一個起點開始。
 *
 * 狀態流程：
 *   idle → countdown → playing → stage-clear → playing（下一關）… → over
 * countdown 與 playing 可以暫停（paused），恢復後回到原本的狀態。
 */
import { createRng, type Rng } from './rng'

export type RunPhase = 'idle' | 'countdown' | 'playing' | 'paused' | 'stage-clear' | 'over'

export interface RunSnapshot {
  phase: RunPhase
  seed: string
  /** 目前所在的關卡，從 1 開始。 */
  stage: number
  hearts: number
  maxHearts: number
  score: number
  combo: number
  bestCombo: number
  /** 不含暫停時間的遊玩毫秒數。 */
  elapsedMs: number
}

export type RunEventType = 'phase' | 'score' | 'combo' | 'heart' | 'stage-clear' | 'over'

export interface RunEvent {
  type: RunEventType
  /** 分數或心的變化量（score / heart 事件）。 */
  delta?: number
  /** 扣心原因，由遊戲自訂（heart 事件）。 */
  reason?: string
}

export type RunListener = (state: RunSnapshot, event: RunEvent) => void

export interface RunConfig {
  seed: string
  /** 心的上限，預設 3。 */
  maxHearts?: number
  /** 開局幾顆心，預設等於上限。 */
  startHearts?: number
  /** 時間來源，測試時可注入。 */
  now?: () => number
}

export class RunError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RunError'
  }
}

export class Run {
  readonly seed: string
  readonly maxHearts: number
  /** 關卡生成專用的亂數；每關請用 stageRng(stage) 取得獨立序列。 */
  readonly levelRng: Rng

  private readonly now: () => number
  private readonly listeners = new Set<RunListener>()

  private phase: RunPhase = 'idle'
  private pausedFrom: RunPhase | null = null
  private stage = 1
  private hearts: number
  private score = 0
  private combo = 0
  private bestCombo = 0
  private elapsed = 0
  private clockStartedAt: number | null = null

  constructor(config: RunConfig) {
    this.seed = config.seed
    this.maxHearts = config.maxHearts ?? 3
    this.hearts = Math.min(config.startHearts ?? this.maxHearts, this.maxHearts)
    this.now = config.now ?? (() => Date.now())
    // 沿用 'level' 這條分支：之前分享出去的本局編號，關卡還是一樣
    this.levelRng = createRng(config.seed).fork('level')
  }

  // ── 讀取 ─────────────────────────────────────────────

  get snapshot(): RunSnapshot {
    return {
      phase: this.phase,
      seed: this.seed,
      stage: this.stage,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      score: this.score,
      combo: this.combo,
      bestCombo: this.bestCombo,
      elapsedMs: this.elapsedMs,
    }
  }

  get elapsedMs(): number {
    return this.elapsed + (this.clockStartedAt === null ? 0 : this.now() - this.clockStartedAt)
  }

  get isOver(): boolean {
    return this.phase === 'over'
  }

  /** 某一關專用的關卡亂數；同一個種子同一關永遠一樣，不受其他關卡影響。 */
  stageRng(stage: number = this.stage): Rng {
    return this.levelRng.fork(String(stage))
  }

  subscribe(listener: RunListener): () => void {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  // ── 流程 ─────────────────────────────────────────────

  /** idle → countdown。 */
  startCountdown(): void {
    this.expect(['idle'], 'startCountdown')
    this.setPhase('countdown')
  }

  /** countdown（或 idle）→ playing，開始計時。 */
  begin(): void {
    this.expect(['idle', 'countdown'], 'begin')
    this.setPhase('playing')
  }

  pause(): boolean {
    if (this.phase !== 'playing' && this.phase !== 'countdown') return false
    this.pausedFrom = this.phase
    this.setPhase('paused')
    return true
  }

  resume(): boolean {
    if (this.phase !== 'paused' || this.pausedFrom === null) return false
    const back = this.pausedFrom
    this.pausedFrom = null
    this.setPhase(back)
    return true
  }

  /** playing → stage-clear：這關完成，停下來慶祝一下。 */
  clearStage(): void {
    this.expect(['playing'], 'clearStage')
    this.setPhase('stage-clear')
    this.emit({ type: 'stage-clear' })
  }

  /** stage-clear → playing：進入下一關。 */
  nextStage(): void {
    this.expect(['stage-clear'], 'nextStage')
    this.stage += 1
    this.setPhase('playing')
  }

  /** 主動結束（例如離開遊戲）。 */
  end(): void {
    if (this.phase === 'over') return
    this.pausedFrom = null
    this.setPhase('over')
    this.emit({ type: 'over' })
  }

  // ── 遊戲中的動作（不在 playing 時安靜地忽略）──────────

  addScore(points: number): boolean {
    if (this.phase !== 'playing' || !Number.isFinite(points) || points === 0) return false
    this.score = Math.max(0, Math.round(this.score + points))
    this.emit({ type: 'score', delta: points })
    return true
  }

  /** 連擊 +1，回傳目前連擊數。 */
  bumpCombo(): number {
    if (this.phase !== 'playing') return this.combo
    this.combo += 1
    this.bestCombo = Math.max(this.bestCombo, this.combo)
    this.emit({ type: 'combo', delta: 1 })
    return this.combo
  }

  resetCombo(): void {
    if (this.combo === 0) return
    this.combo = 0
    this.emit({ type: 'combo', delta: 0 })
  }

  /** 扣一顆心；扣到 0 這局就結束。回傳是否因此結束。 */
  loseHeart(reason?: string): boolean {
    if (this.phase !== 'playing' || this.hearts <= 0) return false
    this.resetCombo()
    this.hearts -= 1
    this.emit({ type: 'heart', delta: -1, reason })
    if (this.hearts <= 0) {
      this.end()
      return true
    }
    return false
  }

  // ── 內部 ─────────────────────────────────────────────

  private expect(allowed: RunPhase[], action: string): void {
    if (!allowed.includes(this.phase)) {
      throw new RunError(`${action}() 不能在 ${this.phase} 狀態呼叫`)
    }
  }

  private setPhase(next: RunPhase): void {
    const wasClocked = this.phase === 'playing'
    const willClock = next === 'playing'
    // 只有真正在玩的時候計時；倒數、暫停、過關的停頓都不算
    if (wasClocked && !willClock && this.clockStartedAt !== null) {
      this.elapsed += this.now() - this.clockStartedAt
      this.clockStartedAt = null
    } else if (!wasClocked && willClock) {
      this.clockStartedAt = this.now()
    }
    this.phase = next
    this.emit({ type: 'phase' })
  }

  private emit(event: RunEvent): void {
    if (this.listeners.size === 0) return
    const state = this.snapshot
    for (const listener of this.listeners) listener(state, event)
  }
}
