import type { GameCopy } from '../types'

export const eye = {
  name: '火眼金睛',
  rule: '有一格顏色稍微不同，點中它；格子越來越多、色差越來越小。每 5 題一關，點錯或超時扣一顆心。這是辨色遊戲。',
  perks: {
    halve: { name: '刪去一半', description: '下一題先刪掉一半的錯誤格子。' },
    moreTime: { name: '多想一下', description: '每題倒數增加 2 秒。' },
    hint: { name: '提示', description: '下一題的答案格會閃一下。' },
    guard: { name: '失手保護', description: '下一次點錯不扣心。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {},
} satisfies GameCopy
