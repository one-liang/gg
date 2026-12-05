import type { GameCopy } from '../types'

export const stack = {
  name: '疊高塔',
  rule: '板子左右移動，點一下落下；超出下層的部分會被切掉，越疊越窄。每 10 層一關；完全沒疊到扣一顆心，再重放這一塊。',
  perks: {
    widen: { name: '加寬', description: '下一塊板子恢復成最初的寬度。' },
    slow: { name: '慢動作', description: '接下來 5 層，板子移動速度減半。' },
    insurance: { name: '保險', description: '下一次完全沒疊到時不扣心，重放這一塊。' },
    precision: { name: '寬容', description: '完美對齊的判定範圍變寬。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {
    aria: '疊高塔遊戲區。點一下畫面或按空白鍵放下板子。',
    hint: '點一下放下板子',
    floorsLeft: (n: number) => `再 ${n} 層過關`,
    perfect: '完美',
    saved: '保險生效',
  },
} satisfies GameCopy
