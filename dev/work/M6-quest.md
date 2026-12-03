# M6-quest

- 交給：cpp-feature（sonnet）
- 目標：新功能 `quest` 的底座：內容種類、條件與效果的寫法轉換、劇情計數器、旗標、`start_quest`、存檔的形狀、讀檔的孤兒與重新夾值、三個給畫面的視圖、載入檢查與警告。執行器（M6-quest-run）、開頭（M6-quest-start）、傳奇（M6-legend）接在後面。
- 規格出處：DATA 第 14 節（14.1、14.2、14.5～14.8、14.10～14.12；**這一節是格式的依據**）；STORY_QUESTS 1.1～1.3、第 2 節；EVENTS 2.2、2.4 節（條件與效果的清單）；SERIES 第 4 節；dev/adr/0021 第四節「內容與狀態」、W20、W21、W35、W38、W86。
- 可以改的路徑：`engine/src/features/quest/`（新：`model.ts`、`convert.ts`、`counters.ts`、`views.ts`、`check.ts`、`index.ts`）、`engine/src/features/index.ts`（加 `questFeature`，排在 `directorFeature`、`npcsFeature`、`commissionFeature`、`opinionFeature` 之後）、`engine/tests/features/M6-quest.test.ts`（新）、`tests/features/M2-fix-bugs.test.ts`（B022 清單補 `counters`、`start_quest`）、dev/invariants.md（950～969）。
- 可以用的介面：M6-core-seams 的 `story_counter` 變更、`storyCounter`、`placeProblems`；核心 `flag` 變更、條件 `flag`／`counter`／`time`／`track`、量表條件（`rep`、`affinity`、`favor`、`hostility`）、`k.conditions`（`kinds`、`explain`）、`k.effects`（`has`、`validate`）、`k.content`（`defineKind`、`refs`、`get`）、`Feature.warnings`、`tagsAllowed`、`save.loaded` 掛鉤、`rewind.keep`；npcs 的條件 `in_party`、`in_roster`、`npc_here`、`tendency_tag`（有人註冊才用）。
- 不可以做的事：不改核心；不寫任務點的執行（活動、視窗、動作）與開頭的觸發；不 import 別的功能；不匯入任何任務線內容（測試自帶假資料）；共同的規定見 dev/work/M6-plan.md。

## 新的格式與鍵

- 內容種類：`quest`（`overridable`：世界包可以整條覆寫）、`story_rule`（`overridable`，id `default`：`prefixes`（內建的十五個前綴照 DATA 14.7 寫進預設）、`board_text_max` 40、`retry_hours` 1、`legend_hint`、`log_max` 200、`counter_log_max` 50、`urgent_days` 3）、`counter`（`overridable`：四個內建 `wall` −6～12、`hizakura` −3～3、`contract` −3～3、`truth` 0～6，起始都 0）。
- 狀態 `state.ext.quest`：DATA 14.10 的形狀（`active`、`done`、`closed`、`log`、`counter_log`、`orphans`），另加 `skipped`（M6-quest-start 用）與 `seq`。
- 效果：`counters`（`ai: false`；`{ kind: 'counters', values: { <id>: ±n }, source? }`：每個計數器算 `applied`（夾值後實際動的量，已在邊界是 0 照記），出 `story_counter` 變更，並記 `counter_log`（最多 50 筆，W38 的 `source`））；`start_quest`（`ai: false`；`{ quest }`：線存在、沒在進行、沒完成或 `repeatable`、沒 `closed`、`tags` 沒被關、開頭的 `requires` 成立 → 寫 `active[<線>] = { since, via, nodes: {}, picks: {}, clocks: {}, picked: {} }`、`log` 一筆 `start`；不成立整筆落空、在報告記一行原因）。
- 條件：`quest { quest, status?: 'active' | 'done' | 'closed', ending? }`（EVENTS 2.2「某條特殊任務的階段」）。
- 對外：`questOf(state, id)`、`questRules(k)`、`convertRequires(k, raw)`、`convertOutcome(k, raw)`、`questProblems(k, entry)`、`questLog(k, state)`、`boardPosts(k, state, place)`、`questMarkers(k, state, place)`（後兩個這一張先做「開頭」的那一半；回報點由 M6-quest-run 補）、`storyFlag(name)`（`story:` 加前綴）。

