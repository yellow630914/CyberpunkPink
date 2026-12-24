# 手機版白箱（whitebox-mobile）

工單在 `dev/work/whitebox-mobile.md`。這一輪只找、不修。

- **版本**：開發分支 `5c0ee04d0`，整輪不換。
- **怎麼看**：
  - 讀程式。
  - 用 Playwright 觸控模擬（`hasTouch`、`isMobile`，送真的觸控事件），實際打開長局存檔。
- **AI**：全程關閉。
- **尺寸**：
  - 主要：390×844。
  - 最擠：360×800。
  - 也看：430×932、橫式 844×390、平板 768×1024。
- **分工**：

| 代號 | 範圍 |
|---|---|
| w1 | 主畫面、只靠滑鼠停留或快捷鍵的操作、順不順 |
| w2 | 三種戰鬥、機甲、戰敗、成人場景版面 |
| w3 | 委託、子網、地點、牆外、住處與擺設 |
| w4 | 全部對話框、建角、標題、設定、編輯器、鍵盤、返回鍵、橫式、safe area |

- **類別**：
  - **擋住**：按不到、看不到、回不去。
  - **難用**：做得到但容易按錯、要一直捲、字太小。
  - **不好看**：不影響操作。
- **截圖**：在測試 session 的暫存區；嚴重的才放進 repo。


## 總結（測試 session 合併）

四段合計約：擋住 5 條、難用 47 條、不好看 18 條。下面四段是各子代理的原始紀錄，有些條目跨段重複，在這裡合併成一條。

### 跨段合併的主要問題
1. **【擋住】橫式手機走錯版面**（w1、w3、w4 都碰到）
   - 844×390 被當成平板，套用 721～1180px 的兩欄版面。
   - 結果：日誌只剩 16px 高，看不到正文；部分行動鈕被「附近的人」蓋住；右欄只剩 133px。
   - 位置：`screens/MainScreen.vue` 的 `@media (max-width:1180px) and (min-width:721px)`，約 698、754-760 行。子網畫面也一樣。
   - 戰鬥（w2）的手機版斷點只到 720px，平板和橫式下名字寬度剩 0～28px，分不出打哪個敵人：`styles/battle.css:38`、`:92`。
2. **【擋住】返回鍵退回標題頁**（w4）
   - 對話框沒有接瀏覽器歷史，按返回不是關對話框，而是退回標題；新局時會退回建角頁。
   - 位置：`stores/ui.ts:55-70`、`router.ts`。要真機確認。
3. **【難用】分頁共用捲動位置，下一步常在別的分頁**（w1、w3）
   - 四個分頁共用同一個捲動位置，切到地圖會落在中段或最底。
   - 委託頁換拍也一樣。
   - 擺家具、遭遇、潛入、進子網，都要玩家自己切到別的分頁才做得到。
   - 位置：`MainScreen.vue:171`、`CommissionScreen.vue`、`useHomeBoard.ts:99`、`DiveDialog.vue`、`SubnetScreen.vue`。
4. **【難用】點了東西，結果在畫面外**（w2、w4）
   - 商店的購物車和結帳在清單下面約 2900px；背包、染色、技能樹的詳情也一樣。
   - 戰鬥選了行動後，目標在畫面上方外面；輿論戰的棋盤和手牌相距一千多 px。
   - 位置：`components/SplitView.vue:45、57-59`、`BattleBoard.vue:222`、`OpinionScreen.vue`。
5. **【難用】按鈕太小、字太小**（全部）
   - 按鈕高度不到 40px，「?」鈕更小；做不到的格子和技能，字幾乎看不見。
   - 位置：`styles/base.css:36-44`、`ActionRing.vue:129-131`。
6. **【難用】只有滑鼠停留才有預覽**（w1）
   - 改裝、擺設的預覽要滑鼠停留才看得到，手機一點就直接執行。
   - 位置：`SlotsPanel.vue:62-69`、`useHomeBoard.ts:156-158`。都是讀程式判定的。
7. **【難用】會丟掉進度的按鈕沒有確認**（w2）
   - 「重新開始」「重來這場戰鬥」、成人場景的「停下」，點一下就生效。
8. **【難用】地圖走一格偏慢**（w1）
   - 走一格要 58～88ms；CPU 降速 4 倍時 295～431ms。
   - 取樣裡最重的是整份狀態複製（`engine/src/core/util/clone.ts:19`），可能和自動寫檔有關。動手前要先逐段量。

### 共用的修法（改了可以一次解決最多條）
1. **斷點加高度條件**：主畫面、子網、戰鬥共用同一組數字。矮的畫面（例如高度 ≤ 500px）一律走手機版面；戰鬥的手機版斷點提高到約 1100px。可解決合併 1。
2. **手機分頁規則**：換分頁就回頂端；下一步要在別的分頁做時，自動切過去；點清單項目或選了要點目標的行動，就把結果或目標捲進畫面。可解決合併 3、4。
3. **對話框接瀏覽器歷史**：最上層對話框開啟時多記一層歷史，按返回只關掉它；開始遊戲和讀檔的換頁改用 replace。可解決合併 2。
4. **base.css 觸控段**：720px 以下，`.btn`、`.tab`、`select`、`.segs` 最小高 40px；「?」鈕加大點擊範圍；隱藏鍵帽提示；地圖字級設下限。可解決合併 5。
5. **觸控先預覽、再執行**：只有滑鼠停留才有預覽的兩處，改成點第一下預覽、第二下執行；會丟進度的按鈕改用現成的 HoldButton（長按才生效）。可解決合併 6、7。
6. **小改動**：
   - 踩點清單的 `.kc` 類名撞到全域樣式，改名就好（`ScoutTab.vue`、`base.css:116`）。
   - 手機上不要出現「左邊」「右欄」這類方位字。

### 沒驗到
- 機甲：存檔裡都沒有。
- 掃橋與事件對話框：打不開。
- 拍賣、契約等十幾個對話框只有空狀態，所以只讀了程式。
- 牆外頁：正在修，只記一行。
- 真機才會有的行為（iOS、原生長按選字、鍵盤、safe area）：都標了「要真機確認」。

## w1 白箱：主畫面、只靠滑鼠或鍵盤的功能、順暢度

