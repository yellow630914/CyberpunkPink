# M7-engine-followups-6（CU1～CU3 與 ui 全套的紅；總指揮 2026-12-05）

- 交給：cpp-architect（自己做，含 ui 的小接線）
- 目標：描述有中文名、表單帶句數的建議、任務帶「寫不寫正文」，介面改讀這三樣；把 ui 全套的紅（示意包的計數器警告、建角擋下多帶的 `over`、送禮測試逾時）逐一查到原因並修好。
- 規格出處：dev/work/M7-context-ui.md 末尾 CU1～CU3（總指揮審定：照建議）；dev/adr/0036、dev/adr/0042（新：這張單的三個取捨）；DATA 1.4 節、14.12 節；PROMPTS 9.3 節；engine/schemas/README.md（`x-cpp` 的鍵）；dev/work/M7-engine-followups-4.md 第 5 節（建角「超出 N」）；dev/work/AUDIT-events.md AUD-E28。
- 可以改的路徑：`engine/src/core/action/describe.ts`、`engine/src/shell/ai/promptRuntime.ts`、`engine/src/shell/ai/promptData.ts`、四個功能的 `describe.ts`（npcs、world、sites、netrun；只加一行 `name`）、`engine/src/studio/schema/{form,types}.ts`、`engine/src/studio/prompts/ctx.ts`、`engine/schemas/**`、`engine/data/schemas/npc.json`（兩欄的 `x-cpp.listSuggest`）、登記描述的舊測試（補 `name`）；`ui/src/lib/{descView,recipeView}.ts`、`ui/src/components/workshop/{RecipePanel,TaskPage}.vue`、`ui/src/data/demo/events.ts`、下面點名的 ui 測試檔；`docs/**`、`dev/**`。
- 不可以做的事：停用或跳過測試、放寬測試去配合錯的結果；改 `ui/src/stores/engine.ts` 以外的 store（這張單不需要改 store）；動工單 A、D、M7-perk-stats 的檔（npcs 只碰 `describe.ts`）；commit、stash。
- 驗收測試：
  - 引擎：`engine/tests/features/M7-engine-followups-6.test.ts`（不變式 2390～2392）。先寫、先紅。
  - 介面：`ui/tests/followups/M7-engine-followups-6-ui.test.ts`（不變式 2393）；以及原本紅的 `ui/src/data/demo/demo.test.ts`、`ui/tests/fixui/M6-fix-ui-first.test.ts`、`ui/tests/opinion/M5-ui-opinion.test.ts`、`ui/src/stores/engine.fix.test.ts`、`ui/tests/followups/M4-ui-followups.test.ts` 全綠。
  - 只跑：上面這幾檔、描述與提示詞相關的引擎測試（`tests/shell/M7-context-core`、`tests/core/M7-context-core`、`tests/features/M7-context-features`、`tests/data/M7-context-data`）、ui 的 `tests/workshop/M7-context-ui`；`npx tsc --noEmit`、`npx vue-tsc --noEmit` 無錯；`python3 tools/docs/check.py` 0 個問題。
- 不變式號碼：2390～2393。`dev/invariants.md` 現有最大號是 2274；2275～2311 已由工單 D（2275～2284）、A（2300～2311）用掉，M7-perk-stats 同時在做、號碼未定，所以跳到 2390 起，避免撞號。

## 1. 描述的中文名（CU1）

- `DescribeDef` 多必填的 `name`（中文名；例「人物」「區」）。`DescribeRegistry.define` 沒寫或空字串丟錯（點名 kind 與 owner，同其他欄位）。必填的理由：描述是功能用程式登記的（不是資料），和 `k.meters.define` 的 `name` 一樣一次寫齊；選填的話介面要自己退回 kind，第二個功能就會忘記寫。
- `DescriberInfo` 多 `name`，`GamePrompts.describers()` 帶出來。
- 現有八種的名字：`pc` 主角與夥伴、`npc` 人物、`faction` 勢力、`district` 區、`block` 街區、`site` 要地、`facility_type` 設施、`net_region` 網內的區。
- 測試自己登記描述的舊測試（M7-context-core、M7-context-features）補 `name`。
- 介面：`recipeView` 的 `RecipeDescView` 多 `name`；`RecipePanel` 每一組欄位的標題顯示中文名（kind 照舊用小字等寬標在旁邊）。

