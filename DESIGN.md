---
name: PKGG
description: 一局就好。手機直拿、一到三分鐘一局的短局技巧小遊戲平台。
colors:
  brand: "#6d28d9"
  brand-strong: "#5b21b6"
  brand-soft: "#ede9fe"
  brand-ink: "#4c1d95"
  stack: "#e5484d"
  stack-strong: "#ce2c31"
  stack-soft: "#feebec"
  eye: "#f76b15"
  eye-strong: "#c2410c"
  eye-soft: "#ffefe4"
  cards: "#3e63dd"
  cards-strong: "#3451b2"
  cards-soft: "#edf1fd"
  path: "#12a594"
  path-strong: "#0b7a6e"
  path-soft: "#e2f7f3"
  math: "#d6409f"
  math-strong: "#b02c80"
  math-soft: "#fceaf5"
  tap: "#ffb224"
  tap-strong: "#a35200"
  tap-soft: "#fff5de"
  danger: "#dc2626"
  success: "#15803d"
  heart-red: "#e5484d"
  ground: "#f7f7fb"
  surface: "#ffffff"
  on-strong: "#ffffff"
  ink: "#0f172a"
  ink-2: "#334155"
  ink-3: "#475569"
  ink-4: "#64748b"
  line: "#e2e8f0"
  line-strong: "#cbd5e1"
typography:
  display:
    fontFamily: "'Rubik Variable', 'Noto Sans TC Variable', system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 800
    lineHeight: 1
    letterSpacing: "-0.02em"
  score:
    fontFamily: "'Rubik Variable', 'Noto Sans TC Variable', system-ui, sans-serif"
    fontSize: "4rem"
    fontWeight: 700
    lineHeight: 1.05
    letterSpacing: "-0.02em"
    fontFeature: '"tnum"'
  hud-score:
    fontFamily: "'Rubik Variable', 'Noto Sans TC Variable', system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 700
    lineHeight: 1
    fontFeature: '"tnum"'
  headline-lg:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "2rem"
    fontWeight: 900
    lineHeight: 1.25
  headline:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "1.5rem"
    fontWeight: 900
    lineHeight: 1.25
  title:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 900
    lineHeight: 1.35
  body:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.6
  button:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "1.0625rem"
    fontWeight: 700
  button-lg:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 700
  label-lg:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "0.9375rem"
    fontWeight: 700
  label:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "0.8125rem"
    fontWeight: 700
  caption:
    fontFamily: "'Noto Sans TC Variable', 'PingFang TC', 'Microsoft JhengHei', system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  r-8: "8px"
  r-16: "16px"
  r-24: "24px"
  r-pill: "999px"
spacing:
  sp-4: "4px"
  sp-8: "8px"
  sp-12: "12px"
  sp-16: "16px"
  sp-20: "20px"
  sp-24: "24px"
  sp-32: "32px"
components:
  button-primary:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-strong}"
    typography: "{typography.button}"
    rounded: "{rounded.r-pill}"
    padding: "0 24px"
    height: "52px"
  button-primary-start:
    textColor: "{colors.on-strong}"
    typography: "{typography.button-lg}"
    rounded: "{rounded.r-pill}"
    height: "56px"
    width: "340px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.button}"
    rounded: "{rounded.r-pill}"
    padding: "0 24px"
    height: "52px"
  icon-button:
    textColor: "{colors.ink-2}"
    rounded: "{rounded.r-pill}"
    size: "44px"
  chip-filter:
    backgroundColor: "{colors.brand-soft}"
    textColor: "{colors.brand-ink}"
    typography: "{typography.label-lg}"
    rounded: "{rounded.r-pill}"
    padding: "0 16px"
    height: "44px"
  chip-filter-selected:
    backgroundColor: "{colors.brand}"
    textColor: "{colors.on-strong}"
  game-tag:
    typography: "{typography.label}"
    rounded: "{rounded.r-pill}"
    padding: "2px 12px"
  game-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r-16}"
    padding: "8px 12px 12px"
  panel-quiet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.r-16}"
    padding: "16px 20px"
  perk-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.r-16}"
  dialog-card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.r-24}"
    padding: "24px"
    width: "320px"
  result-sheet:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.r-24}"
    padding: "24px 20px 20px"
    width: "480px"
  play-column:
    backgroundColor: "{colors.ground}"
    rounded: "{rounded.r-24}"
    width: "560px"