版本 5c0ee04d0。存檔 L8-D10、L6-D10、L3-D10。尺寸 390×844、360×800、430×932、844×390、768×1024。AI 關閉。
行號指 wt-31 的檔案（ui/src/…）。

### 擋住（1 條）

#### B1 橫式手機的日誌只剩 16px，看不到紀錄
- 畫面與尺寸：主畫面，844×390。
- 重現：任一存檔讀進來，手機橫拿。
- 看到：走的是 721–1180px 的兩欄版面。中欄高 169px、內容 225px，日誌面板 .logp 量到高 16px（內容 6211px），畫面上只剩一條邊；右欄上限 34vh＝133px，內容 646px，要在很小的框裡捲。「休息、潛入、直播、輿論戰」要在中欄那一小塊裡捲才按得到。
- 位置：screens/MainScreen.vue 樣式段 `@media (max-width:1180px) and (min-width:721px)`（`.right { max-height:34vh }`）、`.logp { flex:1; min-height:0 }`；手機版面只看 `max-width:720px`。
- 最小修法：手機分頁版面的條件加上矮螢幕，例如 `(max-width:720px), (max-height:500px) and (pointer:coarse)`（StatusBar、GridMap、lib/mapViewport 的 720 要一起看）。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/844x390-main.png

### 難用

#### H1 四個分頁共用一個捲動位置，切分頁常落在頁面中間
- 390×844。紀錄分頁（停在最新，scrollTop 約 6700）切到「地圖」→ 停在地圖頁最底（296），街區名、事件標籤、地圖上半被捲出畫面；切「這裡」停在 279，「附近的人」整塊在上面看不到。
- 反方向：紀錄往回翻到一半，去「工具」再回來，一律跳回最新，讀到哪裡不見。
- 位置：screens/MainScreen.vue:171（watch(mobileTab) 只處理 'log'）；樣式 `@media (max-width:720px) .main { overflow:auto }`。
- 最小修法：同一個 watch 裡，切到 map／here／tools 時把 .main 的 scrollTop 設 0（要保留位置就每個分頁各記一個數字）。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/map-from-log.png、/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/here-from-map.png

#### H2 切到「紀錄」時，自由行動輸入框與「休息／潛入／直播」在畫面外
- 390×844。量到 .act 上緣 816，可視區下緣 792。行動列排在整條日誌後面，切過來停在日誌最新一則，要再往上滑約 200px 才打得到字。往回翻很多頁之後（載入三次更早紀錄，頁高 75000px）要一路滑回底，沒有「回最新」；再點一次「紀錄」分頁沒有反應。
- 位置：screens/MainScreen.vue 樣板 `.col.center`（LogView 在 .act 前）；MainScreen.vue:171；components/LogView.vue 的 revealLatest（對齊日誌邊，不含行動列）。
- 最小修法：切到紀錄、或點已選中的「紀錄」分頁時，把 .main 捲到最底（含行動列）。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/log-act-hidden.png、/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/log-first.png

#### H3 走一步有可感延遲；CPU 降 4 倍時約三分之一秒以上
量法：頁內 performance.now()，從 click 到下兩個畫面。無頭瀏覽器，絕對值要真機確認。

| 互動 | 1 倍 | 4 倍降速 |
|---|---|---|
| 方向鈕走一格（街上） | 58–88ms | 295–431ms |
| 切分頁（地圖／這裡／工具） | 7–20ms | 17–94ms |
| 切到紀錄（一般／展開很多舊紀錄） | 20ms／12–33ms | 126ms／約 230ms |
| 名冊 | 約 70ms | 約 300ms |
| 角色 | 48–103ms | 160–180ms |
| 媒體（素材分頁） | 123–250ms | 470–940ms |
| 背包、技能、備忘錄、城市地圖、存檔、設定 | 13–37ms | 25–120ms |
| 載入更早的紀錄 | 18–31ms | 110–165ms |
| 長日誌往回捲（頁高到 76000px、3400 個節點） | 每格 17ms（p95 17、最大 50），沒有 long task | 17ms（最大 33） |

- 捲動與開一般對話框沒有問題；明顯的是走路與媒體視窗。
- 走路的 CPU 取樣：最大的自家函式是 plainCopy（engine/src/core/util/clone.ts:19），另有大量 GC、packSave／packBundle。每次狀態改變後最多 800ms 就整份複製並寫「最近一局」（ui/src/stores/saves.ts:28、317–321），存檔約 2MB。
- 最小修法：走路這種小步把自動寫檔的節流拉長（離開頁面本來就會立刻寫），或在閒置時段寫。沒有逐段拆開計時，動手前要先量。
- 媒體視窗一次畫約 1400 個節點：素材清單分批畫。

#### H4 機甲換裝的「預覽」只有滑鼠滑過看得到，手機一點就直接換（讀程式判定，手上存檔沒有機甲）
- 位置：components/garage/SlotsPanel.vue:62、64（@mouseenter 設 hover，@click 直接 apply）、:69（畫面寫「滑過一件看預覽。」）。
- 最小修法：粗指標裝置第一次點只設 hover（出預覽），第二次點同一件或按「換上」才 apply。

#### H5 用方向鈕走過設施就被跳到「這裡」分頁
- 390×844、街上。每踩到一個設施格就離開地圖分頁，方向鈕不見，要再按「地圖」才能繼續走。
- 位置：screens/MainScreen.vue:203（go() 裡 `mobileTab = 'here'`），:239 onStep 也走 go()。
- 最小修法：只有點地圖走過去才跳分頁，方向鈕一步一步走不跳。

#### H6 觸控目標普遍小於 40px
- 狀態列圖示 34×34；.btn.sm（回退、重擲、插圖、手動分段、續寫／重寫、載入更早的紀錄、擲骰、地圖）高 32；分頁鈕（走路／擺設／房間…）高 37；家具標籤 25；「?」18×18（到處都是）。
- 位置：styles/base.css 的 .btn.sm／.ibtn；components/Hint.vue 樣式 .hint。
- 最小修法：在 base.css 既有的 `@media (hover:none),(pointer:coarse)` 裡給 .btn.sm、.tab、.ibtn min-height:40px；.hint 用 ::after 擴大點擊範圍，外觀不變。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/390-tab1-紀錄.png

