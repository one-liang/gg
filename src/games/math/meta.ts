import type { GameMeta } from '../../core/game'

export type MathPerk = 'skip' | 'freeze' | 'double' | 'moreTime' | 'heal'

export const mathMeta: GameMeta<MathPerk> = {
  id: 'math',
  skill: 'math',
  rulesVersion: 1,
  perks: [
    { id: 'skip', maxStacks: 2 },
    { id: 'freeze', maxStacks: 2 },
    { id: 'double' },
    { id: 'moreTime', maxStacks: 3 },
    { id: 'heal', instant: true, heal: 1 },
  ],
}
