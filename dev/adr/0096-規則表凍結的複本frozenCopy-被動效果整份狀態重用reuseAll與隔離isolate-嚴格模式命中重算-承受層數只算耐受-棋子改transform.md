# ADR 0096：規則表凍結的複本 frozenCopy；被動效果整份狀態重用 reuseAll 與隔離 isolate；嚴格模式命中重算；承受層數只算耐受；棋子改 transform

- 工單：dev/work/0dj-step-queries.md（接 dev/work/0df-style-recalc.md「還剩的熱點」；延續 ADR 0089 第二節的 `reuse`）
- 日期：2026-12-10
- 不變式：（待編號）見工單「測試」最後一節
- 改掉的：核心 `engine/src/core/util/clone.ts`（`frozenCopy`）、`engine/src/core/rules/passive.ts`（`reuseAll`、`isolate`、嚴格模式的命中比對）、`engine/src/core/grid/facility.ts`（`facilityUsesHere` 包 `isolate`）；功能 `mech`、`curtain`、`away`、`media` 的規則表讀取，`media/view.ts`（`mediaView` 包 `reuseAll`），`lewd`（`bridgePowerOf`）；畫面 `ui/src/stores/engine.ts`（`partyRows`）、`ui/src/components/GridMap.vue`（棋子）。**規則的結果、存檔格式、畫面外觀都沒變。**

## 一、規則表照內容那一筆快取，回傳凍結的複本（`frozenCopy`）

**背景**：帳單預覽每步都問 `mechRules`（含 garage_rules）、`curtainRules`、`awayRules`，媒體視圖問 `mediaRules`；每一次都從預設表複製一份、逐鍵驗證內容，佔帳單預覽八成的時間。0bh 已經對七個規則表用了同一個做法。

**選項**：(a) 照 0bh：以內容那一筆（`<kind>/default`）的物件身分為鍵（`WeakMap`），沒有那一筆時共用一份，回傳凍結的物件；(b) 不凍結、直接回快取的那一份（呼叫的人自己小心）；(c) 每次回快取的複本。

**決定 (a)**，並把「複製再深層凍結」做成核心的 `frozenCopy`（`structuredCopy` 一份再深層凍結）：快取的那一份和內容那一筆、內建的預設不共用任何一層，凍結不會把內容或預設表一起凍住。(b) 有人改了回傳值，之後每一個呼叫的人都讀到改過的數字，錯誤遠離原因；(c) 省不到複製的成本。`ContentRegistry.get()` 的物件身分穩定，`load`／`setEntry` 會存一份新的，所以換內容一定換鍵。

**沒做的**：`billRules`（`tests/features/M2-closeout.test.ts` 改它的回傳值，要先改那個測試）、核心的 `syncRuleOf`（合約寫「回傳的是新的一份」，31 處呼叫要逐一確認）、gear 的 `gearRules`（gear 不在這一張的範圍）。

**後果**：這四個讀取的回傳值是唯讀的；要改請自己複製（改了會丟錯，不會靜靜地污染別人）。

## 二、被動效果在一段唯讀查詢裡重用（`reuseAll`）、守門用 `isolate` 隔開、嚴格模式命中重算

**背景**：媒體視圖與畫面的小隊列一次問好幾個人好幾個衍生數值，每一個數值都把那個人的被動效果從頭算一遍（每一次都走所有來源、gear 的超重判斷）。ADR 0089 的 `reuse(state, actor, fn)` 只對一個人；那時寫明「跨好幾次頂層查詢的重用要先確認裡面沒有會換的守門，留給下一輪」。

**選項**：
- (a) 被動效果跨呼叫的隱式快取（以狀態物件或版本號為鍵）：ADR 0089 第一節的理由，`game.state` 用 `replaceInPlace`，物件身分代表不了同一份狀態；版本號抓不到不經提交的直接修改。
- (b) 呼叫的人明確包一段：`reuseAll(state, fn)`，fn 執行期間，**同一個狀態物件**、不帶 tracks、**每個人的計算深度和開層時一樣**的 `of()` 只算一次；結束就丟。
- (c) 各查詢自己先把要的數值一次算好再傳下去：每個查詢都要改寫，而且衍生數值的 provider 之間會互相呼叫，傳不完。