## 2. 表單帶句數的建議（CU2）

- 欄位表的 `x-cpp` 多 `listSuggest`（正整數）：**陣列的描述欄位**的建議筆數（台詞幾句、認識的人幾筆；只提醒，不擋）。meta-schema（`engine/schemas/field-table.schema.json`）收它；`FieldMeta`、`FormField` 多 `listSuggest`，`formModel` 照抄。
- `npc.json` 的 `lines` 寫 4、`knows` 寫 8（等於 `NPC_DESC_FIELDS` 的 `list.suggest`）。一致性：每一個登記的描述欄位有 `list` 的，欄位表的 `listSuggest` 等於 `list.suggest`；沒有 `list` 的不寫。
- 句數的**上限**（`list.max`）不搬：它也只提醒，編輯器的提醒照舊走 `descFieldNotes`（要登記的 `DescField`，介面照舊從 `describers()` 取）。這張單只讓「N／建議 K 句」不必查登錄表。
- 介面：`descCountOf` 的「建議 K 句」讀 `FormField.listSuggest`（不再讀 `DescField.list.suggest`）。

## 3. 任務寫不寫正文（CU3）

- `PromptTaskInfo` 多 `prose: boolean`（`TaskDef.prompt.prose === true`；`promptsCtx` 照抄）。
- 介面：任務頁的 `taskLoreOf(ws.draft, key, { defaults, prose })` 的 `prose` 照 `ws.ctx.tasks.get(taskIdOf(key)).prose`。效果：預設資料沒寫 `form` 的寫正文任務（例：`polish` 潤色）顯示「全文」，和組裝（`compose.ts`：`spec.prose ? 'full' : 'brief'`）一致；之前顯示「短版」是錯的。

## 4. ui 全套的紅

| 紅 | 原因 | 修法 |
|---|---|---|
| `demo.test.ts`（2）、`M6-fix-ui-first`、`M5-ui-opinion`：「計數器 mascot（吉祥物）被宣告了，但沒有任何任務線或事件推它」 | IMP-17（AUD-E28）把 `mascot` 加進規則表 `counters.json`；示意包疊在核心包上、有任務線，所以 DATA 14.12 的這條警告會跑；示意包只照顧了原本的四個計數器（何伯的鑰匙推、讀 wall、hizakura、contract、truth），沒有跟上第五個。引擎與規則表都對 | **示意包補資料**，不改警告（理由見第 5 節）：`events.ts` 加一件吉祥物範圍的示意事件（照 EVENTS_CITY 吉祥物一節與 E28 的新寫法：回頭看是 `counters { mascot: 1 }`、目擊 3 以上才有的選項讀 `counter story:mascot min 3`），並把示意包的 `mascot` 範圍機率設 0（樣本只給編輯器與載入檢查看，不在示意局擲，固定種子的測試不受影響） |
| `engine.fix.test.ts`：建角第 6 步擋下多一個 `over: 1` | M7-engine-followups-4 第 5 項（建角「超出 N」）讓 `creationBlocks` 擋下第 6、7、9 步時帶 `over`；那張單的「介面要接的」只點名了 `engine.test.ts:51`，漏了這一條。不是工單 B 或 D | 引擎對；測試的期望加 `over: 1` |
| `M4-ui-followups.test.ts` 送禮：全套同跑逾時 5 秒 | 單獨跑會過，但要 4.8 秒：M6-people-ui 之後當面的互動要相鄰，這條測試沒有先站過去（同檔另一條「請教」有用 `standBeside`），只能靠 `untilOk` 換種子換到 NPC 剛好生在旁邊（第 18 個種子），每個種子開一局約 0.25 秒 | 互動前先 `standBeside`（和同檔的作法一樣）；`untilOk` 留著給送禮檢定的擲骰（九成） |

