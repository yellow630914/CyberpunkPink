# 任務設計師（`quest_designer`）評估：不用工具的版本（2026-12-17）

> 使用者 2026-12-17：「開始嘗試評估任務生成器」。這份只評估與提案，不寫程式。
> 已定的方向：PLAN 3.1 中優先「任務設計師」那一列（和 Agent 模式拆開，先做不用工具的版本：目錄由程式查好注入，驗證錯誤交回去再送一次；`search_catalog`、`validate_quest` 留給 Agent 模式）；PROMPTS 5.11、AI_TASKS 4.6、SERIES 第 9 節。PLAN 3.1 另外規定「任務設計師若碰到引擎接口，開單時先和使用者確認」，所以第 6 節第 1 項要先問。
> 最高準則照舊：玩家寫的需求原樣送出，不掃詞、不改寫；除了已經做好的年齡限制（H5 常數、內容資料 `age` 不低於 18、臨時對象 `cast.gen.age` 18～75）不新增任何內容檢查。

## 0. 結論

- **地基大多已經有了**：任務線的格式與載入檢查（DATA 第 14 節、`engine/src/features/quest/check.ts`）、世界編輯器的「存之前試載入」（`engine/src/studio/world/check.ts` 的 `checkEntryInPack`）、工具類任務的前例（`engine/src/shell/ai/promptReview.ts`），以及「驗證錯誤放進 `<previous_error>` 再送一次」的自動重試（`engine/src/shell/ai/tasks.ts` 的 `runTask`）。缺的是：照階段組請求與回送的那一層、目錄切片、把 AI 的稿組成任務線 JSON，以及介面。
- **一次叫 AI 寫整條任務行不通**：結構化輸出的限制（`engine/src/shell/ai/outputSchema.ts`：選填欄位最多 24、聯集最多 16、不能遞迴）放不下任務線的完整格式；欄位表 `engine/data/schemas/quest.json` 本身就約 1.5 萬 token。所以要**分三個 AI 階段**（大綱 → 任務點 → 報酬），每階段一份簡化的固定格式，由程式組回 DATA 第 14 節的格式。
- **最容易錯的地方交給程式做**：任務線與任務點的 id、旗標的名字與先後（`set_flags`／`requires.flags`）、`complete` 都由程式依大綱接起來，AI 不寫旗標。這樣「旗標接不起來」這一大類錯誤不會出現（全世界寫得出來的旗標有 1,816 個，本來也不可能注入）。
- **成本**：一條任務一般 4～6 次呼叫、輸入約 3～4.5 萬 token、輸出約 0.5～0.9 萬 token；整條的檢查一次約 2 秒（實測）。
- **實測找到三個現有的缺口**（1.4 節）：檢查是一層一層冒出來的；任務結果裡 `item` 效果的 id 查不到也會通過；任務線的警告沒有歸到那一筆。後兩個也影響現在的世界編輯器。

## 1. 現況

### 1.1 資料格式與檢查在哪

| 東西 | 格式 | 引擎的檢查 | 轉換器（建置時、Python） |
|---|---|---|---|
| 特殊任務線 `quest` | DATA 14.2～14.7；樣本 14.13 | `features/quest/check.ts`：`questProblems(k, entry, 'load'｜'ready')`、`questWarnings`（DATA 14.12）；`convert.ts` 轉條件與效果 | `tools/import/quests.py`（QUESTS.md、BOND_QUESTS.md 的表 → JSON） |
| 系列 `series` | DATA 第 20 節、SERIES 第 4、11 節 | `features/series/model.ts`；編輯器的 `studio/world/series.ts`（`seriesFlags`、`exportSeries`） | `tools/import/series.py` |
| 事件 `event` | DATA 第 4 節、EVENTS 第 2 節 | 事件功能的 validate | `tools/import/events.py` |
| 委託副本 `commission` | DATA 第 9 節 | 委託功能的 validate | `tools/import/commission_templates.py` |
| 線索 `lead` | DATA 第 19 節 | `features/leads` | `tools/import/leads.py` |
| 世界包 | DATA 第 15 節；正式世界 `engine/packs/base/pack.json` | `shell/packs.ts` 的 `loadWorld`；命令列 `npm run check-pack` | `tools/import/build_all.py` |

