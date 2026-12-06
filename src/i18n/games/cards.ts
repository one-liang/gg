import type { GameCopy } from '../types'

/** 牌面圖案的名稱（給報讀器用），代號對應 src/games/cards/logic.ts 的 FACES。 */
const FACE_NAMES: Record<string, string> = {
  heart: '愛心',
  star: '星星',
  moon: '月亮',
  sun: '太陽',
  bolt: '閃電',
  drop: '水滴',
  leaf: '葉子',
  flower: '花',
  crown: '皇冠',
  cloud: '雲',
  triangle: '三角形',
  square: '方塊',
  diamond: '菱形',
  ring: '圓環',
  plus: '十字',
}

export const cards = {
  name: '翻牌配對',
  rule: '翻開兩張一樣的牌就配對成功。每盤一關，盤面越來越大；一盤翻錯超過上限扣一顆心。',
  ui: {
    aria: '翻牌配對遊戲區。點一張牌翻開，再翻一張；一樣就配對成功。鍵盤用方向鍵移動，Enter 或空白鍵翻牌。',
    face: (id: string) => FACE_NAMES[id] ?? id,
    pairs: '配對',
    mistakes: '可翻錯',
    lastChance: '再錯扣心',
    mistakesLeft: (n: number) => (n > 0 ? `這一盤還可以翻錯 ${n} 次` : '再翻錯一次就扣一顆心'),
    cardHidden: (row: number, col: number) => `第 ${row} 列第 ${col} 張，蓋著`,
    cardOpen: (row: number, col: number, face: string) => `第 ${row} 列第 ${col} 張，${face}`,
    cardMatched: (row: number, col: number, face: string) => `第 ${row} 列第 ${col} 張，${face}，已配對`,
    boardStart: (pairs: number, limit: number) => `這一盤 ${pairs} 組牌，可以翻錯 ${limit} 次`,
    matched: (face: string) => `配對成功：${face}`,
    mismatched: (a: string, b: string) => `${a}和${b}不一樣，蓋回去`,
    heartLost: '翻錯超過上限，扣一顆心',
    heartLostDetail: '翻錯超過上限，扣一顆心；翻錯次數重新計算',
    points: (n: number) => `+${n}`,
  },
} satisfies GameCopy
