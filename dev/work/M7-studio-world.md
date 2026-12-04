# M7-studio-world（世界編輯器的引擎那一半；寫的人總指揮，2026-12-04；計畫第 16 張）

- 交給：**cpp-feature**（L）。
- 目標：在 `engine/src/studio/world/` 寫世界編輯器要用的純函式，讓第 17 張 M7-ui-editor（cpp-ui）只做畫面。介面不判規則、不自己讀欄位表以外的東西。
- 規格出處：
  - UI 15.2（15.2.1 頁簽與清單、15.2.2 十類與種類、15.2.3 檢查、用在哪、表單）。
  - DATA 1.2、1.2.1（種類與分類、`x-cpp.group`）、1.3（欄位表、條件）、第 15 節（世界包：格式、疊法、逐筆剔除與連鎖剔除、來源索引、載入報告）。
  - dev/adr/0024 D1（studio 的規矩：只 import core 與 shell 對外匯出的東西、不 import features、純函式、不改遊戲狀態，要試載入自己建 kernel 或 Game）、D2、D3、D9、D10；文末的實作補記（core-pack、core-schema、schema-fix）。
  - 已有的：`engine/src/studio/schema/`（`FIELD_TABLES` 由呼叫端傳入或從 engine/data/schemas 讀的方式照 D1 的規矩處理、`checkEntry`、`blankEntry`、`formModel`、`whenHolds`）、`shell/packs.ts`（世界包的載入、`ContentProblem`、`loadReport`）、testkit 的 `makePack`。
- 要做的（名字可以照程式風格調整，回報時列出最後的介面）：
  1. **清單**：給一組世界包（基本世界＋玩家的包），回某一種內容的清單：每筆的 id、顯示名（照 `formModel` 的 title 規則）、來自哪個包、是新增還是覆寫、有沒有錯；支援「全部／只看這個包／只看有錯的」、分頁（一次 50 筆）、依區、勢力、等級分組（欄位存在才分）。每一類、每一種的筆數與錯誤數（給頁簽的紅點）。
  2. **空白的一筆與複製**：新增用 `blankEntry`；「複製一份」產生新的 id（不和現有的重複）。
  3. **檢查**：單筆（欄位表 `checkEntry` 加上試載入的 validate／refs 結果）與整包（試載入整組包，回載入報告的問題，照 kind、id 歸到每一筆）。分「這一件」與「這個世界包的其他地方」。年齡欄位低於 18 是錯（UI 15.2.3：只擋格式錯誤與內容資料的年齡）。有錯也可以存。
  4. **用在哪**：照 UI 15.2.3 的範圍：旗標（條件的 `flags`／`flag` 與效果的 `set_flags`／`flag`，含 `story:` 旗標）、計數器（條件與效果的 `counters`）、引用（欄位表 `x-cpp.ref` 指到的，以及反查「誰引用我」）、`later` 與 `feed`。回「讀什麼、寫什麼、誰引用我」。
  5. **搜尋**（⌘K）：跨所有種類，用名字、id 或內文找，回種類、id、顯示名、命中的欄位。
  6. **差異**：玩家的包裡覆寫的那一筆和基本世界那一筆逐欄的差別；「還原」回到基本世界的值。
  7. **匯入與匯出**：世界包的 JSON 讀進來（格式錯的回結構化的問題，不丟例外）、匯出整包（列出有錯的筆）。存在瀏覽器裡是第 18 張的事，這一張只做資料進出。
- 可以改的路徑：`engine/src/studio/world/**`（新）、`engine/src/studio/index.ts`（加匯出）、`engine/tests/studio/M7-studio-world.test.ts`（新；目錄沒有就開）、`dev/invariants.md`。
- 不可以做的事：
  - 不改 `core/**`、`shell/**`、`features/**`、`testkit`、`engine/schemas/**`、`engine/src/studio/schema/**`、`engine/data/**`、`ui/`、`docs/`。需要核心或 schema 增加東西的，寫進回報給總指揮（不要自己繞過分層）。
  - 不 commit、不 git stash。
- 不變式：1428～1437（不用的空著，回報時說）。
- 驗收：
  - 七項各有測試（用 testkit `makePack` 做小的包；也拿真的基本世界跑一次清單與整包檢查，確認不崩、筆數對得上）。
  - `npx tsc --noEmit` 0 錯；`tests/core/layers.test.ts`（studio 不 import features）、`tests/smoke/invariants-doc.test.ts`、`tests/data/schemas.test.ts` 綠。
  - 回報：最後的介面清單（給第 17 張 M7-ui-editor）、暫定的讀法、設計書要跟著改的地方。
