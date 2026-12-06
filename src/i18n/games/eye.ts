import type { GameCopy } from '../types'

export const eye = {
  name: '火眼金睛',
  rule: '有一格顏色稍微不同，點中它；格子越來越多、色差越來越小。每 5 題一關，點錯或超時扣一顆心。這是辨色遊戲。',
  ui: {
    aria: '火眼金睛遊戲區。找出顏色稍微不同的那一格並點它；也可以用方向鍵移動、Enter 或空白鍵選取。',
    grid: (n: number) => `${n} 乘 ${n} 的色塊`,
    cell: (row: number, col: number) => `第 ${row} 列第 ${col} 格`,
    question: (n: number, total: number) => `第 ${n} 題，共 ${total} 題`,
    progress: (n: number, total: number) => `${n}／${total}`,
    secondsLeft: (n: number) => `剩 ${n} 秒`,
    correct: (points: number) => `答對了，加 ${points} 分`,
    wrong: (row: number, col: number) => `點錯了，答案在第 ${row} 列第 ${col} 格`,
    timeout: (row: number, col: number) => `時間到，答案在第 ${row} 列第 ${col} 格`,
    points: (n: number) => `+${n}`,
  },
} satisfies GameCopy
