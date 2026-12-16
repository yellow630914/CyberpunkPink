# 0cs-3：系列（`series`），含生命軌跡的「一條生活系列的開頭」

- 總覽：`dev/work/0cs-editor-seven.md`。
- 來源：使用者 2026-12-10 裁決；PLAN 3.1 roadmap 那一列（「做系列時一併接生命軌跡」）；DECISIONS 1688（生活系列擱置到這時一起做）；DATA 1.2.1 第 337 行；UI 15.2.2「任務」表的「系列」與「系列在任務底下是一個資料夾」；UI 15.2.3「系列成員只在系列種類有了之後才列」。
- 拆成五張子單：**3A 引擎**（cpp-feature）、**3E 編輯器與檢查工具**（cpp-feature，studio 的部分；3A 之後）、**3B 轉換器與設計書**（cpp-data）、**3C 內容**（cpp-data；文字可交 general-purpose 指定 sonnet）、**3D 介面**（cpp-ui，排隊用 engine.ts）。
- 依賴：0cs-2A 先交（線索成員、`lead` 條件、`lead.series`；`creation/lifepath.ts` 兩張都改，2A 先）。**3A 要改 `features/quest/check.ts` 一處，排在 0cr 交回之後**。3B、3C 碰 QUESTS 的部分也等 0cr。
- 最高準則：不審核、不處理玩家匯入的任何東西。所有角色都是成年人；沒有血腥、沒有懷孕。

## 一、盤點

**設計書的定義**（[SERIES](../../docs/systems/SERIES.md)）

- 第 1 節：系列只是分組，不是邏輯；不讓內容出現或消失；管分組、展示順序與分段、旗標命名空間、備忘錄那一頁、編輯器資料夾、整組停用與匯出。
- 第 2 節：成員 `quest`、`commission`、`event`、`lead`；串連靠旗標。委託成員「由指定的中間人或流竄 AI 發出」。
- 第 3 節：種類 故事、傳奇、委託系列、生活、契約。
- 第 4 節：欄位 `id`、`name`、`kind`、`members`、`sections`、`journal`、`visible_when`、`done_when`、`tags`；4.1 命名空間 `s:<id>:`（任務線不套）。
- 第 7 節：AI 指引只在 Agent 模式（roadmap，不做）；`ai_hook` 只是標記。
- 第 8 節：備忘錄的系列頁「等引擎有視圖再接」。第 9 節：編輯器資料夾、檢查工具依系列列旗標讀寫、單獨匯出。第 10～11 節：「帳本」樣本。
- [DATA](../../docs/systems/DATA.md) 14.1：「任務線的 id 就是它的系列 id」；14.7：`s:<系列>:` 留給委託系列與生活系列。
- [CHARACTER](../../docs/systems/CHARACTER.md) 第 3 節：家人、舊情「可能是一條生活系列的開頭」；生活系列是模板生成的。[LIFEPATH](../../docs/content/LIFEPATH.md) 18：還沒有結果欄位。

**引擎缺什麼**

| 項目 | 現況 |
|---|---|
| 內容種類 | 沒有 `series`。`commission` 資料裡有 `series`（等於任務線 id），欄位表沒有這一欄；`features/quest/check.ts` 239 要求委託的 `series` 等於任務線 id |
| 委託成員怎麼發出 | 正式包 67 件 `commission` 都是任務線的、只由任務點開。fixer 有 `fixer.offers`（`features/fixer/board.ts` 18，別的功能可以交委託給中間人的板子）與效果 `start_commission { fixer?, type?, why?, on_done? }`（`features/fixer/push.ts`，只能照類型生成，沒有 `on_fail`） |
| 成員的狀態 | 任務有條件 `quest { quest, status?, ending? }`（`features/quest/start.ts`）；事件的歷史在 director 的 `d.seen`（不能 import）；線索有 0cs-2 的 `lead` 條件 |
| 生活系列 | 生命軌跡的結果沒有 `series`；事件的 cast 綁不到「建角時那一位」（但 `director.bind` 可以：管這件事的功能回答 `{ a: 角色 id }`，`features/director/run.ts` 的宣告） |
| 視圖、編輯器、檢查 | 都沒有 |

**在等它的內容**

