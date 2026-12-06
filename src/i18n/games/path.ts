import type { GameCopy } from '../types'

export const path = {
  name: '一氣呵成',
  rule: '從起點一筆走過每一格，不能重複。往回拖可以退一步，走不通就按「重來」。每題一關，格子會變大並出現障礙；超時扣一顆心並換一題。',
  ui: {
    aria: '一氣呵成遊戲區。從起點拖曳經過每一格，也可以一格一格點；方向鍵移動，退格鍵退一步。',
    cellsLeft: (n: number) => `還差 ${n} 格`,
    seconds: (n: number) => `${n} 秒`,
    timeLabel: '這一題剩下的時間',
    start: '從亮起的起點開始，一筆畫過每一格',
    reset: '重來',
    oneStepOnly: '只能退一步，走不通就按「重來」',
    solved: '解開了',
    timeout: '時間到，換一題',
  },
} satisfies GameCopy
