import type { GameMeta } from '../../core/game'

export type StackPerk = 'widen' | 'slow' | 'insurance' | 'precision' | 'heal'

export const stackMeta: GameMeta<StackPerk> = {
  id: 'stack',
  skill: 'timing',
  rulesVersion: 1,
  perks: [
    { id: 'widen' },
    { id: 'slow' },
    { id: 'insurance', maxStacks: 2 },
    { id: 'precision', maxStacks: 2 },
    { id: 'heal', instant: true, heal: 1 },
  ],
}
