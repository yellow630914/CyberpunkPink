# 0cs-2：線索、線索池與線索事件（`lead`、`lead_rule`）

- 總覽：`dev/work/0cs-editor-seven.md`。
- 來源：使用者 2026-12-10 裁決；PLAN 3.1；DATA 1.2.1 第 337 行；UI 15.2.2「任務」表的「線索池與線索事件」。
- 拆成四張子單：**2A 引擎**（cpp-feature）→ **2B 轉換器與設計書**（cpp-data）→ **2C 內容**（cpp-data，或 general-purpose 指定 sonnet 寫文字、cpp-data 轉）→ **2D 介面**（cpp-ui，排隊用 engine.ts）。
- 依賴：0cs-1A 先交（`features/index.ts` 錯開；線索的條件可能讀大事）。2A 會改 `features/director/`，和 0cs-3A 錯開（2A 先）。2C 改 EVENTS_CITY.md，排在 0cs-1C 之後。
- 最高準則：不審核、不處理玩家匯入的任何東西。所有角色都是成年人；沒有血腥、沒有懷孕。

## 一、盤點

**設計書的定義**（[SERIES](../../docs/systems/SERIES.md) 第 5 節）

- 5.1 線索的欄位：`points_to`、`where`、`hint`、`truth`、`source`、`expires`、`series`。
- 5.2 線索池：每區一個，第一次進那一區時擲；每週一換批；6 格、約三成空著；隨機格的種類是線索事件、藏東西、不該在那裡的人、小委託、流動攤販；系列的線索不佔格。
- 5.3 得知的方式：牆報、中間人、打聽、線人、讀橋、踩點、事件結果、AI（AI 指引在 Agent 模式，roadmap）；動態牆與閒話不算得知；`rumor` 之後改成先揭線索。
- 5.4 線索事件：放在地圖上一格，走到才觸發。
- 第 8 節：備忘錄的「線索」頁「等引擎有視圖再接」。第 9 節：編輯器與檢查。

**引擎缺什麼**

| 項目 | 現況 |
|---|---|
| 內容種類 | 沒有 `lead`、`lead_rule` |
| 效果 `clue` | **沒有人註冊，但已經有人在用**：`features/home/shopModel.ts`（店面每週 `{ kind:'clue', from:'shop' }`；正式包的 `shop_kind` bar、clinic、doll、workshop）、`features/away/model.ts`（外出的工作帶回 `{ kind:'clue', from:'away' }`）、`features/idol/model.ts`（`ask: { effects: ['clue','rumor'] }`）。現在這些都落空 |
| 效果 `rumor` | `features/director/rumor.ts`：沒寫 text 從 buzzView 挑一句。正式包 53 件事件用 `rumor` 沒寫 text（124 件寫了） |
| 生命軌跡 | `features/creation/lifepath.ts` 的 `CLUE_EFFECT = 'rumor'`：`result.clue` 變成一句傳聞，不是線索 |
| 打聽 | 自由行動 `rumor`（`engine/data/rules/actions.json` 52～67）只有 `hint_note`「一則情報（程式預取的資料）」，沒有效果 |
| 線人 | `features/channel/weekly.ts` 線人每週帶素材（報告 `channel.source`），沒有線索 |
| 牆報 | `features/quest/views.ts` 的 `boardPosts` 只有任務 |
| 地圖 | 沒有線索的標記，也沒有「走到那一格就觸發」 |
| 視圖、編輯器 | 沒有；備忘錄沒有「線索」頁 |

**在等它的內容**

- 店面 4 種、外出的工作 2 種、偶像的「打聽」的 `clue` 效果（現在落空）。
- 生命軌跡：`lp_hive_tower_nine`、`lp_under_radio_names` 的 `result.clue`（現在變成一句傳聞）；[LIFEPATH](../../docs/content/LIFEPATH.md) 18：「那件事」六條的線索還沒寫。
- [QUESTS](../../docs/content/QUESTS.md) 980：`pth_performer` 3a 的線索「下一季的回收名單」。
- [COMMISSION_TEMPLATES](../../docs/content/COMMISSION_TEMPLATES.md) 2634～2960：8 個委託系列的線索表（`l_*`），歸 0cs-3。
- [SITES](../../docs/world/SITES.md) 16：`club_bar` 的功能有「情報（打聽）」。

**轉換器**：沒有。**內容**：隨機線索一筆都沒寫。