- [COMMISSION_TEMPLATES](../../docs/content/COMMISSION_TEMPLATES.md) 2634～2960：**8 個委託系列**（`iou`、`chip_locker`、`offstage`、`photocopy`、`filter`、`empty_truck`、`orphan_node`、`understudy`），共 26 件委託（`c_*`）、9 件事件（`e_*`）、8 條線索（`l_*`），每個系列有成員表、委託參數表、線索表、事件表；新欄位 `issuer`、`on_expire`、`done_when`（`any`／`flags_all`）。**都沒進正式包。**
- 發出的人：阿蓮、夢露……（中間人）；`understudy` 是Ａ子（流竄 AI，`wa_ako_firstsight` 那一位；無燈海還沒有地圖，見 `dev/work/SPEC-0cl-sea.md` 決定 9）。
- 所有任務線（故事、傳奇）：備忘錄與編輯器要照系列分組。
- 生命軌跡：家人（`lp_family_near`、`lp_family_far`、`lp_family_faction`）、舊情（`lp_ex_split`、`lp_ex_apart`、`lp_ex_contact`）有 `npc` 結果的 6 條。

**轉換器**：沒有系列的轉換器；`tools/import/lib/q_embed.py` 的 `build_commission` 可以借來轉 `c_*`；事件表的格式和 EVENTS_CITY 不同，要新寫。

**內容**：8 個委託系列的表寫好了（要轉）；生活系列一筆都沒寫。

## 二、格式（3A 實作、3B 寫進 DATA）

