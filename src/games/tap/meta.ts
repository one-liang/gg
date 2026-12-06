import type { GameMeta } from '../../core/game'

export const tapMeta: GameMeta = {
  id: 'tap',
  skill: 'reaction',
  // 2：拿掉強化卡，分數不跟有強化卡時的紀錄混在一起比
  rulesVersion: 2,
}
