import { describe, expect, it } from 'vitest'
import { games, getGame, skills } from './registry'

describe('registry', () => {
  it('註冊了六款遊戲，代號與名稱正確', () => {
    expect(games.map((g) => g.id)).toEqual(['stack', 'eye', 'cards', 'path', 'math', 'tap'])
    expect(games.map((g) => g.name)).toEqual(['疊高塔', '火眼金睛', '翻牌配對', '一氣呵成', '神機妙算', '眼明手快'])
  })

  it('六款遊戲各考一種能力，涵蓋全部六種', () => {
    expect(new Set(games.map((g) => g.skill)).size).toBe(6)
    expect(skills.map((s) => s.label)).toEqual(['時機', '眼力', '記憶', '解謎', '心算', '反應'])
  })

  it('每款有 4–5 張強化卡，都有名稱與說明，id 不重複', () => {
    for (const g of games) {
      expect(g.perks.length).toBeGreaterThanOrEqual(4)
      expect(g.perks.length).toBeLessThanOrEqual(5)
      expect(new Set(g.perks.map((p) => p.id)).size).toBe(g.perks.length)
      for (const p of g.perks) {
        expect(p.name.length).toBeGreaterThan(0)
        expect(p.description.length).toBeGreaterThan(0)
      }
    }
  })

  it('每款都有規則文字、規則版本與載入函式', () => {
    for (const g of games) {
      expect(g.rule.length).toBeGreaterThan(10)
      expect(Number.isInteger(g.rulesVersion)).toBe(true)
      expect(typeof g.load).toBe('function')
    }
  })

  it('getGame 找得到已註冊的遊戲，找不到回傳 undefined', () => {
    expect(getGame('math')?.name).toBe('神機妙算')
    expect(getGame('nope')).toBeUndefined()
  })
})