內容種類 `series`（owner `series`，不可蓋）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id`、`name` | 是 | `id` 也是旗標命名空間 |
| `kind` | 是 | `story`、`legend`、`commission_series`、`life`、`contract` |
| `members` | 是 | `[{ type, id, issuer?, requires?, on_done?, on_fail?, ai_hook? }]`；`type` 是 `quest`、`commission`、`event`、`lead`；順序只是展示 |
| `sections` | 否 | `[{ title, members: [id] }]` |
| `journal` | 否 | `{ title, summary, sections?: [一句] }` |
| `visible_when` | 否 | 條件；預設：第一個成員開始（任務開了、委託接了、事件看過、線索得知） |
| `done_when` | 否 | 條件；成立就收進「已完成」 |
| `tags` | 否 | 內容標籤；轉換器把它抄到每個成員（整組關掉時成員都不出現，靠成員自己的標籤，引擎不另外擋） |
| `bind` | 否 | 生活系列：`{ role: 'a' }`，這組的事件的 `$a` 綁到 `series_start` 綁的那一位 |

委託成員（`type: commission`）：
- `id` 指 `commission` 內容（手寫的委託；`commission.series` 等於這個系列的 id）。
- `issuer`：`{ fixer: <中間人 id> }`、`{ npc: <NPC id> }`。
- `requires`：條件；成立而且還沒做過，就出現在發出人那裡。
- `on_done`、`on_fail`：效果（通常是 `set_flags`）；做完、失敗（含戰敗算失敗）時套。撤退不算結束（SERIES 第 6 節：委託還在手上）。

**發出的路**（不改 fixer、不改 npcs）：
- `issuer.fixer`：series 回答 `fixer.offers`（`{ state, fixer, day }` → `Offer[]`；形狀照 `features/fixer/model.ts` 339 抄，不 import fixer）。`Offer.commission` 放那件手寫的委託；`id` 用 `series:<系列>:<成員>`。
- `issuer.npc`：series 回答 `npcs.topics`（NPC 的互動選單多一項「接下：<委託名>」；DATA 第 4 節 949 行的話題格式），`act` 交一份報告，帶 `launch: { kind: 'commission', setup: { def }, origin: { by: 'series', ext: { series, member } } }`（寫法照 `features/quest/run.ts` 654～666 的 `launchDraft`）。
- 結束：series 聽 `activity.end`（`origin.by` 是 series 的）或 `report.after` 的 `commission.finish`、`commission.failed`（經 fixer 板子接的，從報告找委託 id；**找不到時只准在 commission 的報告多帶一個 `where.commission`，那是這張唯一能碰 commission 的地方**），套 `on_done`／`on_fail`，記進 `state.ext.series.done`。

**成員的狀態**（純函式，算給視圖用）：
- `quest`：條件 `quest { quest, status }`（經登錄表問）。
- `commission`：`state.ext.series.done[成員]`（`done`／`failed`），或「在發出人那裡等著」（`requires` 成立）。
- `event`：series 聽 `report.after` 的 `event.notice`、`event.close`，記這一局走過的成員事件（`state.ext.series.seen`）。
- `lead`：條件 `lead { id, status }`（0cs-2）。

**故事系列由任務線推出來**：每條 `quest` 自動是一個 `story` 系列（`line` 是 `legend` 的是 `legend`；`features/quest/model.ts` 31 的 `LINES`），成員是那條線與 `series` 等於它的委託；**不寫資料**。資料裡寫了同 id 的 `series` 時，以資料為準（加 `sections`、`journal`）。見總覽「要使用者決定的事」第 1 項。

**旗標命名空間**：**轉換器寫全名**（`s:iou:collect_done`），引擎不自動加前綴（條件與效果的旗標是逐字比對，自動加會讓每個功能都要改）。series 在 `ready` 只檢查並給警告（不擋載入）：成員寫了 `s:` 開頭但不是自己系列的旗標、讀了別的系列的旗標。見總覽第 2 項。

**生活系列**：
- 生命軌跡的結果加選填 `series`（`features/creation/lifepath.ts` 的 `RESULT_KEYS`）：提交時，和同一條的 `npc` 一起變成效果 `series_start { series, who }`（`who` 是那條結果生成的 NPC）。
- 效果 `series_start`：記 `state.ext.series.bound[系列] = who`，系列變成可見。內建專用（`ai: false`）。
- 綁人：series 回答 `director.bind`：成員事件、系列有 `bind`、已經綁了人 → 回 `{ [role]: who }`；沒綁的不答（那件事件的 `requires` 寫 `series { id, bound: true }` 就不會出現）。
- 條件 `series { id, status? , bound? }`：`status` 是 `visible`、`done`。

**狀態** `state.ext.series`：`{ bound: {}, done: {}, seen: [] }`（唯讀版照 `readArena` 的寫法）。

**視圖**：`seriesLog(k, state)`：照種類分組；每個系列 `{ id, name, kind, summary, sections: [{ title, line, members: [{ type, id, name, status }] }], done }`；還沒可見的不列（不劇透），還沒開始的成員不列。

## 介面（0cs 第 0 波定）

0cs 第 0 波（cpp-architect）照這一節寫好兩份 pending 測試：`engine/tests/pending/0cs-3-series.test.ts`（3A，假資料）與 `engine/tests/pending/0cs-3-series.pack.test.ts`（整張的驗收與 3E，讀正式包；共用輔助 `engine/tests/pending/fixtures/0cs-pack.ts`）。和「二、格式」寫得不一樣或沒寫到的地方，以這一節為準。

1. **功能與測試**：`seriesFeature`（id `series`），3A 加進 `features/index.ts`；世界的測試用 `makeWorldGame`（不再另外裝）；生活系列那一項用 `makeGame({ scenario: 'beforeCreation' })` 自己列功能（明寫 `seriesFeature`）。委託成員的測試是假世界三階段副本 `CM_OFFICE` 換 id 的複本，跑法照 testkit 的 `doStep`（`muster`、`go`、`stage`、`retreat`、`accept_defeat`）。
2. **對外**（`features/series` 匯出）：
   - `seriesDefs(k)` → 全部的系列定義（資料寫的，加上由任務線推出來的 `story`／`legend`；同 id 以資料為準）：`{ id, name, kind, members: [{ type, id, ... }], sections?, journal?, ... }`。
   - `seriesLog(k, state)` → `Record<kind, Row[]>`（照 `kind` 分組；沒有的種類可以沒有鍵）；`Row = { id, name, kind, summary, sections: [{ title, line?, members: [{ type, id, name, status }] }], done }`；`summary` 取 `journal.summary`。
   - 成員的 `status`：`active`（委託接了、任務進行中）、`waiting`（在發出人那裡等著：`requires` 成立、還沒接；沒寫 `requires` 的一開始就是 `waiting`）、`done`、`failed`、`seen`（事件走過）、`known`（線索已知）、`gone`（線索過期）。還沒開始的成員不列；分段裡沒有成員可列的那一段不列。
   - `takeSeriesDraft(k, state, act)`：NPC 話題的 `act` 交給它，回一份帶 `launch` 的報告草稿（開委託）；話題的 `label` 是「接下：<委託名>」。
   - `readSeries(state)` → `{ bound: { [系列]: 人物 id }, done: { [成員]: 'done' | 'failed' }, seen: string[] }`；壞的或沒有的 ext 是 `{ bound: {}, done: {}, seen: [] }`。
3. **委託成員**：板子上的 `Offer.id` 是 `series:<系列>:<成員>`；`on_done`、`on_fail` 是效果陣列（`Effect[]`，內建來源套）；戰敗算失敗（套 `on_fail`、記 `failed`）；撤退不算結束（兩個都不套、`done` 沒有它）；做過的不再發出。
4. **生活系列**：生命軌跡的結果 `{ npc: { role: 'ex' | 'friend' | ... }, series }`，綁的人是 `lifepathPersonId(table)`（`gen_lp_<table>`）；條件 `series { id, bound: true }`；`director.bind` 回 `{ [role]: who }`（沒綁的不答）；效果 `series_start` 不在 `k.effects.aiKinds()` 裡。
5. **命名空間警告**：在 `loadReport.warnings`（`{ msg, kind, id, pack }`），`msg` 提到那個旗標；照樣載得起來。
6. **不變式的測法**：同一個狀態，`makeWorldGame` 與 `makeWorldGame({ without: ['series'] })` 的成員事件候選相同。**所以委託的 `series` 欄在 series 沒裝時也要載得起來**（`features/quest/check.ts` 的檢查查不到系列時只警告，或系列 id 也接受；3A 改 `check.ts` 時照這個寫）。
7. **3E（studio）**：`engine/src/studio` 匯出（`engine/src/index.ts` 已經 `export * from './studio'`，測試從 `../../src` 拿）：
   - `seriesFlags(ctx: WorldContext, id)` → `{ flags: [{ name, readers, writers }], orphans: { readNoWriter: string[], writtenNoReader: string[] }, missing: string[] } | null`（`missing` 是引用了不存在的成員）。
   - `exportSeries(ctx, id)` → `WorldPack | null`（系列本身＋成員的內容）。
   - 驗收的「載入一個空世界 0 錯誤」解讀成：**疊在規則包與基本世界上**用 `checkWorld` 檢查，`pack === 匯出的包` 而且 `level === 'error'` 的問題是 0 個（成員引用的地圖、中間人、勢力都在基本世界裡；真的空世界一定缺這些）。
8. **整張驗收的近似**：第 2 項「接下、做完」：正式包的委託真的打完太慢也看運氣，接下用真的板子（`accept`），「做完」用那件委託的 `on_done` 會立的旗標代替（立旗標的提交），再查 `e_hallway` 進候選、`l_drone_nest` 得知與走到。

## 3A 引擎（交給 cpp-feature）

- 目標：新功能 `engine/src/features/series/`；委託系列能在中間人那裡接到、做完寫旗標；生活系列綁得到建角時那一位。
- 規格出處：本檔「二、格式」；SERIES 第 1～4、8、11 節。
- 可以改的路徑：
  - `engine/src/features/series/`（新）
  - `engine/src/features/index.ts`（加一行；排在 quest、fixer、leads、director 之後；**和 0cs-1A、2A、4A 錯開**）
  - `engine/src/features/creation/lifepath.ts`（`RESULT_KEYS` 加 `series`，提交時變成 `series_start`；**0cs-2A 之後**）
  - `engine/src/features/quest/check.ts` 239（委託的 `series` 可以是任務線或 `series` 內容的 id；**等 0cr 交回**）
  - `engine/data/schemas/series.json`（新）、`engine/data/schemas/commission.json`（補 `series` 欄，ref 指 `series` 或 `quest`）、`engine/data/schemas/index.ts`
  - `engine/tests/features/0cs-3-series.test.ts`（新）、`engine/tests/pending/0cs-3-series.test.ts`
- 可以用的介面：`fixer.offers`（`features/fixer/board.ts` 18）、`npcs.topics`（npcs 的話題掛點）、`director.bind`（`features/director/run.ts` 宣告）、`activity.end`、`report.after`、條件 `quest`、`lead`。
- 不可以做的事：不 import 別的功能；不改 fixer、npcs、director、commission（`where.commission` 那一行除外，要先問總指揮）；不讓系列擋或放行任何內容（SERIES 第 1 節）；不做 AI 指引（Agent 模式在 roadmap）；不改 `ui/`。
- 驗收（開工前寫成 `engine/tests/pending/0cs-3-series.test.ts`）：
  1. fixture：一個委託系列（中間人發出兩件、一條線索、一件事件，照「帳本」）。好感不夠時中間人的板子沒有它；夠了出現；接下、做完，`on_done` 的旗標立了；下一件出現在板子上；失敗套 `on_fail`；撤退不套。
  2. `issuer.npc`：那位 NPC 的互動選單有「接下」，接下開得起委託。
  3. `seriesLog`：還沒可見不列；第一個成員開始後可見；成員狀態（任務、委託、事件看過、線索得知）對；`done_when` 成立收進已完成。
  4. 故事系列：每條 fixture 任務線自動是一個系列，成員含 `series` 等於它的委託。
  5. 生活系列：建角選一條帶 `series` 的家人，開局 `bound` 是那位 NPC；那組的事件出現時 `$a` 是他；沒綁的系列的事件不出現。
  6. 命名空間警告：成員寫了別的系列的 `s:` 旗標給警告、不擋載入。
  7. 存檔來回、回退一步一致；不變式（3675～3676）：系列不改變任何成員能不能出現（同一個狀態，裝與不裝 series，導演的候選相同，委託成員除外）。

## 3E 編輯器與檢查工具（交給 cpp-feature；3A 之後）

- 目標：SERIES 第 9 節。
- 可以改的路徑：`engine/src/studio/`（系列的成員清單、依系列列出旗標讀寫、讀了沒人寫／寫了沒人讀、引用不存在的成員；匯出一個系列成世界包的一部分：系列本身＋成員的內容）、`engine/tests/studio/0cs-3-series-studio.test.ts`。
- 不可以做的事：不改 `ui/`（畫面是 3D）；不改功能。
- 驗收：用正式包（重建之後），`iou` 系列列出 `s:iou:*` 的讀寫，沒有孤兒旗標；匯出的包疊在規則包與基本世界上檢查 0 個錯誤（見「介面（0cs 第 0 波定）」第 7 點；已寫在 `engine/tests/pending/0cs-3-series.pack.test.ts` 的「3E」那一組）。

## 3B 轉換器與設計書（交給 cpp-data）

- 可以改的路徑：
  - `docs/systems/SERIES.md`：第 4 節照「二、格式」寫定（`issuer`、`on_done`、`on_fail`、`bind`、故事系列推出來）；4.1 改成「轉換器寫全名，引擎檢查」；第 8 節系列頁已接；第 2 節委託成員「發出的路」。
  - `docs/systems/DATA.md`：1.2 加 `series`；1.2.1「任務」那一列加 `series`；第 337 行拿掉「系列」；新增 **第 20 節「系列」**；14.1 補一句「資料裡寫了同 id 的 series 以資料為準」；第 9 節委託的 `series` 欄。
  - `docs/systems/CHARACTER.md` 第 3 節、`docs/content/LIFEPATH.md` 18：「一條生活系列的開頭」寫成結果欄位 `series`。
  - `docs/art/UI.md` 15.2.2、15.2.3：拿掉「之後」；系列資料夾的說明。
  - `tools/import/series.py`（新）：讀 COMMISSION_TEMPLATES 的「委託系列的範例」：
    - 成員表 → `out/series.json`；
    - 委託參數表 → `commission`（借 `lib/q_embed.py` 的 `build_commission` 或照它的輸出格式；`series` 欄寫系列 id）；
    - 事件表 → `event`（範圍、觸發點、where 照「在哪」；選項照表；旗標寫全名 `s:<系列>:`）；
    - 線索表 → 交給 0cs-2B 的 `leads.py`（`series` 欄），或在這裡輸出 `out/lead.series.json` 再由 `leads.py` 合併（兩張單先講好，**不要兩個轉換器寫同一個 `out/lead.json`**）。
    - 系列的 `tags` 抄到每個成員。
    - 生活系列：讀 `docs/content/LIFE_SERIES.md`（新，3C 寫）。
  - `tools/import/lifepath.py`：認 `series` 結果。
  - `tools/import/build_all.py` STEPS：`('series.py', [])` 排在 `quests.py`、`leads.py` 之後、`lifepath.py` 之前。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`；QUESTS.md 等 0cr。

