export interface PerkCopy {
  name: string
  description: string
}

/** 遊戲畫面裡自己的文字：提示、判定、倒數、無障礙說明等。函式用來帶入數字。 */
export type GameUiCopy = Record<string, string | ((...args: never[]) => string)>

export interface GameCopy {
  name: string
  rule: string
  perks: Record<string, PerkCopy>
  ui: GameUiCopy
}