## 要做的

1. **轉換**（W20；`convert.ts`）：
   - `requires`（DATA 14.5 的鍵值物件 → 核心條件的陣列）：`flags`／`flags_none`／`flags_any` → `flag`（鍵加 `story:`）的全部、`not`、`any`；`counters`（每個 `{ min?, max?, eq? }`，`eq` 轉成 min＝max）／`counters_any` → 核心 `counter`（鍵 `story:<id>`）；`rep` → 量表條件 `rep`（階要換成信譽的數字門檻：讀 CORE_RULES 第 8 節的階表，規則表 `story_rule.rep_tiers`）；`immersion` → 核心 `track { track: 'sink' }`；`affinity`、`favor`、`hostility` → 同名的量表條件（每個鍵一條）；`tendency` → `tendency_tag`（「無」「有」「深」照 npcs 的寫法）；`weekday`、`hours` → 核心 `time`（`hours` 跨午夜拆成 `any`）；`allies` → 每人一個 `in_party`；`roster` → `in_roster`（`false` 用 `not`）；`city_event`／`city_event_none` → 有人註冊的條件才轉，沒有是載入錯誤；其餘的鍵：值是物件就展開成 `{ kind: 鍵, ...值 }`，條件種類查不到是錯誤；另收 `{ all: [核心條件] }`。
   - 效果：陣列寫法（`["cash", 72]`、`["affinity", "npc_lian", 5]`、`["item", "<id>"]`、`["relation_tag", {…}]`、`["npc_desc", {…}]`、`["start_quest", "<id>"]`、`["dress", {…}]`……）照一張「效果 → 位置參數」的表轉成 `{ kind, ... }`（表放 `convert.ts`，照 EVENTS 2.4 的每一種；物件寫法 `{ kind, ... }` 原樣收）；種類沒有人註冊是載入錯誤（`k.effects.has`），但**只在 `ready` 時查**（內容先載入、功能後註冊的順序）。
   - 結果（`success`、`fail`、`alt`、`extra[]`、結局的 `reward`）：`set_flags`、`counters`、`effects`、`xp`、`feed`、`later`、`complete`，轉成一份內部的 `Outcome`（`flags`、`counters`、`effects`、`xp`、`feed`、`later`、`complete`），M6-quest-run 只吃這一份。
2. **載入檢查**（DATA 14.12；`check.ts`）：表上每一條「錯誤」→ `questProblems`，`defineKind` 的 `validate` 用它（W21：照引擎慣例整批擋下）；每一條「警告」→ `Feature.warnings`（可達性、讀沒人寫的旗標、寫別條線前綴的旗標（W86）、計數器沒人推或沒人讀、`summary` 空）。`at` 的 id 用 `placeProblems`；`foes` 的替身規則（`en_` 帶 `npc` 欄位整條不收）；`variants` 的檢查留給 M6-legend（這一張先只認格式）；`feed`、`later`、`npc_desc`、`dress` 的格式：有人註冊那個效果時問它的 `validate`，沒有就只查是物件。
3. **計數器**（DATA 14.8）：`counter` 內容種類、效果 `counters`、`|delta|` 的上限（任務點與結局 ≤ 2）在載入時擋；世界包改了範圍之後讀進來的舊存檔值重新夾一次（`save.loaded`；出一條警告到探針）。
4. **旗標**：`set_flags` 寫核心 `flag` 變更（`story:<名>`、`true`）；AI 的來源寫不出 `story:`（核心已經擋，這一張測得到就好）。
5. **存檔**：舊存檔沒有 `state.ext.quest` 視為空；讀檔時 `active`／`done`／`closed` 引用的線或任務點在現在的資料裡不存在 → 整筆搬到 `orphans`（不崩、不進日誌）。回退照一般的存檔回退；`log` 只增不改、最多 200 筆。
6. **視圖**（DATA 14.11）：`questLog`（依 `line` 分組；每條線的 `status`、`since`、`new`、結局的 `title`、`why`；開著的任務點 `{ node, title, where, allies?, deadline? }` 的 `where` 是地名——這一張先給 `at` 解出來的 id 與名字，期限的 `remaining_days` 由 M6-quest-run 填；不給還沒開著的與 `closed` 的內容）；`boardPosts`（`start.kind: board` 的線：`requires` 成立、沒開頭、沒 `closed`、`tags` 沒關；`{ quest, text, district, block?, since }`，`since` 是第一次成立的時間——記在 `state.ext.quest.posted`，由 `time.passed` 每天 08:00 更新）；`questMarkers` 的開啟點（`npc`、`block`、`board`、`rogue`；`status: 'available'`；`priority: 'quest'`）。三個都是純函式。
7. 內容篩選（W35）：線的 `tags` 被關掉 → 不開頭、不上牆報、不進日誌與地圖。

