# ADR 0037：戰敗欄五種寫法、詞條效果生成時定階段寫進副本、警戒上漲在報告前補、`when` 收 `or`、區倍率分勢力、委託目標照 id 生人

日期：2026-12-05　狀態：**已實作**（[M7-engine-followups-5](../work/M7-engine-followups-5.md)；不變式 2150～2172）。

## 背景

轉換器（IMP-12、IMP-16、IMP-17）把設計書的敵人、詞條、輿論對手、勢力倒進資料時，有一批寫法引擎收不下，使用者已逐項定案（IMP-12-net-batch 第 7 節 U2～U11；import-plan 第 9 節 X4／Y3、X7、Y5、AC5 (a)；M7-plan 9.37 HC1、9.39 GP7 (b)、GP10 (b)、9.40 HE1）。其中六件有取捨，記在這裡；其餘（`ram` 0、`flee_below` 選填、`copy` 只收格式、`mode` 多兩個值、化身同時寫 `human` 與 `constructs`、`prefer_by_color`、地圖標記三個鍵、`major_only`、`feedReportIds` 照 `feed.sources`）是直接照定案做，不另記。

收束（使用者 2026-12-05）：只做列了的；原文寫不出來的列成問題，不順手加引擎能力。近似代替刪除（同日，dev/project.md）：內容塞不進引擎時用現有能力近似，真的沒有才刪並寫原因。

## 一、戰敗欄（U11）

**背景**：網內敵人的戰敗原文有「照主人」「不打敗人」「斷線（扣押金、沉溺暴漲）」「先扣線再送實驗室」，以及直接寫種類（`lab`）的。原本 `defeat` 只收事件 id。

**選項**：(a) 每一種都要內容寫一件事件，引擎不動；(b) `defeat` 收幾個保留字與物件，引擎照著走；(c) 加一個 `defeat_mode` 欄。

**決定**：(b)。`defeat` 收：事件 id 或種類 id（字串或陣列；先當事件 id 找，找不到找那個種類的事件，勢力對得上的優先、再來沒寫勢力的、再來第一件）、`"inherit"`、`"none"`、`"disconnect"` 或 `{ disconnect: true, sink?, deposit? }`、`{ event, then }`。斷線不開事件視窗；兩段的第二段由戰敗入口再開一次，origin 帶 `ext.then_of`，發起的人只收第一段。顏色分支寫成兩個變體，引擎不分色。

**後果**：`enemies/kinds.ts` 與欄位表多一套格式檢查；戰敗的 `activity.end` 的 result 多 `disconnect`、`deposit`（介面要接）；扣押金仍由開場的人（迷宮館）做，引擎只帶旗標。

## 二、詞條效果的階段在生成時定，寫進副本的 `mod_fx`（GP10）

**背景**：COMMISSION_TEMPLATES 的 42 個詞條多半寫「指定的一個現實階段」「決定性階段」，效果有增援、警戒上漲、追蹤度、檢定的檔、命中。原本 `effect` 只有 `lock_face`、`attached`、`foes_plus`、`alert_start`、`stage`（整數）。

**選項**：(a) 副本開跑時才擲階段；(b) 生成時定好階段，結果寫進副本（資料）；(c) 由 fixer 直接改副本的階段內容。

**決定**：(b)。`stage` 收整數、`"decisive"`、`"pick"`；`"pick"` 用另一條亂數（`commission_gen/<label>/mods`，不動原本的抽法），挑「有那一面」的階段（有現實的鍵要現實面、只有追蹤度的鍵要內海面、檢定只寫一種面的照那一面）；`lock_face.stage` 也收 `"pick"`，兩個都寫 `"pick"` 時落在同一個階段。`attached`、`foes_plus`、`foes_add` 直接加進那一段的遭遇；其餘寫進副本的 `mod_fx`（`[{ id, stage?, …鍵 }]`），`commission` 讀它和連動一起算（`effectsFor` 的 `from` 帶 `mod:<id>`）。`checks` 只改副本自己擲的檢定（分支與 `check` 目標），檔距 3；`attack` 只加在 `k.battle.modifier` 裡我方、現實、命中、而且這場戰鬥是這件委託開的。

**後果**：fixer 與 commission 之間多一份資料契約（`mod_fx`、`target`），兩邊都檢查格式。**行為改變**：寫了 `stage` 的 `alert_start` 不再加進整件委託的起始，改成那一段開始時加（現有內容沒有這種寫法）。事件的權重與「必定擲到」不做成詞條的鍵，用事件的 `where.tags`。原文的特殊流程與分支用事件與 `checks` 近似（工單 7.1 節）。

