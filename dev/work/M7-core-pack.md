# M7-core-pack（世界包的格式與載入；寫的人 cpp-architect，2026-12-04）

- 交給：**cpp-architect 角色**。改的是 `coreDirs`，要用 opus、xhigh 以上。
- 目標：世界包能疊、能逐筆剔除、會出載入報告，存檔記得用了哪些包。具體是：
  - 世界包的格式（manifest 加內容加 `remove`）。
  - 疊的順序：規則包 → 基本世界 → 玩家的包。
  - 玩家的包逐筆剔除、連鎖剔除；內建的包照舊整批擋下。
  - 結構化的問題（`ContentProblem`）、來源索引、載入報告。
  - 存檔記下用了哪些包；包不見時有提醒。
  - 寫好給 M7-data-packs 的 pending 測試。
- 規格出處：
  - dev/adr/0024 D2、D10（本張的設計依據）。
  - DATA 新的「世界包」一節：M7-docs 的 A 類，要等 Q4、Q5、Q9 裁決後才寫得出來。
  - DATA 14.12（load 與 ready 兩段；「逐筆剔除留給 M7 的世界包」；「世界包可以整條覆寫一條內建的線」）。
  - DATA 14.11 的 `orphans`（讀檔時引用斷掉的線）。
  - PLAN 第 2 節（基本世界本身是一個世界包）。
  - UI 15.2.3（有格式錯誤也可以存，只是這件不會在遊戲裡出現）。
  - dev/adr/0017（規則表可以被後載入的包取代）。
- 前置：**M6 甲二做完**；M7-docs 的「世界包」一節；第 5 節 Q4、Q5、Q9 的裁決。
- 可以改的路徑：
  - `engine/src/core/content/**`（新檔 `pack.ts`、`problems.ts`）
  - `engine/src/core/types/state.ts` 或 `GameState` 所在的檔：加 `packs`。
  - `engine/src/core/kernel.ts`：`readyFeatures` 的錯誤要能被收集，不只是丟出。
  - `engine/src/shell/game.ts`、`engine/src/shell/save.ts`
  - `engine/src/testkit/**`、`engine/src/index.ts`
  - 測試：`engine/tests/core/M7-core-pack.test.ts`（新）、`engine/tests/pending/M7-data-packs.test.ts`（新）。
  - `dev/invariants.md`、`dev/adr/0024`（文末補記）、`dev/test-harness.md`。
- 不可以做的事：
  - 不改 `engine/src/features/**`、`engine/data`、`ui/`、`docs/`。
  - 內建包整批擋下的行為不變。
  - 不 commit。
- 不變式：待甲二重編後分配。

## 要做的

1. **格式**（`core/content/pack.ts`）：

   ```ts
   interface PackManifest {
     format: 'cpp-worldpack'
     id: string              // isId；'core'、'rules'、'base' 保留給內建
     name: string
     version: number         // 正整數
     role: 'rules' | 'base' | 'player'
     author?: string
     adult?: boolean         // 這個包有成人內容（只給介面提醒；每一筆的成人旗標照舊）
     needs?: { format?: number; packs?: string[] }   // 要的內容格式版本；要疊在哪幾個包之後
   }
   interface WorldPack extends PackManifest {
     content: Record<string, ContentEntry[]>
     remove?: Record<string, string[]>
   }
   ```

   - 匯出 `CONTENT_FORMAT = 1`、`manifestProblems(raw): string[]`、`isWorldPack(raw)`。
   - 現在的 `ContentPack`（`{ id, version?, content }`）照舊能載入。它當作 `role: 'rules'` 的內建包，不必改 `CORE_PACK`；CORE_PACK 的拆分交給 M7-data-packs。
