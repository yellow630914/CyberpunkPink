# M7-schema-fix（欄位表格式補兩個缺口；寫的人總指揮，2026-12-04）

- 交給：**cpp-architect**（opus）。改的是 coreDirs（`engine/schemas/`、`engine/src/studio/schema/`、`engine/src/testkit/schemas.ts`）。
- 背景：M7-schema-world 回報，欄位表寫不出兩種情況，後面四張 schema 工單也會遇到：
  1. **互斥的欄位**：一筆「完整例子」寫不下。例：`net_region` 的 `sink` 只准 `pressure: sink` 的區寫，`pursuit`／`unplug_trace` 只准 trace 的區寫；`net_site` 的 `block`／`marker`（kind 為 block）和 `setup`（kind 為 netrun）互斥；`auction_lot` 每種 kind 各有必填。
  2. **`null` 寫不出來**：例 `residence.buy` 的 null（不賣）。
- 要做的：
  1. 讓 `examples` 可以有兩筆以上：`examples[0]` 照舊是最小的；`examples[1..]` 每一筆都要通過 validate，**合起來**覆蓋每一格每個欄位（覆蓋規則照現在的讀法）。必要時加 `x-cpp` 的條件必填（例如 `requiredWhen`）讓表單能顯示「這一欄只在 X 時要寫」；有沒有必要由你判斷，加了就寫進 meta-schema、README 與一致性步驟。
  2. `type` 支援 `"null"` 與型別陣列（例 `["object", "null"]`），widget 推法與 `blankEntry`、`formModel` 跟著處理。
  3. 用新寫法補回 `engine/data/schemas/` 裡那幾張：`net_region`（sink、pursuit、unplug_trace、temper 的 fx 鍵）、`net_site`（block、marker）、`auction_lot`（各 kind 的必填，能拿掉 lenient 就拿掉）、`residence.buy` 的 null、`job.wage` 的 lenient（能拿掉就拿掉）。
  4. 更新 `engine/schemas/README.md` 與 `dev/test-harness.md` 第 7 節。
- 可以改的路徑：`engine/schemas/**`、`engine/src/studio/schema/**`、`engine/src/testkit/schemas.ts`、`engine/data/schemas/**`、`engine/tests/core/M7-core-schema.test.ts`、`engine/tests/data/schemas.test.ts`、`dev/invariants.md`、`dev/adr/0024`（文末補記）、`dev/test-harness.md`。
- 不可以做的事：不改 `features/**`、`shell/**`（另一張 M7-image-fix 在改 `shell/image`、`shell/game.ts`、`core/state`）、`ui/`、`docs/`；`PENDING_BASELINE` 只能減、不能加。不 commit、不 git stash。
- 不變式：1421～1425（不用的空著，回報時說）。
- 驗收：`npx tsc --noEmit` 0 錯；`tests/data` 全綠；`tests/core/M7-core-schema.test.ts`、`tests/core/layers.test.ts`、`tests/smoke/invariants-doc.test.ts` 綠；新寫法各有會紅的反例測試。回報設計書（DATA 1.3）要跟著改的地方。
