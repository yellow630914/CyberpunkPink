# FIX-shift-affinity：打工漲雇主的親密度（0u）

- 交給：cpp-feature
- 狀態：做完（2026-12-09），待總指揮審定
- 目標：打工每做 1 小時依那一班的成功程度加雇主的親密度（大成功 +1、成功 +2/3、失敗 0），大失敗整班 −3，讓升階的「30 小時＋親密度 20」「72 小時＋親密度 40」跟得上時數。
- 規格出處：dev/待修清單.md 0u；使用者 2026-12-09 定案的數值；docs/systems/DOWNTIME.md 4.1a、4.2、4.2a（新）。
- 可以改的路徑：`engine/src/features/work/`、`engine/data/rules/work_rules.json`、`engine/data/schemas/work_rule.json`、對應的測試、DOWNTIME、dev/invariants.md。
- 不可以做的事：改核心、改 ui/、tools/import、scene、shell；commit、stash、跑整套測試。
- 不變式：2728～2731（dev/invariants.md「FIX-shift-affinity」）。若和 FIX-scene-said 撞號，由總指揮往後挪。
- 不寫 ADR：打工本來沒有漲親密度的規則（只有大失敗 −3，這次原樣保留），沒有要取代的決定。

## 做法

1. **現況**：`features/work/shift.ts` 的 `shift()` 只有 `degree === 'fumble'` 時對雇主（固定 `job.employer`，或生成的 `employer_role` 那一位，`employer.ts`）發 `affinity` 效果 −`fumble_affinity`；升階判斷（`promotionDue`）讀的就是雇主的 `affinity` 量表。夥伴那條（4.1d）是另一條，不動。店面自己店裡打工（`shop.shift`、`features/home`）規格不是同一套（4.1b：看累計小時、不看雇主親密度），不在範圍。
2. **小數怎麼累積**：親密度量表（`features/npcs/index.ts` 的 `affinity`）是整數（核心 `roundMeterAmount`、`meters.ts` 驗證整數），不能存小數。做法：零頭記在那份工作的存檔狀態 `state.ext.work.jobs[工作].aff`，單位是 1/`affinity_scale` 點（預設 scale 3，成功每小時 2 單位，剛好整除）。每班：`total = aff + 小時 × affinity_per_hour[程度]`，加 `⌊total ÷ scale⌋` 點，餘數寫回 `aff`。失敗（0 單位）與大失敗不動零頭；新生的雇主零頭從 0 起。
3. **數字放規則表**：`work_rule` 多 `affinity_scale`（1～60 整數，預設 3）與 `affinity_per_hour`（`critical`、`success`、`fail`，0～600 整數，單位 1/scale 點，預設 3、2、0）；`fumble_affinity` 照舊（3）。`DEFAULT_WORK_RULES`、`engine/data/rules/work_rules.json`、`engine/data/schemas/work_rule.json` 三處同步（`tests/data/M2-data-rules.test.ts` 比對）。
4. **報告**：這一班的變更多一筆雇主的 `meter affinity`（`delta` 是整點數，經 `affinity` 效果，受好感度門檻上限管）；報告白話多一句；`work.shift` 那一拍 `data.employer = { id, affinity }`（有變動才有）。升階檢查用套過這一班變更的狀態，所以這一班自己加的也算。
5. **效果不成立時**（沒裝 npcs、被夾、結算錯誤）：照舊略過；加的點數結算錯誤時零頭不消耗。

## 改了哪些檔

- `engine/src/features/work/model.ts`：`WorkRules` 加兩欄、`AFFINITY_DEGREES`、`ruleProblems`／`workRules`、`JobState.aff`、`readWork` 讀 `aff`。
- `engine/src/features/work/shift.ts`：雇主親密度結算（加與扣）、`done.aff`、`data.employer`。
- `engine/data/rules/work_rules.json`、`engine/data/schemas/work_rule.json`。
- `docs/systems/DOWNTIME.md`：4.2 加一行、新增 4.2a。
- `dev/invariants.md`：2728～2731。
- 測試：`engine/tests/features/M2-work.test.ts`（四個新 describe；既有兩處期望改：8 小時成功 +5、升階「親密度不到」的起點 19 → 14）、`engine/tests/features/M6-partner-work.test.ts`（不帶人的班：變更種類多一筆 meter、`data` 多 `employer`、兩個 golden sha 重算）、`engine/tests/features/M7-small-6.test.ts`（兩處期望：兩班後親密度 10；事件 +5 加第一班 +5 ＝ 10）、`engine/tests/long/formal-shift-affinity.test.ts`（新，正式包）。

## 測試

- 單元與相關：M2-work、M2-work.boundary、M6-partner-work、M7-small-6、tests/data、tests/smoke/invariants-doc、tests/core/layers：全過；其餘 27 個引用 work 的測試檔（含 smoke 的 m2、m4-contract、m6-dress、m6-whitelist）也跑過，全過。
- 長冒煙：`npx vitest run --config vitest.long.config.ts tests/long/formal-shift-affinity.test.ts` 過（約 30 秒）。
- `npx tsc --noEmit`：這張單動到的檔沒有錯；整體還有別張單留下的錯（`tests/long/formal-full-game.test.ts`、`tests/probe/commission-defeat.probe.test.ts`），不在這張單。
- `python3 tools/docs/check.py`：0 個問題。

## 回報（遇到的規格問題）

- 待修清單 0u 寫「大成功 ×1.5」，使用者定案是大成功 +1（＝ 2/3 × 1.5），兩者一致，照定案。0u 那一列可以在總指揮收尾時劃掉。
- `affinity` 量表有好感度門檻上限（`ceilOf`，NPC_SYSTEM 7.4）：雇主若是有模板門檻的固定 NPC，打工加的也被夾；被夾掉的部分零頭不補。正式包的縫縫（`npc_fengfeng`）實測沒被夾到。要不要讓打工無視門檻另定。
- 門檻 hours 30 的升階，全成功剛好 20、沒有餘裕；有失敗的班（0）就要多做。這是使用者定案的數字，平衡時再看。

## 總指揮審定（2026-12-09）

收下。好感度門檻照舊夾住打工加的親密度（照 NPC_SYSTEM 7.4，不另開例外）。數字暫定，平衡時再看。