## 5. 為什麼 mascot 改示意包、不改警告

- 警告的兩種改法：(a) 示意包補一個推它、讀它的來源；(b) 「宣告了、沒人推、也沒人讀」不警告，只在「有人讀、沒人推」時警告。
- 選 (a)：(b) 會在匯入期間丟掉有用的訊號——規則表先有計數器、內容後轉換，基本世界有任務線之後，「沒人推」正好提醒轉換的人吉祥物的 13 件事件還沒進來；而且只有「宣告了、沒人用」的時候才會差，(b) 對這種狀況完全沉默。警告只在有任務線的世界才跑（`questWarnings` 沒有線時是空的），沒有任務線的玩家包不受影響。示意包本來就照顧每一個計數器（何伯的鑰匙推、讀原本四個），補第五個是同一個做法。
- 機率設 0 是因為示意包的很多測試在走路、搭車；吉祥物範圍原本的 `walk` 0.02、`transit_stop` 0.05 一旦有事件就會在固定種子的測試裡插進一個事件視窗。示意包的 `demo_switch` 已經是同樣的做法（`quest.ts` 的開關事件）。

## 6. 不在這一張

- `dev/work/AUDIT-dd2.md` 的 **AR10**（技能 buff 的 `until: next_attack` 不會結束；`abilities/mods.ts` 的 `tickBuffs` 沒處理）：照 AUDIT-dd2 審定併入 **DD3**（同一段程式），這張單不碰。

## 7. 不變式（2390～2393）

| 號 | 內容 |
|---|---|
| 2390 | `DescribeDef.name` 必填：沒寫、空字串丟錯（點名 kind 與 owner）；全部功能裝好時每一個描述都有中文名（八種照第 1 節）；`describers()` 每一筆帶 `name` |
| 2391 | `x-cpp.listSuggest`：meta-schema 收正整數、不收 0 與小數；`formModel` 帶 `FormField.listSuggest`；登記的描述欄位有 `list` 的，欄位表的 `listSuggest` 等於 `list.suggest`，沒有 `list` 的不寫 |
| 2392 | `PromptTaskInfo.prose` 等於 `TaskDef.prompt.prose === true`（`narrate`、`polish` 是 true，`judge` 是 false）；預設資料與提示詞組都沒寫 `form` 時，`taskLoreOf(…, { prose })` 的 `form` 和組裝一樣（寫正文的是 full） |
| 2393 | 介面：配方表每一組欄位顯示描述的中文名；描述欄位的「N／建議 K 句」讀 `FormField.listSuggest`（不給登錄表的欄位也算得出來）；任務頁的「全文／短版」預設照 `PromptTaskInfo.prose`（`polish` 是全文） |

---

## 完成筆記（cpp-architect；2026-12-05）

結論：CU1～CU3 做完、介面換上；原本的五個紅檔查到原因並修好。原本的 6 條紅剩 4 條，**原因已換成別張單進行中的改動**：M7-perk-stats 還沒做完的 `perks/index.ts` 新加了警告「perk/steady_hands：衍生數值 hit 沒有功能定義」「perk/smells_trouble：衍生數值 initiative 沒有功能定義」（HEAD 沒有這條警告），示意包的「資料檢查沒有警告」那 4 條因此紅（`demo.test.ts` 2、`M6-fix-ui-first`、`M5-ui-opinion`）。mascot 的那一條已經不在了（見 GF1）。

### 改了的檔