- 正式世界有 202 條任務線：任務點中位數 5、最多 18；一條的 JSON 中位數約 2,000 token、九成以下 4,600、最大 8,300。任務點的種類以 `choice` 496、`check` 212、`story` 185、`combat` 95 為主；用到的效果 40 種，最常見的是 `affinity` 521、`sink` 262、`favor` 241、`item` 165、`hostility` 119。
- Python 轉換器只在建置時跑，遊戲裡用不到；它讀的是 QUESTS 的半自然語言表格，可以參考它的「名字換成 id」做法，但不搬。

### 1.2 世界編輯器現在能做的

- `ui/src/screens/WorldEditorScreen.vue`＋`ui/src/stores/editor.ts`：任務線、事件、委託、線索、系列、NPC 都有表單（欄位表 `x-cpp.edit: form`）與 JSON 分頁；「存下來」先跑 `checkEntryInPack` 再寫進玩家的包（`editor.ts` 第 320 行），有錯也能存；右欄有檢查、用在哪（旗標讀寫、引用、`later`、系列位置）、差異；系列是資料夾；包可以匯入匯出（`exportPack`、`exportSeries`）。
- 引擎那一半都是 `engine/src/studio/world/` 的純函式：`checkEntryQuick`（欄位表＋年齡）、`checkWorld`／`checkEntryInPack`（試載入）、`buildUsage`／`usageOf`、`listEntries`、`uniqueId`。
- AI 生成的稿只要組成一筆合格的 `quest`，就能直接當成「新增、還沒存」的草稿交給這套編輯器，**不必另做編輯畫面**。

### 1.3 AI 任務框架

- 一個任務是一份 `TaskDef`（`engine/src/shell/ai/tasks.ts`）：`schema`（固定的，或照輸入算）、`check`（回錯誤的字串陣列）、`retries`（固定重試次數；`design_part` 是 2）、`onExhausted`、`fallback`。`runTask` 驗證不過時把錯誤放進下一次請求的 `<previous_error>`（`compose.ts` 第 195 行）。**「把錯誤交回去再送一次」已經有了。**
- 工具類任務的前例是 `prompt_review`：任務寫在 `shell/ai/promptReview.ts`，在 `shell/game.ts` 的工具任務那段登記，由 `studio/prompts/review.ts` 用 `Game.prompts.run` 跑，介面從 `ui/src/stores/engine.ts` 的 `prompts.review` 叫（第 4024 行）。介面一開就有 `Game`（`engine.ts` 第 381 行），所以從標題畫面進世界編輯器也能跑 AI。
- 一個任務底下分好幾個鍵的寫法有前例：`intentTask.ts`（`intent:<id>`）、`textTask.ts`（`text:<槽>`），schema 照這一次的輸入算。預設提示詞在 `engine/data/prompts/tasks/*.json`，樣本在 `samples/`（README 的規則：輸出格式與 `<previous_error>` 不寫在資料裡）。
- **兩個限制**：①`check(raw, input, ctx)` 拿不到世界（`TaskCtx` 只有設定與鏈），所以任務自己只能對「輸入裡給的目錄」驗；整個世界的試載入要在任務外面做。②`GamePrompts.run` 沒有把 `previousError` 傳給 `runTask`（`promptRuntime.ts` 第 252～263 行；只有預覽用），所以外面那一層回送目前做不到，要補一行。

### 1.4 實測（只在 scratchpad 跑，沒改任何檔）

把一條故意寫錯的任務線（查不到的人、街區、基本功、敵人、`dc` 寫成字串、計數器 +99、`["item","itm_not_exist"]`、讀了沒人寫的旗標）丟進 `check-pack --mode player --stack @rules --stack packs/base/pack.json` 與 `checkEntryInPack`：

