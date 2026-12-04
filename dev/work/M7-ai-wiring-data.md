# M7-ai-wiring-data（B3 的資料那一半・預設提示詞組；寫的人 cpp-architect，2026-12-04）

- 交給：cpp-data。
- 目標：B3 新接上的 AI 任務的預設資料。
  - 五個新任務的規則檔：commission_gen、npc_act、flavor_roster、flavor_shop、npc_news。
  - pr_move 判讀的檔：`intent:pr_move`。
  - 各任務的注入配方 `recipe`。
  - relate 的 `general` 段落。
  - 五個新任務的樣本。
  - README 補配方的寫法。
- 規格出處（只讀這幾節）：
  - PROMPTS 3.2（注入配方：資料的種類那張表）、5.1、5.2、5.4、5.7、5.8 節（各任務的規則要點與「注入配方」一列）、13.4 節。
  - `engine/data/prompts/README.md`（寫資料的規則，全部照舊）。
  - dev/adr/0027 第一、四、六節。
  - dev/work/M7-ai-wiring.md 第四節。
- 開工條件：M7-ai-wiring-a、-b、-c 都做完。這五張表要先由功能登記成任務，測試才找得到。
- 驗收測試：`engine/tests/pending/M7-ai-wiring-data.test.ts`（6 條，不變式 1635、1636）。
  - 開工時搬到 `engine/tests/data/M7-ai-wiring-data.test.ts`（import 的相對路徑不變），必須全部通過。
  - 另外要通過：`engine/tests/data/M7-prompt-data.test.ts`、`engine/tests/data/M7-prompt-samples.test.ts`。
  - 跑法：`cd engine && npx vitest run tests/data/M7-ai-wiring-data.test.ts tests/data/M7-prompt-data.test.ts tests/data/M7-prompt-samples.test.ts`，再跑 `npx tsc --noEmit -p .`。不跑整套。
- 可以改的路徑：
  - `engine/data/prompts/`：`tasks/` 新增與修改、`samples/` 新增、`index.ts`、`README.md`、`version.json`。
  - `engine/tests/data/M7-prompt-data.test.ts`：只改第 18 行的 `game()`，見第五節。
  - `dev/invariants.md`：只改 1635、1636 那兩列的「哪裡驗」路徑。
- 不可以做的事：
  - 不改引擎（`engine/src`）。
  - 不寫 H5；不寫年齡類、未成年類的詞；不用字典以外的 `{{變數}}`。照 README「寫資料的規則」。
  - 不複製 ElondiaRPG 的提示詞原文。
  - 不寫輸出格式。「用 submit_xxx 交出」是引擎接的。
  - 不寫詞表、不寫「不准寫某些字」之類的內容過濾（使用者 2026-12-04）。

## 一、五個新任務的檔（`tasks/<任務>.json`）

- 格式和現有的任務檔一樣：`{ task, source, sections, hard: {}, pre: '', post: '', recipe }`。
- 填表的任務宣告的段落只有 `role`、`framework`、`execution`、`negative` 四個。
  - 引擎的 `formTask` 用 `ruleSections({ role, framework })`，execution、negative 是空的槽。
  - 不要寫別的段落鍵，測試會抓。
- `role`、`framework` 一定要有字。execution、negative 可以寫。

| 檔 | task | 規則要點的出處 | 程式的退路文字在哪（可以搬來改寫） |
|---|---|---|---|
| `commission_gen.json` | `commission_gen` | PROMPTS 5.7 的 commission_gen；AI_TASKS 3.17 | `engine/src/features/fixer/ai.ts` 的 `describe`、`rules`（M7-ai-wiring-a 寫的） |
| `npc_act.json` | `npc_act` | PROMPTS 5.8 的 npc_act；AI_TASKS 3.16；NPC_SYSTEM 6.1 | `engine/src/features/npcs/ai.ts`（M7-ai-wiring-b） |
| `flavor_roster.json` | `flavor_roster` | PROMPTS 5.8 的 flavor_roster；NPC_SYSTEM 4.8 | 同上 |
| `npc_news.json` | `npc_news` | PROMPTS 5.8 的 npc_news；NPC_SYSTEM 第 9 節 | 同上 |
| `flavor_shop.json` | `flavor_shop` | PROMPTS 5.8 的 flavor_shop；TRADE 第 10 節 | `engine/src/features/trade/deals.ts`（M7-ai-wiring-c） |

- 規則裡提到的標籤要照**程式實際送的**寫（各表 `input` 的 `sections`，加上 `<fields>`、`<input>`、`<data>`）：
  - commission_gen：`<skeleton>`、`<fixer>`、`<template>`。
  - npc_act：`<cast>`、`<goal>`、`<outcomes>`、`<dice>`。
  - flavor_roster：`<skeleton>`。
  - npc_news：`<person>`、`<events>`。
  - flavor_shop：`<shop>`、`<candidates>`。
  - 規格寫了、程式沒送的標籤（例：`<people>`、`<places>`、`<recent_outputs>`）不要在規則裡要求 AI 讀。
- `source` 欄寫出處：搬自程式的退路文字改寫，或暫定。
- `index.ts` 的 `PROMPT_SOURCES.tasks` 不必改：它說「各任務檔的 source 欄逐一標明」。

## 二、pr_move 判讀的檔（`tasks/intent__pr_move.json`）

