import type { GameCopy } from '../types'

export const path = {
  name: '一氣呵成',
  rule: '從起點一筆走過每一格，不能重複。往回拖可以退一步，走不通就按「重來」。每題一關，格子會變大並出現障礙；超時扣一顆心並換一題。',
  perks: {
    hint: { name: '提示', description: '每題可用一次，標出接下來該走的 3 步。' },
    moreTime: { name: '多一點時間', description: '每題時間增加 10 秒。' },
    skip: { name: '跳過一題', description: '下一題自動解開，照樣算過關。' },
    undo: { name: '悔一步', description: '退回不限步數，還多一顆「悔一步」按鈕。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {
    aria: '一氣呵成遊戲區。從起點拖曳經過每一格，也可以一格一格點；方向鍵移動，退格鍵退一步。',
    cellsLeft: (n: number) => `還差 ${n} 格`,
    seconds: (n: number) => `${n} 秒`,
    timeLabel: '這一題剩下的時間',
    start: '從亮起的起點開始，一筆畫過每一格',
    reset: '重來',
    undo: '悔一步',
    hint: '提示',
    hintLabel: (n: number) => `提示，這一題還能用 ${n} 次`,
    hintShown: '照著 1、2、3 走',
    hintRewound: '已退回還走得通的地方，照著 1、2、3 走',
    oneStepOnly: '只能退一步，走不通就按「重來」',
    solved: '解開了',
    skipped: '跳過這一題',
    timeout: '時間到，換一題',
  },
} satisfies GameCopy