#### H7 地圖上的字 7.5–10px，格子約 24px
- 家園的房間名 9px、用途 7.5px、家具名 8px、「你」9px；街區圖設施首字 10px。390px 寬時整張 13 欄都畫，每格 24px，反而比 360px（10 欄、29px）小。方向鈕與長按說明都可用，所以不算擋住。
- 位置：components/GridMap.vue 樣式 .gl／.area／.ol；lib/mapViewport.ts:30（EDGE_SLACK）。
- 最小修法：粗指標時這幾個字級下限拉到 11px。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/L6-tab0-地圖.png、/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/L6-street-top.png

#### H8 戰鬥中取消已選的行動只有 Esc（讀程式判定）
- 選好行動後沒有取消鈕；再點同一個行動，若已可照預設送出就會直接送出（lib/useBattle.ts:235–236），只能改點別的行動。
- 最小修法：selId 有值時，提示列旁放一顆「取消」叫 cancel()。

#### H9 家園擺設：直接點地板就放下，沒有先看預覽（讀程式判定）
- 綠／紅預覽跟著滑鼠移動；手機點一下等於移過去加點下去。放得下就直接放（可再移動），用方向鈕移游標則有預覽。
- 位置：lib/useHomeBoard.ts:79–84、156–158；components/GridMap.vue:192。
- 最小修法：觸控第一下只移預覽，同一格再點一下或按 E 才放。

### 不好看

- P1 觸控裝置上照樣顯示鍵盤提示：「地圖 M」「角色 C」鍵帽、方向鈕中央的「E」、「這裡」預設項的 E、戰鬥提示「Tab 換目標，Enter 確定，Esc 取消」。位置：styles/base.css:142（kbd）、screens/MainScreen.vue:566、lib/useBattle.ts:241。修法：粗指標時隱藏 kbd；方向鈕中央改寫「互動」。
- P2 工具分頁「組裝」與「設定」同一個圖示（ic-tool），「媒體」與「存檔」同一個（ic-footage）。位置：screens/MainScreen.vue 的 tools 與 .mtools。截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/390-tab3-工具.png
- P3 長按地圖上的人，跳出的說明裡有兩顆「走過去」（人物卡一顆、視窗底一顆）。位置：screens/MainScreen.vue:691（QuestCellPopover 的 can-walk）。截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w1/shots/lp-npc-after.png

### 只靠滑鼠停留或快捷鍵的功能：逐項核對

| 功能 | 手機的做法 | 結果 |
|---|---|---|
| title 說明（灰掉原因、狀態、圖示鈕名字） | 長按（lib/pressTip.ts），實測「快速讀檔」「重擲」有出 | 有 |
| 地圖格子、設施、出口、人 | 長按出「這一格」視窗，實測有 | 有 |
| 「?」說明 | 點一下 | 有 |
| 區域地圖的任務標記 | 點一下切換 | 有 |
| 行動圓環的技能說明 | 長按（data-press-hold） | 有（未實測） |
| 走路／互動（方向鍵、E） | 方向鈕、點格子 | 有 |
| B C K J G T M | 工具分頁（地圖、背包、角色、技能樹、備忘錄、組裝、契約） | 有 |
| R／L | 人脈鈕／「這裡」底下「人情」列、人物卡「關係」 | 有 |
| V／P（頻道、社群） | 媒體視窗的分頁 | 有 |
| N／Y／F5／F9 | 狀態列鈴鐺、工具分頁帳單、狀態列快存快讀 | 有 |
| H（家園擺設） | 人在家時的「走路／擺設」分頁 | 有 |
| Esc | 返回鈕、✕、選單鈕 | 大多有；戰鬥取消見 H8 |
| 空白鍵（副本等一格）、R 轉向、⌘K 搜尋 | 各有按鈕 | 有（讀程式） |
| 生圖佇列拖曳排序 | ▲▼ 鈕 | 有（讀程式） |
| 改裝預覽（滑過） | 沒有 | H4 |
| 擺設預覽（滑過） | 只有方向鈕移游標 | H9 |

### 其他
- 頂列（已在修）：390／360 佔兩排約 74px；768×1024 只看得到帳戶、看不到現金晶片。
- 四個分頁在 360、390、430 直式沒有整頁橫向捲動；分頁列都點得到。掃描報的「分頁列蓋住按鈕」是捲到下面的內容，不是問題。

### 共用修法
1. 主畫面手機分頁的捲動與斷點收在一處：矮橫式走手機版面；切分頁歸零；紀錄分頁捲到含行動列的最底（B1、H1、H2）。
2. base.css 那段粗指標 media：按鈕最小高度、地圖字級下限、隱藏 kbd（H6、H7、P1）。
3. 「滑鼠停留出預覽、點擊就執行」的地方統一成觸控先預覽、再點一次執行（H4、H9）。

## w2 手機白箱：戰鬥、機甲、戰敗、成人場景（版本 5c0ee04d0）

截圖在 /tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/

### 現實戰鬥（L8-D10；隊伍三人對四個「溺感的歌姬」，用引擎的 startBattle 直接開打）

#### B1 [擋住] 平板與橫式：單位名字整個看不到，生命與感載條縮成一點
- 尺寸：768×1024、844×390。重現：開一場現實戰，轉橫式或用平板。
- 看到：敵方四張卡的名字寬度是 0～1px（只剩命中率和「精英」），分不出打哪一個；844×390 我方的生命條、感載條只剩一個點；武器名一行三個字地直排下來。
- 位置：ui/src/styles/battle.css:38（.bt-nm 橫排、名字可縮到 0）、:92 起的 @media (max-width: 720px)（超過 720 就走九欄桌機版面）；ui/src/components/combat/BattleBoard.vue:168。
- 最小修法：戰場的手機版面斷點提高到約 1100px（useBattle 的 mobile 與 battle.css 同一個數字），或 .bt-nm 加 flex-wrap: wrap 讓名字自己一行。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/20-combat-768x1024.png、/tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/20-combat-844x390-full.png