1. **錯誤一層一層冒出來**：第一輪只報欄位表的 2 條（`nodes[0].check.dc：要是整數（拿到 13）。`、計數器超過 −2～2）；改好才報 4 條引用（`quest/oth_qdtest：start.npc：查不到人 npc_nobody` 這種）；全改好才出旗標的 2 條警告。AI 只靠這套檢查要三輪才收斂 → 設計師要先用注入的目錄把所有 id 一次查完。
2. **`item` 效果的 id 查不到也通過**：`features/quest/convert.ts` 第 400 行的 `STATE_DEPENDENT` 讓 `item`、`perk` 在載入時不跑 validate，參數表 `engine/data/schemas/params/effect/item.json` 雖然寫了 `ref`，沒有人用它查。DATA 14.12 要求「條件與效果都在清單內、參數合法」，和實作不一致。正式世界目前 0 筆查不到（已用腳本對過），補檢查不會擋住內建。
3. **任務線的警告沒有歸到那一筆**：`questWarnings` 的字頭是「任務線 <id>：」，`core/content/problems.ts` 的 `parseProblem` 認不出，`kind`／`id` 是空的，在 `checkEntryInPack` 落到「其他地方」，和內建的八百多條警告混在一起。UI 15.2.3 寫「內容的警告歸到那一筆」，不一致。
4. （給測試的人）`check-pack` 的 player 模式預設疊的 `@base` 是 `engine/data` 的暫定世界，不是正式世界；要驗正式世界得自己加 `--stack @rules --stack packs/base/pack.json`（IMP-1-cli 有寫，但容易漏）。
5. 速度：`checkEntryInPack` 在正式世界上一次 1.6～2.4 秒（Node）。每次 AI 交稿跑一次可以接受，不能邊打字邊跑（編輯器本來也是按「存下來」才跑）。

## 2. AI 要知道的目錄

全部的「id＋名字」照估算約 5 萬 token（事件 1.26 萬、零件 0.99 萬、物品 0.81 萬、敵人 0.37 萬佔大頭），不能整份塞。照「這條任務在哪一兩區、和誰有關」切，每階段只給 2～4 千 token：

| 種類 | 世界裡 | 全部約 | 怎麼縮 | 每次約 |
|---|---|---|---|---|
| 區 `district` | 9 | 60 | 全給 | 60 |
| 街區 `block`＋設施 | 86 街區、440 設施 | 1,000＋6,500 | 只給玩家選的區；設施寫成「街區/F2 名字」，因為 `at.facility` 是街區 `facilities` 的鍵、不是設施種類（DATA 14.4） | 一區 600 |
| 要地、任務區域、固定子網 | 17、10、9 | 400 | 照區 | 100 |
| 人 `npc` | 146 | 1,000 | 照 `home`、`haunts` 在這一區；玩家點名的人另附描述欄位（DATA 1.4，判斷類只拿性格、想要、怕、本業，PROMPTS 3.5） | 600＋每人 400 |
| 勢力 `faction` | 29 | 200 | 全給 | 200 |
| 屬性、基本功 | 6＋18 | 150 | 全給（實測 AI 容易寫出不存在的 `persuade`） | 150 |
| 敵人 `enemy` | 325 | 3,700 | `grades` 含這一區等級、勢力是這一區的或沒有；排除帶 `npc` 的（替身規則，DATA 14.12） | 約 30 筆 500 |
| 戰敗事件 | 70 | 1,000 | 全給或照類別 | 500～1,000 |
| 物品類 | 物品 614、零件 729…… | 2.2 萬 | 只給一小份候選（等級以內的消耗品、雜物、配件約 30 筆）；現有任務的物品報酬 119 種裡 111 種是零件類，v1 先不讓 AI 挑零件 | 400 |
| 事件、委託、計數器 | 830、101、42 | 1.4 萬 | v1 不給（任務點不開委託、不推計數器；見 3.1） | 0 |
| 旗標 | 1,816 個寫得出來 | — | 不給；程式自己接。只給一份可以讀的世界旗標白名單（`wall_crossed`、`org_done`、夥伴的 `cp_*_trust` 等約 40 個，DATA 14.7） | 400 |
| 效果的種類 | 參數表 136 種 | — | 只給約 12 種的速查（從參數表的 `label`、`help`、`ref` 自動產生） | 600 |
| 格式 | 欄位表 1.5 萬 | — | 不注入；每階段一段手寫的格式說明 | 500～1,000 |

注入方式：目錄放在任務自己的 `<catalog>` 段，同時放進任務的輸入，讓 `check` 直接拿同一份清單驗「只能用目錄裡的 id」。這和 PROMPTS 3.2 的注入配方無關（配方讀的是遊戲狀態，世界編輯器讀的是世界包）。

## 3. 建議的做法

### 3.1 第一版的範圍

