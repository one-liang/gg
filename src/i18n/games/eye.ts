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
    guarded: '保護生效',
    guardedStatus: '點錯了，失手保護生效，不扣心，繼續找',
    halveOn: '刪去一半',
    hintOn: '答案會閃一下',
    points: (n: number) => `+${n}`,
  },
} satisfies GameCopy
