# 0if：批六重驗沒過的項目（返工）

- 交給：cpp-feature（總指揮派工，2026-12-11）。狀態：做完，待總指揮驗收。工作區改動，沒有 commit、沒有 stash。
- 來源：測試 session 批六重驗（`dev/reports/0s-verify/batch6-commission.md`、`batch6-items.md`，分支 `claude/0s-real-ai`）。
- 不動：保養與授權費只收帳戶、開局帳戶 0 第一週付不出就鎖——等使用者決定（見第四節）。
- 沒有改 `ui/src/stores/engine.ts`；需要總指揮加的一行見第四節。

## 一、每一項的原因與修法

| 項 | 原因 | 修法（檔案） |
|---|---|---|
| 0ew-7 子網頁抬頭追蹤度一直 0/100（右欄是 18） | 抬頭讀 `Run.trace`，那是「這一段開始前」的值，內海階段做完才收回來；進行中追蹤度在網的量表上走 | `engine/src/features/commission/view.ts` 新 `traceNow`：內海階段進行中、主角站在網的地圖上（核心的 `state.maps.at`，不是副本現實地圖 `run.map`）就讀量表當下值；預估（forecast）一起用。不讀 netrun 的 `ext`（分層檢查擋了第一版） |
| 0ew-8 (a) 走進監視器警戒漲、日誌沒寫原因 | 核心走路把原因寫進 `grid.move` 報告的摘要，UI 的日誌把所有 `grid.move` 整份藏掉 | `ui/src/lib/engineView.ts` 新 `logHidden`：`grid.move` 只有「走了 N 格。」才藏，多出來的字（監視器、警戒、被門擋住）就畫；封存的紀錄 `archiveRows` 已用它。**要總指揮改 `stores/engine.ts` 一行才對即時日誌生效**（第四節）。引擎不能用 `followUps` 補報告：套用時會讓走路停下來 |
| 0ew-8 (b) 保險櫃按鈕寫「動手一次（機械）」 | 按鈕照抄目標那一句話 | `goal.ts` 的 `GoalView` 多 `button`（check 是基本功名字、scene 是「進行場景」「再來一次」）；`RunHere.vue` 寫「★ 機械（擲一次）」。基本功是機械不是威嚇：COMMISSIONS 2.3 節（0hz②）寫「動手的基本功不用威嚇」，UI.md 的「★ 威嚇（擲一次）」是舊例，已改成機械 |
| 0ew-8 (c) 評價只寫字母 | 結算只寫 `評價 X。`；任務線開的委託沒有中間人，結算頁沒有中間人那一段，只剩報告的文字 | `close.ts` 新 `ratingPartsLine`：「評價從 B 起算：潛行或交涉成功的階段 +1、警戒最後偏高 −1。」；任務線的委託多一句「沒有中間人：報酬與街頭信譽都不看評價」 |
| 0ew-8 (d) 手機「任務等待中」蓋住底部分頁 | `.qbadge` 固定貼在視窗左下角 | `QuestDialog.vue`：窄螢幕（45rem）浮在 `--mtabs-h` 上方（斷點用 rem，因為既有測試禁止元件寫死像素寬度） |
| 0em 建角時零件說明一律「沒有額外的效果」 | 設計圖說明只接「特性」的效果，沒接核心 `partStatEffects` 把零件數值換成的被動效果 | `ui/src/lib/itemInfo.ts` 新 `withPartStatEffects`、`ItemInfo.vue` 用它；`bodyView.ts` 的效果一行：感知類、抵抗誘惑寫中文、`best` 的正值註明「同類只算最高的一件」；順手：物品標籤 `acc:leg`／`acc:neck` 寫成「腿部飾品」「頸部飾品」。`ui/tests/pending/0em-part-stats-info.test.ts` 搬進 `ui/tests/fix/` |
| 0es (a) 甲殼背甲不在保養帳單 | 保養只數帶 `upkeep` 特性的零件，甲殼背甲的零件沒有這個特性；規格（ITEMS 3.1）寫在設計圖「每週營養劑 40／80」，匯入沒轉 | `tools/import/cyber_extra.py` 把 23 件設計圖的 `upkeep_weekly` 轉出來（`UPKEEP_RE`）；`cyberware/upkeep.ts`：設計圖寫了金額就是整件的金額、取代零件合計（不雙算） |
| 0es (b) 項目名「保養 保養」 | 項目名已經是「<義體名>保養」，畫面又加一個「保養」標籤 | `lifeView.ts` 新 `billKindLabel`：名字裡已有那個詞就不再標；`BillsDialog.vue` 用它 |
| 0es (c) 編號跳號（1、4） | 畫面顯示帳單的優先順序（表上的第幾項） | `BillsDialog.vue` 顯示畫面上的第幾項（1、2、3……），優先順序放進提示 |
| 0es (d) 建角裝的緋櫻義臂有沒有授權費 | **沒有**：建角的義體走 `cyberware/creation.ts` 的 `pieceOf`，不經過商店的 `trade.license`，所以沒有鎖 | `creation.ts` 的 `pieceOf` 用同一個 `licenseAnswer` 掛鎖（橋、甲板、沒有授權特性的不掛）。後果見第四節 |
| 0eo 旅館坡成人用品店沒有服務、沒有店賣成人道具 | LAYOUTS 旅館坡 F4 的名字沒有對到設施種類，落成 `landmark`；TRADE 2 沒有這一列；109 件成人道具（category `toy`）沒有任何店賣 | 新設施種類 `adult_shop`（SITES 16.1、17.5 範本＝店面）、新 `shop_type adult_shop`（TRADE 2 新增一列；賣 `toy`、I～III、收現金、不收）、新店 `s_kabuki42_hotel_slope_f4`（固定上架 眼罩、跳蛋、繩、口塞、按摩油、塞）。資料：`dict/shop_types.json`、`shop_places.json`、`facility_names.json` |
| 0ep 頸飾在店裡找不到 | 22 件頸飾都在服飾店的商品池裡，但池子約 290 件、每天只隨機抽 6～10 種，幾乎碰不到 | `shop_places.json` 的 `staples.apparel_shop`：三間服飾店固定上架五件 I 級頸飾（皮項圈、領巾、叮叮、夜宴、認識牌） |