- 生成**一條特殊任務線**，只引用世界裡已經有的人、地點、敵人、物品、戰敗事件。
- 開頭：`npc`、`block`、`board`、`door`、`auto`。任務點：`story`、`check`、`choice`、`combat`。成人場景看第 6 節第 5 項。
- 線的種類由玩家選（其他 `oth_`、中間人 `fx_`、夥伴 `cp_`、勢力 `fc_`），沿用已登記的前綴（實測 `oth_` 開頭的新線在玩家的包裡照收），不新增前綴。
- 不做：委託副本、腳本化的輿論戰、內海戰鬥、期限、互斥、可錯過、計數器、`text_if`、`later`、`feed`、新的 NPC 或物品。這些玩家在編輯器裡補（表單都有）。系列放第二版（第 6 節第 2 項）。

### 3.2 流程

| 階段 | 誰 | 輸入 | 輸出（結構化） | 程式驗證（任務的 `check`，對輸入裡的目錄） |
|---|---|---|---|---|
| 0 準備 | 程式＋玩家 | 玩家寫一段需求（原樣送），選線的種類、一兩個區、相關的人、題材標籤 | — | — |
| A 大綱 | AI | 需求、區與人的描述、目錄（街區與設施、人、要地、勢力、世界旗標白名單） | `submit_quest_outline`：`title`、`summary`、`slug`（英文小寫，給 id 用）、`start`（種類、人或街區與設施、開頭的字）、`beats[]`（`key`、`title`、`kind`、`where`、`who`、`after[]`、一句 `gist`）、`endings[]`（`key`、`title`、`summary`、`failed`） | id 都在目錄裡、設施是那個街區的鍵、`beats` 2～8 個、`after` 指得到而且沒有繞圈、至少一個結局、`board` 開頭的字不超過 `board_text_max` |
| 玩家看大綱 | 玩家 | 大綱 | 可以改字、刪、重排；按「下一步」 | — |
| B 任務點 | AI | 大綱、屬性與基本功、敵人、戰敗事件、DC 參考（BALANCE 2.12）、格式說明 | `submit_quest_nodes`：每個 `beat` 的 `text`；`check`（屬性、基本功、DC）或 `options[]`（2～4 個，每個可接檢定或戰鬥，寫成功與失敗的一句、`ends` 指結局）或 `fight`（`foes`、`defeat`） | id、DC 是整數、選項數與標籤不重複、`ends` 指得到結局；沒有的動作寫空值（嚴格格式不收太多選填） |
| C 報酬 | AI | 程式列出的每一個結果格（`slot`）、效果速查、候選物品、相關的人與勢力、報酬參考（BALANCE 2.11、QUESTS 開頭的慣例） | `submit_quest_rewards`：`slots[]`（`slot`、`xp`、`effects[]`：`kind`、`who`、`amount`、`item`、`qty`） | `slot` 是列出的、效果種類在速查裡、`who` 是對的種類（`affinity` 要人、`favor` 要勢力）、物品在候選裡、數量是不為 0 的整數 |
| D 組合 | 程式 | A＋B＋C | 一筆 `quest`：id＝前綴＋`slug`（`uniqueId` 避撞）、任務點 id 照 QUESTS 寫 `1`～`n`、每點完成立 `<id>_<n>`、`after` 轉成 `requires.flags`、`ends` 轉成 `complete`、標籤照玩家選的、`gist` 放進 `design_note`（只給 AI 與編輯器看，DATA 14.4）、效果轉成物件寫法 | 整條檢查（3.3） |

- 任務點超過 6 個時，B 分批（每批 4 個，帶整份大綱），避免一次輸出太長。
- 三個階段的稿都留在設計面板裡；回頭改大綱，B、C 標成要重跑（同 AI_TASKS 2.4「重試一步，以及依賴它的後面幾步」）。

### 3.3 錯誤怎麼回送

