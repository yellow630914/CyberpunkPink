# 0cc：走一步卡頓，第三輪（附近的人共用一次、複製變快、超重少算兩遍、快照變便宜）

- 交給：cpp-architect（2026-12-10，總指揮派工；接 0ba、0bh 的「剩下的熱點與建議」與「需要的介面（核心）」）。這一張單的主體在核心，由 cpp-architect 自己做，連帶改 npcs 的兩個查詢多收一個可選參數、gear 的超重包一層、畫面的 store 換三處。
- 來源：0bh 之後瀏覽器每步中位數約 44 ms，但機器忙時最大值仍有 90～130 ms 的長任務（使用者：「走一步就卡」）。0bh 列了下一步：`gridPeople` 每份狀態算三次、超重的被動效果每次重走兩遍屬性、`commitAtomic` 與畫面 `snapshot()` 整份複製、`GridMap.vue` 每次重建全部格子。
- 規則：不 commit、不 stash、不 push；**不改任何規則的結果**；快取或共用都要有明確的失效條件，並有「有快取＝沒快取」的測試；存讀檔雜湊不變；不變式寫「(待編號)」。不動 `tools/import/`、`engine/packs/`、`docs/content/`、`engine/src/features/quest/`、`engine/data/schemas/quest.json`（0by、0cb 在改）、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`。`ui/src/stores/engine.ts` 這一輪由這張單獨佔。

## 目標

不改規則的結果，把每走一步在瀏覽器裡的 JavaScript 時間再壓一截（尤其是最大值）：同一份狀態的「附近的人」只算一次；整份狀態的複製換成語意相同、便宜的做法；超重的判斷不再把被動效果重算三遍；畫面每次刷新的快照換成語意相同、便宜的做法。

## 允許改的路徑

- 核心：`engine/src/core/util/clone.ts`（複製）、`engine/src/core/state/commit.ts`（交易）、`engine/src/core/grid/people.ts`、`engine/src/core/grid/view.ts`（共用的附近的人）、`engine/src/core/rules/passive.ts`（同一次超重判斷內重用被動效果）、`engine/src/shell/game.ts`（`gridView` 多收一個可選參數）
- 功能（只加可選參數或包一層，不改算法）：`engine/src/features/npcs/nearby.ts`、`engine/src/features/npcs/room.ts`、`engine/src/features/gear/weight.ts`
- 畫面：`ui/src/stores/engine.ts`（獨佔）；`ui/src/components/GridMap.vue`（只在量過有效益時）
- 測試：`engine/tests/core/0cc-move-lag-3.test.ts`、`engine/tests/features/0cc-move-lag-3.test.ts`、`ui/tests/world/0cc-move-lag-3.test.ts`（結果不變的回歸測試）、`engine/tests/bench/`（基準，不進主套件）
- ADR：`dev/adr/0089-…`（這一輪的取捨）

## 規格出處

沒有行為規格要改：只做共用、快取與更便宜的複製，結果必須和以前一樣。只用來確認「結果沒變」的：dev/adr/0023 P4、P8（`gridPeople`、`gridView.people`、附近的人）、NPC_SYSTEM 5.3；EQUIPMENT 第 7 節（重量與負重、超重）；CORE_RULES 的提交與還原、dev/invariants.md 第 1～3 條（只有提交會改狀態、整串成功才換進去、回退之後完全相同）；`engine/src/core/state/changes.ts` 的 `ChangeDef.apply`「同一個狀態、同一筆變更一定得到同一個結果」。

0bh 寫的「和過載規則（0bf）協調」：0bf 是成人場景的「過載」（LEWD_SYSTEM），和裝備的「超重」（EQUIPMENT 第 7 節，`gear/weight.ts`）是兩件事；0bf 沒有動 `weight.ts`。這張單只讓超重的判斷少算重複的部分，超重的條件、數字、效果都不變。

## 根因（量出來的）

瀏覽器（Playwright、chromium、正式世界蜂巢開局、AI 關、連按 24 步）CPU 取樣，每步 JavaScript 約 25 ms（不含瀏覽器自己的樣式、版面、繪製），可以省的幾塊：

1. **`gridPeople` 每份狀態算三次**：`gridView`（主畫面的格子圖）、`nearbyPeople`（附近的人）、`counterOf`（店裡誰在顧）各自呼叫一次，合計約 5.2 ms／步；其中一次是必要的。
2. **JSON 複製**（`clone`）自身時間約 5.2 ms／步：`commitAtomic` 開交易一次、`commitTree` 每份報告先在複本上試套（`trial`）一次、時間有往前走時再為 `time.passed` 的 `before` 複製一次，另外任務、NPC 等各處的 `clone`。正式世界剛開局的狀態約 80～100 KB 的 JSON，`JSON.parse(JSON.stringify())` 一次約 0.7～1.0 ms（Node），手寫的逐層複製約 0.25 ms。
3. **超重的被動效果**：每問一次屬性或衍生數值，`k.passives.of` 的 gear 來源就判斷一次超重（`overweight` 問 `carry_load` 與 `carry_cap` 兩個數值），這兩個數值又各自問被動效果（`carry_load` 一次、`carry_cap` 的基礎讀體格一次、加減一次），於是**同一個人、同一份狀態、同一層的被動效果在一次超重判斷裡算三遍**。基準：一次頂層的 `stat` 會呼叫 `passives.of` 4 次（真正需要的只有 2 次）；媒體視圖（`mediaView`）一次 30 個 `stat`、40 個 `passives.of`。
4. **畫面的快照**：`refresh()` 的 `structuredClone(game.state)` 約 0.85 ms／次（Node 約 1.1 ms）。
5. `productOf`／`readProduct`：這一輪的取樣裡合計 < 1 ms／24 步，不在熱路徑上（0bh 量到的是當時的畫面另外開著的查詢），不改。

## 改法

### 甲、附近的人一份狀態只算一次（核心＋npcs＋畫面）

1. 核心 `core/grid/people.ts`：新型別 `PeopleOpt { people?: readonly PersonHere[] }` 與 `peopleIn(k, state, o?)`：給了 `o.people` 就用它，沒給就 `gridPeople(k, state)`。**`people` 一定要是同一份狀態（之後沒有提交、沒有直接改過）的 `gridPeople`**；嚴格模式下照樣重算一次並比對（`deepEqual`），對不上就丟錯（抓「狀態已經換了還拿舊的」）。
2. `gridView(k, state, o?: PeopleOpt)`、`Game.gridView(o?)`、npcs 的 `nearbyPeople(k, state, o?)`、`counterOf(k, state, o?)` 多收這個可選參數，內部改用 `peopleIn`。沒給的時候和以前完全一樣。
3. 畫面 `ui/src/stores/engine.ts`：`peopleNow = byState(() => gridPeople(game.k, game.state))`（0bh 的 `byState`：同一份 `state.value` 只算一次，`refresh()` 換了狀態才重算），`gridNow`、`people.nearby`、`people.counter` 都把它傳進去。失效條件和 0bh 的其他 `byState` 一樣：引擎每次提交都通知、畫面每次換狀態都 `refresh()`。

### 乙、超重的判斷裡被動效果只算一遍（核心 passives＋gear）

1. 核心 `PassiveRegistry.reuse(state, actor, fn)`：fn 執行期間，對**同一份狀態、同一個人、不帶軌道覆蓋（tracks）、而且每個人的計算深度（`depth`）和開這一層時一樣**的 `of()`，第一次照算並記下，之後回記下的那一份（陣列是新的，元素共用；`of()` 的呼叫者都只讀）。算的當中繞回來的（深度不一樣）照算、不記。fn 結束（含丟錯）就丟掉。巢狀的 `reuse` 各自一層，只看最裡面那一層對得上這份狀態與這個人的。
2. gear 的 `overweight` 把兩個數值包在 `k.passives.reuse(state, actor, …)` 裡。
3. 為什麼結果不變：一次超重判斷裡的三次 `of()` 都是 fn 直接叫的 `StatRegistry` 問的（`carry_load` 的加減、`carry_cap` 的基礎讀體格、`carry_cap` 的加減；`carry_load`／`carry_cap` 的基礎是 gear 自己的純函式；屬性來源只有 passives、`*` 數值來源只有 passives），同一份狀態、同樣的深度；各功能模組層級的守門（gear 的 `computing`、核心 `facility.ts` 的 `depth`、tuning 的 `echoing`）都在 try／finally 裡開關，回到 fn 這一層時和進來時一樣。之後有人在 fn 那一層加了會換守門的呼叫，要重新檢查這一條（寫在 `reuse` 的說明）。

### 丙、複製與交易（核心 util、commit；畫面快照）

1. `clone`（L1）換成手寫的逐層複製，**語意和 `JSON.parse(JSON.stringify(v))` 完全一樣**：物件只取自己的可列舉字串鍵、值是 undefined／函式／symbol 的鍵拿掉；陣列裡的 undefined／函式／symbol／空洞變 null；NaN、±Infinity 變 null、-0 變 0；鍵的順序照 `Object.keys`；`__proto__` 這個鍵照 JSON.parse 一樣變成自己的屬性。碰到任何不是「純物件、純陣列、字串、數字、布林、null」的東西（有 `toJSON`、Date、Map、類別的實例、BigInt、太深（可能有循環））整個改走原本的 JSON 來回（錯誤也和原本一樣）。
2. `commitTree`：每份報告原本「複製一份試套（trial）→ 時間有走再複製一份給 `time.passed` 的 `before` → 在 work 上再套一遍」，改成「複製一份試套 → 成功就把試套的結果換進 work（`replaceInPlace`），`before` 是換進去之前 work 的淺複本（裡面的物件換進去之後沒有人再改）→ 補記紀錄與流水號（`applyReport` 的另外兩件事）」。少一次整份複製、少套一遍。等價的依據：`ChangeDef.apply` 是決定性的（changes.ts 的合約；引擎裡沒有 Math.random、時鐘）；試套的那一份就是 `clone(work)` 套同一串變更，和在 work 上套得到同一個狀態。唯一可能看得出差別的是「變更套出了 JSON 寫不出的值（NaN、undefined）」：以前留在 work 裡、存檔時才變 null；現在下一份報告的試套就先變 null。存檔的文字與雜湊一樣。
3. `commitAtomic` 開交易的那一次複製不省：外殼有三處在交易裡直接 `applyAll(tx.work, …)`，work 一定要是獨立的複本才保得住「整串成功才換進去」。
4. 畫面快照：核心 L1 新增 `structuredCopy(v)`：**語意和 `structuredClone(v)` 一樣**（保留 undefined 值的鍵、NaN、-0、Infinity；共用的參照與循環、稀疏陣列、非純物件……一碰到就整個改走 `structuredClone`）。`ui/src/stores/engine.ts` 的 `snapshot()` 改用它。

### 丁、GridMap 只重算有變的格子（量了再決定）

先量 `GridMap.vue` 每步的重算與比對（`cells` 計算、`_sfc_render`、Vue 的修補）；佔每步不到 1～2 ms 就不改，寫進下面的數字。

## 驗收

- 回歸（結果不變）：
  - `engine/tests/core/0cc-move-lag-3.test.ts`：`clone` 與以前的 JSON 來回逐一比對（37 種手寫的怪值：NaN、±Infinity、-0、undefined、函式、symbol、稀疏陣列、`__proto__` 鍵、toJSON、Date、Map、Set、RegExp、類別的實例、陣列的子類別、陣列上的其他鍵、BigInt、包起來的值、typed array、getter、null 原型、不可列舉與 symbol 的鍵、共用的參照、循環、1500 層、十萬層、特別的字串與數字、數字樣的鍵、Error；加 fast-check 的 jsonValue 與 anything 各 400 筆）；比的是值（Object.is）、原型、自己的鍵的順序與屬性描述、共用的結構、丟的錯的種類與訊息。`structuredCopy` 與 `structuredClone` 同樣逐一比對，另加共用與循環保留、undefined 值的鍵、遊戲的狀態走快的那條路（不叫 structuredClone）。比較的工具本身分得出差異（另有一組測試）。交易：提交後的狀態等於提交前依序 `applyReport` 每一份回傳的報告；`time.passed` 的 `before` 依序是每一份開始之前的狀態、不是 state 本身，之後的提交、直接改狀態都改不到它；不走時間的不給；接續不合法整份不收、狀態不變；M6 測試世界一串動作（過時間跨日、站位、走路）每一步都等於重播、存讀檔的雜湊一樣。
  - `engine/tests/features/0cc-move-lag-3.test.ts`：自帶的市場（街上上午、下午每一格；店裡：店主顧店、店員代班、具名的醫師、地標，每一格）與 M6 測試世界的巷子、咖啡街，`gridView`／`nearbyPeople`／`counterOf` 傳了深凍結的 `gridPeople` 與不傳的結果一樣；給了就直接用那一份；嚴格模式下傳了站位換過之前的 people 丟錯。`reuse` 開與關（把 `reuse` 換成直接跑 fn）：每個人的有效屬性與組成、每一個衍生數值、超重、超重的懲罰、被動效果的清單、迴避與換位的修正、潛行的檢定修正都一樣（超重與沒超重；加測試的來源：帶 if 讀屬性、照感載縮放、來源自己讀負重、來源自己問超重〔巢狀〕）；fn 丟錯也收掉那一層；不同的狀態、不同的人各算各的；回傳的陣列每次是新的；超重判斷真的少算了。
  - `ui/tests/world/0cc-move-lag-3.test.ts`：示意局逐步走 16 步，畫面的格子圖、附近的人、店裡誰在顧，每一步都和「存檔讀進新的遊戲、直接問引擎」一樣；快照等於遊戲的狀態、每次刷新是新的一份。
  - 改前、改後的對照（暫時的腳本，沒有留在倉庫）：正式世界蜂巢開局，家裡走 12 步、走到門口出門、街上 40 步、隨意 20 步（進了設施）、過 10 小時、再走 20 步，途中的事件選第一個能選的；98 個檢查點的狀態雜湊、存檔文字的雜湊、`gridView`、`nearbyPeople`、`counterOf`、每個人的六項屬性與超重與被動效果與負重，改前改後**完全相同**。
- 0ba、0bh 的回歸測試照舊全過（`engine/tests/features/0ba-move-lag.test.ts`、`0bh-move-lag-2.test.ts`）。
- 相關測試：`tests/core`、`tests/smoke`、`tests/shell`、M6-npc、M6-people、M5-home、`tests/data`、`npm run layers`；ui 的 world、home、net、people 相關測試與 `npx vue-tsc --noEmit`；`npx tsc --noEmit`（src 沒有新錯）；`python3 tools/docs/check.py` 0 問題。
- 基準（不進主套件）：`cd engine && npx vitest run --config vitest.bench.config.ts tests/bench/move-lag`（0ba）；瀏覽器照 0bh 的做法量（改前、改後輪流跑，中位數與最大值）。

## 交回的數字

量法：Playwright＋chromium（無頭），正式世界蜂巢開局、AI 關、事件選第一個；「按方向鍵 → 下一幀」每步的毫秒數。改前是 HEAD 加上別的 session 當時未提交的檔、只少這張單的改動（另開一個 vite 伺服器）；改前、改後**輪流跑**，同一台機器、同一段時間。這台機器同時有別的 session 在跑測試，負載 2～12 之間變動，所以只比同一輪的兩邊。

### 瀏覽器：每步時間（毫秒）

| 情境 | | 中位數（每次） | 最大（每次） | 長任務（>50 ms） |
|---|---|---|---|---|
| 家裡（開局的位置，11×8，24 步），4 輪 | 改前 | 19、19、20、20 | 56、61、51、55（不算第一步：25～28） | 0～1 |
| | 改後 | 17、17、17、17 | 54、51、46、51（不算第一步：23～27） | 0～1 |
| 街上（四號塔，13×9，20 步，不進設施），5 輪 | 改前 | 59、60、44、38、39 | 135、147、101、63、60 | 7、5、2、2、2 |
| | 改後 | 49、41、43、34、30 | 98、103、93、62、53 | 2、2、2、2、0 |
| 家裡，CPU 降速 4 倍（模擬忙的機器），4 輪 | 改前 | 91、90、105、95 | 257、171、208、265（不算第一步：123～143） | 24、24、24、24 |
| | 改後 | 92、83、89、71 | 254、328、239、153（不算第一步：127～179） | 23、21、24、21 |

第一步都是冷的（JIT 還沒熱），兩邊一樣慢。街上（有人、要排全城的 NPC）改善最明顯：中位數的中位數 44 → 41，最大值 60～147 → 53～103，長任務少了一半以上。降速 4 倍時中位數的中位數 93 → 86，最大值沒有穩定變好（瀏覽器自己的樣式與繪製佔大宗，見下）。

### 瀏覽器：CPU 取樣（同一串，改前 → 改後，毫秒，合計）

| 項目 | 街上 20 步 | 家裡 24 步 |
|---|---|---|
| 引擎走一步（`gridMove`，含提交） | 274.5 → 114.9 | 186.5 → 89.5 |
| 　交易（`commitAtomic`） | 234.8 → 77.5 | 138.4 → 47.9 |
| 　複製（`clone`，含自身） | 181.5 → 39.5 | 135.2 → 35.9 |
| `gridPeople`（全部） | 81.6 → 52.6 | 7.3 → 4.9 |
| 附近的人（`nearbyPeople`） | 68.2 → 24.1 | 4.2 → 1.4 |
| 格子圖（`gridView`） | 58.5 → 1.4 | 4.8 → 0.3 |
| 被動效果（`passives.of`） | 56.8 → 46.3 | 59.6 → 26.1 |
| 超重（`overweight`） | 51.0 → 27.3 | 52.5 → 14.5 |
| 畫面快照（`snapshot`） | 21.2 → 13.9 | 23.1 → 16.1 |
| GridMap（`cells` 計算＋繪製） | 4.5＋24.6 → 7.2＋14.1 | 7.3＋21.6 → 17.8＋27.2 |

引擎走一步每步約 13.7 → 5.7 ms（街上）、7.8 → 3.7 ms（家裡）。GridMap 這一列沒有改，兩邊的差是取樣的雜訊（家裡的那一對不是同時跑的；`cells` 的時間含家園畫面交進來的 `cell()`）。

### 引擎基準（Node，0ba 的 `tests/bench/move-lag`，家裡 30 步，各 3 次輪流）

| | 走一步中位數 | 走一步＋四個查詢 中位數 | 最大 |
|---|---|---|---|
| 改前 | 4.5、6.7、4.7 ms | 6.6、10.5、6.9 ms | 15.5、22.5、17.6 ms |
| 改後 | 2.8、2.4、2.5 ms | 5.0、4.3、4.8 ms | 13.8、11.6、11.9 ms |

（這個基準各查詢各自呼叫、不傳 people，所以附近的人、格子圖兩邊一樣；省下的是複製、交易與超重。）

### 單項（Node，正式世界的狀態約 80～100 KB）

- `clone`：JSON 來回約 0.71 ms → 逐層約 0.21～0.28 ms。
- 畫面快照：`structuredClone` 約 0.84～1.1 ms → `structuredCopy` 約 0.42～0.45 ms。
- 一次超重判斷的被動效果計算：同一個人同一層從 3 次變 1 次（測試「真的少算了」）。

### 剩下的熱點（給下一輪）

- **瀏覽器自己的樣式重算**：街上每步約 15～19 ms（每次約 225 個元素，每個元素約 70 µs，偏貴）；版面約 2.3、繪製約 2.9、合成約 4.8 ms／步。這是現在畫面每步最大的一塊，是 CSS 與 DOM 的事（哪些元素每步被重算、為什麼），不是 GridMap 的 JavaScript。建議另開 cpp-ui 的單：用 Performance 面板的 Selector Stats 找貴的選擇器、看每步改了哪些元素的 class 或 style。
- 畫面每次刷新另外會問的功能查詢（家裡每步）：`transitView` 約 1.6 ms、`roomsInfo` 約 1.7 ms、`homeRules`（features/home/model.ts，沒有像 0bh 的規則表那樣照內容快取）約 1.5 ms、`billPreview` 約 1 ms、`diveView`、`mediaView`、任務標記各約 0.7～1 ms；街上的 `questMarkers` 約 0.9 ms。
- 鍵盤每按一次都叫音效解鎖（`webBackend.ts` 的 `ensure`）約 1.2 ms／步。
- 被動效果在超重判斷以外仍各算各的：一次媒體視圖問 30 個數值、40 次 `passives.of`。

### 不變式（2877～2880）

- （2877）`clone(v)` 的結果與以前的 `JSON.parse(JSON.stringify(v))` 一樣（值、鍵的順序、原型、丟的錯）；`structuredCopy(v)` 的結果與 `structuredClone(v)` 一樣（含共用的參照與循環）。
- （2878）一次提交之後的狀態，等於提交前的狀態依序 `applyReport` 回傳的每一份報告；`time.passed` 拿到的 `before` 是那一份開始之前的狀態，之後的提交改不到它。
- （2879）`gridView`、`nearbyPeople`、`counterOf` 傳入同一份狀態的 `gridPeople` 與不傳的結果一樣；嚴格模式下傳入別份狀態的丟錯。
- （2880）`k.passives.reuse` 包起來與不包的結果一樣（每個人的屬性、衍生數值、超重、被動效果）。

## 沒做的與原因

- **GridMap 只重算有變的格子（丁）**：量了，`cells` 重建每步約 0.2～0.7 ms、繪製約 0.7～1.1 ms，合計約 1 ms／步；只重算有變的格子省不了多少，不改。畫面剩下的大宗是瀏覽器的樣式重算（上一節）。
- **`productOf`／`readProduct` 照內容那一筆快取**：這一輪的取樣裡不在熱路徑上（< 1 ms／24 步；0bh 量到的是當時畫面另外開著的查詢），不改。
- **`commitAtomic` 開交易的那一次複製**：外殼有三處在交易裡直接 `applyAll(tx.work, …)`，work 一定要是獨立的複本，不省。
- **被動效果跨好幾次頂層查詢的重用**（例：媒體視圖 30 個數值）：要在畫面的查詢外面包一層 `reuse`，每個查詢都要先確認裡面沒有會換的模組守門；這一輪只做了能證明等價的超重判斷。
- **隱式快取（以狀態物件或版本號為鍵）**：不做。提交用 `replaceInPlace`，`game.state` 這個物件從頭到尾是同一個，測試也常直接改狀態再問，物件身分代表不了「同一份狀態」（ADR 0089 第一節）。
- **兩個已知的、不影響現在的差別**：`structuredCopy` 遇到 Proxy 照樣複製（`structuredClone` 會丟錯；畫面的 `game.state` 不是 Proxy）；`clone`／`structuredCopy` 改走後備的那一份，前面逐層讀過的 getter 會被讀兩次（狀態與報告沒有 getter）。交易的兩個理論上的差別（NaN 留在 work 的時間、變更的物件被就地改兩次）見 ADR 0089 第四節。
- **畫面的一個小前提**：`peopleNow` 和其他 `byState` 一樣以快照為鍵。若有路徑不經提交就改了 `game.state` 而且沒有 `refresh()`，同一份快照之內先算的 people 與後算的查詢會對不上（以前是各查詢各自過時）；現在所有提交都會通知、畫面都會 `refresh()`，沒有這種路徑。
- `engine/src/core/util/clone.ts` 這張單的改動已經被總指揮在 9c3a60d（0ce）一起提交了（當時工作區裡就有），內容就是這裡寫的逐層複製與 `structuredCopy`；這一輪交回時它不在 `git diff` 裡。