## 二、格式（2A 實作、2B 寫進 DATA）

內容種類 `lead`（owner `leads`，不可蓋）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | `l_` 開頭 |
| `hint` | 是 | 玩家得知時看到的一句（≤ 60 字） |
| `kind` | 是 | **收束成三種**（SERIES 5.2 的五種歸併，見總覽「要使用者決定的事」第 3 項）：`event`（線索事件：不該在那裡的人、小委託、流動攤販都寫成一件事件）、`stash`（藏東西：走到就拿到）、`info`（只是知道：得知時就套效果） |
| `event` | `kind: event` 時必填 | 事件 id；那件事件的 `triggers` 要有 `lead` |
| `effects` | `stash`、`info` 必填 | 走到（stash）或得知（info）時套的效果 |
| `where` | 否 | `{ district?, block?, cell?: [x,y] }`。沒寫 `cell` 時引擎在那一區（或那一塊）照固定亂數挑一格可以走的空格 |
| `truth` | 否 | 給系列與檢查工具看的一句「真相」（玩家看不到） |
| `source` | 否 | 預設的得知管道（`board`、`fixer`、`ask`、`informant`、`bridge`、`scout`、`event`）；隨機池照 `lead_rule` 的比例分 |
| `expires` | 否 | 得知後幾天過期（預設：隨機池的到下一批；系列的不過期） |
| `series` | 否 | 屬於哪個系列（0cs-3）；寫了就不進隨機池 |
| `random` | 否 | `true`：進隨機池（要寫 `where.district`） |
| `weight` | 否 | 隨機池的權重（預設 1） |
| `requires` | 否 | 條件；不成立就不進池、不能得知 |
| `on_known`、`on_found`、`on_expire` | 否 | 得知、走到（或事件結束）、過期時的效果 |
| `tags` | 否 | 內容篩選；被關掉的不進池 |

規則表 `lead_rule`（owner `leads`，可蓋，id `default`）：`cells`（6）、`empty_pct`（30）、`board_pct`（牆報公開的比例，40）、`fixer_price`（中間人一條的價錢）、`ask_per_day`（打聽每天一次）、`informant_pct`（線人每週帶一條的機率）、`bridge_pct`（讀橋：打贏之後拿到一條的機率）、`expire_note`（過期時寫不寫一句近況）。

**狀態** `state.ext.leads`：`{ known: { [id]: { at, from } }, done: { [id]: at }, gone: { [id]: at }, asked: 日 }`。**線索池不存**：`poolOf(k, state, district, week)` 是純函式（`hash32(種子, 'lead_pool', 區, 週序)`），同一個狀態同一份池；「第一次進那一區時擲」對玩家的效果相同（見總覽「要使用者決定的事」第 3 項）。系列的線索不佔格，由系列的效果揭開。

**得知的管道**（每一條都要在實際遊戲走得到）：

| 管道 | 做法 |
|---|---|
| 牆報 | `leadBoard(k, state, place)` 列這一區這一批 `source: board` 的線索；讀了算得知（報告 `lead.read`，`Game` 經一個行動提交；介面 2D） |
| 中間人 | 中間人那一格的設施用途 `lead.buy`（`k.grid.usesOf`），花 `fixer_price` 得知一條這一區這一批 `source: fixer` 的線索 |
| 打聽 | 自由行動 `rumor` 成功：在 `engine/data/rules/actions.json` 的 `rumor` 加 `hint.success: [{ kind: 'clue', from: 'ask' }]`；每天一次（`asked`） |
| 線人 | 聽 `report.after` 的 `channel.source`（線人帶素材那一份），擲 `informant_pct` 得知一條（不改 channel） |
| 讀橋 | 聽 `report.after` 的 `battle.end`（我方贏、對手是人），擲 `bridge_pct` 得知一條（近似 SERIES 5.3 的讀橋；見總覽第 4 項） |
| 踩點 | 委託的踩點（FIXER 第 2 節②）已有 `scout_reveal`；這張不改，只在 SERIES 5.3 寫「踩點揭的是委託的情報，不是線索池」 |
| 事件結果、店面、外出、偶像 | 註冊效果 `clue { from?, district?, lead? }`：寫了 `lead` 就揭那一條；沒寫就從那一區（預設所在的區）這一批還沒得知的挑一條（固定亂數）；沒有可揭的就退回成一則傳聞（用登錄表跑 `rumor`，沒有就一句「沒什麼新消息。」） |
| `rumor` 先揭線索 | director 宣告掛鉤 `director.rumor`（`{ state, ctx } → { changes, text } | void`，宣告並問）；`rumor.ts` 沒寫 text 時先問，有人答就用答案；leads 回答（同上「沒寫 lead」的挑法） |
| 生命軌跡 | `features/creation/lifepath.ts` 的 `result.clue` 加選填 `lead`：寫了而且 `k.effects.has('clue')` 時變成 `{ kind:'clue', lead }`，否則照舊變成 `rumor` |
| 走進那一格 | `k.grid.onEnter`：踩到這一批的線索那一格（得知與否都算），`event` 種類回 `event_seed { id }` 的變更加觸發點 `lead`（`where: { lead, district, block }`），`stash` 套效果；記 `done` |

