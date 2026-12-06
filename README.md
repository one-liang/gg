# PKGG・一局就好

六款一到三分鐘的小遊戲，手機直接玩：疊高塔、火眼金睛、翻牌配對、一氣呵成、神機妙算、眼明手快。

線上玩：<https://one-liang.github.io/gg/>

每款遊戲共用同一套輕度 Roguelike 迴圈：關卡越來越難、三顆心用完就結束、每過一關從三張強化卡挑一張，沒有永久成長。每一局都有本局編號（亂數種子），同一個編號，大家遇到的關卡和強化卡都一樣。分數只存在自己的瀏覽器裡。

| 遊戲 | 考什麼 | 一關是什麼 |
|---|---|---|
| 疊高塔 | 時機 | 每 10 層一關 |
| 火眼金睛 | 眼力（辨色） | 每 5 題一關 |
| 翻牌配對 | 記憶 | 每盤一關 |
| 一氣呵成 | 解謎（一筆畫） | 每題一關 |
| 神機妙算 | 心算 | 每 8 題一關 |
| 眼明手快 | 反應 | 每一波一關 |

## 開發

需要 Node 22 以上與 pnpm（版本見 `package.json` 的 `packageManager`）。

```sh
pnpm install
pnpm dev          # http://localhost:5173/gg/
pnpm test         # Vitest
pnpm typecheck    # vue-tsc
pnpm build        # 產出 dist/，含 PWA 的 service worker
```

想指定本局編號，在網址加上 `?seed=`，例如 `#/play/stack?seed=4F2A-91C0`。

## 技術

Vue 3（`<script setup>`）、TypeScript、Vite、Vue Router（hash 模式）、Pinia、VueUse、GSAP。遊戲用 DOM 或 SVG 繪製，不用遊戲引擎。音效用 Web Audio 即時合成。字型自架（Noto Sans TC、Rubik）。用 vite-plugin-pwa 做成可安裝、可離線的 PWA。

## 專案結構

```
src/
  core/         平台核心：亂數（rng）、一局的狀態機（run）、遊戲約定（game）、註冊（registry）、分數、音效
  games/<id>/   每款遊戲：meta.ts（能力、規則版本、強化卡規格）與 Game.vue（玩法）
  i18n/         所有文字；平台在 zh-Hant.ts，每款遊戲在 games/<id>.ts
  components/   共用元件：封面、心、強化卡三選一、結算、圖示
  views/        首頁與遊戲頁
  styles/       設計 token 與基本樣式
```

## 新增一款遊戲

1. 在 `src/core/game.ts` 的 `GameId` 加上代號。
2. 建 `src/games/<id>/meta.ts`：能力、規則版本、強化卡規格。
3. 建 `src/i18n/games/<id>.ts`：名稱、規則、強化卡文字與遊戲畫面文字，並加進 `src/i18n/zh-Hant.ts`。
4. 建 `src/games/<id>/Game.vue`：接收 `host` prop，用 `host.report()` 回報得分、失誤、扣心與過關，並用 `defineExpose<GameHandle>()` 公開 `start`、`pause`、`resume`、`destroy`。亂數一律用 `host.stageRng()`，計時一律用 `gsap.ticker`，暫停時才會真的停住。可以參考 `src/games/stack/Game.vue`。
5. 在 `src/core/registry.ts` 註冊，並在 `src/components/GameCover.vue` 畫封面。

規則改了就把 `meta.ts` 的 `rulesVersion` 加一，新舊分數才不會混在一起比。

## 部署

推到 `main` 時，GitHub Actions 會測試、建置並部署到 GitHub Pages。分支採 Git Flow：功能從 `develop` 開 `feature/<名稱>`，發佈走 `release/<版本>`。