#### B2 [難用] 手機直式：敵人名字被截成「溺感的歌…」，甲乙丙丁分不出來
- 尺寸：390×844、360×800（名字寬 63／需要 82）；430×932 也差 1px。
- 看到：四張敵卡名字一模一樣；先攻條、距離列、戰鬥紀錄都用甲乙丙丁，對不起來。長按卡片沒有說明，觸控看不到全名。
- 位置：ui/src/styles/battle.css:39（nowrap＋ellipsis）。
- 最小修法：720px 以下 .bt-nm b 改成 white-space: normal（可換兩行）。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/10-combat-390-top.png、/tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/18-target-lp.png

#### B3 [難用] 一回合要上下捲很多次
- 390×844：戰場在 y=189～581，圓環 597～897，結束回合 993。選「射擊」後目標在畫面上方外面，不會自動捲上去；打完再捲下來。
- 一次攻擊捲 2 次；三名隊員各打兩次，一回合約 12 次，外加看紀錄。360×800 更擠（頁高 1451）。
- 位置：ui/src/components/combat/BattleBoard.vue:222（.bt-lower 接在戰場後面）；ui/src/lib/useBattle.ts 的 chooseAction 沒有捲動。
- 最小修法：手機上選了要點目標的行動後 scrollIntoView 戰場，出手後捲回圓環。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/11-ring-tap1.png

#### B4 [不好看／難用] 做不到的圓環格與技能幾乎看不見
- 圓環 .dis 的字 opacity .28（字本身 8.5px）；技能清單灰掉的說明與「RAM 不夠」原因接近看不到。圓環可長按看原因（正常），技能清單只能硬看。
- 位置：ui/src/components/combat/ActionRing.vue:129-131；技能清單 BattleBoard.vue .bt-sk.is-unavailable（styles/base.css 的 .is-unavailable）。
- 最小修法：.dis 透明度提高到約 .5；.bt-sk 的原因那一行不套透明度。
- 截圖：/tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/10-combat-390-full.png、/tmp/claude-0/s/689122939558/scratchpad/WB/w2/shots/16-skills.png

#### B5 [不好看] 觸控上出現鍵盤字樣
- 選行動後提示「Tab 換目標，Enter 確定，Esc 取消」、結束回合鈕上的 Space 牌、圓環格的數字。
- 位置：ui/src/lib/useBattle.ts（提示字串）、BattleBoard.vue（kbd Space）。
- 最小修法：(hover: none) 時藏 kbd 與那半句。

#### 沒問題的
- 圓環點一下就選、長按只看說明、放開不執行（技能中心、做不到的格子、目標卡片都一樣）。
- 結束回合長按放開不會執行；脫離、投降要長按。
- 390／360／430 沒有整頁橫向捲動。

#### B6 [難用] 結束回合、重新開始、重來這場戰鬥都是點一下就生效
- 390×844。「結束回合」：行動點還有 2 點也直接結束，沒有確認；是圓環下面最大的粉紅鈕。
- 「重新開始」（戰鬥頂部，緊鄰「開播」和「?」，74×32）與戰敗畫面固定列的「重來這場戰鬥」：實測點一下就整場重打，剛才的進度丟掉。
- 位置：BattleBoard.vue:128 附近（data-restart）、systemActions 的 END_TURN；DefeatPanel.vue:data-defeat-retry；lib/useBattle.ts:353 retry()。
- 最小修法：重新開始／重來改成和脫離一樣用 HoldButton；結束回合在還有行動點時再點一次才確定（或不改，只修重來兩顆）。

#### B7 [難用] 打完之後「結算」在畫面外
- 投降或打完，結果面板接在戰場後面，390×844 要往下捲才看得到「結算」（57×39）。
- 位置：BattleBoard.vue 的 .bt-end（over 區塊排在 .bt-fieldp 之後）。最小修法：over 成立時 scrollIntoView。
- 截圖：shots/30-defeat-390.png

### 戰敗畫面（投降）
- 390／360／430／844×390／768×1024 沒有橫向捲動，選項鈕夠大，固定底列可用。
- D1 [不好看] 固定底列只有兩顆鈕卻排三欄，紅字原因貼著左邊緣、下面留一截空白；手機上底列約佔 107～125px（DefeatPanel.vue 的 @media .da-final）。截圖 shots/31-defeat-390.png

### 內海戰鬥（L5-D10；海燕＋奈奈對三個「白蕾絲・鑰匙」）
- 版面、捲動、誤觸和現實戰鬥同一組元件：B1、B2、B3、B6 全部一樣。768×1024、844×390 敵人名字寬只剩 19～28px（需要 124）；390 是 71／95。
- 390×844：戰場 y=212、圓環 619、檔位約 960、結束回合 1077，比現實戰更下面，一回合捲更多。
- N1 [不好看] 亮色的內海皮下，做不到的圓環格（換位、回填、近戰、釘住）幾乎全白看不見（同 B4）。先攻條「已拔線」10px 加刪除線看不清。「?」單獨掉到第二行。截圖 shots/40-net-390-full.png
- 同步檔位點一下就換（每回合只能換一次），長按不會誤換；長按狀態小牌子有說明。

### 機甲
- **沒驗到**：六個存檔的隊伍都沒有機甲（mechOf 全部 null）。只讀了 ui/src/components/combat/MechPanel.vue：檔位鈕有 min-height 40、四顆平分寬度，程式上沒看到明顯問題。

### 輿論戰（L2-D14；「引爆：緋櫻重工」，燈坐編輯台）

#### O1 [難用] 棋盤格裡分數壓住名字，「?」壓住「要 N 聲量」
- 360×800：九格裡八格名字和右上角分數疊在一起（名字折兩行、分數蓋在字上），多格「?」蓋住「要 2 聲量」。390×844：緋櫻映畫、夜鶯直播、街上的耳語、萬華鏡有同樣情形。768／844 正常。
- 位置：ui/src/components/opinion/OpBoard.vue:.pt 與 .why 是 absolute（style 末段）。
- 最小修法：720px 以下 .top 留右邊 padding 給分數；.why 不用 absolute（或格子底部留 24px）。
- 截圖：shots/56-op-360.png、shots/51-op-390.png

