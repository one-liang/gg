import type { GameCopy } from '../types'

export const tap = {
  name: '眼明手快',
  rule: '目標冒出來就點掉，別碰到炸彈。每一波一關；漏掉目標或點到炸彈扣一顆心。',
  perks: {
    bigHit: { name: '大範圍', description: '點擊的判定範圍變大。' },
    slow: { name: '放慢', description: '目標縮小的速度變慢。' },
    chain: { name: '連鎖', description: '點中目標時，附近的目標一起消掉。' },
    bombGuard: { name: '防爆', description: '下一次點到炸彈不扣心。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {},
} satisfies GameCopy
