import type { GameCopy } from '../types'

export const stack = {
  name: '疊高塔',
  rule: '板子左右移動，點一下落下；超出下層的部分會被切掉，越疊越窄。每 10 層一關；完全沒疊到扣一顆心，再重放這一塊。',
  ui: {
    aria: '疊高塔遊戲區。點一下畫面或按空白鍵放下板子。',
    hint: '點一下放下板子',
    floorsLeft: (n: number) => `再 ${n} 層過關`,
    perfect: '完美',
  },
} satisfies GameCopy