#### O2 [難用] 一回合要捲很多次；手牌、棋盤、佔領分在三個地方
- 390×844：棋盤 y=320、技能約 900、佔領／結束回合 1199、手牌 1403、整頁 1848；360×800 手牌在 1752。
- 出牌（畫面下方）看不到棋盤；按「佔領」後要往上捲約 900px 點格子；結束回合後停在原地，看不到對手佔了哪一格。一回合至少 3～4 次長距離捲動。
- 位置：screens/OpinionScreen.vue 的排列（.main 單欄後接手牌）。
- 最小修法：720px 以下把手牌移到棋盤下面（右欄之前），或佔領／結束回合做成黏底列。

#### O3 [難用] 手牌 5 張只看得到 2 張，沒有「還可以右滑」的提示
- 390：手牌列寬 326、內容 872；第 3 張起完全在外面（剛好切齊卡邊，看起來像只有兩張）。
- 位置：OpHand.vue 的 @media（flex: 0 0 168px）。最小修法：卡寬改約 140px，讓第三張露出一截。
- 截圖：shots/54-op-hand.png

#### O4 [難用] 「技能」摺著的時候看不出能點開；底下一串被動很像技能清單
- 手機預設收起，summary 拿掉了三角形；標題「技能（7）」下面直接接 8 條被動說明。按住標題右側的「?」不會展開。
- 位置：OpSide.vue 的 details.sheet（list-style: none、webkit-details-marker 隱藏）。最小修法：保留展開箭頭，被動清單放到可收合區塊外並隔開。

#### O5 [難用] 技能鈕只有名字和點數，看不到效果
- 表態、聲援、動員等長按沒有任何東西（灰掉的才有原因）。桌機也一樣。
- 位置：OpSide.vue 的 seatMoves ReasonButton（沒有 title）。最小修法：引擎若有招的說明句，掛到 title。
- 截圖：shots/52-op-moves.png

#### O6 [不好看] 被動說明出現英文代號「popularity的損失減半」
- 位置：engine/src/features/opinion/describe.ts:82、101（what 直接接字串）。最小修法：換成數值的中文名。

#### O7 [不好看／要真機確認] 直排的列名「圈子」「街頭」、桌機版戰場的「近身」兩個字疊在一起
- OpBoard.vue 的 .rl、battle.css 的 .bt-mid（writing-mode: vertical-rl）。模擬器字型可能有關。

#### 沒問題的
- 長按格子出原因、長按結束回合不會結束；認輸要按兩次。
- 手牌長按放開：本次模擬（按 700ms）只出說明、沒有打出去；上一輪的「放開就打出」是已知、在修。
- 各尺寸沒有整頁橫向捲動。

### 成人場景（L4-D10；用引擎開一場獨處、一場兩人，精簡版；只看版面與操作）
確認框：390 版面正常，三顆鈕夠清楚（略過／開播 48×32 偏小）。

#### A1 [難用] 黏底行動列太高，雙方的感載看不到
- 兩人場景 390×844：行動列高 412px（畫面的一半），360×800 是 454px；844×390 限 60vh=234px、內容要 301px，列裡面還要再捲。
- 對方卡、體位與契合、自己卡加起來約 655px，剩下的 430px 裝不下：按完一步看不到兩邊感載的變化。
- 位置：screens/AdultSceneScreen.vue:320（.acts sticky、max-height 60vh）；components/scene/SceneActions.vue（基本接觸三顆大鈕占兩列、預覽框 4～5 行）。
- 最小修法：720px 以下基本接觸併成和下面一樣的小格、預覽框限兩行可展開。
- 截圖：shots/76-pair.png、shots/77-pair-360.png

#### A2 [難用] 點一下就執行，執行前看不到預估；「停下」點一下整場就結束
- 預覽框只顯示「已選中」的那一招，而選中和執行是同一下；長按做得到的招沒有任何反應（也不會誤執行）。
- 「停下」實測一點就直接收場，位置緊鄰「切換體位」。
- 位置：components/scene/SceneActions.vue 的 press()／pressBasic()（select 之後同一下 emit choose／stop）。
- 最小修法：掛 data-press-hold，長按只 emit select（顯示預覽）；「停下」改長按或再點一次確認。
- 截圖：shots/78-pair-after.png、shots/75-scene-debrief.png

結算畫面 390 版面正常。

### 總結（條數）
- 擋住 1：B1
- 難用 12：B2、B3、B4、B6、B7、O1、O2、O3、O4、O5、A1、A2
- 不好看 5：B5、D1、N1、O6、O7
- 沒驗到：機甲；頂列等已知在修的沒有深查。

## w3 手機版白箱（版本 5c0ee04d0）

存檔 L5/L7/L8-D10，觸控瀏覽器埠 5613。頂列、牆外頁等「已在修」的只記一行。

### 逐畫面紀錄

#### 委託：接案／踩點／召集（L8-D10，陸伯）
- [難用] 換分頁（接案→接案成功跳踩點、「不踩了，去召集」）不回頁首：保留舊的捲動位置（scrollY 545／525），落在頁面中段，看不到分頁列與委託名。390×844。`ui/src/screens/CommissionScreen.vue:78`、`ui/src/components/commission/ScoutTab.vue:111`。修法：watch(tab) 時 window.scrollTo(0,0)。截圖 shots/06-scout-390v.png
- [不好看→難讀] 踩點「未知清單」的類別標籤（路／守備／蕾絲／目標）變成一整條淺色白底、字幾乎看不清：ScoutTab 的 `.kc` 撞到全域鍵帽樣式 `ui/src/styles/base.css:116`。修法：改類名。`ScoutTab.vue:73,135`。截圖 shots/06-scout-390.png
- [難用] 踩點頁手機單欄後「去踩點」在「手段」清單上面：先往下選手段、再往回捲上去按。`ScoutTab.vue:91-105`。修法：≤720px 用 order 把手段欄排到副本預覽前面。
- [難用] 買情報下拉的選項重名（路、守備、守備），分不出買哪個；下拉高 28px。`ScoutTab.vue:119`。修法：同名加序號；select min-height 40px。
- [不好看] 阿蓮沒開時寫「原因寫在左邊」，手機是上下排。`ui/src/components/commission/TakePanel.vue` 空狀態那行。修法：改「原因寫在案子清單」。截圖 shots/04-commission-v.png
- [難用] 可點目標偏小（全站共用）：.btn 高 39、.btn.sm 高 32（移除、進隊伍、同行、回據點換配置、借人）、委託分頁 37、「?」18×18、select 28。`ui/src/styles/base.css:36-44`。修法：≤720px 給 .btn/.tab/select min-height:40px，.hint 用 ::after 擴大點擊區。

