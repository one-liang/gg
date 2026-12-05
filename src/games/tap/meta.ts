import type { GameMeta } from '../../core/game'

export type TapPerk = 'bigHit' | 'slow' | 'chain' | 'bombGuard' | 'heal'

export const tapMeta: GameMeta<TapPerk> = {
  id: 'tap',
  skill: 'reaction',
  rulesVersion: 1,
  perks: [
    { id: 'bigHit', maxStacks: 2 },
    { id: 'slow', maxStacks: 2 },
    { id: 'chain' },
    { id: 'bombGuard', maxStacks: 2 },
    { id: 'heal', instant: true, heal: 1 },
  ],
}