## 驗收條件（`engine/tests/features/M6-quest.test.ts`；DATA 14.13 的樣本 `fx_lian` 改成測試資料）

- 轉換：14.5 表上每一個鍵各一條（轉出來的核心條件逐項對、成立與不成立各一次）；跨午夜的 `hours`；`counters_any`；`allies`；認不得的鍵是錯誤。陣列寫法的效果十種以上逐項對。
- 載入：14.12 每一條錯誤各一筆壞資料被擋（訊息點名線與欄位）；每一條警告各一筆（收、但列在 `warnings`）。
- 計數器：夾值與 `applied`（在邊界是 0 照記）；`counter_log` 最多 50 筆；`|delta| > 2` 載入時擋；可重複的事件帶 `counters` 擋（事件資料：只查事件內容裡寫了 `counters` 而且有 `repeat_days` 的；director 沒裝時略過）；範圍改小之後讀舊存檔重新夾。
- `start_quest`：成立時 `active` 對、`log` 一筆；`requires` 不成立落空、記一行；已經在進行、已經完成、`closed`、標籤被關都落空；AI 的來源整批驗證不過。
- 讀檔：引用不存在的線進 `orphans`；舊存檔沒有 `ext.quest` 讀得進來。
- 三個視圖是純函式（呼叫前後狀態逐位元組相同）；不洩漏還沒成立的開啟點、旗標、計數器。
- 拿掉 `quest`：事件與委託的內容沒有寫 `start_quest`／`counters` 時整套照常。
- `npx tsc --noEmit`、分層檢查全過。

## 依賴

M6-core-seams。

## 完成時回報

改了哪些檔、測試結果、效果的位置參數表（附在回報，總指揮同步進 DATA 14.6）、`rep` 的階怎麼換成數字、DATA 14 與實作不一致的地方。

## 做完了（2026-12-03，cpp-feature 角色）

- 新功能 `quest`（`engine/src/features/quest/`：`model.ts`、`convert.ts`、`counters.ts`、`start.ts`、`check.ts`、`views.ts`、`index.ts`），掛進 `engine/src/features/index.ts`（排在 `awayFeature` 之後，也就是 director、npcs、commission、opinion 之後）。
- 內容種類 `quest`、`story_rule`、`counter`（都 `overridable`）；效果 `counters`、`start_quest`（`ai: false`）；條件 `quest`、`hour_range`；`state.ext.quest`；`game.new`、`save.loaded`、`time.passed`（每天 08:00 記牆報貼文第一次成立的時間）三個掛鉤；`Feature.warnings`；三個視圖 `questLog`、`boardPosts`、`questMarkers`。
- 改的檔：上面七個新檔、`engine/src/features/index.ts`、`engine/tests/features/M6-quest.test.ts`（新，73 個測試）、`engine/tests/features/M2-fix-bugs.test.ts`（B022 補 `counters`、`start_quest`）、dev/invariants.md 第 950～969 條。
- 沒動核心；沒有 import 別的 L6；沒有匯入任何任務線內容（測試自帶假資料，地點只用 block、bridge、npc）。
- 設計上的暫定讀法與 DATA 14 不一致的地方、位置參數表、給 M6-quest-run／start／legend 的留項，見回報。