**決定 (b)**，加上兩個保護：
- **`isolate(fn)`**：fn 期間外面開的層都不用（隔離層）。正確的前提是「同樣的狀態、同樣的深度，`of()` 的結果一樣」；會破壞這個前提的，是**在沒有人正在算被動效果時開關、又會讓來源讀到不一樣**的模組層級守門。逐一看過：核心 `facility.ts` 的 `depth`（`facilityUsesHere` 的重入守門）正是這一種，用 `isolate` 包住開著的那一段；gear 的 `computing` 只在 gear 的被動來源裡開（那時這個人正在算，深度表一定不一樣，不會命中也不會記）；tuning 的 `echoing` 只在戰鬥裡。其餘的模組層級狀態是依物件身分的快取、內核的登錄、戰鬥中的記錄、載入時填好的表。這份清單寫成測試（`engine/tests/features/0dj-step-queries.test.ts` 第 (7) 節）：之後誰加了新的模組層級 `let` 或空的 `Set／Map／WeakSet／WeakMap`，測試會失敗，要寫明理由或用 `isolate` 隔開。
- **嚴格模式命中重算**：`k.strict` 時每一次命中都用本體重算一次比對，對不上就丟錯。測試（`makeGame` 預設嚴格）因此會抓到「包起來的那一段改了狀態」或「守門沒隔開」；畫面的 `Game` 不嚴格，不付這個成本。重算不經 `compute()`，0cc 數「真的少算了幾次」的測試不受影響。

用在：`mediaView`（引擎）、畫面的 `partyRows`（以 byState 那一份快照狀態為鍵）。`diveView` 試過，量不到好處（只有一次頂層 `of()`，包了反而多付比對）而還原。

**後果**：
- 被動效果「不快取」的例外多一個（`passive.ts` 檔頭）。要包的查詢必須只讀不改狀態；包了之後要在嚴格模式下跑過一遍（測試）。
- `reuseAll` 底下每一次 `of()` 都要比深度表：先比人數，一樣才組 key 的字串。
- 新的模組層級守門要進清單；會讓來源讀到不一樣的，開著的那一段用 `isolate`。

## 三、承受層數只算耐受這一項（`bridgePowerOf`）

**背景**：lewd 掛在 `afterglow_cap` 的 provider 每次用 `bridgeOf` 把四項橋參數的衍生數值都算一遍，只取耐受的效力；小隊列每步每個人都問承受層數。

**決定**：`bridgePowerOf(k, state, actor, param)` 只算一項，數字和 `bridgeOf(...)[param].power` 相同（同一個基礎值、同一個衍生數值、同一個 `powerOf`）；provider 改用它。bridge 條件、戰鬥的 `unit.ready` 照舊用 `bridgeOf`（要好幾項）。

**後果**：之後只要一項的地方用 `bridgePowerOf`；兩者相等由測試鎖住。

## 四、棋子的位置改用 transform

**背景**：0df 把格子的捲動搬到一層 `.pan` 的 transform；棋子（`.tok`）還是各自 transition `left`／`top`，走一步、捲動的那 120 ms 每一幀都要重新排版。

**選項**：(a) 棋子放進 `.pan`，用整張地圖的座標：棋子會跟著那一層一起平移，但棋子自己走一格的動畫要另外算，而且 `.pan` 只在視窗模式存在；(b) 棋子留在原本那一層，`left: 0; top: 0`，寬高一格，位置用 `transform: translate((x − ox) × 100%, (y − oy) × 100%)`（平移自己寬高的幾倍），transition 改成 transform。

**決定 (b)**：只動 GridMap.vue；停下來的位置和以前 `left = (x − ox) / vw` 數學上相同（測試驗了視窗中間、兩個邊、地圖比視窗小、沒給 viewport）；動畫的時間與曲線一樣（`--dur-fast` 線性），`prefers-reduced-motion` 照舊不動畫。

**後果**：`.tok` 的規則不能再設 `transform`（會蓋掉位置；測試鎖住）；要加按下去的縮放之類的效果，放在裡面的 `span`。
