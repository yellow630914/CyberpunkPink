# ADR 0089：附近的人由呼叫的人算一次傳進查詢；超重判斷裡的被動效果只算一次；複製改逐層、與 JSON 來回等價；交易換進試套的結果；畫面快照用 structuredCopy

- 工單：dev/work/0cc-move-lag-3.md（接 dev/work/0ba-move-lag.md、dev/work/0bh-move-lag-2.md 的「剩下的熱點」）
- 日期：2026-12-10
- 不變式：（待編號）四條，見工單「交回的數字」最後一節
- 改掉的：核心 `engine/src/core/util/clone.ts`（`clone`、新的 `structuredCopy`）、`engine/src/core/state/commit.ts`（`commitTree`）、`engine/src/core/grid/people.ts`（`PeopleOpt`、`peopleIn`）、`engine/src/core/grid/view.ts`、`engine/src/core/rules/passive.ts`（`PassiveRegistry.reuse`）；外殼 `engine/src/shell/game.ts`（`gridView(o?)`）；功能 `engine/src/features/npcs/nearby.ts`、`room.ts`（多收可選參數）、`engine/src/features/gear/weight.ts`（`overweight` 包一層）；畫面 `ui/src/stores/engine.ts`。**規則的結果、存檔格式都沒變**：改前、改後在正式世界走同一串（家裡、出門、街上、進設施、過 10 小時、再走）98 個檢查點的狀態雜湊、存檔文字的雜湊、格子圖、附近的人、店裡誰在顧、每個人的屬性與負重與被動效果全部相同。

## 一、「這張圖上站著誰」由呼叫的人算一次，傳進每個查詢

**背景**：畫面每換一份狀態，`gridView`（格子圖）、`nearbyPeople`（附近的人）、`counterOf`（店裡誰在顧）各自呼叫一次 `gridPeople`，每次都把全城的 NPC 照出沒表排一遍（街上每步約 4 ms，三次）。

**選項**：(a) 核心以狀態物件為鍵隱式快取（WeakMap）；(b) 以 `state.seq` 之類的版本號為鍵；(c) 查詢多收一個可選參數 `{ people }`，由呼叫的人算一次傳進去。

**決定 (c)**：`PeopleOpt { people?: readonly PersonHere[] }` 與 `peopleIn(k, state, o)`；沒給就照舊自己算。(a) 不安全：提交用 `replaceInPlace`，`game.state` 這個物件從頭到尾是同一個，測試也常直接改 `state.time.hour` 再問，物件身分代表不了「同一份狀態」。(b) 抓不到不經提交的直接修改。(c) 把「同一份狀態」的責任交給本來就知道的人：畫面的 `byState`（0bh）以快照物件為鍵，`refresh()` 換快照才重算，和其他 byState 的查詢同一個失效條件。嚴格模式下 `peopleIn` 照樣重算一次比對，傳了別份狀態的 people 就丟錯。

**後果**：之後要「這張圖上站著誰」的查詢照同一個寫法加 `o: PeopleOpt = {}`、內部用 `peopleIn`。畫面以外（AI 的情境、測試）不傳，行為不變。

## 二、超重的判斷裡，被動效果只算一次（`k.passives.reuse`）

**背景**：gear 的被動來源每次都判斷超重；`overweight` 問 `carry_load` 與 `carry_cap`，兩者合計要問這個人的被動效果三次（負重的加減、上限的基礎讀體格、上限的加減），每次又走一遍所有來源。一次頂層的 `stat` 因此叫 `passives.of` 4 次。

**選項**：(a) 被動效果跨呼叫快取（以狀態物件或版本號為鍵）：同一節 (a)(b) 的問題；(b) 在一段明確的計算裡重用：`reuse(state, actor, fn)`；(c) gear 自己不經被動效果算負重與上限：改了規則的結構（其他來源加的負重、上限就不算了）。

**決定 (b)**：fn 執行期間，同一份狀態、同一個人、不帶軌道覆蓋、**每個人的計算深度和開這一層時一樣**的 `of()` 只算一次；算的當中繞回來的（深度不同）照算、不記；fn 結束就丟。gear 的 `overweight` 包一層。為什麼結果一樣：那三次 `of()` 都是 fn 直接叫的，彼此之間狀態不變（of 與來源都唯讀），各功能模組層級的守門（gear 的 `computing`、核心 `facility.ts` 的 `depth`、tuning 的 `echoing`）都在 try／finally 裡開關，回到 fn 這一層時和進來時一樣。

