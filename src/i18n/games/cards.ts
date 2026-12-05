import type { GameCopy } from '../types'

export const cards = {
  name: '翻牌配對',
  rule: '翻開兩張一樣的牌就配對成功。每盤一關，盤面越來越大；一盤翻錯超過上限扣一顆心。',
  perks: {
    peek: { name: '偷看', description: '每盤開局先全部亮牌 1 秒。' },
    allowance: { name: '多一次機會', description: '每盤可以翻錯的次數 +2。' },
    autoPair: { name: '自動配對', description: '下一盤開局自動配好一組。' },
    streak: { name: '連擊加成', description: '連續配對的加成提高。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {},
} satisfies GameCopy
