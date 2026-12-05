/**
 * 介面上所有的文字都集中在 src/i18n。平台的文字在這個檔案，每款遊戲的文字在 ./games/<id>.ts。
 * 之後要加其他語言，複製一份同樣結構的檔案即可。
 */

import { cards } from './games/cards'
import { eye } from './games/eye'
import { math } from './games/math'
import { path } from './games/path'
import { stack } from './games/stack'
import { tap } from './games/tap'
import type { GameCopy } from './types'

export type { GameCopy, GameUiCopy, PerkCopy } from './types'

export const zhHant = {
  app: {
    name: 'PKGG',
    tagline: '一局就好。',
    taglineEn: 'Just one round.',
  },
  skills: {
    all: '全部',
    timing: '時機',
    perception: '眼力',
    memory: '記憶',
    puzzle: '解謎',
    math: '心算',
    reaction: '反應',
  },
  home: {
    filterLabel: '依能力篩選',
    best: '最佳',
    noBest: '還沒玩過',
    plays: (n: number) => `玩過 ${n} 次`,
    recentlyPlayed: '最近玩過',
    howToTitle: '怎麼玩',
    howTo: '每款遊戲一局一到三分鐘。三顆心用完就結束；每過一關，從三張強化卡挑一張。同一個本局編號，大家遇到的關卡和卡片都一樣。',
  },
  play: {
    notFound: '找不到這款遊戲',
    backHome: '回首頁',
    start: '開始這一局',
    countdown: '準備',
    pause: '暫停',
    resume: '繼續',
    paused: '已暫停',
    quit: '離開這局',
    quitHint: '離開後這局就結束，不能接著玩。',
    hearts: (n: number, max: number) => `剩下 ${n} 顆心（共 ${max} 顆）`,
    stage: (n: number) => `第 ${n} 關`,
    score: '分數',
    combo: (n: number) => `${n} 連擊`,
    stageClear: '過關',
    draftTitle: '選一張強化卡',
    draftHint: '三選一，選了就不能換',
    noOffers: '這次沒有可選的強化卡',
    nextStage: (n: number) => `進第 ${n} 關`,
    over: '這局結束',
    newBest: '新紀錄',
    best: '最佳',
    playAgain: '再來一局',
    seed: '本局編號',
    share: '分享成績',
    copied: '已複製成績',
    stageCleared: (n: number) => `第 ${n} 關過關`,
    draftStatus: (n: number) => `第 ${n} 關過關・三選一，選了就不能換`,
    perkStacks: (n: number) => `第 ${n} 層`,
    perkPool: '可能抽到的強化卡',
    yourBest: '你的最佳',
    notPlayed: '還沒玩過',
    seedHint: '同一個本局編號，大家遇到的關卡和卡片都一樣。',
    reached: '到達',
    duration: '用時',
    picksTitle: '這局拿到的強化卡',
    noPicks: '這局沒有拿到強化卡',
    otherGame: '換一款',
    heartsLabel: (n: number) => `剩下 ${n} 顆心`,
    pauseLabel: '暫停這一局',
    backLabel: '回首頁',
    loading: '載入中',
    shareText: (game: string, score: number, seed: string) =>
      `我在 PKGG 的「${game}」拿到 ${score} 分（本局編號 ${seed}）。一局就好。`,
  },
  settings: {
    mute: '靜音',
    unmute: '開啟音效',
  },
  /** 每款遊戲的文字放在 ./games/<id>.ts，各自維護，避免互相衝突。 */
  games: {
    stack,
    eye,
    cards,
    path,
    math,
    tap,
  } satisfies Record<string, GameCopy>,
} as const

export type Copy = typeof zhHant
export const t = zhHant
