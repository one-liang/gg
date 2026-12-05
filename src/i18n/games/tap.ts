import type { GameCopy } from '../types'

export const tap = {
  name: '眼明手快',
  rule: '圓靶冒出來會慢慢縮小，消失前點掉它，別碰到炸彈。每一波一關；漏掉圓靶或點到炸彈扣一顆心。小小的星星靶分數三倍，漏掉不扣心。',
  perks: {
    bigHit: { name: '大範圍', description: '點擊的判定範圍變大。' },
    slow: { name: '放慢', description: '目標縮小的速度變慢。' },
    chain: { name: '連鎖', description: '點中目標時，附近的目標一起消掉。' },
    bombGuard: { name: '防爆', description: '下一次點到炸彈不扣心。' },
    heal: { name: '補心', description: '立刻回復一顆心。' },
  },
  ui: {
    aria: '眼明手快遊戲區。圓靶會在畫面各處冒出來並慢慢縮小，外圈的環是剩下的時間，消失前點掉它；深色、有引線的是炸彈，不要點。點到空白處不會扣分。',
    hint: '點掉圓靶，別碰炸彈',
    progress: '這一波的進度',
    targetsLeft: (n: number) => `還有 ${n} 個目標`,
    points: (n: number) => `+${n}`,
    missed: '漏掉',
    missedAnnounce: '漏掉一個圓靶，扣一顆心',
    goldGone: '星星靶溜走了',
    bombAnnounce: '點到炸彈，扣一顆心',
    shield: '防爆生效',
    shieldAnnounce: '防爆生效，這次不扣心',
  },
} satisfies GameCopy
