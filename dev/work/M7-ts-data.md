# M7-ts-data（M7-plan 第 43 張；2026-12-04）

- 交給：cpp-data
- 目標：把第 42 張（`features/bodywork`）要用的正式資料照規格原樣轉寫：規則表 `bodywork_rule`、療養院的 `bodywork` 欄位、事件範圍與身體感覺的事件。規格沒寫的值列出來回報，不猜；平衡另一個工作階段做。
- 規格出處：
  - docs/systems/CHARACTER.md 1.4 節（整套規則與數字）、1.2 節（十四欄與可選值的順序）、1.3 節（性別查表；手術做完的性別由核心換）。
  - docs/systems/DATA.md 第 8 節末「身體療程與生殖器手術」（`bodywork_rule` 樣本與載入檢查）、第 12 節（設施種類的 `bodywork`）、1.2 節（種類總表）。
  - docs/systems/EVENTS.md 3.1 節（觸發點 `body_change`、`bodywork_day` 與 `where`）、3.3 節（範圍表）。
  - docs/systems/LEWD_SYSTEM.md 第 9 節（手術要「身體的私密描寫」與「性別流動」兩個都開著）。
  - dev/work/M7-plan.md 第 43 張與 9.4 的 U（機率 30～50%）；dev/adr/0024 文末「實作補記：M7-ts-bodywork」給第 43 張的提醒。
  - 引擎：`engine/src/features/bodywork/model.ts` 的 `DEFAULT_BODYWORK_RULE`。
- 相依：第 42 張 M7-ts-bodywork（已提交）。
- 可以改的路徑：
  - `engine/data/rules/bodywork.json`（新）、`engine/data/rules/facility_types.json`（療養院加 `bodywork: {}`）、`engine/data/rules/event_scopes.json`（加範圍 `bodywork`）。
  - `engine/data/world/bodywork_events.json`（新；事件）。
  - `engine/data/schemas/bodywork_rule.json`（新）、`engine/data/schemas/facility_type.json`（加 `bodywork`）、`engine/data/schemas/index.ts`（登記）。
  - `engine/data/index.ts`（import、`CORE_CONTENT`、`SOURCES_M7_TS`、`PROVISIONAL_M7_TS`）。
  - 設計書：DATA 1.2、8、12；CHARACTER 1.4；EVENTS 3.3；LEWD_SYSTEM 第 9 節；DECISIONS 一筆；M7-plan 第 43 張與 9.4。
  - 驗收測試：`engine/tests/pending/M7-ts-data.test.ts`，全過後搬到 `engine/tests/data/M7-ts-data.test.ts`。
- 不可以做的事：不改 `engine/src/**`、不改 `ui/`；不改數值（照規格與 `DEFAULT_BODYWORK_RULE` 抄）；不加任何內容檢查或詞表；全員成年；不寫血腥（刀、切開、血、縫合、麻醉、傷口）、不寫手術的過程、不寫懷孕。

## 要做的

1. **規則表**（`bodywork_rule`，`data/rules/bodywork.json`，id `default`）：每個欄位都寫，等於 `DEFAULT_BODYWORK_RULE`（`faction` 是 `nectar`），只有 `surgery.requires_tags` 多一個「性別流動」的篩選標籤。標籤 id 照既有的題材標籤寫法 `tendency:<標籤>`（BOND_QUESTS、LURE_EVENTS、QUESTS 的「篩選」都這樣寫；`features/quest/check.ts` 的 `knownTag` 認 `tendency:` 開頭），定為 **`tendency:性別流動`**。接進 `CORE_CONTENT`（規則包）。
2. **勢力**：`nectar` 已在 `data/world/factions.json`，不新增。
3. **設施種類**：`sanatorium`（療養院）加 `bodywork: {}`；欄位表 `schemas/facility_type.json` 加這個欄位。
4. **欄位表**：`schemas/bodywork_rule.json`（數字欄唯讀，照 M7-schema-rules 的做法），登記進 `schemas/index.ts`。
5. **事件範圍**（`event_scope`）：新增 `bodywork`（身體療程事件）：觸發點 `body_change`、`bodywork_day`，機率落在 30～50%（暫定）。
6. **事件**（`event`，範圍 `bodywork`，不擋的通知 `blocking: false`，只有 `text`）：
   - 有級數的十欄各兩句：往上、往下（身體的感覺與結果，成年的身體）。`body_change` 的 `where` 是精確比對，往上與往下不能用陣列分開，所以每一個相鄰的級別一筆（`where: { field, kind: 'course', from, to }`），同一欄同一個方向共用一句。
   - 形狀類四欄（`bust_shape`、`waist_shape`、`hip_shape`、`face_shape`）沒有高低，各一句（`where: { field, kind: 'course' }`）。
   - 手術六種（`penis`／`vulva`／`both` 之間六個走法；`where: { field: 'organs', kind: 'surgery', from, to }`），標 `tags: ['intimate_body']`。
   - 每日 `bodywork_day`：第 1～35 天分六段各一句（最長的療程是 5 級 × 7 天）。
7. **接進資料包**：`event` 併入 `bodywork_events.json`；`SOURCES_M7_TS` 寫出處（文件與節）、`PROVISIONAL_M7_TS` 列暫定的格子。

## 規格沒寫或對不上的（回報，不猜）

1. 「性別流動」篩選標籤的 id（這張定：`tendency:性別流動`）。
2. 事件範圍 `bodywork` 的冷卻、每日上限、單件不重複天數、延後或丟掉：規格只給機率建議，其餘暫定。
3. 形狀類四欄沒有往上往下，只寫一句。
4. DATA 第 8 節寫檔名 `data/rules/bodywork_rules.json`，M7-plan 第 43 張寫 `bodywork.json`；照工單的 `bodywork.json`，DATA 跟著改。
5. 事件的 `category`：規格沒寫，不寫。

## 驗收

`engine/tests/pending/M7-ts-data.test.ts` 全過（搬到 `engine/tests/data/`）；`engine/tests/data/schemas.test.ts`、`M7-data-packs.test.ts`、`M7-names-data.test.ts`、`M7-data-rules.test.ts` 與 `tests/features/M7-ts-bodywork.test.ts` 照樣全過；`npx tsc --noEmit` 過；`python3 tools/docs/check.py` 0 個問題。

## 完成時回報

改了哪些檔、選的標籤 id 與理由、測試結果、暫定的格子、給第 44 張的提醒、等使用者的題目。
