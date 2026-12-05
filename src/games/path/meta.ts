import type { GameMeta } from '../../core/game'

export type PathPerk = 'hint' | 'moreTime' | 'skip' | 'undo' | 'heal'

export const pathMeta: GameMeta<PathPerk> = {
  id: 'path',
  skill: 'puzzle',
  rulesVersion: 1,
  perks: [
    { id: 'hint', maxStacks: 2 },
    { id: 'moreTime', maxStacks: 3 },
    { id: 'skip' },
    { id: 'undo' },
    { id: 'heal', instant: true, heal: 1 },
  ],
}