- 引擎（CU1）：`engine/src/core/action/describe.ts`（`DescribeDef.name` 必填、`define` 檢查）、`engine/src/shell/ai/promptRuntime.ts`（`DescriberInfo.name`、`describers()` 帶出）、`engine/src/shell/ai/promptData.ts`（pc、faction 的名字）；`features/npcs/describe.ts`、`features/world/describe.ts`、`features/sites/describe.ts`、`features/netrun/describe.ts` 各補一行 `name`。
- 引擎（CU2）：`engine/schemas/field-table.schema.json` 與 `engine/schemas/README.md`（`x-cpp.listSuggest`）、`engine/src/studio/schema/types.ts`（`FieldMeta.listSuggest`）、`engine/src/studio/schema/form.ts`（`FormField.listSuggest`）、`engine/data/schemas/npc.json`（`lines` 4、`knows` 8）。
- 引擎（CU3）：`engine/src/studio/prompts/ctx.ts`（`PromptTaskInfo.prose`）。
- 引擎測試：新的 `engine/tests/features/M7-engine-followups-6.test.ts`（8 條）；補 `name` 的 `tests/shell/M7-context-core.test.ts`、`tests/features/M7-context-features.test.ts`。
- 介面：`ui/src/lib/recipeView.ts`（`RecipeDescView.name`）、`ui/src/components/workshop/RecipePanel.vue`（每組欄位顯示中文名，kind 改成旁邊的小字）、`ui/src/lib/descView.ts`（句數建議讀 `FormField.listSuggest`）、`ui/src/components/workshop/TaskPage.vue`（`taskLoreOf` 傳 `prose`）。`ui/src/stores/engine.ts` 沒動。
- 介面的紅：`ui/src/data/demo/events.ts`（吉祥物樣本與 `mascot` 範圍機率 0）、`ui/tests/fixui/M6-fix-ui-first.test.ts`（`ALLOWED` 加 `event_scope/mascot` 的 `triggers`）、`ui/src/stores/engine.fix.test.ts`（期望加 `over: 1`）、`ui/tests/followups/M4-ui-followups.test.ts`（送禮先 `standBeside`）。
- 介面測試：新的 `ui/tests/followups/M7-engine-followups-6-ui.test.ts`（3 條）；`ui/tests/workshop/M7-context-ui.test.ts` 三處 `formModel(...)` 補 `!`（見 GF3：從 pending 搬出來之後才進 vue-tsc 的範圍，HEAD 就有這 5 個型別錯）。
- 文件：DATA 1.4（`x-cpp.listSuggest`）、PROMPTS 3.2（配方表照描述的中文名分組）；dev/adr/0042（新）；dev/invariants.md（新的一節 2390～2393）；docs/log/DECISIONS.md。

### 紅的原因（第 4 節的表，查證結果）

- **mascot**：IMP-17（commit 3428652）加的；引擎與規則表照 DATA 14.12 都對，示意包沒跟上。改示意包（ADR 0042 第三節）。改完 mascot 的警告消失。
- **engine.fix 的 `over`**：不是 B、D。是 M7-engine-followups-4 第 5 項（commit 488444d 的「進行中」那一批）讓 `creationBlocks` 擋下第 6、7、9 步時帶 `over`；那張單的「介面要接的」第 1 條只點名 `engine.test.ts:51`，漏了 `engine.fix.test.ts:163`。引擎對，改測試的期望。
- **送禮逾時**：單獨跑會過（4.8 秒）。M6-people-ui（commit 68e8450）之後當面的互動要相鄰，同檔「請教」那條補了 `standBeside`，送禮那條沒補，只能靠 `untilOk` 換種子：前 17 個種子都被擋（「日班阿志不在你看得到的地方。」），第 18 個 NPC 剛好生在旁邊。補了之後 1.4 秒，第一個種子就過。

### 測試結果

- 引擎：本工單 8 條與相關的 10 檔（`tests/shell/M7-context-core`、`tests/core/M7-context-core`、`tests/features/M7-context-features`、`tests/data/M7-context-data`、`tests/data/schemas`、`tests/core/M7-core-schema`、`tests/studio/M7-studio-world`、`tests/studio/M7-engine-followups`、`tests/studio/M7-engine-followups-2`、`tests/core/layers`）共 427 條全過。`npx tsc --noEmit` 0 錯（中途有一條 `HURT_TAG` 是 M7-perk-stats 進行中的，後來那邊補上了）。
- 介面：本工單 3 條、`tests/workshop/M7-context-ui` 20 條、`engine.fix`、`M4-ui-followups` 全過；`demo.test.ts`、`M6-fix-ui-first`、`M5-ui-opinion` 剩 4 條紅，內容都是上面那兩條 perk 的警告（GF1）。`npx vue-tsc --noEmit` 0 錯。
- `python3 tools/docs/check.py`：0 個問題。

