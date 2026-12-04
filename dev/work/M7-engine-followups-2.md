# M7-engine-followups-2（cpp-architect；總指揮 2026-12-04；收 M7-deferred-entry 回報要引擎補的）

1. `prepView`：準備好的預備技能的剩餘時效、提示文字、對象名字（`PreparedEntry` 現在只有 id、scope、key、target）。
2. 擂台的今天的對手：每日的對手名單與級別（內容種類或規則表；種子決定，讀檔重來相同）；介面現在用示意包的固定五個（`ui/src/data/demo/arena.ts`），補了之後換掉。
3. 擂台的格子 use：`grid.here.uses` 列 `arena.enter`（介面現在在 MainScreen 自己用 `arena.options()` 判斷）。
4. 擂台的內容篩選：擂台屬哪個題材標籤，`arenaOptions`／`arenaBlock` 在 `contentOff` 含它時擋下（照 LEWD_SYSTEM 第 6 節與內容篩選的慣例）。
5. 任務鏈的名字：`ChainTemplate` 加 `name`（照 TaskDef 的做法），介面 `ui/src/lib/chainView.ts` 的 `CHAIN_NAMES` 改讀引擎。
- 不改既有規則；不變式接在區域狀態那張之後（等它回報再分配）。
6. **M7-data-params 的驗收測試**（`engine/tests/pending/M7-data-params.test.ts`）：「例子過得了 kernel 的檢查」那條，19 張效果表的例子要查內容（藥、拍賣行、店、設計圖、街區、機甲骨架……），測試只用 `[CORE_PACK]` 而且 EffectCtx 沒帶 `content`，部分檢查函式直接丟例外。改測試：用有內容的世界（CORE_PACK 加測試自己的最小內容，或示意包等價的固定內容）並在 ctx 加 `content: g.k.content`；過了就把測試搬到 `engine/tests/data/`。
7. **參數表表達不出的規則**（data-params 回報第 3、4 節）：「至少寫一個」「只能寫一個」「嚴格大於」、聯合型別、自由物件、`pick:<鍵>`。評估要不要在參數表格式加 `x-cpp.oneOf`／`anyRequired`／`exclusiveMinimum` 這類，或保持只在檢查函式擋、表單落成文字框加說明；決定寫進 engine/schemas/README.md「參數表」。
8. **任務的樣本情境 `PROMPT_SAMPLES`**（PROMPTS 2.8：每個任務 2～3 個）：格式由架構師定、資料交 cpp-data；介面暫放 `ui/src/data/prompts/samples.ts`（narrate 兩個）。
9. **`PromptTaskInfo` 帶任務大小**（`TaskDef.size`），給「小任務一鍵指到便宜的來源」（PROMPTS 2.13）。
10. **任務的世界書範圍**（`Promptset.tasks[鍵].lore.modes`、`maxChars`）的讀取介面，給工坊做編輯入口。
11. ~~介面 `lineDiff` 改用引擎的 `diffLines`~~：M7-ui-image-a 已做（lorebook.ts 刪掉）。
12. **（M7-ui-image-a 回報）提示詞組的 `use()` 在新組沒有 `image` 時不重設生圖提示詞**（`engine/src/shell/ai/promptRuntime.ts` 約 132 行，只在 `set.image !== undefined` 才呼叫 `onImage`）：改成沒有 `image` 時 `onImage(undefined)`，讓 `setPrompts` 回到預設；介面目前的繞法（恢復預設時寫 `{}`）可以留著。
13. **（M7-district-state 回報第 14 項）新效果與條件的參數表**：`district_state` 效果與條件、`neighborhood`、`record_leak` 效果與條件、`rumor`、`home_seize`、`start_commission`，補進 `engine/data/schemas/params/`，讓 M7-data-params 的涵蓋檢查過。
14. **（M7-district-street 回報）時段直播（`mode: 'slot'`）不吃區域狀態**：`live/slot.ts` 的 `viewersFrom`（約 549 行）本來就沒乘館的倍率，也沒乘 `district_mult`；降流與抗議對時段直播無效。決定要不要接（要接改 `slotStart` 與那一行）。另外 `transit/view.ts` 的 `scan` 只是線本身的，臨檢加掃畫面看不到，交 M7-district-ui。
