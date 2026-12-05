import type { GameCopy } from '../types'

export const math = {
  name: '神機妙算',
  rule: '算式出現就判斷對或錯；連續答對有加成。每 8 題一關，從加減進階到加減乘除混合；答錯或超時扣一顆心。',
  perks: {
    skip: { name: '跳過', description: '跳過一題，不扣心。' },
    freeze: { name: '時間暫停', description: '下一題的倒數暫停 5 秒。' },
    double: { name: '雙倍分數', description: '接下來 5 題分數加倍。' },
    moreTime: { name: '多想一下', description: '每題倒數增加 1 秒。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {},
} satisfies GameCopy