2. **疊的語意**（Q4、Q5、Q9）：
   - 內建包（`role` 是 `rules` 或 `base`）照現在的 `loadPack`：規則表後載入的取代前面的；內容類的 id 重複就整批擋下（丟 `ContentError`）。
   - 玩家的包（`role: 'player'`）照使用者排的順序，一個一個套：
     - 同一個 id：**整筆取代**，內容類與規則表都一樣（DATA 14.12「世界包可以整條覆寫一條內建的線」）。
     - 新的 id：加進去。
     - `remove`：拿掉。
   - 玩家的包可以取代或拿掉任何內建的東西，規則包與基本世界都可以，不另外限制。出了錯，由 load、refs、ready 三段的檢查擋下（第 5 項）。
   - `needs.format` 比 `CONTENT_FORMAT` 新：整個包不套，原因是「這個世界包要較新的遊戲版本。」
   - `needs.packs` 有沒載入的：整個包不套，原因是「這個世界包要先疊上：<名字>。」
   - manifest 本身錯誤：整個包不套。
3. **結構化的問題**（`core/content/problems.ts`）：

   ```ts
   interface ContentProblem {
     stage: 'manifest' | 'load' | 'refs' | 'ready'
     msg: string
     kind?: string
     id?: string
     pack?: string
     ref?: [string, string]   // refs 階段：引用不到的那一筆
   }
   ```

   - registry 加兩個方法：
     - `validateEntries(kind, entries, pack)`：回 `ContentProblem[]`，`validate` 改成呼叫它再轉成字串，行為不變。
     - `refProblems()`：回 `ContentProblem[]`，`checkRefs` 照舊回字串。
   - `parseProblem(msg)`：從舊格式的字串「`<kind>/<id>：…`」讀出 `kind`、`id`。功能的 `ready` 丟出的 `ContentError` 用它歸屬；DATA 14.12 規定訊息要點名「quest/<線 id>：」。
   - `readyFeatures` 加一個收集模式：`readyFeatures(k, { collect: true })` 回問題的清單，不丟出。預設照舊丟出。被動效果的檢查（`passiveContentProblems`）也一樣收集。
4. **來源索引**：
   - registry 記每一筆是哪幾個包寫的（照順序）。
   - 匯出 `sourcesOf(kind, id): string[]`、`originOf(kind, id): string | undefined`（最後寫它的那一個包），以及 `removedBy(kind, id): string | undefined`。
   - 內建包也記：`CORE_PACK` 記成它自己的 id。
5. **逐筆剔除**（`shell/game.ts`，D2 的算法）：
   - `GameOptions.packs?: WorldPack[]`：玩家的包，照順序。`opts.content` 照舊是內建包。
   - 建 kernel 改成一個函式：`buildKernel(features, builtin, packs, excluded)`。
   - 第一輪不排除任何東西。內建包出錯照舊丟出。玩家的包照第 2 項套上之後，收集 load、refs、ready 三段的問題。
   - 沒有問題就用這個 kernel。
   - 有問題時，每一個問題照下面的順序歸屬，然後**用新的 kernel 重來一輪**（功能的 `ready` 只能跑一次）：
     1. 有 `kind`、`id`，最後寫它的是某個玩家的包：排除那個包對這一筆的 `set`。
     2. 是 refs 的問題、引用的那一筆被某個玩家的包 `remove` 了：排除那個 `remove`。
     3. 有 `kind`、`id`，最後寫它的是內建包，但它引用的東西是某個玩家的包改的：排除那個包對被引用那一筆的 `set`（連鎖）。
     4. 都歸屬不了：排除最後一個還在套的玩家的包整包，原因寫「這個包讓內建的內容出錯：<msg>」。
   - 每一輪至少排除一樣東西，所以一定會停。輪數的上限是玩家的包裡的筆數加包數，超過就把玩家的包全部不套，並丟一條探針警告。
   - 排除了某一筆之後，那一筆**回到內建的版本**（如果內建有），引用它的照新的版本重新檢查。
6. **載入報告**：`game.loadReport`：

   ```ts
   {
     packs: Array<{
       id, name, version, role,
       status: 'ok' | 'partial' | 'rejected',
       applied: number,
       excluded: Array<{ kind, id, op: 'set' | 'remove', problems: string[] }>,
       problems: string[]       // 整包的問題
     }>,
     warnings: string[]         // contentWarnings，加上每一條是哪個包造成的（照 originOf）
     save?: { missing: Array<{ id, version }>, changed: Array<{ id, from, to }> }   // 讀檔時才有，第 7 項
   }
   ```

   探針發一條 `shell/game` 的 `packs.loaded`，內容是每包的狀態與排除了幾筆。
