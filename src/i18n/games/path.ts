import type { GameCopy } from '../types'

export const path = {
  name: '一氣呵成',
  rule: '從起點一筆走過每一格，不能重複。每題一關，格子會變大並出現障礙；超時扣一顆心。',
  perks: {
    hint: { name: '提示', description: '顯示接下來 3 步。' },
    moreTime: { name: '多一點時間', description: '每題時間增加 10 秒。' },
    skip: { name: '跳過一題', description: '跳過下一題，照樣算解開。' },
    undo: { name: '悔一步', description: '畫錯時可以退回一步，不用整題重來。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {},
} satisfies GameCopy