## 二、測試

- 新：`engine/tests/features/0if-creation-license.test.ts`（建角掛鎖、每週授權費 36）、`0if-adult-neck-shops.test.ts`（成人用品店與服飾店的清單，用正式包資料）、`tools/import/tests/test_0if_shops.py`。
- 加在既有檔：`M3-commission-net`（追蹤度讀當下值）、`0ew-3-commission`（`button`、`ratingPartsLine`）、`0es-license-upkeep`（設計圖寫了保養費）、`ui/tests/log/M7-log-ui-2`（`logHidden`）、`ui/tests/life/0es-license-ui`（標籤不重複、編號連續）、`ui/tests/fix/0em-part-stats-info`。
- 改了數字的既有測試：`test_world.py`（shop_type 25、shop 56）、`test_0r5.py` 與 `engine/tests/data/0r-5-data.test.ts`（店面範本多 `adult_shop`，不寫 hours）、`M7-log-ui-2`（那兩條用真實的「走了 N 格。」摘要）。

## 三、不變式（3142～3148）

1. 3142：內海階段進行中，委託畫面的追蹤度讀網上量表的當下值（以主角站的地圖為準），和子網頁右欄一致；不讀 netrun 的 `state.ext`。
2. 3143：設計圖寫了 `upkeep_weekly` 就是這一件義體每週的保養費，取代零件特性的合計；正式包 23 件設計圖（甲殼背甲等）都在帳單項目 4。
3. 3144：建角帶授權鎖的義體（緋櫻義臂之類）和店裡買的一樣掛鎖、每週帳單項目 2 收授權費。
4. 3145：結算的評價一定附上每一項的加減（`ratingPartsLine`）；站在目標點上的 ★ 按鈕寫基本功的名字。
5. 3146：日誌：`grid.move` 帶了「走了 N 格。」以外的字（監視器、警戒、被擋住的原因）就畫出來，只有純走路才藏。
6. 3147：帳單項目名已有「保養」「授權費」就不再標第二次；支出的編號在畫面上連續。
7. 3148：正式包有成人用品店（設施種類、店種類、旅館坡 F4 那一間），每天固定上架成人道具基本款；服飾店每天固定上架頸飾。

## 四、待決定與要總指揮做的事

**1. 保養與授權費只收帳戶、開局帳戶 0（沒動，等使用者決定）。** 0es (d) 修好之後，建角裝了緋櫻義臂的人第一週就有授權費 36；加上建角帶的生體件的營養劑，開局帳戶是 0，第一週付不出，帶鎖的義體第一週就鎖。這和「建角點數換義體」的設計是衝突的：玩家用點數換到的東西，第一週就鎖住。選項：(a) 授權費與保養也能收現金晶片（開局的錢多半是現金）；(b) 建角帶的鎖第一個月免費（寬限）；(c) 照現在的樣子。建議 (b) 或 (a)：(c) 會讓每一個選企業義體的新手第一週被鎖。

**2. `ui/src/stores/engine.ts` 加一行（這張單不能改它）。** 第 620 行附近的日誌過濾：
`state.value.reports.filter((r) => r.action === undefined || !LOG_HIDDEN_ACTIONS.has(r.action))`
改成 `state.value.reports.filter((r) => !logHidden(r))`，並從 `../lib/engineView` 匯入 `logHidden`（`LOG_HIDDEN_ACTIONS` 保留，`logHidden` 內部還用它）。不改的話，走進監視器的原因只有封存的紀錄看得到。副作用：走路時淹水、警報、陷阱、「到了某處。」這些摘要也會出現在日誌（本來被整份藏掉）；我認為這是對的（SITES 12.5「日誌寫原因」），但請總指揮看過第一晚的日誌量。

**3. 任務線開的委託：評價要不要算報酬與街頭信譽。** 現在任務線開的委託沒有中間人，報酬照公式、不看評價，也沒有街頭信譽加減（COMMISSIONS 沒寫這一種）。我只把這件事寫進結算那一行，沒有改規則。建議：任務線的委託維持不看評價（劇情的報酬不該被一次警戒抹掉），但 S 評價給一點街頭信譽——要使用者決定。

**4. 成人用品店的暫定值**（規格沒寫，我擬的）：收現金、不掃橋、I～III 級（IV 級三件不在正規店賣）、全天營業、固定上架六件基本款（眼罩、跳蛋、繩、口塞、按摩油、塞）。只開了旅館坡一間；規格 SITES 寫的也只有這一間。「五區找不到店」是因為只有這一個據點，其他區要不要再開，由使用者決定。

**5. 建角第 9 步搜「眼罩」「跳蛋」沒有結果。** 批六提到，這張單沒有碰：建角的目錄是 `creation` 的 `creationCatalog`（核心之外的功能），成人道具可能被當成成人類擋掉。要的話請另派一張單。

**6. 環境（不是程式）：** 我的 worktree 一開始只有「Initial commit」，我對自己的 worktree 分支做了 `git reset --hard` 到開發分支的 HEAD，並建了 `engine/node_modules`、`ui/node_modules` 兩個連結到主 checkout；交回前已移除連結。
