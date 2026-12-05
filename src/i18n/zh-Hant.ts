/**
 * 介面上所有的文字都集中在這裡。之後要加其他語言，複製一份同樣結構的物件即可。
 */

export interface PerkCopy {
  name: string
  description: string
}

export interface GameCopy {
  name: string
  rule: string
  perks: Record<string, PerkCopy>
}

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
  games: {
    stack: {
      name: '疊高塔',
      rule: '板子左右移動，點一下落下；超出下層的部分會被切掉，越疊越窄。每 10 層一關，板子完全沒疊到就結束。',
      perks: {
        widen: { name: '加寬', description: '下一塊板子恢復成最初的寬度。' },
        slow: { name: '慢動作', description: '接下來 5 層，板子移動速度減半。' },
        insurance: { name: '保險', description: '下一次完全沒疊到時不扣心，重放這一塊。' },
        precision: { name: '寬容', description: '完美對齊的判定範圍變寬。' },
        heal: { name: '補心', description: '立刻回復一顆心。' },
      },
    },
    eye: {
      name: '火眼金睛',
      rule: '有一格顏色稍微不同，點中它；格子越來越多、色差越來越小。每 5 題一關，點錯或超時扣一顆心。這是辨色遊戲。',
      perks: {
        halve: { name: '刪去一半', description: '下一題先刪掉一半的錯誤格子。' },
        moreTime: { name: '多想一下', description: '每題倒數增加 2 秒。' },
        hint: { name: '提示', description: '下一題的答案格會閃一下。' },
        guard: { name: '失手保護', description: '下一次點錯不扣心。' },
        heal: { name: '補心', description: '立刻回復一顆心。' },
      },
    },
    cards: {
      name: '翻牌配對',
      rule: '翻開兩張一樣的牌就配對成功。每盤一關，盤面越來越大；一盤翻錯超過上限扣一顆心。',
      perks: {
        peek: { name: '偷看', description: '每盤開局先全部亮牌 1 秒。' },
        allowance: { name: '多一次機會', description: '每盤可以翻錯的次數 +2。' },
        autoPair: { name: '自動配對', description: '下一盤開局自動配好一組。' },
        streak: { name: '連擊加成', description: '連續配對的加成提高。' },
        heal: { name: '補心', description: '立刻回復一顆心。' },
      },
    },
    path: {
      name: '一氣呵成',
      rule: '從起點一筆走過每一格，不能重複。每題一關，格子會變大並出現障礙；超時扣一顆心。',
      perks: {
        hint: { name: '提示', description: '顯示接下來 3 步。' },
        moreTime: { name: '多一點時間', description: '每題時間增加 10 秒。' },
        skip: { name: '跳過一題', description: '跳過下一題，照樣算解開。' },
        undo: { name: '悔一步', description: '畫錯時可以退回一步，不用整題重來。' },
        heal: { name: '補心', description: '立刻回復一顆心。' },
      },
    },
    math: {
      name: '神機妙算',
      rule: '算式出現就判斷對或錯；連續答對有加成。每 8 題一關，從加減進階到加減乘除混合；答錯或超時扣一顆心。',
      perks: {
        skip: { name: '跳過', description: '跳過一題，不扣心。' },
        freeze: { name: '時間暫停', description: '下一題的倒數暫停 5 秒。' },
        double: { name: '雙倍分數', description: '接下來 5 題分數加倍。' },
        moreTime: { name: '多想一下', description: '每題倒數增加 1 秒。' },
        heal: { name: '補心', description: '立刻回復一顆心。' },
      },
    },
    tap: {
      name: '眼明手快',
      rule: '目標冒出來就點掉，別碰到炸彈。每一波一關；漏掉目標或點到炸彈扣一顆心。',
      perks: {
        bigHit: { name: '大範圍', description: '點擊的判定範圍變大。' },
        slow: { name: '放慢', description: '目標縮小的速度變慢。' },
        chain: { name: '連鎖', description: '點中目標時，附近的目標一起消掉。' },
        bombGuard: { name: '防爆', description: '下一次點到炸彈不扣心。' },
        heal: { name: '補心', description: '立刻回復一顆心。' },
      },
    },
  } satisfies Record<string, GameCopy>,
} as const

export type Copy = typeof zhHant
export const t = zhHant