1. **階段內**：`check` 對目錄驗不過 → `runTask` 自動重試，錯誤進 `<previous_error>`。固定 2 次（同 `design_part`）。
2. **整條**：D 組好之後跑一次 `designerProblems`：欄位表（`checkEntryQuick`）→ 引用（含效果與條件裡的，用參數表的 `x-cpp.ref` 查）→ 試載入（`checkEntryInPack` 的 `self`）→ 這一條線自己的警告。每條錯照路徑歸回階段：`start`、`at` 歸 A；`check`、`options`、`combat`、`text` 歸 B；`effects`、`xp` 歸 C。只重跑那一階段（和它後面的），輸入多帶 `<draft>`（上一次交的稿），`<previous_error>` 是那幾條錯；這一層最多 1 次。
3. **錯誤的寫法**：一條一句；路徑換成這一階段交的欄位（`nodes[1]` 換成 `beats` 的 `key`）；「查不到」的後面附目錄裡最像的三個（例：「查不到基本功 persuade；可以用：negotiate（交涉）、seduce、intimidate」）。
4. **還是有錯就停**：草稿照樣放進編輯器，錯誤列在右欄的檢查（編輯器本來就允許「有錯也能存」，UI 15.2.3）；玩家手改，或按「請 AI 再修一次」（玩家按的才算，不自動）。
5. 警告（例：寫了沒人讀的旗標）不回送，只列給玩家看。

### 3.4 進編輯器、存成世界包

- 組好的一筆用編輯器現成的流程打開成「新增，還沒存」的草稿（`editor.ts` 的選取與 `draft`），玩家改完按「存下來」寫進目前的玩家包；匯出、系列匯出都用現成的（`exportPack`、`exportSeries`）。不另外做存檔格式。
- 跑 AI 用 `Game.prompts.run`（請求的 `meta.chain` 是工具任務，用量照正式的算、顯示在 AI 工坊的用量頁，只顯示 token）。
- 路由：玩家選的標籤有成人題材時三個階段都走成人路由（`TaskCtx.adult`，PROMPTS 7.2），AI 不決定。

### 3.5 要新增的東西（照分層）

| 層 | 內容 | 位置 |
|---|---|---|
| L7 外殼（coreDirs） | 工具任務 `quest_designer`，三個鍵 `quest_designer:outline`、`:nodes`、`:rewards`（同 `intent:<id>` 的寫法）；schema 照階段；`check` 對輸入裡的目錄驗；`retries: 2`；退路是空的（畫面照實說「這一次沒拿到」）；硬規則帶 H2、H7、H9、H11、H13、H15、H16、H17。在 `shell/game.ts` 登記一行 | `engine/src/shell/ai/questDesigner.ts`（新） |
| L7 外殼 | `GamePrompts.run` 把 `previousError` 傳給 `runTask`（一行） | `engine/src/shell/ai/promptRuntime.ts` |
| studio（cpp-feature 可寫） | `designerCatalog`（切目錄，回給 AI 看的字與給 `check` 用的 id 集合）、`assembleQuest`（A＋B＋C → `quest`）、`designerProblems`（3.3 第 2 點）、`designerErrorLines`（3.3 第 3 點）、`runQuestDesign`（階段編排與回送） | `engine/src/studio/designer/`（新） |
| L6 任務線 | 順便修 1.4 的第 2、3 點：`item`（與 `perk`）效果的 id 照參數表的 `ref` 查得到；任務線的警告帶 `quest/<id>：` 字頭，或讓 `parseProblem` 認得「任務線 <id>：」（後者不必改既有測試的字串） | `features/quest/convert.ts`、`check.ts`（或 `core/content/problems.ts`，那就是 cpp-architect） |
| 資料 | 預設提示詞與樣本 | `engine/data/prompts/tasks/quest_designer*.json`、`samples/quest_designer.json` |
| 介面 | 世界編輯器「任務」類的「請 AI 起草一條」面板：寫需求與選項 → 看大綱（可改）→ 下一步 → 放進編輯器；顯示每一階段的狀態、錯誤、重試與取消 | `ui/src/components/editor/QuestDesignPanel.vue`（新）、`stores/editor.ts`、`stores/engine.ts`（加 `prompts.designQuest`） |

不需要：新的遊戲規則、新的內容種類、改存檔格式、改核心的載入。

## 4. 風險與成本

### 4.1 呼叫與 token（估算，等真 AI 量）

| | 輸入 | 輸出 |
|---|---|---|
| 固定前段（規則、城市常駐 1.2k、硬規則、格式那一句） | 約 3.5k，每次都送（可以快取） | — |
| A 大綱 | 約 6.5k | 約 0.8k |
| B 任務點 | 約 6.5～8k | 約 2～3k |
| C 報酬 | 約 7.5k | 約 1k |
| 一次回送 | 那一階段的輸入＋上一稿＋錯誤 | 同那一階段 |

