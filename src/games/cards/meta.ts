import type { GameMeta } from '../../core/game'

export type CardsPerk = 'peek' | 'allowance' | 'autoPair' | 'streak' | 'heal'

export const cardsMeta: GameMeta<CardsPerk> = {
  id: 'cards',
  skill: 'memory',
  rulesVersion: 1,
  perks: [
    { id: 'peek', maxStacks: 2 },
    { id: 'allowance', maxStacks: 3 },
    { id: 'autoPair', maxStacks: 2 },
    { id: 'streak', maxStacks: 2 },
    { id: 'heal', instant: true, heal: 1 },
  ],
}
