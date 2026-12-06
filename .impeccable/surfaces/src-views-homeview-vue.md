---
version: 1
slug: "src-views-homeview-vue"
primary_target: "src/views/HomeView.vue"
related_targets: ["src/views/PlayView.vue"]
---

# 介面簡報：PKGG 平台（首頁、遊戲頁、過關、結算）

**範圍與模式：** 首頁遊戲牆、遊戲外框（說明、倒數、遊戲中、暫停、過關、結算）。模式：Experience，遊戲本身從第一個畫面就是主角。

**受眾與任務：** 通勤、排隊的輕度玩家，手機直拿單手操作；任務是在幾秒內挑一款、開一局，打完想再來一局或換一款。

**限制：** 只有繁體中文；單指可玩；遵守 reduced motion；分數在有真實資料前標示為範例。

**選定方向：** 小遊戲網站的標準做法（使用者選定），對標 Poki 與 NYT Games 的工藝水準。

**最該被記住的一刻：** 一局結束時分數從 0 數上去，破紀錄時「新紀錄」章斜斜蓋下來。（原本是過關時的強化卡三選一，2026-12-06 拿掉 Roguelike 強化卡後改成結算。）

## Direction contract

THESIS：PKGG 照小遊戲網站的慣例做，打開就是可以玩的遊戲牆，點一下就開局；拒絕「大標語加一排功能介紹」的行銷首頁。工藝標準是 Poki 的即開即玩和 NYT Games 的精緻收尾。

OWN-WORLD：淺色底 #F7F7FB、墨色 #0F172A、主色紫 #6D28D9；六款遊戲各有一組飽和色加淺底色。16px 圓角卡片、柔和的多層陰影、膠囊形篩選鈕。中文用 Noto Sans TC，Logo 與數字用 Rubik。每款遊戲有一張自繪 SVG 封面，畫的是那款遊戲真正的畫面元素，不用通用圖示。

STORY：訪客一眼看到六款遊戲和自己的最佳分數，點封面進入遊戲頁，讀一句規則，按「開始」。一局一到三分鐘；過關停一下就直接進下一關；結算畫面給分數、最佳紀錄、可分享的成績卡，以及「再來一局」和「換一款」。

FIRST VIEWPORT：手機 390 寬：頂列左邊 PKGG 字標加「一局就好。」，右邊靜音鈕；下方一排可橫向捲動的能力篩選；再下方兩欄遊戲封面卡，三列共六張全部在第一屏內，每張有封面插圖、遊戲名、能力、最佳分數。主要動作就是點封面。桌機改三欄、最大寬度 1080px 置中，封面放大。

FORM：類別標準做法（使用者選的標準選項，不在我排序的七個候選中），對標 Poki、NYT Games。seed key c4d3e0b4。招牌互動：結算的分數跳動與「新紀錄」蓋章；動態語法是 200–450ms 的 expo.out 進場、點擊時 back.out 的彈性縮放、分數跳動、扣心時輕微震動。

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## 尚未決定

- 排行榜上線前，結算畫面的「分享成績卡」格式細節。
