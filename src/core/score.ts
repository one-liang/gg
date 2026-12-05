/**
 * 分數紀錄。第一版只存在本機；之後做線上排行榜時，
 * 換一個實作 ScoreStore 的類別就好，遊戲不用改。
 */

export interface ScoreRecord {
  gameId: string
  /** 整數，越高越好。 */
  score: number
  /** 不含暫停時間的遊玩毫秒數。 */
  durationMs: number
  /** 本局編號，例如 4F2A-91C0。 */
  seed: string
  /** 遊戲規則版本；規則改了就加一，分數才不會混在一起比。 */
  rulesVersion: number
  /** Unix 毫秒時間戳記。 */
  playedAt: number
}

export interface ScoreStore {
  /** 新增一筆紀錄，回傳它是不是這款遊戲的新最高分。 */
  add(record: ScoreRecord): { isBest: boolean }
  best(gameId: string): ScoreRecord | undefined
  /** 最近 n 筆，新的在前。 */
  recent(gameId: string, n: number): ScoreRecord[]
  plays(gameId: string): number
  /** 依最近遊玩時間排序的遊戲代號，新的在前、不重複。 */
  recentlyPlayed(): string[]
}

export function isScoreRecord(value: unknown): value is ScoreRecord {
  if (typeof value !== 'object' || value === null) return false
  const r = value as Record<string, unknown>
  return (
    typeof r.gameId === 'string' &&
    r.gameId.length > 0 &&
    Number.isInteger(r.score) &&
    typeof r.durationMs === 'number' &&
    Number.isFinite(r.durationMs) &&
    typeof r.seed === 'string' &&
    Number.isInteger(r.rulesVersion) &&
    typeof r.playedAt === 'number' &&
    Number.isFinite(r.playedAt)
  )
}

interface StoredData {
  v: 1
  /** 每款遊戲只保留最近 limitPerGame 筆。 */
  records: ScoreRecord[]
  /** 每款遊戲的最高分，獨立保存，不會因為修剪舊紀錄而遺失。 */
  best: Record<string, ScoreRecord>
  plays: Record<string, number>
}

const emptyData = (): StoredData => ({ v: 1, records: [], best: {}, plays: {} })

function isBetter(candidate: ScoreRecord, current: ScoreRecord | undefined): boolean {
  return !current || candidate.score > current.score
}

/** 共用的記憶體實作，LocalScoreStore 在它之上加讀寫 localStorage。 */
export class MemoryScoreStore implements ScoreStore {
  protected data: StoredData
  protected readonly limitPerGame: number

  constructor(limitPerGame = 50, initial?: StoredData) {
    this.limitPerGame = limitPerGame
    this.data = initial ?? emptyData()
  }

  add(record: ScoreRecord): { isBest: boolean } {
    if (!isScoreRecord(record)) throw new TypeError('分數紀錄格式不正確')
    const isBest = isBetter(record, this.data.best[record.gameId])
    if (isBest) this.data.best[record.gameId] = { ...record }
    this.data.plays[record.gameId] = (this.data.plays[record.gameId] ?? 0) + 1
    this.data.records.push({ ...record })
    this.prune(record.gameId)
    this.persist()
    return { isBest }
  }

  best(gameId: string): ScoreRecord | undefined {
    const best = this.data.best[gameId]
    return best ? { ...best } : undefined
  }

  recent(gameId: string, n: number): ScoreRecord[] {
    return this.data.records
      .filter((r) => r.gameId === gameId)
      .sort((a, b) => b.playedAt - a.playedAt)
      .slice(0, Math.max(0, n))
      .map((r) => ({ ...r }))
  }

  plays(gameId: string): number {
    return this.data.plays[gameId] ?? 0
  }

  recentlyPlayed(): string[] {
    const latest = new Map<string, number>()
    for (const r of this.data.records) {
      latest.set(r.gameId, Math.max(latest.get(r.gameId) ?? 0, r.playedAt))
    }
    return [...latest.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  }

  protected persist(): void {}

  private prune(gameId: string): void {
    const mine = this.data.records.filter((r) => r.gameId === gameId)
    if (mine.length <= this.limitPerGame) return
    const keep = new Set(
      mine.sort((a, b) => b.playedAt - a.playedAt).slice(0, this.limitPerGame),
    )
    this.data.records = this.data.records.filter((r) => r.gameId !== gameId || keep.has(r))
  }
}

export const SCORE_STORAGE_KEY = 'pkgg:scores:v1'

/** 存在 localStorage 的實作。讀到壞掉或舊版的資料會當作空的，寫入失敗不會中斷遊戲。 */
export class LocalScoreStore extends MemoryScoreStore {
  private readonly storage: Storage | null
  private readonly key: string

  constructor(storage: Storage | null = LocalScoreStore.defaultStorage(), key = SCORE_STORAGE_KEY, limitPerGame = 50) {
    super(limitPerGame, LocalScoreStore.read(storage, key))
    this.storage = storage
    this.key = key
  }

  protected override persist(): void {
    if (!this.storage) return
    try {
      this.storage.setItem(this.key, JSON.stringify(this.data))
    } catch {
      // 例如無痕模式或空間不足：這局照樣算，只是沒存下來。
    }
  }

  private static defaultStorage(): Storage | null {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage
    } catch {
      return null
    }
  }

  private static read(storage: Storage | null, key: string): StoredData {
    if (!storage) return emptyData()
    let raw: string | null
    try {
      raw = storage.getItem(key)
    } catch {
      return emptyData()
    }
    if (!raw) return emptyData()
    try {
      const parsed: unknown = JSON.parse(raw)
      if (typeof parsed !== 'object' || parsed === null) return emptyData()
      const p = parsed as Partial<StoredData>
      if (p.v !== 1) return emptyData()
      const records = Array.isArray(p.records) ? p.records.filter(isScoreRecord) : []
      const best: Record<string, ScoreRecord> = {}
      if (p.best && typeof p.best === 'object') {
        for (const [id, r] of Object.entries(p.best)) {
          if (isScoreRecord(r) && r.gameId === id) best[id] = r
        }
      }
      const plays: Record<string, number> = {}
      if (p.plays && typeof p.plays === 'object') {
        for (const [id, n] of Object.entries(p.plays)) {
          if (Number.isInteger(n) && (n as number) >= 0) plays[id] = n as number
        }
      }
      return { v: 1, records, best, plays }
    } catch {
      return emptyData()
    }
  }
}