7. **存檔記下用了哪些包**：
   - `GameState` 加 `packs?: Array<{ id: string; version: number }>`。開新局時寫入這一局實際套上（`ok` 或 `partial`）的玩家包。
   - 內建包不記。
   - 讀檔時和現在套上的比對：
     - 存檔記的包現在沒有 → `save.missing`。
     - 版本不同 → `save.changed`。
     - 只提醒，不擋。引用斷掉的照各功能的讀檔修復處理（quest 的 `orphans`）。
   - 玩到一半換包（Q4 的 (a)）：`game.setPacks(packs)` 等於用同一份狀態重建 kernel，再照讀檔的流程跑一次 `save.loaded`。如果 Q4 選 (b)，這個方法不做。
   - 存檔格式：`packs` 是選填的欄位，不升版。如果 `validateState` 擋下來，再加一步 migration，`from` 用甲二之後的 `SAVE_VERSION`。
8. **testkit**：匯出 `makePack(role, content, opts?)`，讓下游的測試好寫。
9. **給下游的 pending 測試** `engine/tests/pending/M7-data-packs.test.ts`：
   - `engine/data` 匯出 `RULES_PACK` 與 `BASE_PACK` 兩個 `WorldPack`，manifest 合法。
   - 兩個包照順序載入，結果和現在的 `CORE_PACK` 一樣多種、一樣多筆。
   - 每一筆的 `originOf` 是兩者之一。
   - 規則表都在 `RULES_PACK`；內容類都在 `BASE_PACK`。
   - `CORE_PACK` 留作兩者合併的別名，舊的測試不必改。

## 驗收條件（`engine/tests/core/M7-core-pack.test.ts`，用 `makePack` 與最小的假功能）

- **格式**：manifest 的每一種錯誤、`needs.format` 太新、`needs.packs` 沒載入：整包 `rejected`，原因句對。
- **疊**：玩家的包取代內建的一筆（內容類與規則表都可以）、加新的一筆、`remove` 一筆；`sourcesOf` 照順序。
- **逐筆剔除**：
  - 一筆格式錯：只有那一筆被排除，其餘照套，`status: 'partial'`。
  - 一筆引用不存在的東西：那一筆被排除。
  - **連鎖**：A 引用 B、B 格式錯 → B 被排除；A 引用不到 B → A 也被排除。
  - **還原**：玩家的包取代了內建的 X，新版的 X 有錯 → 排除之後 X 回到內建的版本，遊戲照常。
  - `remove` 了內建內容引用的東西 → 那個 `remove` 被排除。
  - 功能 `ready` 的錯（訊息有 `quest/<id>：`）→ 那一筆被排除。
  - 歸屬不了的 ready 錯 → 整個包被排除。
  - 年齡低於 18 的那一筆被排除（照舊擋下，但只擋那一筆）。
- **內建包**：有錯時照舊整批丟出 `ContentError`，訊息和現在一樣。
- **存檔**：
  - 開新局記下包。
  - 拿掉一個包後讀檔：`save.missing` 有它，不崩；quest 的孤兒照舊搬走（用一條假的線）。
  - 版本不同：`save.changed`。
- **重播**：同一組包、同一個種子，結果一樣。
- 沒有玩家的包時，和現在的行為完全一樣：現有的全套、冒煙、重播固定檔都通過，不必重錄。
- 分層檢查、`npx tsc --noEmit` 0 錯；M7-data-packs 的 pending 測試照預期是紅的。

## 完成時回報

- 改了哪些檔、測試的結果。
- 逐筆剔除平均要幾輪；用整套 `CORE_PACK` 加一個 50 筆的假玩家包，載入要多久。
- 哪些功能的 `ready` 錯誤訊息沒有照「`<kind>/<id>：`」的格式（歸屬不了），列出來給 M7 的審查。
- 分開列出：暫定讀法、工單沒寫但做了的、和設計書不一致的、設計書要跟著改的。