### 問題（GF）

**GF1：示意包的「資料檢查沒有警告」被 M7-perk-stats 進行中的警告弄紅**
- 前因後果：M7-perk-stats 在 `perks/index.ts` 新加了「寫了沒有功能定義的衍生數值」警告；規則表 `perks.json` 的 `steady_hands`（`stats.hit`）、`smells_trouble`（`stats.initiative`）在那邊做完之前沒有對應的衍生數值，示意包疊在核心包上，4 條測試因此紅。不是這張單的改動造成的，這張單也不該去改那邊的檔。
- 選項：(a) M7-perk-stats 收尾時讓這兩個特質改用它新的戰鬥被動效果（或定義 `hit`、`initiative`），示意包的這幾條測試當它的驗收之一；(b) 示意包另外蓋掉這兩筆特質；(c) 警告在規則包裡的資料不出。
- 建議：(a)。這幾條測試正是要抓「規則表的資料沒有效果」，派工時提醒 M7-perk-stats 跑 `ui/src/data/demo/demo.test.ts`。

**GF2：「認識的人」的句數單位**
- 前因後果：`descCountOf` 一律寫「N／建議 K 句」，認識的人一筆是「人＋一句關係」，讀起來應該是「筆」（引擎的 `descFieldNotes` 也寫「筆」）。原本就是這樣，這張單沒改。
- 選項：(a) 介面照 `FormField.item` 的形狀（一筆是物件）寫「筆」，字串寫「句」；(b) 引擎的 `FormField` 再帶單位；(c) 照現狀。
- 建議：(a)，介面一行，不必動引擎；下次動世界編輯器的單順手做。

**GF3：從 `tests/pending` 搬出來的介面測試沒有跑 vue-tsc**
- 前因後果：`ui/tsconfig.json` 排除 `tests/pending/**`，M7-context-ui 的測試在 pending 時 vue-tsc 看不到，搬進 `tests/workshop` 之後才露出 5 個 `formModel(...)` 可能是 null 的型別錯（HEAD 就有；這張單補了 `!`）。
- 選項：(a) `ui/vitest.pending.config.ts` 開頭的搬檔說明加一句「搬完跑 `npx vue-tsc --noEmit`」；(b) tsconfig 不排除 pending；(c) 照現狀。
- 建議：(a)。(b) 會讓還沒實作的介面一直有型別錯。

**GF4：描述欄位的提醒還是要查登錄表**
- 前因後果：CU2 只讓「建議 K 句」改讀表單；超過建議或上限的提醒（`descFieldNotes`）要完整的 `DescField`（軟上限 `max`、`list.max`），介面照舊從 `describers()` 找同一欄。欄位表的 `maxLength` 是硬上限 4,000，不能拿來當軟上限。
- 選項：(a) 照現狀；(b) 欄位表再多 `x-cpp.softMax`、`listMax`，`FormField` 全部帶齊，介面不再查登錄表；(c) studio 給一個 `descFieldOf(ctx, kind, key)` 的小函式包住查找。
- 建議：(a)。世界編輯器開著時一定有一局遊戲（登錄表在），兩份數字已經夠多；只有出現「欄位表有描述欄位、但沒有功能登記」的玩家種類時再看 (c)。

## 總指揮審定 GF1～GF4（2026-12-05）
- 全部照建議。GF1 已轉給 M7-perk-stats（以 demo.test.ts 等 4 條為驗收）；GF2 併入下一張介面單；GF3 寫進 pending 搬檔說明（下一張收尾單）。