**動態牆**（[MEDIA](../../docs/systems/MEDIA.md) 13.2 那一列「池子裡公開的線索也列在這裡」）：leads 回答 `social.feed`，所在那一區這一批 `source: board` 的線索各一則城市傳聞（`as: 'rumor'`，文字是 `hint`）；**不算得知**（SERIES 5.3）。

**觸發點 `lead`**：2A 在 `engine/data/rules/event_scopes.json` 的街頭範圍（`street`；查正式包實際用的範圍 id）加 `lead: 0`。機率 0，只有被 `event_seed` 的事件會放行（director 的 seed 略過機率、冷卻與每日上限）。

**條件** `lead { id, status }`：`status` 是 `known`、`done`、`gone`、`active`（已知、還沒做、沒過期）。

**視圖**：`leadLog(k, state)`（備忘錄：已知、做完、過期，各帶 hint、區、剩幾天、系列）；`leadMarkers(k, state, block)`（地圖標記：這一塊已知的線索那一格）。

## 介面（0cs 第 0 波定）

0cs 第 0 波（cpp-architect）照這一節寫好兩份 pending 測試：`engine/tests/pending/0cs-2-leads.test.ts`（2A，假資料）與 `engine/tests/pending/0cs-2-leads.pack.test.ts`（整張的驗收，讀正式包；共用輔助 `engine/tests/pending/fixtures/0cs-pack.ts`）。和「二、格式」寫得不一樣或沒寫到的地方，以這一節為準。

1. **功能與測試**：`leadsFeature`（id `leads`），2A 加進 `features/index.ts`；世界的測試用 `makeWorldGame`（不再另外裝）；生命軌跡那一項用 `makeGame({ scenario: 'beforeCreation' })` 自己列功能（那裡會明寫 `leadsFeature`）。
2. **對外**（`features/leads` 匯出）：
   - `poolOf(k, state, district, week?)` → `Array<{ lead: string | null, place: { block, cell: [x, y] } | null }>`，長度是 `lead_rule.cells`；`week` 預設現在這一週（核心的 `weekNumberOf`）；空格是 `{ lead: null, place: null }`；`done`、`gone` 的線索不進池；格子是那一區（`where.block` 寫了就那一塊）裡走得到的一格。
   - `leadBoard(k, state, { district })` → `Array<{ id, hint }>`：這一區這一批 `source: board`、還沒得知的。
   - `readLeadDraft(k, state, id)` → 報告 `lead.read`（得知那一條，`from: 'board'`）；不在牆報上丟 `ActionBlocked`。
   - `buyLeadDraft(k, state)` → 報告（用途 id `lead.buy`）：扣 `fixer_price`（付法照 arena 的報名費：先帳戶、不夠用現金），得知這一區這一批一條 `source: fixer` 的（`from: 'fixer'`）；錢不夠、沒得買丟 `ActionBlocked`，用途的 `block` 寫原因。
   - `leadLog(k, state)` → `{ known: LeadRow[], done: LeadRow[], gone: LeadRow[] }`，`LeadRow = { id, hint, district, days_left, series, from }`（沒有的是 `null`）。
   - `leadMarkers(k, state, block)` → `Array<{ lead, cell: [x, y], hint }>`：這一塊已知、還沒做、沒過期的。
   - `readLeads(state)` → `{ known: { [id]: { at, from } }, done: { [id]: at }, gone: { [id]: at }, asked: 日 | null }`；壞的或沒有的 ext 是 `{ known: {}, done: {}, gone: {}, asked: null }`。
