/**
 * 所有遊戲共用的輕度 Roguelike 一局：
 * 三顆心、關卡越來越難、每過一關從三張強化卡挑一張，沒有永久成長。
 *
 * 狀態流程：
 *   idle → countdown → playing → stage-clear → drafting → playing … → over
 * countdown 與 playing 可以暫停（paused），恢復後回到原本的狀態。
 */
import { createRng, type Rng } from './rng'

export type RunPhase =
  | 'idle'
  | 'countdown'
  | 'playing'
  | 'paused'
  | 'stage-clear'
  | 'drafting'
  | 'over'

/** 引擎需要知道的強化卡規格；名稱與說明在 game.ts 的 PerkDefinition。 */
export interface PerkSpec<P extends string = string> {
  id: P
  /** 同一局最多可疊幾層，預設 1。 */
  maxStacks?: number
  /** 抽選權重，預設 1。 */
  weight?: number
  /** 持續幾關後失效；不填代表整局有效（或由遊戲自己消耗）。 */
  durationStages?: number
  /** 選了立刻生效、不留在身上，例如補心。 */
  instant?: boolean
  /** 選了立刻回復幾顆心。 */
  heal?: number
  /**
   * 只有符合條件時才會被抽到，例如「第 3 關以後才出現」。
   * 用方法寫法，讓不同遊戲的 GameModule 能放進同一個陣列。
   */
  eligible?(state: RunSnapshot<P>): boolean
}

export interface ActivePerk<P extends string = string> {
  id: P
  stacks: number
  /** 還剩幾關；null 代表整局有效。 */
  stagesLeft: number | null
}

export interface RunSnapshot<P extends string = string> {
  phase: RunPhase
  seed: string
  /** 目前所在的關卡，從 1 開始。 */
  stage: number
  hearts: number
  maxHearts: number
  score: number
  combo: number
  bestCombo: number
  /** 這次過關可以選的強化卡（drafting / stage-clear 時才有內容）。 */
  offers: P[]
  active: ActivePerk<P>[]
  /** 依序選過的強化卡。 */
  picks: P[]
  /** 不含暫停時間的遊玩毫秒數。 */
  elapsedMs: number
}

export type RunEventType =
  | 'phase'
  | 'score'
  | 'combo'
  | 'heart'
  | 'stage-clear'
  | 'offers'
  | 'perk'
  | 'over'

export interface RunEvent<P extends string = string> {
  type: RunEventType
  /** 分數或心的變化量（score / heart 事件）。 */
  delta?: number
  /** 被選中的強化卡（perk 事件）。 */
  perk?: P
  /** 扣心原因，由遊戲自訂（heart 事件）。 */
  reason?: string
}

export type RunListener<P extends string = string> = (
  state: RunSnapshot<P>,
  event: RunEvent<P>,
) => void

export interface RunConfig<P extends string = string> {
  seed: string
  perks: readonly PerkSpec<P>[]
  /** 心的上限，預設 3。 */
  maxHearts?: number
  /** 開局幾顆心，預設等於上限。 */
  startHearts?: number
  /** 每次過關給幾張卡，預設 3。 */
  offerCount?: number
  /** 時間來源，測試時可注入。 */
  now?: () => number
}

export class RunError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'RunError'
  }
}

export class Run<P extends string = string> {
  readonly seed: string
  readonly maxHearts: number
  /** 關卡生成專用的亂數；每關請用 stageRng(stage) 取得獨立序列。 */
  readonly levelRng: Rng

  private readonly perkSpecs: ReadonlyMap<P, PerkSpec<P>>
  private readonly perkOrder: readonly P[]
  private readonly offerCount: number
  private readonly now: () => number
  private readonly baseRng: Rng
  private readonly listeners = new Set<RunListener<P>>()