- 一條任務：一次過是 3 次呼叫、約 2 萬輸入、0.4～0.5 萬輸出；一般帶 1～3 次回送，**4～6 次呼叫、3～4.5 萬輸入、0.5～0.9 萬輸出**；最壞 12 次（3 階段 ×（1＋2）＋3）。B 是寫字最多的那一步，模型用大（L）。
- 若玩家選了用語規定（`terms`，約 1.2k）也帶上，每次多 1.2k。

### 4.2 模型會常犯的錯與對策

| 錯 | 對策 |
|---|---|
| 引用不存在的 id（人、街區、基本功、敵人、物品） | 只給目錄、`check` 只收目錄裡的；錯誤附最像的三個 |
| 設施寫成種類（`convenience_store`）而不是鍵（`F2`） | 目錄寫成「街區/F2 名字」；`check` 查鍵屬於那個街區 |
| 旗標接不起來、寫了別條線的前綴、`complete` 漏寫 | AI 不寫旗標與 `complete`，程式照 `after`、`ends` 接 |
| 數字寫成字串、DC 不是整數、選項不是 2～4 個、標籤重複 | 階段的 schema 與 `check` |
| 計數器超過 ±2、效果參數順序錯 | v1 不推計數器；效果用物件寫法、程式轉 |
| 帶 `npc` 的敵人當 `foes` | 目錄先排除 |
| 成人場景少了對應的標籤 | 標籤由玩家選、程式寫；有 `adult_scene` 而沒勾就是 `check` 的錯 |
| 回送後改出新的錯 | 回送帶上一稿 `<draft>`，要求只改列出的那幾條 |
| 文字寫出代號、系統用語、套話 | 不檢查內容（最高準則）；提示詞寫明 STYLE 與 NPCS 1.3 的寫法，`design_note` 收設計的字 |

### 4.3 要請測試 session 用真 AI 驗的（分支 `claude/0s-real-ai`）

1. 各家（Anthropic、相容服務、Gemini、OpenAI、DeepSeek）收不收三個階段的 schema；不支援結構化輸出時服務商改成「只回 JSON」（PROMPTS 2.13）讀不讀得回來。
2. 每階段第一次就過的比例、平均回送幾次、2＋1 的上限夠不夠；最常出的錯是哪幾類。
3. 實際的 token 與時間，和 4.1 的估算差多少（AI 工坊的用量頁）。
4. 產出的任務在新局裡走得完：開頭出得來、每一點開得了、結局到得了、地圖標記在對的地方。
5. 文字合不合「短、清楚、不帶偏」（project.md「內容的本質」），有沒有把代號寫進玩家看的字。
6. 勾成人標籤時走成人來源；被拒絕時停下來寫原因、可以重試。
7. 取消、回頭改大綱、重跑 B 或 C，前面的稿留著。

不用真 AI 也能測的（假服務商的劇本模式，`shell/ai/fakeProvider.ts`）：先交壞的再交好的，驗回送的錯誤字、重試次數、組合的結果與種子無關。

## 5. 工單

| 單 | 誰 | 動哪些檔 | 依賴 | 大小 |
|---|---|---|---|---|
| QD-0 設計定稿 | cpp-architect | ADR（不用工具版的階段、格式、回送）、QD-1～5 的工單與會失敗的驗收測試（`engine/tests/pending/`、`ui/tests/pending/`）；不變式號碼開單時向總指揮要 | 使用者答第 6 節 | M |
| QD-1 外殼的任務 | cpp-architect | `engine/src/shell/ai/questDesigner.ts`（新）、`shell/game.ts`（登記一行）、`shell/ai/promptRuntime.ts`（一行）、`shell/ai/index.ts`（匯出） | QD-0 | M |
| QD-2 studio 的純函式與編排 | cpp-feature | `engine/src/studio/designer/`（新）、`studio/index.ts` | QD-1 的型別（切目錄、組合、錯誤字可以先做） | L |
| QD-3 兩個順便的修正 | cpp-feature（改 `problems.ts` 就是 cpp-architect） | `features/quest/convert.ts`、`check.ts`；相關測試 `engine/tests/features/M6-quest.test.ts` 比對警告字頭 | 無，可先做 | S |
| QD-4 預設提示詞與樣本 | cpp-data | `engine/data/prompts/tasks/quest_designer*.json`、`samples/`、`index.ts`、`version.json` | QD-1 的段落 id | M |
| QD-5 介面 | cpp-ui | `ui/src/components/editor/QuestDesignPanel.vue`（新）、`stores/editor.ts`、`stores/engine.ts`（一次一張）、`WorldEditorScreen.vue` | QD-2 | L |
| QD-6 真 AI 驗證 | 測試 session | 結果記回 `dev/待修清單.md` | QD-5 | — |
| 文件同步 | 總指揮（或 general-purpose sonnet） | PROMPTS 5.11 那一列、AI_TASKS 4.6、SERIES 第 9 節、UI 15.2 加一小節並改「AI 相關的東西不在這裡」那句、PLAN 3.1、DECISIONS | QD-0 | S |