3. **得知的管道**（和「二、格式」的表不同的地方）：
   - 打聽：`engine/data/rules/actions.json` 的 `rumor` 加 `hint.success: [{ kind: 'clue', from: 'ask' }]`；`from: 'ask'` 每天一次（`asked` 記今天），其他 `from` 不限次數。
   - 線人：`report.after` 看 `channel.weekly` 的報告裡 **tag 是 `channel.source` 的那一拍**（`channel.source` 是時間軸的 tag，不是報告的 action）；擲 `informant_pct`。
   - 讀橋：**用 `k.battle.onEnd`**，不用 `report.after` 的 `battle.end`：`battle.end` 那一份報告的變更裡有 `{ op: 'battle', state: null }`，`report.after` 看到的時候戰鬥狀態已經清掉，分不出對手有沒有橋；`onEnd` 拿得到整場戰鬥，回的變更也一樣落在 `battle.end` 那一份報告上。條件：`outcome` 是 `win`、現實戰、敵方有人沒有 `unbridged` 標籤而且感載上限大於 0 → 擲 `bridge_pct`，回 `{ changes }` 得知一條。測試用公開的 `k.battle.endExtras(ctx)` 問。
   - 中間人與酒吧：設施種類的 `functions` 有 **`info`**（正式包已經有 8 種：`black_market`、`bathhouse`、`diner`、`club_bar`、`doll_house`、`casino`、`fixer_shop`、`notice_board`；工單寫的 `intel` 不存在）就開 `lead.buy`。2C 那一條「決定哪幾種設施寫 `intel`」改成「確認 `info` 的那幾種要不要都賣線索」。
   - 效果 `clue { from?, district?, lead? }`：查不到的 `lead` 是錯誤；沒有可揭的退回一則傳聞（不報錯、沒有新的已知）。
   - `director.rumor`：`{ state, ctx } → { changes, text } | void`；leads 有可揭的才回答。
4. **走到那一格**：`k.grid.onEnter`；`event` 種類：`event_seed { id }` 加觸發點 `{ point: 'lead', where: { lead, district, block } }`，事件在那一回合開起來；`stash` 套效果；得知與否都算；記 `done`，標記消失。街頭範圍的 `lead: 0`（測試在自己的假資料裡覆寫 `street` 範圍）。
5. **過期**：隨機池的線索在下一個週一 06:00（換批）已知、沒做的變 `gone`（從 `known` 拿掉）；寫了 `expires` 的照天數；`gone`、`done` 的之後每一週都不再進池。條件 `lead { id, status }` 的 `gone` 跟著成立。
6. **動態牆**：回答 `social.feed`，`source: 'rumor'`、字是 `hint`；**不算得知**（`leadLog` 不變）。
7. **測試的近似**（照驗收的意思）：「系列的線索不佔格」在 2A 時系列還沒有，用「沒寫 `random` 的不進池」驗；整張驗收 4「店面過一週、外出結束」用效果 `clue { from: 'shop' }`、`{ from: 'away' }` 的路徑驗（正式包的 `shop_kind` 與 `away_job` 有寫 `clue` 的資料另外列）；整張驗收 3 買線索要的錢用一份測試提交的 `cred` 變更加（不直接改狀態）。

## 2A 引擎（交給 cpp-feature）

- 目標：新功能 `engine/src/features/leads/`；`clue` 效果終於有人接；打聽、線人、讀橋、中間人、牆報、走到那一格都能得知或觸發線索。
- 規格出處：本檔「二、格式」；SERIES 第 5 節。
- 可以改的路徑：
  - `engine/src/features/leads/`（新）
  - `engine/src/features/index.ts`（加一行；**和 0cs-1A、3A、4A 錯開**）
  - `engine/src/features/director/rumor.ts`（只加 `director.rumor` 的宣告與先問一次）
  - `engine/src/features/creation/lifepath.ts`（`result.clue.lead`；`CLUE_KEYS` 加 `lead`）
  - `engine/data/rules/actions.json`（`rumor` 的 `hint.success`）、`engine/data/rules/event_scopes.json`（街頭範圍加 `lead: 0`）、`engine/data/rules/lead_rules.json`（新）
  - `engine/data/schemas/lead.json`、`engine/data/schemas/lead_rule.json`（新）、`engine/data/schemas/index.ts`
  - `engine/tests/features/0cs-2-leads.test.ts`（新）、`engine/tests/pending/0cs-2-leads.test.ts`