  private phase: RunPhase = 'idle'
  private pausedFrom: RunPhase | null = null
  private stage = 1
  private hearts: number
  private score = 0
  private combo = 0
  private bestCombo = 0
  private offers: P[] = []
  private readonly active = new Map<P, ActivePerk<P>>()
  private readonly picks: P[] = []
  private elapsed = 0
  private clockStartedAt: number | null = null

  constructor(config: RunConfig<P>) {
    this.seed = config.seed
    this.maxHearts = config.maxHearts ?? 3
    this.hearts = Math.min(config.startHearts ?? this.maxHearts, this.maxHearts)
    this.offerCount = config.offerCount ?? 3
    this.now = config.now ?? (() => Date.now())
    this.baseRng = createRng(config.seed)
    this.levelRng = this.baseRng.fork('level')

    const specs = new Map<P, PerkSpec<P>>()
    for (const spec of config.perks) {
      if (specs.has(spec.id)) throw new RunError(`強化卡 id 重複：${spec.id}`)
      specs.set(spec.id, spec)
    }
    this.perkSpecs = specs
    this.perkOrder = config.perks.map((p) => p.id)
  }

  // ── 讀取 ─────────────────────────────────────────────

  get snapshot(): RunSnapshot<P> {
    return {
      phase: this.phase,
      seed: this.seed,
      stage: this.stage,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      score: this.score,
      combo: this.combo,
      bestCombo: this.bestCombo,
      offers: this.offers.slice(),
      active: [...this.active.values()].map((a) => ({ ...a })),
      picks: this.picks.slice(),
      elapsedMs: this.elapsedMs,
    }
  }

  get elapsedMs(): number {
    return this.elapsed + (this.clockStartedAt === null ? 0 : this.now() - this.clockStartedAt)
  }

  get isOver(): boolean {
    return this.phase === 'over'
  }

  /** 某一關專用的關卡亂數；不受強化卡選擇或其他關卡影響。 */
  stageRng(stage: number = this.stage): Rng {
    return this.levelRng.fork(String(stage))
  }

  hasPerk(id: P): boolean {
    return this.active.has(id)
  }

  perkStacks(id: P): number {
    return this.active.get(id)?.stacks ?? 0
  }