## 3C 內容（cpp-data；生活系列的文字可交 general-purpose 指定 sonnet）

- 8 個委託系列：補表裡沒寫的（每件委託的報酬欄照 FIXER、地圖 id 查得到、事件的觸發點寫成引擎認得的）；`issuer` 填中間人的 id（阿蓮、夢露……對到 `fixer` 內容）；`understudy` 的Ａ子見總覽「要使用者決定的事」第 5 項（建議：在無燈海做好之前改由一位中間人代發，劇情上是Ａ子託人帶話；或整組標「等 0cl 決定 9」先不進包）。
- 生活系列（新文件 `docs/content/LIFE_SERIES.md`）：**家人一組、舊情一組**（量見總覽第 10 項；建議每組 4 件事件，分兩段，`bind: { role: a }`，事件放在 `home` 與 `street` 範圍，用 `npc_life` 的近況接續；結局寫 `s:<系列>:` 旗標）。生命軌跡有 `npc` 的 6 條加 `series`（家人 3 條指家人那組、舊情 3 條指舊情那組）。
- 內容規則：所有角色是成年人；沒有血腥、沒有懷孕；文字照 NPCS 第 1 節。
- 可以改的路徑：`docs/content/COMMISSION_TEMPLATES.md` 2634～2960、`docs/content/LIFE_SERIES.md`（新）、`docs/content/LIFEPATH.md` 第 2、6 節（家人、舊情）。
- 不可以做的事：不改 `engine/`；不改既有任務線的寫法。