- `task: 'intent:pr_move'`。格式照 `tasks/intent__post_take.json`（判讀的槽的檔）。
- `sections.role` 一定要有字。只寫 intent 任務有宣告的段落。
- 規則要點：PROMPTS 5.7 的 pr_move；AI_TASKS 4.3 的 pr_move。
- 程式的退路與送的東西：`engine/src/features/opinion/ai.ts`。判讀的清單是程式算好的（付得起、條件成立的行動與佔得了的格子），AI 只從清單挑。

## 三、注入配方（各任務檔多一欄 `recipe`）

1. 格式：一串 `{ "kind": "<種類>", "count": [預設, 下限, 上限], "chars": <這一類合計的字數上限> }`。
   - 引擎的 `sanitizeRecipe`（`engine/src/shell/ai/recipe.ts`）會丟掉格式不對的那一筆，測試要求一筆都沒丟。條件：
     - `kind` 是小寫英數底線；
     - 三個都是整數，`0 ≤ 下限 ≤ 預設 ≤ 上限 ≤ 50`；
     - `chars` 是 1～8000 的整數；
     - 同一類只寫一次；
     - 一個任務最多 24 類。
   - 下限大於 0 的是必要的：玩家關不掉。
2. 種類只用 PROMPTS 3.2 那張表的 id。這一局沒有人登記的種類照樣可以寫，只是不送；之後有功能登記就會送。
   - 現在有人登記的：
     - 外殼內建：`actor`、`cast`、`here`、`continuity`；
     - npcs：`relations`、`memories`、`rel_tags`；
     - fixer：`commission`。
3. 數字照 PROMPTS 第 5 節各任務「注入配方」那一列。「必要」的下限至少 1；沒寫筆數的必要類別寫 `[1, 1, 1]`。
4. 每個任務**至少**要有下表的類別，測試照它驗：

| 任務（檔） | 必要（下限 ≥ 1） | 選用（要列，下限可以是 0） |
|---|---|---|
| judge | actor | cast、relations、here、memories |
| narrate | actor | cast、relations、memories、here、continuity |
| relate | cast、relations、rel_tags | memories |
| commission_gen | cast | — |
| npc_act | cast、relations | memories |
| flavor_roster | — | —（`recipe` 欄要有，可以是空陣列或照 5.8 寫 faction 等） |
| flavor_shop | cast | — |
| npc_news | cast、relations | memories |

- relate 的 `rel_tags`：算關係的 tag 只能用這一類列的 id（一般的鏈）。必要、`[1, 1, 1]` 以上（一行一個標籤，筆數是行數：建議 `[12, 1, 20]`）。
- 其他任務（reward、scene_* 等）這一張不必加配方。

## 四、relate 的 general 段落

- `tasks/relate.json` 的 `sections` 多一個 `general`：一般的鏈（自由行動、戰鬥結束）交什麼。
  - `items` 一列，每筆 `id`（`<cast>` 裡的人）、`amount`（好感的變化，在單次上限內）。
  - 可以加 `tag`：關係標籤，只能用 `<data>` 的 `<rel_tags>` 列的 id；不變就不寫。
  - 可以加 `memory`：一句共同記憶，寫這一次發生了什麼。
- 程式的退路文字：`engine/src/shell/ai/freeAction.ts` 的 `RELATE_GENERAL_RULE`，可以搬來改寫。
- `scene` 段落照舊（成人場景收尾用）；兩段不會同時送。

## 五、樣本（`samples/<任務>.json`）

- 五個新任務各 2～3 個樣本，格式照現有的檔：`{ "task", "samples": [{ "id", "name", "input" }] }`。
- 填表任務的 `input` 是 `{ "form": "<任務 id>", "fields": {...}, "sections": [["標籤", "內容"], ...], "fallback": null }`：
  - `fields` 照那張表的 `fields` 寫成 JSON（同一個形狀；pick 的 `from` 寫幾個示意的 `{ id, name }`）。
  - `sections` 照那張表的 `input` 送的標籤，內容是示意的情境。
  - 同一任務的樣本 `input` 兩兩不同。
- `index.ts`：import 這五個檔，加進 `SAMPLE_FILES`。
- `tests/data/M7-prompt-data.test.ts` 第 18 行的 `game()` 改成全部功能的局，因為表是功能登記的：
  ```ts
  const game = () => makeGame({ features: allFeatures(), content: [CORE_PACK], promptDefaults: PROMPT_DEFAULTS, promptHistory: PROMPT_HISTORY } as never).game
  ```
  - 加上需要的 import：`allFeatures` 從 `'../../src/features'`，`CORE_PACK` 從 `'../../data'`。
  - 只改這一行與 import，其他斷言不動。

## 六、README 與版本

- README 的「檔案」表 `tasks/<任務>.json` 那一列之後，補一節「注入配方（recipe）」。內容：
  - 格式與條件（第三節第 1 點）；
  - 種類的出處（PROMPTS 3.2）；
  - 玩家怎麼調：提示詞組的 `recipe: { <種類>: { count?, off? } }`，筆數夾在上下限之間，必要的關不掉；
  - 沒有人登記的種類不送。
- README 開頭「這些資料怎麼進引擎」不必改。
- `version.json` 的版本號加一個小版本（例：0.1.0 → 0.2.0），因為預設的內容變了。

## 完成時回報

- 新增與改了哪些檔；三個測試檔各幾條通過；tsc 結果。
- 哪些段落是搬自程式的退路改寫、哪些是暫定。
- 規格與程式對不上的地方（例：規格要的標籤程式沒送），停下來回報，不要自己改引擎。
- dev/invariants.md 1635、1636 的「哪裡驗」改成 `engine/tests/data/M7-ai-wiring-data.test.ts`。