QD-3 和 1.4 的第 2、3 點現在就影響世界編輯器，不想等任務設計師也可以先進待修清單。

## 6. 要使用者決定的事

1. **碰到引擎接口，同意嗎？**（PLAN 3.1 規定開單前要問）要動的只有：外殼新增一個工具任務並登記（和「請 AI 看一下」同一種做法）、`Game.prompts.run` 把錯誤傳下去（一行）、任務線功能的兩個小修正（QD-3）。不動核心規則、存檔格式、遊戲規則。不同意的話，回送只能靠任務自己的重試，整條的試載入錯誤就得玩家自己改。**建議：同意。**
2. **第一版只做「一條特殊任務線」嗎？** PLAN 第 2 節的願景是「一位夥伴 → 她的特殊任務與委託 → 相關的事件」整個系列。照這份的切法，第一版只生成一條任務線、引用現有的內容；第二版再加系列本身、線索、簡單的事件（格式較單純，旗標用 `s:<系列>:` 一樣由程式接）；委託副本（欄位表約 2.4 萬 token，要指地圖、入口、階段）和新的 NPC 最後再說。後果：要等第二版才看得到「一整個系列」。**建議：照這個切，第一版做完、真 AI 驗過再開第二版。**
3. **入口放哪？** PROMPTS 5.11 和 AI_TASKS 4.6 寫「用在世界編輯器」，UI 15.2 卻寫「AI 相關的東西不在這裡」。放世界編輯器：產出直接變成可改的草稿，和檢查、用在哪在同一個畫面；放 AI 工坊：要多一段「送到編輯器」。**建議：入口放世界編輯器「任務」類；這個任務的提示詞與模型照舊在 AI 工坊的工具類調；UI 15.2 那句改成「AI 的設定不在這裡」。**
4. **AI 生成的任務要不要夾數值？** GAME_DESIGN 3.13 同時寫了「AI 自己生成的東西要夾值」和「世界編輯器做的內容只擋格式」。這裡的產出是玩家要的、會在編輯器裡看過才存。夾值的話要另寫一套報酬上限（新規則）；不夾的話，AI 偶爾會給偏高的報酬，由玩家自己看。**建議：當世界編輯器的內容，只擋格式與引用、不夾；提示詞附 BALANCE 2.11、2.12 與 QUESTS 開頭的報酬慣例當參考。**
5. **第一版要不要讓 AI 寫成人場景（`adult_scene`）？** 正式世界 202 條線裡 66 條是親密線，玩家很可能要。格式封閉、現有的檢查都有（DATA 14.12），依最高準則也不該因為題材排除；代價是多約 500 token 的格式說明與體位清單，以及要走成人來源。**建議：要；只有玩家勾了成人標籤時才送這段說明、才走成人路由，沒勾時請求裡完全沒有成人的字。**
6. **重試上限，以及三個階段用不用同一個模型？** 建議每階段自動 2 次、整條檢查後回送 1 次、之後交給玩家；一條任務一般 4～6 次呼叫、3～4.5 萬輸入 token。三個階段做成同一個任務的三個鍵（像 `intent:<id>`）：AI 工坊多一頁、選一次模型；拆成三個任務則可以各選模型（例：大綱用便宜的），但多三頁。**建議：上限照這個，等真 AI 測完再調；先做成同一個任務。**