## 3D 介面（交給 cpp-ui；排隊用 engine.ts）

- 可以改的路徑：`ui/src/stores/engine.ts`（`series` 區段：`log`）、`ui/src/dialogs/MemoDialog.vue`（見總覽第 9 項：建議「任務」頁照系列分組，故事系列就是現在的一條線一組，多出委託系列、生活系列；**和 0cs-2D、4D 同檔，排隊**）、`ui/src/screens/WorldEditorScreen.vue` 與 `ui/src/components/editor/`（「任務」底下的系列資料夾、成員清單、3E 的旗標讀寫面板、匯出一個系列）。
- 不可以做的事：不改引擎；不加測試用頁面。
- 驗收：元件測試：備忘錄的系列分組、成員狀態；編輯器打開 `iou` 看到 5 個成員與旗標讀寫。

## 整張的驗收（基於實際遊戲；讀正式包）

已經寫成 `engine/tests/pending/0cs-3-series.pack.test.ts`（目前會失敗；packGame，輔助在 `engine/tests/pending/fixtures/0cs-pack.ts`；重建前用 `CPP_0CS_PACK`；做完搬到 `engine/tests/features/0cs-3-series.pack.test.ts`；3E 的兩項也在這一份，3E 做完可以拆到 `engine/tests/studio/0cs-3-series-studio.test.ts`）：

1. 正式包有 8 個委託系列、2 個生活系列；26 件 `c_*` 委託、9 件 `e_*` 事件、8 條 `l_*` 線索都在，`series` 都對；每條任務線在 `seriesLog` 是一組。
2. 開新遊戲，把和阿蓮的好感調到 20（用好感的效果，不直接改狀態），走進阿蓮的店：板子上有 `c_collect`；接下、做完 → `s:iou:collect_done`；`e_hallway` 進得了候選；`l_drone_nest` 在條件成立後得知、走到那一格。
3. 建角選 `lp_family_near`（帶家人的生活系列）：開局綁了那位家人；家人那組的第一件事件出現時 `$a` 是他。
4. 關掉一個系列的標籤，那組的成員都不出現（事件不進候選、委託不在板子上）。
5. 存檔、讀檔，`seriesLog` 一樣。

## 完成時回報

改了哪些檔、測試結果、遇到的規格問題；正式包要總指揮重建。不變式寫「(待編號)」。
