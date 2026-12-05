import type { IconName } from './icons'

/** 強化卡 id 對應的圖示；沒有對應就用星芒。 */
const PERK_ICONS: Record<string, IconName> = {
  widen: 'widen',
  slow: 'slow',
  insurance: 'shield',
  precision: 'aim',
  heal: 'heart',
  halve: 'half',
  moreTime: 'clock',
  hint: 'eye',
  guard: 'shield',
  peek: 'eye',
  allowance: 'plus',
  autoPair: 'cards',
  streak: 'flame',
  skip: 'skip',
  undo: 'undo',
  freeze: 'snow',
  double: 'double',
  bigHit: 'target',
  chain: 'link',
  bombGuard: 'shield',
}

export function perkIcon(id: string): IconName {
  return PERK_ICONS[id] ?? 'spark'
}