## 三、警戒的每次上漲（`alert_rise`）在報告前補差

**背景**：副本的警戒是 `{ op: 'meter' }` 直接寫的，不經過計量的 adjust 掛鉤；要「每次上漲多 N」只能在寫的地方改，或事後補。

**選項**：(a) 改所有寫警戒的地方；(b) 在 `report.before` 看這一份報告裡警戒往上的變化，補一筆差；(c) 把警戒改成走 adjust。

**決定**：(b)，`commission` 的 `report.before` 掛鉤呼叫 `alertRiseChanges`。只補往上的，最少 0，下降不動。(c) 牽涉每個寫警戒的功能，這一批不做。

**後果**：一份報告裡同一個計量有兩筆變化（原本的與補的），讀報告的人照加總看。追蹤度（`trace_rise`）不同：網內的追蹤度本來就經過 `riseOf`，直接在那裡加，從 setup 與 `origin.ext.net` 傳進 netrun／netcombat。

## 四、`when` 的文法收 `or` 與更多變數（AC5 (a)）

**背景**：ENEMY_ROSTER 第六節 30 個對手的條件有「強度」「佔著哪一格」「你上一回合出了什麼」「或」，原本的文法只有 8 個變數、只用 `and`。

**選項**：(a) 加括號與完整的運算式；(b) 只加 `or`（`and` 先算，沒有括號）與一批變數；(c) 讓條件寫成函式 id。

**決定**：(b)。變數：`strength`、`points`、`releases`、`foe_cells`、`your_cells`、`foe_<格>`、`you_<格>`、`foe_row_<排>`、`you_row_<排>`、`near_your_start`、你剛結束那一回合的 `you_line` 等七張牌與 `you_captured`、`you_took`、整場的 `you_fake_war`、`you_army_war`、`bribe_refused`、`hired`。沒算到的變數當 0。「上一回合」用回合計數：對手的回合在你結束之後、下一輪開始清空之前，所以計數就是「你剛結束的那一回合」。

**後果**：`always or …` 仍不合法；原本把 `or` 當錯的測試改了（不變式 2171）。原文寫不出來的條件給近似（工單 9.1 節），沒有一條要刪。

## 五、敵對值的區倍率分勢力（GP7）

**背景**：FACTIONS 6.2 節「舊港的企業與市警不加，幫派照加」「四十二番街 ×0.5（伊甸園與蜜糖會除外）」只對一部分勢力成立，一張共用的 `district_mult` 寫不出來。

**選項**：(a) 共用表加例外清單；(b) 勢力寫 `hostility_mult: { 區: 倍率 }`、區寫 `hostility_mult: { 勢力或 *: 倍率 }`，照優先序找；(c) 只在勢力寫。

**決定**：(b)。順序：勢力自己寫的 → 區寫給這個勢力的 → 區的 `*` → 1，再乘區域狀態的倍率。只乘往上加的。0 是不加。

**後果**：兩個欄位都不在欄位表（`faction`、`district` 沒有封閉欄位），和 `faction.bribe` 一樣是 security 多讀的欄位；格式在 `ready` 檢查。FACTIONS 第 9 節的共用 `district_mult` 拿掉。

## 六、委託目標照 id 生人（X4／Y3）

**背景**：類型的決定性階段是 `scene` 而 `with: "target"` 時，要的是「這件委託的目標」，但生成時還沒有這個人。

**選項**：(a) 生成時就建 NPC；(b) 生成時只寫 id 與勢力（`target`），演的時候沒有這個人才透過 `director.cast` 掛鉤生；(c) 讓場景自己挑一個同勢力的人。

**決定**：(b)。id 是 `<委託 id>_target`，`goal.with` 換成它；`npcs` 的 castGen 在 id 合法而且沒人用時照這個 id 生。commission 不 import npcs。

**後果**：沒接 `director.cast` 的世界，那一場擋下來並說明原因。

## 不做的（列成問題，見工單 GQ1～GQ6）

`copy` 的真正複製、`employer` 照雇主、「之後的階段」、輿論的料當目標、沒寫條件的收買、輿論那一面的詞條效果。輿論對手的招牌招式不加新效果，只核對並給近似（工單 9.2 節）。