---

<!-- 各段標題、frontmatter 鍵名、token 名稱、Named Rule 與 Do/Don't 標記保留英文，因為 impeccable 工具會依此解析；內容一律使用繁體中文。 -->

# Design System: PKGG

## Overview

**Creative North Star: "擦得發亮的遊戲牆"**

PKGG 照小遊戲網站的標準做法：打開就是遊戲牆，點封面就開局。不加主題包裝，也不玩刻意的怪招，而是把慣例做到精品水準：牆面、分類、點了馬上玩的流程對標 Poki；字體、留白、結算與分享的收尾對標 NYT Games。整個系統是一面微藍紙白的牆，上面掛著六張各自帶色的遊戲卡；平台本身退到後面，讓每款遊戲的顏色和畫面當主角。

密度以「手機一屏看完」為準：390 寬的手機上兩欄六張封面全部進第一屏，桌機三欄、最寬 1080px。遊戲頁是一條最寬 560px 的直式欄位，桌機時整頁鋪上那款遊戲的淺色，欄位靠底色差從整片淺色裡跳出來。圓角大方（卡片 16px、大面板 24px、控制項一律膠囊形）；整個介面是平的，不用陰影，分層靠底色差與細框線。

動畫是回饋，不是裝飾：大面積的進場用 expo.out 快速落定，退場用 power2.in 乾脆收走，帶過衝的 back.out 只留給點擊、翻牌、蓋章、分數跳動這種「有事發生」的小物件。招牌時刻是過關後的強化卡三選一：發牌、翻面、選一張、其餘兩張翻回背面收走。確定拒絕的視覺：大標語加一排功能介紹的行銷式首頁、以通用圖示或圖庫圖充當遊戲封面、台語風格之類的主題包裝。

**Key Characteristics:**
- 微藍紙白底上的白色卡片；一款遊戲一組顏色（base／strong／soft），平台紫只管平台層。
- 自繪 SVG 封面，畫的是那款遊戲裡真的會出現的東西。
- 中文用 Noto Sans TC 粗體（名稱 900、標籤 700），數字一律 Rubik 等寬數字。
- 卡片 16px、大面板 24px、控制項膠囊形；全平面不用陰影，白色元素靠 1.5px 內框線分邊。
- GSAP 動畫：expo.out 進場、power2.in 退場、back.out 只給小物件的彈跳。
- 手機直拿、單手可玩：點擊範圍至少 44px，主要按鈕 52–56px。

## Colors

冷白與墨藍打底，一個平台紫負責平台層，六組飽和的遊戲色各自負責自己的遊戲。