#### 住處與擺設（L8-D10，2 級，390×844）
結論：手機上能擺家具（點一格就放下、點家具可選取／轉向／移動／收起，都實測成功），但入口斷掉。
- [難用，接近擋住] 「這裡」分頁按「家具 > 擺放」或房間裡的家具標籤，畫面完全沒變（仍停在「這裡」，格子地圖與轉向／取消列在「地圖」分頁），看起來像壞了。`ui/src/lib/useHomeBoard.ts` startPlace、`ui/src/components/home/HomeSidePane.vue`（@select）、`ui/src/screens/MainScreen.vue:90`。修法：MainScreen 加 watch，hb.placing 或 hb.selected 有值時 mobileTab='map'。截圖 shots/18-after-place-btn.png、shots/13-chip-selected.png
- [難用] 格子 21×21px（15×10 塞在 342px），點牆邊和目標格容易差一格；觸控沒有 hover，點下去就直接放，沒有預覽步驟（方向鈕可移預覽再按 E，可行）。`ui/src/components/GridMap.vue`（家園沒給 viewport）。修法：手機家園也給 viewport，讓格子 ≥32px。截圖 shots/14-map-build.png
- [不好看] 擺設列寫「從右欄『家具』分頁擺」，手機沒有右欄（在「這裡」分頁）。`ui/src/components/home/HomeMapPane.vue`（buildbar 最後的 span）。修法：改成「從『家具』分頁」。
- [難用，共用] 手機主畫面四個分頁共用 `.main` 一個捲動容器，切分頁保留上一頁的捲動值：從紀錄（捲到 9319px）切「地圖」會落在最底（看到方向鍵、看不到地圖頂端與 走路／擺設 鈕），切「這裡」同樣落在中段。360×800、390×844。`ui/src/screens/MainScreen.vue:169-178,761-763`（只有紀錄分頁有處理）。修法：watch(mobileTab) 時非紀錄分頁 .main.scrollTop=0（或各分頁各記）。和委託頁換分頁是同一類。
- [難用] 360×800 家園格子 19×19px，房名 9px、用途 7.5px、家具名 8px。同上 GridMap 修法。截圖 shots/24-360-map-top.png

#### 橫式 844×390（主畫面，在家）
- [擋住] 日誌區高度只剩 16px（內容 7971px），正文完全看不到；行動鈕列擠在下方、要在中欄裡捲。原因是 721～1180px 版面固定三塊直排加右欄 34vh。`ui/src/screens/MainScreen.vue:754-760`。修法：加 `(max-height:500px)` 時走手機單欄版（與 ≤720 同規則），或 .logp 給 min-height 並讓 .center 整欄捲。截圖 shots/25-land-home.png
- [難用] 同尺寸左欄家園格子 16×16px；方向鈕 40×34。

#### 委託：副本與階段框（390×844）
- [難用] 階段框上方的地圖預覽沒有底色，疊在頂列、警戒條和說明文字上，兩層字互相穿透讀不清；圖例第二行（入口說明）被 34dvh 裁掉。`ui/src/components/commission/StageDialog.vue`（.pv 樣式與 `@media (max-width:720px)` 那段）。修法：≤720px 給 .pv 不透明 background:var(--bg-1)，pvnote 可捲或把圖再縮。截圖 shots/32-branch.png
- 召集、選面、選路的按鈕本身好按（階段框 ≥44px）。
- 副本內實走：接案→踩點→召集→出發→第 1 段走到 ★→第 2 段事件框→被發現→開戰→長按投降，全程觸控走得完。事件框、接觸框在 390 版面沒問題。
- [順手看到，屬戰鬥線] 戰敗面板底部固定列（接受結果／重來／回到階段開始）蓋掉約四分之一畫面，下面的選項第一下點不到要先捲。`ui/src/components/combat/DefeatPanel.vue`。截圖 shots/44-after.png

#### 委託：結算與其他尺寸
- 結算頁 390 版面沒問題（shots/47-settle.png）。接案／踩點／召集在 360、430、844×390 無超出、無重疊。
- [已在修：頂列] 768×1024、844×390 頂列第二排按鈕掉出列外蓋到委託分頁（768 時「1 接案」被存檔鈕蓋住）。shots/48-take-768.png

#### 子網（L5-D10 改造檔：人擺到蜂巢西棟潛艙店、萬華鏡好感改 30，非玩出來的狀態）
- [難用] 按「潛入」後對話框關掉、仍停在「工具」分頁，除了換色什麼都沒發生；要自己再按一次「子網」才有去處。`ui/src/dialogs/DiveDialog.vue`、`ui/src/screens/MainScreen.vue`。修法：潛入成功後手機直接開子網頁或切到地圖分頁（那裡有「去處與登出」鈕）。截圖 shots/58-subnet2.png
- [不好看] 潛入中地圖分頁的橫幅寫「左邊的街區圖與右邊的出口」，手機沒有左右。`ui/src/components/NetBanner.vue`。修法：改成不講方位。截圖 shots/59-net-map.png
- [難用] 進子網後落在「紀錄」分頁（不是地圖）；走到遭遇／節點旁，地圖分頁完全不提示，開戰／繞過只在「這裡」分頁（主畫面走到設施會自動切「這裡」，子網沒有）。`ui/src/screens/SubnetScreen.vue`（mobileTab 預設值、.sub[data-mtab]）。修法：view 出現時 mobileTab='map'；opts 由空變有時切「這裡」或在分頁加紅點。截圖 shots/69-walk.png
- [難用，小] 子網去處清單約 25 張卡要一直捲，「前往」48×32。`ui/src/dialogs/DiveDialog.vue:97-101`。修法併在共用按鈕高度。
- 子網地圖分頁 390 版面沒問題（格子 29px），圖例「?」很密但不擋。
- [難用] 子網 844×390：日誌 146px、遭遇的動作在右欄下方要捲（與主畫面同一段 721～1180px 版面）。`ui/src/screens/SubnetScreen.vue` 的 `@media (max-width:1180px)`。截圖 shots/70-subnet-land.png

