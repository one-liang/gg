import type { GameMeta } from '../../core/game'

export const eyeMeta: GameMeta = {
  id: 'eye',
  skill: 'perception',
  // 2：拿掉強化卡，分數不跟有強化卡時的紀錄混在一起比
  rulesVersion: 2,
}