### Primary
- **對決紫** (#6d28d9): 平台的聲音：PKGG 字標、選中的能力篩選鈕、全站焦點環，以及不在任何遊戲範圍內時主按鈕的底色。進到遊戲頁就讓位給遊戲色，只剩焦點環還是紫色。
- **深對決紫** (#5b21b6): 文字連結。
- **薰衣草霧** (#ede9fe): 未選中篩選鈕的底、選取文字的底。
- **紫墨** (#4c1d95): 薰衣草霧上的文字（未選中篩選鈕、選取文字）。

### Secondary
每款遊戲一組變數，掛在 `[data-game]` 上；元件只讀 `--g`（base，畫圖用）、`--g-strong`（放白字的底，以及白底、淺底上的彩色字）、`--g-soft`（淺底），不寫死某一款的顏色。`--g-on` 是 base 上的文字色（眼明手快是深棕 #3d2400，其餘是白色）；目前沒有任何文字放在 base 上，這個槽是保留位。
- **磚紅・疊高塔** (stack #e5484d／stack-strong #ce2c31／stack-soft #feebec)
- **火橘・火眼金睛** (eye #f76b15／eye-strong #c2410c／eye-soft #ffefe4)
- **牌背藍・翻牌配對** (cards #3e63dd／cards-strong #3451b2／cards-soft #edf1fd)
- **路徑青・一氣呵成** (path #12a594／path-strong #0b7a6e／path-soft #e2f7f3)
- **桃紅・神機妙算** (math #d6409f／math-strong #b02c80／math-soft #fceaf5)
- **琥珀・眼明手快** (tap #ffb224／tap-strong #a35200／tap-soft #fff5de)：琥珀 base 太亮，放不了白字，所以 strong 壓到焦糖棕才撐得起白字。

base 用在封面元素、目標、方塊、計時條、進度點、強化卡正面的條紋圖框、最近玩過的色點；strong 用在主按鈕、過關徽章、新紀錄章、強化卡背面、能力名與關卡文字、倒數數字；soft 用在封面底、遊戲標籤底、桌機遊戲頁的整頁底、疊高塔的棋盤底。

### Tertiary
- **警示紅** (#dc2626): 答錯與超時、快到時間的計時條與時鐘、答錯的空心圈、漏掉的目標、點到炸彈的爆炸圈、翻錯的牌與最後一次容錯。
- **完成綠** (#15803d): 答對、配對成功的勾、保險生效、「已複製」狀態訊息。
- **心形紅** (#e5484d): 三顆心的固定顏色，不跟著遊戲換色；空心時改成強線色的外框。

### Neutral
- **微藍紙白** (#f7f7fb): 全站底色、手機上的遊戲欄位底色；倒數與過關時的半透明面紗也是它。
- **卡面白** (#ffffff): 遊戲卡、面板、對話框、強化卡正面、結算面板。
- **反白字** (#ffffff): 對決紫與 `--g-strong` 上的文字和圖示。
- **夜墨藍** (#0f172a): 主要文字與分數；深色 scrim 和遊戲卡的框線都用它的 RGB 調透明度。
- **石板灰** (#334155): 內文、規則說明、圖示按鈕的圖示色。
- **次要灰** (#475569): 標籤、標語、統計標題、分數旁的小字。
- **淡灰** (#64748b): 最弱的資訊：還沒玩過、遊玩次數、本局編號說明。
- **髮絲線** (#e2e8f0): 安靜容器的內框線、結算統計的分隔線、計時條軌道。
- **強線** (#cbd5e1): 次要按鈕與對錯鈕的外框、翻牌配對的牌面框、空心的心、未答的進度點、頁面捲軸。

### Named Rules
**The Game Owns Its Colour Rule.** 進到 `[data-game]` 範圍，所有彩色都來自那款遊戲的一組變數；平台紫只留在首頁的平台層和全站焦點環。主按鈕寫成 `var(--g-strong, var(--brand))`，同一個元件在遊戲外是紫色、在遊戲裡就是遊戲色。

**The Strong Carries Text Rule.** 白字只放在 `--g-strong` 或對決紫上；`--g` 只拿來畫圖，不墊文字；`--g-soft` 與白底上的彩色字一律用 `--g-strong`。

## Typography

**Display Font:** Rubik Variable（備援 Noto Sans TC Variable、system-ui），只給字標與大數字
**Body Font:** Noto Sans TC Variable（備援 PingFang TC、Microsoft JhengHei、system-ui）
**Label/Mono Font:** Rubik Variable 加 `tabular-nums`，所有獨立數字專用

兩套字型都用 @fontsource 自架（`@fontsource-variable/noto-sans-tc`、`@fontsource-variable/rubik`），PWA 離線時也拿得到。

**Character:** 圓潤幾何的 Rubik 管字標和數字，像一塊計分板；Noto Sans TC 的粗黑體管中文名稱與標題，筆畫厚實，在晃動的車廂裡也讀得清楚。兩者都偏圓、偏重，友善但不幼稚。

### Hierarchy
- **Display** (800, 2rem，≥720px 放大到 2.75rem, 1, -0.02em): 只給 PKGG 字標，Rubik、對決紫。
- **Score** (700, 4rem, 1.05, -0.02em): 結算畫面的本局分數，Rubik 等寬數字，從 0 數到最終分數。
- **HUD Score** (700, 2rem, 1): 遊戲中右上角的即時分數，Rubik 等寬數字、靠右對齊。
- **Headline Large** (900, 2rem, 1.25): 遊戲說明頁的遊戲名。
- **Headline** (900, 1.5rem, 1.25): 對話層標題：暫停、選一張強化卡、過關文字。
- **Title** (900, 1.0625rem, 1.35): 遊戲卡名稱（≥720px 放大到 1.25rem）、強化卡名、區塊標題、遊戲頁頂列的遊戲名；結算標題用 1.25rem。
- **Body** (400, 0.9375rem, 1.6): 規則與玩法說明；行寬上限 60ch／34em。
- **Button** (700, 1.0625rem): 一般按鈕；開始鈕用 **Button Large** (700, 1.25rem)。
- **Label Large** (700, 0.9375rem): 篩選鈕、標語、最近玩過、結算上的遊戲名。
- **Label** (700, 0.8125rem): 能力名、遊戲標籤、關卡、小區塊標題（「可能抽到的強化卡」「這局拿到的強化卡」）。
- **Caption** (400, 0.75rem): 結算統計的標題、本局編號說明；連擊標籤用同字級加粗到 700。

### Named Rules
**The Numbers Are Rubik Rule.** 獨立出現的數字（分數、最佳、倒數、時間、遊玩次數、本局編號）一律套 `.num`：Rubik 加等寬數字，跳動時寬度不晃。夾在中文句子裡的數字（「第 3 關」）跟著 Noto Sans TC。

**The Heavy Names Rule.** 中文只用三個字重：名稱與標題 900、標籤與按鈕 700、內文 400；Rubik 數字用 500–800。不用細字。

## Layout

手機優先，只有一個斷點：720px。

- **首頁：** 最寬 1080px 置中；左右留白 16px（≥720px 為 32px），上下尊重 safe-area。遊戲牆兩欄、間距 12px，≥720px 改三欄、間距 20px；封面比例 4:3。篩選列可橫向捲動、隱藏捲軸，手機上左右出血到螢幕邊緣，桌機收回內容寬。最近玩過是可換行的膠囊列；玩法說明框的寬度跟著 60ch 的文字收窄。
- **遊戲頁：** 一條直式欄位，最寬 560px、高 100dvh、本身不捲動。由上而下是頂列（返回／遊戲名加關卡／暫停；沒有暫停鈕時放同寬的佔位，讓標題保持置中）、HUD（左邊心、右邊分數）、遊戲區（撐滿剩下的高度，所有覆蓋層絕對定位鋪滿）。≥720px 時欄位高 min(100dvh − 48px, 920px)、上下置中留白、24px 圓角加 1.5px 淡墨色框線（rgb(15 23 42 / 0.08)），整頁鋪上 `--g-soft`；不加陰影。
- **說明頁：** 單欄置中，封面與開始鈕最寬 340px，強化卡池與規則最寬 34em。
- **結算：** 手機上是從底部升起的面板，≥720px 改成置中的對話框；最寬 480px。
- **強化卡：** 三欄等寬，卡片比例 5:8，間距 12px（≥720px 為 20px），整手最寬 560px。
- **間距節奏：** 4／8／12／16／20／24／32px；元件內部多用 8–12，區塊之間用 32。
- **點擊範圍：** 最小 44px（圖示鈕、篩選鈕、最近玩過），按鈕 52px，開始鈕 56px。圖示鈕比圖示大，用負邊距讓圖示本身對齊內容邊緣。

### Named Rules
**The One Column Rule.** 遊戲頁永遠是一條最寬 560px 的直式欄位，桌機也不改成橫式版面；多出來的空間交給 `--g-soft` 鋪底。

## Elevation & Depth

平面式：介面不用任何投影。分層只靠三件事：底色差（白色元素放在微藍紙白上、桌機遊戲欄位放在 `--g-soft` 上）、1.5px 的內框線、覆蓋層的 scrim。彩色實心元素（主按鈕、過關徽章、新紀錄章、牌背）靠自己的顏色就夠突出，不加框也不墊光暈；scrim 上的白色面板靠明暗對比浮出來，也不加陰影。

### Shadow Vocabulary
`box-shadow` 只剩畫線的用法：沒有模糊、沒有位移。
- **內框線** (`box-shadow: inset 0 0 0 1.5px var(--line)`): 安靜的白色容器：玩法說明、強化卡池、最近玩過的膠囊、火眼金睛盤面、一氣呵成的托盤、神機妙算的題目卡、翻牌配對的計分膠囊。
- **強線內框** (`box-shadow: inset 0 0 0 1.5px var(--line-strong)`): 能點的白色元素與疊在白底上的白色小物件：次要按鈕與神機妙算的對錯鈕（懸停加深到淡灰 `--ink-4`）、翻牌配對的牌面、遊戲裡的飄字膠囊、火眼金睛的錯誤標記。
- **卡片框線** (`box-shadow: inset 0 0 0 1.5px rgb(15 23 42 / 0.08)`): 首頁遊戲卡。畫在 `::after` 上、疊在封面上面，白色卡身和彩色封面都有邊；懸停加深到 0.2。桌機遊戲欄位用同一個顏色的 1.5px border，因為遊戲區常跟整頁一樣是淺色。
- **狀態框** (`box-shadow: inset 0 0 0 2–3px …`): 成功綠、警示紅、冰藍，標出答對、答錯、超時、冰凍的題目卡與對錯鈕，以及翻錯的牌。
- **選取圈** (`box-shadow: 0 0 0 3px var(--g)`): 可以選的強化卡在懸停時外圈加一道遊戲色；火眼金睛揭曉答案時用白圈加夜墨藍圈。

覆蓋層：暫停與結算用深色 scrim rgb(15 23 42 / 0.45)；選卡用更深的 rgb(15 23 42 / 0.7) 加 3px 背景模糊，讓白色強化卡最突出；倒數與過關用淺色面紗 rgb(247 247 251 / 0.72) 與 0.6，遊戲畫面還隱約看得到。

### Named Rules
**The Flat Surface Rule.** 介面不用投影：`box-shadow` 只能畫沒有模糊、沒有位移的實線（內框線或外圈），也不用 `drop-shadow` 濾鏡或墊在按鈕下的光暈。分層靠底色差、框線與 scrim。遊戲棋盤裡的立體材質（疊高塔板子的上亮下暗內框）和眼明手快飄字的白色描邊，是畫法不是投影，不受這條限制。

**The Ink-Tinted Line Rule.** 要同時壓在彩色和白色上的框線（遊戲卡）與深色 scrim，用夜墨藍 rgb(15 23 42) 調透明度，不用純黑。

**The Inset Hairline Rule.** 白色容器用 1.5px 的內框線畫邊，不用 border 屬性；只有分隔線（結算的三格統計）用 1px 實線。

## Shapes

- **圓角階梯：** 16px 給卡片（遊戲卡、強化卡、玩法說明、強化卡池）；24px 給大面（說明頁封面、暫停卡、結算面板、桌機遊戲欄位、火眼金睛盤面）；膠囊形給所有控制項與標籤（按鈕、圖示鈕、篩選鈕、遊戲標籤、連擊、進度點、計時條）；8px 只給「新紀錄」章，斜放 8°，像蓋上去的章。
- **圓形：** 強化卡上的圖示徽章、過關的獎盃徽章、最近玩過的色點。
- **裁切：** 遊戲卡 overflow 隱藏，封面滿版貼到卡緣；懸停時封面在卡內放大 1.05。
- **斜紋：** 強化卡正面上半是 `--g` 加 45° 白色細斜紋（6px 實、8px 空，18% 白），背面是 `--g-strong` 加同款較淡的斜紋（14% 白）與 Rubik「PK」字樣，正反看得出是同一張牌。翻牌配對的封面牌背也畫斜線呼應。
- **圖示：** Icon.vue 的自繪線條圖示，24×24 網格、2px 筆畫、圓頭圓角，顏色跟著 currentColor。
- **封面：** 200×150 的 SVG，`xMidYMid slice` 填滿 4:3 框；底色 `--g-soft`，元素用 `--g`、`--g-strong` 與白，小圓角（rx 2.5–12）延續介面的圓潤。

### Named Rules
**The Pill Control Rule.** 按鈕、圖示鈕、篩選鈕和所有標籤都是膠囊形；卡片和面板用 16px／24px，不做成膠囊。

## Components

### Buttons
- **Shape:** 膠囊形 (999px)，高 52px、左右內距 24px，Button 字級，圖示與文字間距 8px。
- **Primary:** 底色 `var(--g-strong, var(--brand))`：遊戲裡是遊戲色，遊戲外是對決紫；反白字；不墊光暈。開始鈕放大成 Button Large、高 56px、最寬 340px；結算的「再來一局」撐滿寬度。
- **Hover / Focus:** 主按鈕懸停時亮度提高 6%；按下縮到 0.97（160ms）；顏色與框線 280ms，都用 `--ease-out`。焦點環是 3px 對決紫實線、外推 3px。停用時 45% 不透明。
- **Secondary:** 卡面白底、夜墨藍字、1.5px 強線內框，懸停時內框加深到淡灰。結算裡「分享成績」「換一款」兩顆並排，字級縮到 0.9375rem。
- **Icon button:** 44px 圓形、透明底、石板灰圖示；懸停時墊上 rgb(15 23 42 / 0.06)。

### Chips
- **Style:** 能力篩選鈕是膠囊形、高 44px、左右 16px、Label Large；未選中是薰衣草霧底加紫墨字，選中是對決紫底加反白字；按下縮到 0.96。用 `aria-pressed` 表示狀態。
- **State:** 切換篩選時，遊戲卡用 GSAP Flip 在 0.45s expo.out 內重新排位，進來的從 0.92 倍淡入，離開的縮到 0.92 倍淡出（0.2s power2.in）。
- **Game tag:** `--g-soft` 底、`--g-strong` 字、Label、膠囊形：說明頁的能力標籤、可能抽到的強化卡清單、結算的「這局拿到的強化卡」、連擊數、遊戲內的提示。
- **Recent link:** 卡面白膠囊、1.5px 髮絲內框，10px 的 `--g` 色點加遊戲名，再接 Rubik 的遊玩次數。

### Cards / Containers
- **Corner Style:** 遊戲卡、強化卡、安靜面板 16px；暫停卡、結算面板 24px。
- **Background:** 一律卡面白，放在微藍紙白上，靠框線分邊。
- **Shadow Strategy:** 不用陰影。遊戲卡用疊在封面上的墨色框線，懸停加深；安靜面板用髮絲內框；scrim 上的層（暫停卡、結算面板、強化卡）不加框也不加陰影（見 Elevation & Depth）。
- **Border:** 不用 border 屬性畫框，用 1.5px 內框線。
- **Internal Padding:** 遊戲卡文字區 8／12／12px（≥720px 為 12／16／16px）；安靜面板 16／20px；暫停卡 24px。
- **Game card:** 上方 4:3 封面滿版，下方是 Title 名稱，下一行左邊是能力名（`--g-strong`、700），右邊是「最佳」加 Rubik 分數，沒玩過時改成淡灰的「還沒玩過」。懸停上移 3px、框線加深、封面放大 1.05（450ms）；按下縮到 0.98。首頁載入時卡片從下方 18px 淡入，0.5s expo.out，間隔 0.05s。
- **Dialog card（暫停）:** 最寬 320px、置中，標題在上，主按鈕「繼續」、次要按鈕「離開這局」依序往下，最後是一行說明小字。

### Navigation
- **首頁頂列：** 左邊是 PKGG 字標（Display）與「一局就好。」標語（Label Large、次要灰），兩者基線對齊；右邊是靜音圖示鈕，`aria-pressed` 反映是否靜音。
- **能力篩選列：** 見 Chips；手機上出血橫捲。
- **遊戲頁頂列：** 返回圖示鈕、遊戲名（Title）加關卡（Label、`--g-strong`）、只在遊戲進行中出現的暫停鈕。沒有底部分頁列，也沒有漢堡選單。

### Game Covers
- 每款一張自繪 SVG，畫遊戲裡真的會出現的元素：疊高塔的塔、移動中的板子與碎塊；火眼金睛的色差格；翻牌配對的牌背與一對正面；一氣呵成的一筆路線；神機妙算的算式卡與對錯鈕；眼明手快的目標、炸彈與點擊波紋。顏色只取那款遊戲的三個變數加白（炸彈的深棕是唯一例外）。遊戲卡與說明頁共用同一張封面。

### HUD & Hearts
- 左邊三顆 26px 的心（心形紅，空心時改成強線外框，填色轉換 280ms）；右邊依序是連擊標籤、「分數」小字與 HUD Score。
- 扣心時整排左右震動 0.4s（位移 0、−6、6、−4、4、0px），失去的那顆從 1.35 倍以 back.out(3) 彈回；加心時從 0.4 倍彈出。分數增加時從 1.25 倍以 back.out(3) 彈回，縮放原點在右側，數字不會往左擠。

### Perk Draft
招牌元件，過關後三選一。
- **進場前：** 過關先停 900ms，顯示 64px 的 `--g-strong` 圓形獎盃徽章與「第 N 關過關」，再打開選卡層。
- **層級：** rgb(15 23 42 / 0.7) 的 scrim 加 3px 背景模糊，上面是白色 Headline 標題與說明，再下面是三張 5:8 的牌。
- **正面：** 上半是 `--g` 斜紋圖框，正中一顆 44px（≥720px 為 56px）的白色圓徽章放 `--g-strong` 圖示，右上角是已持有層數的白色小膠囊；下半是牌名（Title）與效果（0.8125rem，≥720px 放大到 0.9375rem，石板灰）。
- **背面：** `--g-strong` 斜紋底與 90% 白的 Rubik「PK」字樣。
- **發牌與翻面：** scrim 淡入 0.3s → 標題上浮 0.4s → 三張牌從下方 260px、以 −16°／0°／16° 傾斜、0.6 倍大小發出（0.6s expo.out，間隔 0.08s）→ 發牌結束前 0.3s 開始翻正面（rotationY 180→0，0.55s back.out(1.6)，間隔 0.1s）。動畫跑完前不能點。
- **選定與收牌：** 選中的牌上浮 18px、放大 1.08（0.35s back.out(2.2)）；同時另外兩張翻回背面（0.35s power2.inOut）並往下 240px 收走（power2.in，間隔 0.05s）；最後選中的牌往上飄走淡出、scrim 收起，才送出選擇。
- **減少動態：** 直接顯示正面，點了立刻生效。

### Result Sheet
- 卡面白、不加陰影、最寬 480px；手機上從底部升起（上方兩角 24px），≥720px 置中、四角 24px、內距 32px。
- 由上而下：「這局結束」標題（900、1.25rem）、遊戲名（Label Large、`--g-strong`）、Score 大數字、三格統計（到達／你的最佳／用時：髮絲線分隔，Caption 標題加 700、1.0625rem 的值）、這局拿到的強化卡（遊戲標籤）、本局編號、按鈕組（主按鈕「再來一局」在上，「分享成績」「換一款」兩顆次要按鈕並排在下）。
- **動態：** 面板從下方 60px 升起（0.5s expo.out）；分數從 0 數到最終分數（expo.out，最長 1.2s）；其餘區塊依序上浮；破紀錄時「新紀錄」章從 2.2 倍、−24° 以 back.out(2.5) 蓋下，停在 8°。0 分不蓋章。

### Overlays
- **倒數：** 淺色面紗上一個 7rem、800 字重的 Rubik 數字，顏色 `--g-strong`；每換一個數字從 1.8 倍以 expo.out 落定（0.45s）。
- **暫停：** 深色 scrim 加 Dialog card；切到別的分頁會自動進入暫停。

### Motion
- **CSS 轉場：** 只有一條曲線 `--ease-out`（cubic-bezier(0.16, 1, 0.3, 1)，不過衝）和三個時長：160ms 給按下縮放、280ms 給顏色／框線／懸停、450ms 給封面放大。
- **GSAP 語法：** 大面積進場用 expo.out（0.35–0.6s）；退場用 power2.in（0.2–0.35s）；帶過衝的 back.out(1.4–3) 只給小物件：點擊回饋、翻牌、蓋章、分數與心的彈跳，以及遊戲棋子從小放大冒出；答錯震動用左右 4–10px 的 keyframes（0.35–0.42s，ease none）。
- **生命週期：** 所有 GSAP 動畫都在 `useGsap()` 建立的 `gsap.context()` 裡，元件卸載時 `revert()`；事件裡建立的動畫用回傳的 `run()` 包起來。
- **減少動態：** 每段 GSAP 動畫都有 `reducedMotion` 分支，略過位移與縮放，只保留短淡入或直接切到結果狀態；全站 CSS 的轉場時長也壓到 1ms。

**The Spring Is Earned Rule.** 會過衝的彈性只來自 GSAP 的 back.out，而且只給小物件的回饋（點擊、翻牌、蓋章、分數與心的彈跳、棋子冒出）；卡片牆、面板、對話層的進場一律 expo.out。CSS 只有一條不過衝的 `--ease-out`，不新增帶過衝的 cubic-bezier token。

## Do's and Don'ts

### Do:
- **Do** 在元件裡只讀 `--g`／`--g-strong`／`--g-soft`，把顏色交給外層的 `[data-game]`；新增第七款遊戲時，只要在 base.css 加一行那款遊戲的變數。
- **Do** 把白字放在 `--g-strong` 或對決紫上；`--g-soft` 與白底上的彩色字用 `--g-strong`。
- **Do** 為每款遊戲自繪一張 200×150 的 SVG 封面，畫那款遊戲裡真的會出現的元素，只用它自己的三個顏色加白。
- **Do** 為所有獨立數字加上 `.num`（Rubik、等寬數字）。
- **Do** 保持全平面：白色元素用 1.5px 內框線分邊，彩色實心元素靠自己的顏色，狀態用 2–3px 的實線框。
- **Do** 大面積進場用 expo.out、退場用 power2.in；GSAP 動畫一律包在 `useGsap()` 的 context 裡，並寫好 `reducedMotion` 的不位移分支。
- **Do** 讓點擊範圍至少 44px，主要按鈕 52px，開始鈕 56px。
- **Do** 讓狀態不只靠顏色辨識：答錯用空心圈、對錯用勾與叉的形狀。

### Don't:
- **Don't** 把文字放在 `--g` 上；它是畫圖用的顏色，琥珀色的 `--g` 上放白字根本讀不清。
- **Don't** 在遊戲頁用平台紫當按鈕、徽章或標籤的顏色；遊戲裡的紫色只剩焦點環。
- **Don't** 用通用圖示、圖庫圖或 emoji 當遊戲封面或介面圖示；介面圖示一律來自 Icon.vue 的 24×24、2px 線條自繪 SVG。
- **Don't** 新增會過衝的 CSS cubic-bezier；彈性只交給 GSAP 的 back.out，而且只用在小物件的回饋。
- **Don't** 更動強化卡「發牌 → 翻面 → 收牌」的時序與緩動，那是平台的招牌時刻。
- **Don't** 加任何投影：不用帶模糊或位移的 `box-shadow`、不用 `drop-shadow` 濾鏡，也不在按鈕下墊光暈；scrim 與框線用夜墨藍調透明度，不用純黑。
- **Don't** 加主題包裝或刻意的怪招（例如台語風格的主題）；照慣例做到精品水準就是這個系統的方向。