#### 地點畫面（任務區域「貨櫃迷宮」，L5-D10 改位置前的原檔，從貨櫃城走進去）
- [難用] 844×390：格子長到 60px、地圖高 576px，超過整個畫面，看不到全圖、方向鈕要捲很下面。`ui/src/screens/SiteScreen.vue`（GridMap 沒給 fit-height）。修法：加 `fit-height="62dvh"`。截圖 shots/75-site-land.png
- [難用] 390 單欄下「這裡」（能做什麼）在地圖＋方向鈕下面，走到東西上看不到，要捲；主畫面是分頁切換，這頁沒有。`SiteScreen.vue` 的 template 順序／`@media (max-width:720px)`。修法：手機把 HereOptions 放到方向鈕正下方、圖例挪後。截圖 shots/73-site.png
- [不好看] 層名同一屏寫三次（標籤、層名、分頁），第 3 層分頁在 390 被裁到畫面外（分頁列 420px>342px，要橫滑）。`SiteScreen.vue`（tabs、data-floor-name）。修法：有分頁時不顯示 data-floor-name，分頁只寫「第 N 層」。
- 提示文字寫「右欄」（手機沒有右欄）：地點、子網、家園的 ? 說明都有。

#### 牆外
- 沒有實測（另有單在修）。

#### 住處補看（L7-D10，1 級）
- 房間／家具／人／住處四個分頁在 390 版面沒超出、沒重疊。
- [不好看] 格子上的家具名被裁成「膠囊…」「植物…」「淋浴…」。`ui/src/components/GridMap.vue` .obj .ol（併在格子太小那條）。截圖 shots/78-l7-map.png
- [不好看] 「人」分頁沒挑人時，第二個下拉是一個空白框。`ui/src/components/home/PeoplePanel.vue`。修法：沒挑人時不顯示。截圖 shots/77-l7-人.png

### 總結
- 擋住 1、難用 16、不好看 7（頂列等已在修的、順手看到的戰鬥線那條不算）。

最嚴重 5 條：
1. 橫式 844×390 主畫面日誌只剩 16px 高（MainScreen.vue:754-760）。
2. 手機住處按「擺放」或點家具標籤，停在「這裡」分頁沒任何變化（useHomeBoard.ts:99、HomeSidePane.vue:34-35、MainScreen.vue）。
3. 切分頁不回頁首：主畫面四分頁共用捲動值、委託頁換拍也一樣（MainScreen.vue:171、CommissionScreen.vue）。
4. 子網走到遭遇旁、進子網、按潛入後，畫面不帶你到能操作的分頁（SubnetScreen.vue:183 一帶、DiveDialog.vue）。
5. 副本階段框的地圖預覽沒底色，和底下文字疊在一起、圖例被裁（StageDialog.vue .pv 樣式）。

共用修法：
- 手機分頁一條規則：換分頁回頂；「下一步要在別的分頁做」時自動切過去（擺放、遭遇、潛入、進子網）。
- ≤720px 給 .btn/.tab/select min-height 40px（base.css:36-44）。
- 721～1180px 版面加高度條件（max-height:500px 走手機版），主畫面與子網共用。
- 手機不用「左邊／右欄」字眼（TakePanel.vue:150、NetBanner、HomeMapPane.vue:59、各 ? 說明）。
- 格子地圖：家園給 viewport 讓格子夠大；要地給 fit-height。

## w4 手機版白箱：對話框、建角、輸入與系統（版本 5c0ee04d0）

截圖目錄：/tmp/claude-0/s/689122939558/scratchpad/WB/w4/shots/
程式位置都相對於 wt-31/ui/src/。用的存檔：L6-D10、L8-D10（瀏覽器內改地點、時間來開各店的對話框，沒改原檔）。

### 問題

#### 擋住
1. 橫式 844×390 主畫面：紀錄（正文）整個壓成 0 高度，看不到任何內文；這個寬度大於 720，也沒有手機分頁。位置 screens/MainScreen.vue:698、754-760。最小修法：矮畫面（max-height 560px）讓 .main 整頁可捲、紀錄欄給最小高度，或橫式矮畫面走手機分頁版。要真機確認。截圖 shots/main-844.png
2. 安卓返回鍵（goBack）：開著對話框按返回，不是關對話框，而是整頁退回標題畫面（對話框沒有進瀏覽器歷史）。重現：標題→繼續→開背包→返回→到 #/title。位置 stores/ui.ts（open/close 沒碰 history）、router.ts:8。最小修法：最上層對話框開啟時 pushState 一層，popstate 時關最上層。要真機確認。另外：新局按「開始」後在遊戲裡按返回（實測開場小窗開著時），退到 #/newgame 建角頁，開場小窗還疊在上面（建角頁的「下一步」被蓋住）。開始／讀檔的換頁建議用 router.replace。建角草稿有保留，退出再進不會丟。截圖 shots/back-from-bag.png、goback-1.png、event-back.png