  subscribe(listener: RunListener<P>): () => void {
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

  /**
   * playing → stage-clear：結算持續型強化卡，並抽出這次的選項。
   * 回傳抽到的強化卡（可能少於 3 張，甚至沒有）。
   */
  clearStage(): P[] {
    this.expect(['playing'], 'clearStage')
    this.tickDurations()
    this.offers = this.drawOffers()
    this.setPhase('stage-clear')
    this.emit({ type: 'stage-clear' })
    this.emit({ type: 'offers' })
    return this.offers.slice()
  }

  /**
   * stage-clear → drafting。沒有可選的卡時直接進下一關並回傳 false。
   */
  openDraft(): boolean {
    this.expect(['stage-clear'], 'openDraft')
    if (this.offers.length === 0) {
      this.advanceStage()
      return false
    }
    this.setPhase('drafting')
    return true
  }

  /** drafting → playing：套用選中的強化卡並進入下一關。 */
  pickPerk(id: P): void {
    this.expect(['drafting'], 'pickPerk')
    if (!this.offers.includes(id)) throw new RunError(`這次沒有提供這張卡：${id}`)
    const spec = this.perkSpecs.get(id)!
    this.picks.push(id)
    if (spec.heal) this.changeHearts(spec.heal, 'perk')
    if (!spec.instant) {
      const current = this.active.get(id)
      const max = spec.maxStacks ?? 1
      this.active.set(id, {
        id,
        stacks: Math.min((current?.stacks ?? 0) + 1, max),
        stagesLeft: spec.durationStages ?? null,
      })
    }
    this.emit({ type: 'perk', perk: id })
    this.advanceStage()
  }

  /** 主動結束（例如離開遊戲）。 */
  end(): void {
    if (this.phase === 'over') return
    this.finish()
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
    if (this.phase !== 'playing') return false
    this.resetCombo()
    this.changeHearts(-1, reason)
    if (this.hearts <= 0) {
      this.finish()
      return true
    }
    return false
  }

  gainHeart(amount = 1): void {
    if (this.phase === 'over') return
    this.changeHearts(amount, 'gain')
  }

  /** 消耗一層強化卡（例如「保險」用掉一次），回傳是否成功。 */
  consumePerk(id: P): boolean {
    const current = this.active.get(id)
    if (!current) return false
    if (current.stacks <= 1) this.active.delete(id)
    else this.active.set(id, { ...current, stacks: current.stacks - 1 })
    this.emit({ type: 'perk', perk: id })
    return true
  }

  // ── 內部 ─────────────────────────────────────────────

  private expect(allowed: RunPhase[], action: string): void {
    if (!allowed.includes(this.phase)) {
      throw new RunError(`${action}() 不能在 ${this.phase} 狀態呼叫`)
    }
  }

  private setPhase(next: RunPhase): void {
    const wasClocked = this.isClocked(this.phase)
    const willClock = this.isClocked(next)
    if (wasClocked && !willClock && this.clockStartedAt !== null) {
      this.elapsed += this.now() - this.clockStartedAt
      this.clockStartedAt = null
    } else if (!wasClocked && willClock) {
      this.clockStartedAt = this.now()
    }
    this.phase = next
    this.emit({ type: 'phase' })
  }

  /** 只有真正在玩的時候計時；倒數、暫停、選卡都不算。 */
  private isClocked(phase: RunPhase): boolean {
    return phase === 'playing'
  }

  private changeHearts(delta: number, reason?: string): void {
    const next = Math.max(0, Math.min(this.maxHearts, this.hearts + delta))
    if (next === this.hearts) return
    const applied = next - this.hearts
    this.hearts = next
    this.emit({ type: 'heart', delta: applied, reason })
  }

  private advanceStage(): void {
    this.offers = []
    this.stage += 1
    this.setPhase('playing')
  }

  private finish(): void {
    this.offers = []
    this.pausedFrom = null
    this.setPhase('over')
    this.emit({ type: 'over' })
  }

  private tickDurations(): void {
    for (const perk of [...this.active.values()]) {
      if (perk.stagesLeft === null) continue
      const left = perk.stagesLeft - 1
      if (left <= 0) this.active.delete(perk.id)
      else this.active.set(perk.id, { ...perk, stagesLeft: left })
    }
  }

  /** 依權重不重複抽選；同一個種子、同一關、同樣的選擇紀錄會抽到同樣的卡。 */
  private drawOffers(): P[] {
    const state = this.snapshot
    const pool = this.perkOrder
      .map((id) => this.perkSpecs.get(id)!)
      .filter((spec) => {
        const stacks = this.active.get(spec.id)?.stacks ?? 0
        if (!spec.instant && stacks >= (spec.maxStacks ?? 1)) return false
        if (spec.heal && this.hearts >= this.maxHearts) return false
        return spec.eligible ? spec.eligible(state) : true
      })
    const rng = this.baseRng.fork(`perks/${this.stage}`)
    const chosen: P[] = []
    const remaining = pool.slice()
    while (chosen.length < this.offerCount && remaining.length > 0) {
      const total = remaining.reduce((sum, spec) => sum + Math.max(0, spec.weight ?? 1), 0)
      let roll = rng.next() * total
      let index = remaining.length - 1
      for (let i = 0; i < remaining.length; i++) {
        roll -= Math.max(0, remaining[i]!.weight ?? 1)
        if (roll < 0) {
          index = i
          break
        }
      }
      chosen.push(remaining[index]!.id)
      remaining.splice(index, 1)
    }
    return chosen
  }

  private emit(event: RunEvent<P>): void {
    if (this.listeners.size === 0) return
    const state = this.snapshot
    for (const listener of this.listeners) listener(state, event)
  }
}