**後果**：被動效果的說明「不快取」多一個例外（寫在 `passive.ts` 檔頭）。跨好幾次頂層查詢的重用（例：媒體視圖一次問 30 個數值）這一輪沒做：要在畫面的查詢外面包一層，每一個查詢都要先確認裡面沒有會換的守門，留給下一輪。

## 三、`clone` 改逐層複製，結果與 JSON 來回完全一樣

**背景**：`clone` 是 `JSON.parse(JSON.stringify(v))`，交易、紀錄、任務、NPC 到處用；正式世界的狀態約 80～100 KB，一次約 0.7～1 ms。

**選項**：(a) 換成 `structuredClone`：語意不同（保留 undefined、NaN、-0，丟錯的時機也不同），存檔與比較的地方會變；(b) 手寫逐層複製，只處理純資料，其餘整個改走 JSON 來回。

**決定 (b)**：純物件（原型是 Object.prototype 或 null、沒有 toJSON）、純陣列、字串、數字、布林、null 逐層複製，規則照 JSON（undefined／函式／symbol 的鍵拿掉、陣列裡的變 null，NaN 與 ±Infinity 變 null，-0 變 0，鍵的順序照 `Object.keys`，`__proto__` 鍵變成自己的屬性）；碰到別的東西（toJSON、Date、Map、類別的實例、BigInt、超過 1000 層）整個改走 JSON 來回，所以結果與丟的錯都和以前一樣。約快三、四倍。

**後果**：唯一看得出的差別是 getter：改走 JSON 的那一份，前面逐層讀過的 getter 會被讀兩次（狀態與報告沒有 getter）。

## 四、交易：試套的結果直接換進 work

**背景**：`commitTree` 每份報告「複製一份試套 → 時間有走再複製一份給 `time.passed` 的 `before` → 在 work 上再套一遍」。

**選項**：(a) 照舊；(b) 試套成功就把試套的結果換進 work，`before` 用換進去之前 work 的淺複本；(c) 連 `commitAtomic` 開交易的那一次複製也省。

**決定 (b)**：等價的依據是 `ChangeDef.apply` 的合約（同一個狀態、同一筆變更一定得到同一個結果；引擎裡沒有亂數與時鐘）：試套的那一份就是 `clone(work)` 套同一串變更。換進去之前 work 裡的物件之後沒有人改，所以淺複本就是「開始之前的狀態」，之後的提交改不到它。(c) 不做：外殼有三處在交易裡直接 `applyAll(tx.work, …)`，work 一定要是獨立的複本才保得住「整串成功才換進去」。

**後果**：理論上看得出的差別有兩個，都不在現有的內容裡：(1) 變更套出 JSON 寫不出的值（NaN、undefined）時，以前留在 work 裡直到存檔，現在下一份報告的試套就先變 null（存檔一樣）；(2) 若某個功能的 apply 把變更裡的物件原封不動放進狀態、同一串後面的變更又就地改它，以前會改兩次（試套一次、work 一次），現在只改一次（這是以前的錯）。測試：提交後的狀態等於提交前依序 `applyReport` 每一份回傳的報告。

## 五、畫面的快照用 `structuredCopy`

**決定**：核心 L1 新增 `structuredCopy(v)`，結果與 `structuredClone(v)` 一樣（undefined 值的鍵、NaN、-0 保留）；只處理純資料的樹，碰到共用的參照或循環、稀疏陣列、陣列上的其他鍵、非純物件、函式、symbol、BigInt、太深就整個改走 `structuredClone`。約快兩倍。

**後果**：Proxy 是唯一的例外（`structuredClone` 丟 DataCloneError，`structuredCopy` 照樣複製內容）；畫面的 `game.state` 不是 Proxy（以前直接 `structuredClone` 它沒丟過錯）。

## 六、沒改的：GridMap

格子地圖每步的 JavaScript（`cells` 重建約 0.3 ms、繪製約 0.7 ms）合計約 1 ms，只重算有變的格子省不了多少，不改。瀏覽器自己的樣式重算（每步約 15～19 ms、約 225 個元素）才是畫面剩下的大宗，是 CSS 與 DOM 的事，列在工單給下一輪。
