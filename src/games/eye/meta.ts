import type { GameMeta } from '../../core/game'

export type EyePerk = 'halve' | 'moreTime' | 'hint' | 'guard' | 'heal'

export const eyeMeta: GameMeta<EyePerk> = {
  id: 'eye',
  skill: 'perception',
  rulesVersion: 1,
  perks: [
    { id: 'halve', maxStacks: 2 },
    { id: 'moreTime', maxStacks: 3 },
    { id: 'hint', maxStacks: 2 },
    { id: 'guard', maxStacks: 2 },
    { id: 'heal', instant: true, heal: 1 },
  ],
}