#### 難用
3. 開場小窗（free 樣式）在手機上貼底全寬，蓋住主畫面下面的四個分頁與下半部內容，不按「接下來／現在不管」切不了分頁。位置 components/Dialog.vue:74、100-101。最小修法：.overlay.free 加 padding-bottom: 分頁列高度（--mtabs-h）。截圖 shots/event.png
4. 建角步驟列橫向捲動（1248px 擠在 390px），換步驟時不會自動捲到目前這一步，第 3 步以後目前那一格都在畫面外。位置 screens/NewGameScreen.vue:434、769。最小修法：stepIdx 變動時對 .on 呼叫 scrollIntoView({inline:'center'})。截圖 shots/ng-5.png、ng-s9.png
5. 建角第 6 步（橋與義體）整頁約 21,700px、第 9 步（錢與裝備）約 47,000px；搜尋與篩選在最上面，捲下去就用不到。位置 components/creation/CyberStep.vue、GearStep.vue。最小修法：720px 以下篩選列 position: sticky，或各分類預設收合。截圖 shots/ng-8.png、ng-s9.png
6. 商店按「放進車」後看起來沒反應：購物車與「結帳」排在整份商品清單下面（L6 星旗零件要往下捲約 2900px）。同樣結構（SplitView 窄畫面上下排、詳情在最後）：背包點物品、染色點物品、技能樹點技能、診所、委託台。位置 components/SplitView.vue:45（.foot sticky 只在 .side 裡生效）、57-59。最小修法：900px 以下 .side 用 display: contents，讓 .foot 以整個 .split 為範圍黏在底部；點清單項目後把詳情捲進畫面。截圖 shots/shop-add.png、shop-cart.png、bag-tap.png、skill-tap.png
7. 存檔列：名稱欄被長標籤擠到剩 0 寬，「第 1 格」「最近一局」變成一個字一行。位置 styles/base.css:124（窄畫面 .setrow 是 1fr auto，三個子元素）、dialogs/SaveDialog.vue:128、151。最小修法：720px 以下 `.setrow > .val { grid-column: 1 / -1 }` 或 .nm 給 min-width: max-content。截圖 shots/saves-filled.png
8. 角色視窗每個分頁都先排一整張角色卡（大立繪、生命感載沉溺、特質，超過一個畫面），切分頁後看到的畫面一樣，要捲很久才到內容。位置 dialogs/CharacterDialog.vue:76-95、159（900px 以下 .ch 改一欄）。最小修法：900px 以下把角色卡排在分頁內容後面（order），或除概要分頁外收成一列。截圖 shots/char-裝備.png、char-橋.png
9. 交談：輸入框在視窗中段（y 約 1047px），回應寫在上方固定 34vh 的對話區；捲到輸入框打字時看不到對話區。整頁再往下是立繪與人物資料，共約 6350px。位置 dialogs/TalkDialog.vue:352、376。最小修法：720px 以下 .free 黏在視窗底，送出後把 .conv 捲進畫面。截圖 shots/talk-kb-844.png
10. 診所分頁 9 個只看得到 5 個（668px 擠在 366px，橫向滑，沒有任何提示）；設定、存檔、技能樹的樹列同樣橫滑（390 下存檔第 4 頁「紀錄的回退」只露一半）。位置 components/Tabs.vue:16。最小修法：720px 以下 .tabs 改 flex-wrap: wrap，或右緣加漸層。截圖 shots/clinic.png、saves-390.png
11. 小按鈕（觸控目標小於 40px）幾乎每個視窗都有：「?」18×18、.btn.sm 高 32、篩選籤高 29、難度加減 24×24、色票 30×30、立繪「自動畫」連結高 15、核取方塊 13×13。位置 components/Hint.vue、styles/base.css（.btn.sm、.segs）。最小修法：720px 以下給這些 min-height 40px（「?」用透明外擴的 ::after）。
12. 關係分頁：名單是 300px 的內層捲動區，裡面再捲外層，14 人一次只看得到 4 人。位置 dialogs/RelationsDialog.vue:236、275。最小修法：900px 以下 max-height 改大（例如 50dvh）。截圖 shots/rel-tap.png

#### 不好看
13. 視窗抬頭在手機上佔 100～150px：只有一顆「?」也自成一列；副標長的（自訂難度）整個標題掉到返回鈕下一行。位置 components/Dialog.vue:89、92、110（.extra flex-basis:100%、.tt 沒有 flex:1）。最小修法：.tt{flex:1 1 0}；.extra 只在有分頁時佔整列。截圖 shots/difficulty-390.png、board-390.png
14. 診所窄畫面寫「從左邊選一件義體」，清單其實在上面。dialogs/ClinicDialog.vue。截圖 shots/clinic.png
15. 橫式 844×390 的對話框走桌機樣式（四周留白、✕ 37×37、內容區只剩 268px）。components/Dialog.vue:98。最小修法：矮畫面（max-height 560px）也走整頁樣式。截圖 shots/s844-bag.png

#### 其他記錄（一行）
- 設定頁（正在修）：390 下分頁列 686px 橫滑、內容很長，小按鈕多。
- 頂列（正在修）：建角、世界編輯器、AI 工坊頁在有局時也顯示日期與存讀檔鈕，佔兩列。
- 世界編輯器、AI 工坊：390 與 360 可用，沒有整頁橫捲；小按鈕多（不深查）。
- 標題畫面：390、360、844×390 都正常（橫式要捲）。
- 鍵盤（viewport 高 440 模擬）：建角名字與背景、主畫面自由行動、交談輸入框與送出鈕都看得到；主畫面紀錄區只剩一小條。**要真機確認**（iOS 鍵盤不縮版面）。
- safe area：index.html 沒有 viewport-fit=cover，一般瀏覽器會自動避開瀏海與手勢列，不需處理；只有 MainScreen 以外的兩處用了 env(safe-area-inset-bottom)（StageDialog.vue:254、QuestDialog.vue:191）。若之後做成全螢幕 App 再處理。**要真機確認**。
- 兩層對話框：人脈→說話→返回，回得到名單且捲動位置保留，沒問題。
- 能不能捲到底、關閉鈕：所有打得開的對話框在五個尺寸都捲得到底、返回／✕ 按得到；沒有表格被切或整頁橫捲。
- 844×390、768×1024 對話框沒有超出畫面。

### 對話框清單（ui/src/dialogs/）
- 有內容看過：Arena、Bag、Bills、Board、Channel、Character、City、Clinic（背包裡沒有義體，只看到空清單）、Curtain、Cut、Difficulty、Dive、Dye、Factions、Fixer、Garage（三種店）、Guide（沒帶 id，只看到空頁）、Live、Media、Memo、PartOrder、PackReport、People、Quest（開場小窗）、Relations、Rest、Roster、Save、Settings、Shop（三種店）、SkillTree、Social、Talk、Transit、Work。
- 只看到空狀態（存檔裡沒有資料）：Auction（沒進到拍賣行）、BodyRepair、Contract、Craft（沒有設計圖）、ImageQueue、Lesson（沒開課）、Mech（沒有機甲）、Pending、Reef、Repair、SceneSplit。這些只讀了 CSS：有 720～1200px 的單欄斷點，沒看到固定寬表格。
- 打不開：Event（走了 40 次出口沒遇到事件）、Scan（要掃橋事件才會出現）。
