import type { GameCopy } from '../types'

export const math = {
  name: '神機妙算',
  rule: '算式出現就判斷對或錯；答得快、連續答對都有加成。每 8 題一關，從加減進階到加減乘除混合；答錯或超時扣一顆心。',
  ui: {
    aria: '神機妙算遊戲區。判斷算式對或錯：按左方向鍵或 F 選「錯」，按右方向鍵或 J 選「對」。',
    ask: '對還是錯？',
    yes: '對',
    no: '錯',
    yesLabel: '對，算式正確',
    noLabel: '錯，算式不正確',
    progress: (n: number, total: number) => `第 ${n} 題／共 ${total} 題`,
    progressShort: (n: number, total: number) => `${n}/${total}`,
    right: (points: number) => `答對了 +${points}`,
    streak: (combo: number, points: number) => `連對 ${combo} 題 +${points}`,
    /** equation 是帶正確答案的算式；wasTrue 表示畫面上的算式本來就對。 */
    wrong: (equation: string, wasTrue: boolean) => (wasTrue ? `答錯了，${equation} 是對的` : `答錯了，應該是 ${equation}`),
    timeout: (equation: string, wasTrue: boolean) => (wasTrue ? `時間到，${equation} 是對的` : `時間到，應該是 ${equation}`),
    plus: '加',
    minus: '減',
    times: '乘',
    divide: '除以',
    equals: '等於',
    say: (equation: string) => `${equation}，對還是錯？`,
  },
} satisfies GameCopy
