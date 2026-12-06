/**
 * 所有遊戲在這裡註冊一次。新增一款：在 src/games/<id>/ 放 meta.ts 與 Game.vue，
 * 在 i18n 加上它的文字，再把它加進下面的 games 陣列。
 */
import type { Component } from 'vue'
import { zhHant, type GameCopy } from '../i18n/zh-Hant'
import type { GameMeta, GameModule, PerkDefinition, SkillId } from './game'
import { stackMeta } from '../games/stack/meta'
import { eyeMeta } from '../games/eye/meta'
import { cardsMeta } from '../games/cards/meta'
import { pathMeta } from '../games/path/meta'
import { mathMeta } from '../games/math/meta'
import { tapMeta } from '../games/tap/meta'

type Loader = () => Promise<Component | { default: Component }>

function defineGame<P extends string>(meta: GameMeta<P>, load: Loader): GameModule<P> {
  const copy: GameCopy = zhHant.games[meta.id]
  const perks: PerkDefinition<P>[] = meta.perks.map((spec) => {
    const text = copy.perks[spec.id]
    if (!text) throw new Error(`遊戲 ${meta.id} 的強化卡 ${spec.id} 缺少文字`)
    return { ...spec, name: text.name, description: text.description }
  })
  return {
    id: meta.id,
    name: copy.name,
    skill: meta.skill,
    rulesVersion: meta.rulesVersion,
    rule: copy.rule,
    perks,
    load,
  }
}

export const games: readonly GameModule[] = [
  defineGame(stackMeta, () => import('../games/stack/Game.vue')),
  defineGame(eyeMeta, () => import('../games/eye/Game.vue')),
  defineGame(cardsMeta, () => import('../games/cards/Game.vue')),
  defineGame(pathMeta, () => import('../games/path/Game.vue')),
  defineGame(mathMeta, () => import('../games/math/Game.vue')),
  defineGame(tapMeta, () => import('../games/tap/Game.vue')),
]

export function getGame(id: string): GameModule | undefined {
  return games.find((g) => g.id === id)
}

export const skills: readonly { id: SkillId; label: string }[] = (
  ['timing', 'perception', 'memory', 'puzzle', 'math', 'reaction'] as const
).map((id) => ({ id, label: zhHant.skills[id] }))