- 可以用的介面：`k.grid.onEnter`、`k.grid.usesOf`（`engine/src/core/grid/registry.ts` 83～101）、`k.hooks.on('report.after')`（回 `ReportDraft[]`）、`k.effects.register`、`k.conditions.register`、`event_seed`（`features/director/seed.ts`，只經登錄表用）、`hash32`。
- 不可以做的事：不 import 別的功能（director、creation 只改自己的檔裡那幾行）；不改 `features/quest/`、`features/channel/`、`features/home/`、`features/away/`、`features/idol/`（它們已經在用 `clue`，接上就好）；不改 `core/`；不改 `ui/`；不寫線索的內容。
- 驗收（開工前寫成 `engine/tests/pending/0cs-2-leads.test.ts`）：
  1. fixture：一區 8 條隨機線索。同一週同一個狀態 `poolOf` 一樣；6 格裡空著的比例接近 `empty_pct`（跑 200 週統計）；過週一換批。
  2. 走進線索那一格：`event` 種類的事件在那一回合開起來（事件視窗是那件事件）；`stash` 套了效果；兩種都記 `done`、標記消失。
  3. 打聽成功得知一條、同一天第二次不給；`clue {}` 揭這一區的；`clue { lead }` 揭指定的；沒有可揭的退回傳聞。
  4. `rumor` 沒寫 text：有可揭的線索時揭線索，沒有時照舊挑 buzz（現有的 director 測試不變）。
  5. 線人（`channel.weekly` 報告裡 `channel.source` 那一拍）、讀橋（`k.battle.onEnd`，贏）照機率給；中間人用途扣錢、得知一條（見「介面（0cs 第 0 波定）」第 3 點）。
  6. 動態牆：`feedView` 有這一區公開的線索，讀了動態牆之後 `leadLog` 沒有變（不算得知）。
  7. 生命軌跡 `result.clue.lead`：建角提交後那條已知。
  8. 存檔來回、回退一步一致；不變式（3665～3667）：`done` 的線索不會再出現在池裡；系列的線索不佔格。

## 2B 轉換器與設計書（交給 cpp-data）

