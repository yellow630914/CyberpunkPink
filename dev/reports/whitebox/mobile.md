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

（這一段還在進行中。）

## w4 手機版白箱：對話框、建角、輸入與系統（版本 5c0ee04d0）

截圖目錄：/tmp/claude-0/s/689122939558/scratchpad/WB/w4/shots/
程式位置都相對於 wt-31/ui/src/。用的存檔：L6-D10、L8-D10（瀏覽器內改地點、時間來開各店的對話框，沒改原檔）。

### 問題

#### 擋住
1. 橫式 844×390 主畫面：紀錄（正文）整個壓成 0 高度，看不到任何內文；這個寬度大於 720，也沒有手機分頁。位置 screens/MainScreen.vue:698、754-760。最小修法：矮畫面（max-height 560px）讓 .main 整頁可捲、紀錄欄給最小高度，或橫式矮畫面走手機分頁版。要真機確認。截圖 shots/main-844.png
2. 安卓返回鍵（goBack）：開著對話框按返回，不是關對話框，而是整頁退回標題畫面（對話框沒有進瀏覽器歷史）。重現：標題→繼續→開背包→返回→到 #/title。位置 stores/ui.ts（open/close 沒碰 history）、router.ts:8。最小修法：最上層對話框開啟時 pushState 一層，popstate 時關最上層。要真機確認。截圖 shots/back-from-bag.png、goback-1.png

#### 難用
3. 商店按「放進車」後看起來沒反應：購物車與「結帳」排在整份商品清單下面（L6 星旗零件要往下捲約 2900px）。同樣結構（SplitView 窄畫面上下排、詳情在最後）：背包點物品、染色點物品、技能樹點技能、診所、委託台。位置 components/SplitView.vue:45（.foot sticky 只在 .side 裡生效）、57-59。最小修法：900px 以下 .side 用 display: contents，讓 .foot 以整個 .split 為範圍黏在底部；點清單項目後把詳情捲進畫面。截圖 shots/shop-add.png、shop-cart.png、bag-tap.png、skill-tap.png

（這一段還在進行中。）