- 可以改的路徑：
  - `docs/systems/SERIES.md` 第 5 節：照「二、格式」寫定（種類收束、池是純函式、各管道的做法、讀橋與踩點的近似）；第 8 節「線索頁」改成已接。
  - `docs/systems/DATA.md`：1.2 加 `lead`、`lead_rule`；1.2.1「任務 `quests`」那一列加 `lead`（`lead_rule` 歸規則表）；第 337 行那句拿掉「線索池與線索事件」；新增 **第 19 節「線索」**。
  - `docs/systems/EVENTS.md`：觸發點表加 `lead`；效果表加 `clue` 的參數。
  - `docs/systems/MEDIA.md` 13.2：「城市傳聞」那一列的「做好之後」改成已接。
  - `docs/content/LIFEPATH.md`：`result.clue` 多 `lead` 的說明。
  - `docs/art/UI.md` 15.2.2：拿掉「之後（高優先）」；3.x 備忘錄加「線索」分頁的說明（和 0cs-3 的「系列」分頁同一段，誰先做誰寫）。
  - `docs/content/LEADS.md`（新）：隨機線索的表（一區一節）。
  - `tools/import/leads.py`（新）：讀 `docs/content/LEADS.md` 與 COMMISSION_TEMPLATES 的線索表（`l_*`，系列的線索）→ `tools/import/out/lead.json`。
  - `tools/import/lifepath.py`：`clue` 多收 `lead`（LIFEPATH 的寫法照 2C；**0cs-3B 也改這個檔，2B 先**）。
  - `tools/import/build_all.py` STEPS：加 `('leads.py', [])`，排在 `events.py` 之後（要查事件 id）。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`；不改 `engine/packs/`。

## 2C 內容（cpp-data；文字可以交給 general-purpose 指定 sonnet 寫，cpp-data 轉與驗）

- 隨機線索：**每區 6 條**（8 區共 48 條）：4 條 `event`（指到那一區**現有的**街頭事件，在 EVENTS_CITY 那幾件的 `triggers` 加 `lead`；挑沒有用 `$faction` 之類觸發點代號的事件），2 條 `stash`（小額的錢、零件、一次性的道具，數字照 TRADE 的小額）。照收束規則：先指現有事件，不新寫事件。
- 生命軌跡：「那件事」六條（`lp_inc_*`）各一條線索（LIFEPATH 18：「指到世界裡真的有的東西，不為了湊數編」；指不到就不寫，列給總指揮）；`lp_hive_tower_nine`、`lp_under_radio_names` 的 clue 加 `lead`。
- `pth_performer` 3a「下一季的回收名單」（QUESTS 980）：寫成一條 `info` 線索，任務點效果改成 `clue { lead }`（**QUESTS.md 等 0cr 交回**）。
- `club_bar`（SITES 16）的「情報」：設施種類加 `lead.buy` 的用途，或只在 SITES 16 寫「中間人與酒吧都賣線索」（2A 的用途看設施的 `functions` 有 `intel` 就開；2C 決定哪幾種設施寫 `intel`）。
- 可以改的路徑：`docs/content/LEADS.md`、`docs/content/EVENTS_CITY.md`（`triggers` 加 `lead`；**排在 0cs-1C 之後**）、`docs/content/LIFEPATH.md` 第 3 節、`docs/world/SITES.md` 16、`docs/content/QUESTS.md`（等 0cr）。
- 不可以做的事：不改事件的文字；不新寫事件；不改 `engine/`。

## 2D 介面（交給 cpp-ui；排隊用 engine.ts）

- 可以改的路徑：`ui/src/stores/engine.ts`（`leads` 區段：`log`、`markers`、`board`、`read`、`buy`）、`ui/src/dialogs/MemoDialog.vue`（加「線索」分頁；**和 0cs-3D、4D 同一個檔，排隊**）、`ui/src/components/GridMap.vue`（線索的標記）、`ui/src/dialogs/BoardDialog.vue`（線索的貼文，點了讀）。
- 不可以做的事：不改引擎；不加測試用頁面。
- 驗收：元件測試：備忘錄的線索分頁列出已知、做完、過期；地圖上有標記；牆報點了之後變成已知。

## 整張的驗收（基於實際遊戲；讀正式包）

已經寫成 `engine/tests/pending/0cs-2-leads.pack.test.ts`（目前會失敗；packGame，輔助在 `engine/tests/pending/fixtures/0cs-pack.ts`；重建前用 `CPP_0CS_PACK`；做完搬到 `engine/tests/features/0cs-2-leads.pack.test.ts`）：

1. 正式包有 48 條以上的隨機線索，每區至少 6 條；`event` 種類指到的事件都在、都有觸發點 `lead`、`scope` 的範圍有 `lead`。
2. 開新遊戲，走到歌舞伎 42 番的一塊街區：這一週的池有線索；讀牆報得知一條；`leadMarkers` 有它；走到那一格，它指的事件真的開起來（事件視窗的 id 對）。
3. 在酒吧或中間人那一格買一條；自由行動打聽成功得知一條。
4. 店面（bar）過一週、外出的工作（stakeout）結束：`clue` 真的揭了線索（不是落空）。
5. 建角選 `lp_hive_tower_nine`：開局那條線索已知、在備忘錄的 `leadLog` 裡。
6. 過週一：沒做的隨機線索過期（`gone`），新的一批出現。

## 完成時回報

改了哪些檔、測試結果、遇到的規格問題；正式包要總指揮重建。不變式寫「(待編號)」。

## 2B 交回：2A 要對齊、3 要決定的

- 2A 的 `lead.json` 欄位表：`name` 必填、`where.cell` 是 `[x, y]` 整數、`random` 布林、`weight` 數字、`expires` 正整數；`source` 七個值、`hint` ≤ 60 字、id `l_` 開頭；`lifepath_entry.json` 的 `clue` 要允許 `lead`；`lead_rule` 預設以 2A 為準。
- 隨機線索的 `random: true` 與 `where.district` 由 LEADS.md 第 2 節的節標題決定，不是欄。
- COMMISSION_TEMPLATES 的 8 張系列線索表（`l_*`）沒有 `kind`、`name`，2B 沒轉，歸 0cs-3 決定。
- 2C 交回：每區 4 條事件線索、2 條 stash，蜂巢與地下層各多 1 條 info（生命軌跡用）；共 50 條。缺口（酒吧／中間人的店室內買不到、事件時段不合照記 done）交 0cs-2A2。生命軌跡「那件事」六條（`lp_inc_*`）與 `pth_performer` 3a 還沒接。
