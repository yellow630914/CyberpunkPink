# 0cs-1：城市的大事（`city_event`）

- 總覽：`dev/work/0cs-editor-seven.md`（七項的順序、撞檔、要使用者決定的事）。
- 來源：使用者 2026-12-10 裁決（收尾階段所有內容都要現在可用；編輯器裡引擎沒有種類的七項一起做）；PLAN 3.1 roadmap 那一列；DATA 1.2.1 第 337 行；UI 15.2.2「世界」表的「城市的大事」。
- 拆成四張子單：**1A 引擎**（cpp-feature）→ **1B 轉換器與設計書**（cpp-data）→ **1C 內容**（cpp-data）→ **1D 介面**（cpp-ui，排隊用 `ui/src/stores/engine.ts`）。1B 可以和 1A 同時開工（先寫資料表與轉換器，欄位表由 1A 交）；1C 等 1A、1B 交回；1D 等 1A 交回。
- 最高準則：不審核、不處理玩家匯入的任何東西。這張只碰我們自己的設計書與資料。所有角色都是成年人；沒有血腥、沒有懷孕。

## 一、盤點

**設計書的定義**

- [LIFE](../../docs/world/LIFE.md) 8.2：13 件城市的大事（新年參拜、緋夜祭、理事會年會、櫻祭與戰姬大公演、契約季、淹水、夏祭、停戰紀念日、假面夜、串珠夜、海岸小姐、畢業季、沙暴）。「怎麼觸發」寫任務進度，或勢力好感夠高；要先預告三天、持續幾天、改變區域狀態；「每一件大事都是一個系列裡的事件」。
- [EVENTS](../../docs/systems/EVENTS.md) 165：效果 `city_event` 的定義「先預告三天」。
- [DATA](../../docs/systems/DATA.md) 14.5：任務點的期限 `{ kind: 'city_event', event }`、條件 `city_event` 轉成 `{ kind:'city_event', event }`。**DATA 沒有大事本身的欄位。**
- [OPINION](../../docs/systems/OPINION.md) 5.3：大事進行中，輿論戰翻城市事件卡時固定翻跟它有關的那一張。
- [DOWNTIME](../../docs/systems/DOWNTIME.md) 6.2：區域狀態有 `festival`、`flood`、`sandstorm`…；349 行：大事用區域狀態表現。174 行：勞軍團巡演（等 E10，不在這張）。
- [NPC_SYSTEM](../../docs/systems/NPC_SYSTEM.md) 91：契約季時名單事件機率 ×2，讀旗標 `city_event:contract_season`（`engine/src/features/npcs/lifeRules.ts` 已經接好）；272：假面夜認人 −4。
- [TRADE](../../docs/systems/TRADE.md) 28：同人攤只在緋夜祭時有。

**引擎缺什麼**

| 項目 | 現況 |
|---|---|
| 內容種類 | 沒有 `city_event`。`features/quest/check.ts` 已預留（W30 警告「沒有人定義城市大事」）；`features/quest/deadline.ts` 問 `k.conditions.kinds().includes('city_event')` 與 `k.content.hasKind('city_event')`；`features/quest/run.ts` 855～945 已經寫好大事開始時記期限的時鐘 |
| 條件 | 沒有 `city_event`（`deadline.ts` 以 `{ kind:'city_event', event }` 問「在不在發生」） |
| 效果 | 沒有 `city_event`（EVENTS 165 寫了） |
| 推進 | 沒有人立旗標 `city_event:<id>`，也沒有人加 `source: 'city'` 的區域狀態（核心的效果 `district_state` 收 `source`，`core/rules/district.ts` 975） |
| 輿論戰 | `features/opinion/run.ts` 的 `flipCity()` 每回合 `rng.pick(cityCatalog(k))`，不看大事 |
| 介面 | 沒有任何地方顯示「預告中」「進行中」的大事 |
| 編輯器 | 沒有欄位表（`engine/data/schemas/city_event.json`）；UI 15.2.2 標「之後」 |

**在等它的內容（正式包查證，2026-12-10）**

- 讀旗標 `city_event:<id>` 的 15 件事件**都開不了**（沒有東西立旗標）：`ev_ad_bond_k`、`ev_ad_am_mud`、`ev_ad_am_mud_bout`、`ev_ad_am_beads`、`ev_st_hive_armistice_vet`、`ev_st_hive_bead_night`、`ev_st_42_festival_block`、`ev_st_sakura_scalper`、`ev_st_crown_council_eve`、`ev_st_port_hiyosai`、`ev_st_glass_masque`、`ev_st_glass_pageant`、`ev_st_rust_sandstorm`、`si_wreck_signal`、`wk_rose_s1_storm`。
- 旗標裡出現的大事 id：`armistice`、`bead_night`、`council`、`hiyasai_eve`、`masquerade`、`miss_coast`、`sakura_fest`、`sandstorm`、`scarlet_night`、`summer_fest`。
- 任務：`pth_idol` 三個任務點讀 `sakura_fest` 與 `scarlet_night`；`nb_pudding_3` 讀 `scarlet_night`（[BOND_QUESTS](../../docs/content/BOND_QUESTS.md) 1097 決賽）。正式包**沒有**期限是 `kind: city_event`（轉換器已轉成旗標條件）。
- [QUESTS](../../docs/content/QUESTS.md) 寫了「觸發城市的大事」卻沒有效果可寫的：7180 `fc_tokko`、7429 `fc_rose`、7496 `fc_festival`、7667 `fc_doujin`、7890 `fc_banquet`（都寫「引擎沒有對應條件（原本：觸發城市的大事「X」）」）；1357 偶像 ⑤ 的期限；1953 伊萊莎線的「淹水」；6060 `rg_queen` 的「粉色的夜」。
- [EVENTS_CITY](../../docs/content/EVENTS_CITY.md)：9 件只用文字寫了「大事期間權重 ×N／不出現」、沒轉成 `weight_mods`：`ev_st_42_eden_chase`、`ev_st_sakura_town_fee`、`ev_st_sakura_shrine_ride`（新年參拜時不出現）、`ev_st_sakura_graduate`、`ev_st_crown_scan_gate`、`ev_st_port_salvage`、`ev_st_glass_wrong_invite`、`ev_st_glass_black_rose`、`si_hzk_master_count`；1381 吉祥物在假面夜 ×3；539 理事會年會「預告也立同一個旗標」；695「假面夜預告中 ×2」。
- [ADULT_EVENTS](../../docs/content/ADULT_EVENTS.md) 1213 用 `city_event:hiyasai_eve`；1783～1821 用 `bead_night`。
- [SITES](../../docs/world/SITES.md) 855：樂園島活動廣場（網內，等 0ct；不在這張）。

**轉換器**：`tools/import` 沒有大事的轉換器。`events.py` 已經把事件裡的 `city_event:<id>` 旗標原樣轉進去；`quests.py` 把期限轉成旗標條件。

**內容寫了沒**：13 件大事只有 LIFE 8.2 的一段說明，**沒有**預告天數以外的數字（持續天數、哪幾區、哪種區域狀態、冷卻、開始的條件）。`rg_queen` 的「粉色的夜」只有 QUESTS 6060 一句。要在 1C 補成資料表。

## 二、格式（1A 實作、1B 寫進 DATA）

內容種類 `city_event`（owner `cityevent`，不可蓋；一件大事一筆）：

| 欄位 | 必填 | 說明 |
|---|---|---|
| `id` | 是 | 小寫英數底線。**和現有旗標一致**：`new_year`、`scarlet_night`（緋夜祭）、`council`、`sakura_fest`、`contract_season`、`flood`、`summer_fest`、`armistice`、`masquerade`、`bead_night`、`miss_coast`、`graduation`、`sandstorm`、`pink_night`（粉色的夜）。`hiyasai_eve` 不是一件大事，是緋夜祭的預告（見下面「旗標」） |
| `name` | 是 | 玩家看得到的名字 |
| `text` | 是 | 一兩句，大事進行中顯示在主畫面與牆報 |
| `notice` | 否 | 預告的句子（預設「{name}再過 {days} 天。」） |
| `announce_days` | 否 | 預告幾天，0～14，預設 3（EVENTS 165） |
| `days` | 是 | 持續幾天：整數 1～14，或 `[最少, 最多]`（開始時照固定亂數擲） |
| `districts` | 否 | 哪幾區；沒寫是全城 |
| `states` | 否 | 進行中給那幾區加的區域狀態：`[{ state, district?, vars? }]`；引擎用核心的效果 `district_state`，`source: 'city'`，天數等於大事的天數 |
| `start` | 否 | 自己開始：`{ when?, chance?, every_days?, first_day?, cooldown_days? }`。`when` 是條件（核心條件或任何註冊的條件，例：`flag`、勢力好感、`quest`），每天 08:00 檢查一次；成立且擲中 `chance`（預設 1）就進入預告。`every_days`：固定週期（從第 `first_day` 天起每隔幾天進入預告一次；和 `when` 同時寫時兩個都要成立）。沒寫 `start` 的只能由效果開 |
| `cooldown_days` | 否 | 結束後幾天內不再開（預設 30；寫在 `start` 裡的優先） |
| `opinion_card` | 否 | 進行中輿論戰固定翻這一張城市事件卡（`city_card` 的 id） |
| `tags` | 否 | 內容篩選的標籤（照事件的標籤規則；被玩家關掉的大事不開始） |

**旗標**（寫在 `state.flags`，給現有事件、任務的 `flag` 條件讀；不加 `story:` 前綴，因為正式包讀的就是這個寫法）：

- 預告中：`city_event:<id>:soon`。
- 進行中：`city_event:<id>`。
- **緋夜祭的預告另外立 `city_event:hiyasai_eve`**（ADULT_EVENTS 1213、EVENTS_CITY 讀的就是它；hiyasai 就是緋夜祭）。做法：大事加選填欄位 `soon_flags: string[]`，預告期間多立這幾個旗標，進行中清掉。
- **理事會年會**（EVENTS_CITY 539「預告也立同一個旗標」）：`soon_flags: ['city_event:council']`。
- 結束時兩種都清掉。

**條件** `city_event { event, phase? }`：`phase` 是 `soon`（預告中）、`on`（進行中，預設）、`any`。`event` 可以是 id 或 id 陣列（任一個）。這是 `features/quest/deadline.ts` 已經在問的形狀。

**效果** `city_event { id, delay_days? }`：開始預告（`delay_days` 預設等於那件的 `announce_days`）。已經在預告或進行中、在冷卻中的，什麼都不做（note 寫原因）。內建專用（`ai: false`），AI 不能提。另有 `city_event { id, end: true }`（只給內建）：提早結束。

**狀態** `state.ext.cityevent`：`{ soon: { [id]: { at, starts } }, on: { [id]: { from, until } }, last: { [id]: 結束的日子 } }`（形狀照 `features/arena/model.ts` 的 `readArena` 寫唯讀版，壞的當空的）。

**推進**：`time.passed`（每天 08:00 的跨日，照 director 的 `dailyCrossings` 寫法，一次跨好幾天最多補 3 天）：
1. 預告到期的轉成進行中：立旗標、清 `:soon`、照 `states` 加區域狀態、照 `days` 擲天數。
2. 進行中到期的結束：清旗標。區域狀態自己到期，不另外清。
3. 沒在進行、沒在冷卻、寫了 `start` 的，檢查 `when`、擲 `chance`（`hash32(種子, 'city_event', id, 日)`，同一個狀態同一個結果）。
4. 報告 `cityevent.soon`、`cityevent.start`、`cityevent.end`（system 報告，照 `features/arena/settle.ts` 的 `announceDraft` 寫法），帶觸發點 `city_event`（`where: { event: id, phase }`），讓事件可以接「大事開始那天」。

**給別人的**：

- `cityEventsView(k, state)`：`[{ id, name, text, phase: 'soon'|'on', days_left, districts }]`，介面與牆報用。
- 回答 social 的掛鉤 `social.feed`：預告與開始各一則城市傳聞（`as: 'rumor'`，文字用 `notice`、`text`）。
- 輿論戰：**opinion 宣告新掛鉤** `opinion.city`（`{ state } → { card: string } | void`，「宣告並問」）；`flipCity()` 先問，有人答就翻那一張，沒有就照舊抽。cityevent 回答進行中的大事的 `opinion_card`（同時好幾件時照 id 排序取第一件）。這是 1A 唯一碰 opinion 的地方。
- 載入時：`city_event` 存在之後，quest 的 W30 警告自動消失（不改 quest）。

## 介面（0cs 第 0 波定）

0cs 第 0 波（cpp-architect）照這一節寫好兩份 pending 測試：`engine/tests/pending/0cs-1-city-events.test.ts`（1A，測試自帶的假資料）與 `engine/tests/pending/0cs-1-city-events.pack.test.ts`（整張的驗收，讀正式包；共用輔助 `engine/tests/pending/fixtures/0cs-pack.ts`）。和「二、格式」寫得不一樣或沒寫到的地方，以這一節為準。

1. **功能與測試**：`cityeventFeature`（id `cityevent`），1A 把它加進 `features/index.ts`；測試用 `makeWorldGame`（全部功能），不再另外裝。1A 做完把 1A 那一份搬到 `engine/tests/features/0cs-1-city-events.test.ts`；`.pack.test.ts` 等 1A～1C 交回、重建正式包之後由總指揮搬（輔助搬到 `engine/tests/helpers/0cs-pack.ts`）。
2. **對外**（`features/cityevent` 匯出）：
   - `cityEventsView(k, state)` → `Array<{ id, name, text, phase: 'soon' | 'on', days_left, districts }>`：`days_left` 在預告中是離開始還有幾天、進行中是離結束還有幾天；`districts` 沒寫是空陣列（全城）。
   - `readCityEvents(state)` → `{ soon: { [id]: { at, starts } }, on: { [id]: { from, until } }, last: { [id]: 日 } }`，日子都是 `state.time.day` 的數字；壞的或沒有的 ext 當空的（不丟錯）。
3. **推進**：每天 08:00 一拍（`dailyCrossings`，區間是 (from, to]；一次跨好幾天最多補 3 天）；D 是那一拍的日子；同一拍裡**先轉換、再檢查開始**：
   - 預告中、D ≥ `starts` → 進行中：`from = D`、`until = D + days`（`days` 是範圍時用 `hash32(種子, 'city_event', id, D)` 擲）；立 `city_event:<id>`，清 `:soon` 與 `soon_flags`；照 `states` 加區域狀態（`source: 'city'`，天數等於大事的天數；`states` 沒寫 `district` 的套到 `districts` 的每一區）。
   - 進行中、D ≥ `until` → 結束：清旗標，`last[id] = D`。
   - 不在預告或進行中、不在冷卻（D − `last` < 冷卻天數算冷卻中）、寫了 `start` 的：`when` 成立、`every_days` 對得上（D ≥ `first_day` 而且 (D − `first_day`) 可以被 `every_days` 整除）、擲中 `chance` → 預告：`at = D`、`starts = D + announce_days`，立 `:soon` 與 `soon_flags`。
   - 例（測試的時間軸）：第 1 天立旗標 → 第 2 天預告 `{ at: 2, starts: 5 }` → 第 5 天進行中 `{ from: 5, until: 7 }` → 第 7 天結束 `last = 7`；冷卻 10 天：第 16 天還在冷卻、第 17 天重新預告。
4. **效果與條件**：
   - 效果 `city_event { id, delay_days?, end? }`，`ai: false`（`k.effects.aiKinds()` 不含它；來源 `ai` 時是錯誤）。開預告：`at` 是今天、`starts` 是今天 ＋ `delay_days`（預設等於 `announce_days`；限 0～14）。已經在預告、進行中或冷卻中：沒有變更、寫一句原因。`end: true`：清旗標、`last` 記今天。查不到的大事、`delay_days` 超出範圍：`resolve` 回錯誤。
   - 效果開的預告也要有一份 `cityevent.soon` 報告（`report.after` 看到 ext 多了一件預告就補一份），動態牆與觸發點才一致。
   - 條件 `city_event { event: id | id[], phase?: 'soon' | 'on' | 'any' }`（預設 `on`）**讀 `state.ext.cityevent`，不讀旗標**（理事會年會的 `soon_flags` 和進行中的旗標同名，只看旗標分不出階段）。查不到的大事、`phase` 寫錯：載入錯誤。
   - quest 的期限 `{ kind: 'city_event', event }` 由 quest 自己問這個條件（不改 quest）：`deadlineView` 回 `{ kind: 'city_event', event_name, urgent: false }`，W30 不再出現。
5. **報告、觸發點、動態牆、輿論戰**：
   - 報告 `cityevent.soon`、`cityevent.start`、`cityevent.end`（kind `system`），觸發點 `{ point: 'city_event', where: { event: id, phase: 'soon' | 'on' | 'end' } }`。
   - 動態牆：回答 `social.feed`，回答的欄位是 **`source: 'rumor'`**（social 的欄位名，不是 `as`）；預告那一則的字是 `notice`（`{name}`、`{days}` 換掉），開始那一則的字是 `text`；貼文 id 由 social 加成 `cityevent:<id>`。
   - 輿論戰：opinion 宣告 `opinion.city`（`{ state } → { card } | void`），`flipCity` 先問；cityevent 回答進行中大事的 `opinion_card`，同時好幾件照大事 id 排序取第一件。`opinion_card` 查不到的載入錯誤用內容登錄表查（`k.content.hasKind('city_card')` 時查 `city_card`，和 arena 查 `enemy` 一樣），**不必改 opinion 的其他檔**。
6. **正式包的事件與旗標的對照**（整張驗收 2、3 照正式包實際讀的寫，2026-12-10 查證）：
   - `ev_st_port_hiyosai`（舊港 `b_oldport_container_city`）讀的是 `city_event:scarlet_night`（緋夜祭**進行中**）；`ev_st_42_festival_block`（歌舞伎 42 番 `b_kabuki42_mid_north`、`b_kabuki42_mid_south`）讀的是 `city_event:summer_fest`（夏祭，另有勢力好感的替代條件）；`city_event:hiyasai_eve` 只有 `ev_ad_bond_k` 的權重倍率在讀。
   - 「15 件開不了」裡 `ev_ad_bond_k`、`ev_st_rust_sandstorm` 只是權重倍率（不是開不開得了）；`si_wreck_signal`、`wk_rose_s1_storm` 有替代條件；`nb_pudding` 在第 2 點用 `flag: { key }` 的簡寫。pack 測試逐件列，檢查「那件大事在對的階段時，讀它的那個條件成立」。
7. **載入錯誤**（ContentError）：`start.when` 寫錯、`states.state` 查不到（訊息帶那個 id）、`opinion_card` 查不到（訊息帶那個 id）、`announce_days` 超出 0～14、`days` 範圍倒過來、沒寫 `districts` 又有 `states` 沒寫 `district`。

## 1A 引擎（交給 cpp-feature）

- 目標：新功能 `engine/src/features/cityevent/`，內容種類、條件、效果、推進、視圖、欄位表；輿論戰接上。
- 規格出處：本檔「二、格式」；LIFE 8.2；EVENTS 165；OPINION 5.3；DATA 14.5。
- 可以改的路徑：
  - `engine/src/features/cityevent/`（新）
  - `engine/src/features/index.ts`：加一行（排在 `director`、`quest` 之前或之後都可以，條件是登錄表查的；**和 0cs-2A、3A、4A 錯開，同一時間只有一張在改這個檔**）
  - `engine/src/features/opinion/run.ts`（只加 `opinion.city` 的宣告與 `flipCity` 先問一次）
  - `engine/data/schemas/city_event.json`（新）、`engine/data/schemas/index.ts`（加一行）
  - `engine/tests/features/0cs-1-city-events.test.ts`（新）、`engine/tests/pending/0cs-1-city-events.test.ts`（做完搬走）
- 可以用的介面：`k.content.defineKind`、`k.conditions.register`、`k.effects.register`、`k.hooks.on('time.passed')`、`k.hooks.on('social.feed')`（`features/social/feed.ts` 的型別照抄，不 import social）、核心效果 `district_state`（`engine/src/core/rules/district.ts`）、`hash32`。
- 不可以做的事：不 import 別的功能（opinion 那一行除外，只改 opinion 自己的檔）；不改 `features/quest/`（它已經預留好了）；不改 `core/`；不改 `ui/`；不寫大事的內容；不改正式包。
- 驗收（開工前由 cpp-architect 或這張單先寫成 `engine/tests/pending/0cs-1-city-events.test.ts`，目前會失敗）：
  1. 用 fixture 內容：一件 `start.when` 是旗標的大事，立旗標、過一天 → 預告（`:soon` 旗標、`cityEventsView` 有它、`phase: soon`）；再過三天 → 進行中（`city_event:<id>`、`:soon` 清掉、`states` 的區域狀態加上而且 `source` 是 `city`）；過完 `days` → 結束、旗標清掉、冷卻中不再開。
  2. 同一個種子、同一串輸入，兩次跑出一樣的天數與開始日。
  3. 效果 `city_event` 從事件的選項開出預告；冷卻中再開什麼都不做。
  4. 條件 `city_event { event, phase }` 三種 phase 都對；`features/quest/deadline.ts` 的期限在大事進行中開、結束後關（寫一條 fixture 任務，用 quest 真的跑）。
  5. 輿論戰：大事進行中 `flipCity` 翻到它的 `opinion_card`；沒有大事時照舊。
  6. 載入：`start.when` 寫錯、`states.state` 查不到、`opinion_card` 查不到 → `ContentError`；正式包載入 0 錯誤、W30 不再出現。
  7. 存檔來回（`save`／`load`）、回退一步（undo）之後狀態一致。
  8. 不變式（3653～3654）：同一件大事同時只會在一個階段；旗標與 `state.ext.cityevent` 一致。

## 1B 轉換器與設計書（交給 cpp-data）

- 目標：大事的資料表與轉換器；DATA、LIFE、EVENTS、OPINION 寫成定案。
- 可以改的路徑：
  - `docs/world/LIFE.md` 8.2：把 13 件寫成一張表（欄位照「二、格式」），加「粉色的夜」一列（出處 QUESTS 6060）。**數字照 1C 的建議值填**（見 1C），每一列寫「怎麼開始」。
  - `docs/systems/DATA.md`：
    - 1.2：`city_event` 加進總表（owner `cityevent`）。
    - 1.2.1：「世界 `world`」那一列加 `city_event`（歸「城市的大事」那一組）；第 337 行那句把「城市的大事」拿掉（只改那幾個字）。
    - 新增 **第 18 節「城市的大事」**（欄位、旗標、條件、效果、推進、樣本）。
    - 14.5：期限 `city_event` 那一段改成「已實作」，說明正式包現在用旗標也可以。
  - `docs/systems/EVENTS.md` 165：效果 `city_event` 的參數寫定。
  - `docs/systems/OPINION.md` 5.3：補一句掛鉤 `opinion.city`。
  - `docs/art/UI.md` 15.2.2「世界」表的「城市的大事」：拿掉「之後（高優先）」。
  - `tools/import/city_events.py`（新）：讀 LIFE 8.2 的表 → `tools/import/out/city_event.json`。
  - `tools/import/build_all.py` 的 STEPS：加一行 `('city_events.py', [])`，排在 `events.py` 之前（事件的條件可能檢查大事 id）。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`、不改 `engine/packs/`（暫存目錄驗）；不改 QUESTS.md（那是 1C，而且要等 0cr）。
- 驗收：
  - `python3 tools/import/city_events.py --out <暫存>` 產出 14 筆；暫存包用 1A 的引擎載入 0 錯誤。
  - `python3 tools/docs/check.py` 0 個問題。

## 1C 內容（交給 cpp-data；QUESTS.md 的部分排在 0cr 交回之後）

- 目標：14 件大事的數字；讓 15 件事件、4 個任務點、9 件權重倍率在遊戲裡真的會發生。
- **大事的建議值**（寫進 LIFE 8.2 之前列給總指揮看；要改的在總覽「要使用者決定的事」第 8 項）：

| id | 開始的方式 | 天數 | 區與區域狀態 | 輿論卡 |
|---|---|---|---|---|
| `new_year` | `every_days: 120, first_day: 1`（開局就是年初） | 3 | 櫻町 `festival` | `city_festival` |
| `scarlet_night` 緋夜祭 | `pth_idol` 與 `fc_festival` 的任務點效果；或歌舞伎 42 番勢力好感 ≥ 30（門檻待定，見總覽第 8 項）時每天 3% | 3 | 歌舞伎 42 番、港區 `festival`（`soon_flags: ['city_event:hiyasai_eve']`） | `city_festival` |
| `council` 理事會年會 | `fc_banquet` 的任務點；或 `every_days: 60` | 2 | 王冠 `checkpoint` | `city_scandal`（`soon_flags: ['city_event:council']`） |
| `sakura_fest` | `pth_idol` 任務點效果；或櫻町好感 ≥ 30（門檻待定，見總覽第 8 項）每天 3% | 4 | 櫻町 `festival` | `city_festival` |
| `contract_season` | `every_days: 45` | 7 | 全城（不加區域狀態；NPC_SYSTEM 91 的 ×2 已經讀旗標） | — |
| `flood` | 伊萊莎線（QUESTS 1953）任務點效果；或每天 2%（冷卻 40） | [2,4] | 舊港、蜂巢 `flood` | `city_blackout` |
| `summer_fest` | `every_days: 120, first_day: 60` | 3 | 玻璃海岸 `festival` | `city_festival` |
| `armistice` 停戰紀念日 | `every_days: 120, first_day: 40` | 1 | 蜂巢 `checkpoint` | `city_quiet` |
| `masquerade` 假面夜 | `fc_rose` 任務點；或玻璃海岸好感 ≥ 30（門檻待定，見總覽第 8 項）每天 3% | 1 | 玻璃海岸 `festival` | — |
| `bead_night` 串珠夜 | `fc_doujin` 任務點；或 `every_days: 60` | 1 | 蜂巢 `festival` | — |
| `miss_coast` 海岸小姐 | `fc_tokko` 任務點；或 `every_days: 90` | 2 | 玻璃海岸 `festival` | `city_scandal` |
| `graduation` 畢業季 | `every_days: 120, first_day: 80` | 5 | 櫻町（不加狀態） | `city_graduation` |
| `sandstorm` 沙暴 | 每天 2%（冷卻 30） | [1,3] | 鏽帶 `sandstorm` | `city_blackout` |
| `pink_night` 粉色的夜 | 只由 `rg_queen` 的任務點效果開 | 1 | 全城（不加狀態） | — |

- 可以改的路徑：
  - `docs/world/LIFE.md` 8.2 的表（和 1B 同一張表；1B 先交格式，1C 填數字，或兩張合成一個代理做）。
  - `docs/content/EVENTS_CITY.md`：9 件事件的權重倍率寫成 `weight_mods`（條件 `flag { key: city_event:<id> }` 或 `city_event { event }`）；1381 吉祥物 ×3；695 假面夜預告 ×2 用 `city_event { event: masquerade, phase: soon }`；新年參拜時不出現的寫 `weight_mods` 倍率 0。
  - `docs/content/QUESTS.md`（**等 0cr 交回**）：`fc_tokko`、`fc_rose`、`fc_festival`、`fc_doujin`、`fc_banquet` 的「引擎沒有對應條件（原本：觸發城市的大事「X」）」換成效果 `city_event { id }`；`pth_idol` 開緋夜祭與櫻祭的那兩點；伊萊莎線的淹水；`rg_queen` 的粉色的夜。偶像 ⑤ 的期限可以改回 `{ kind: city_event }`（也可以保留旗標）。
  - 近似做法（照收束規則，先找近似）：
    - **假面夜認人 −4**（NPC_SYSTEM 272）：用區域狀態的檢定修正（`DistrictCheckMod`），玻璃海岸 `festival` 的 vars 加一個「假面夜」變體，認人類的檢定（`streetwise`／`perception` 的 tags `recognize`）−4。若現有事件沒有用 `recognize` 標籤，只寫進 NPC_SYSTEM 272 一句「照區域狀態的檢定修正」，不另外加程式。
    - **同人攤只在緋夜祭有**（TRADE 28）：同人攤的商店或攤位條件改讀 `flag { key: city_event:scarlet_night }`。
  - `tools/import/quests.py`、`tools/import/events.py`：只在轉換器不認新寫法時改（例：`weight_mods` 的條件 `city_event`）。
- 不可以做的事：不改 `engine/`；不跑 `build_all.py`；QUESTS.md 在 0cr 交回前不碰；不改 15 件事件本身的文字。
- 驗收（整張的驗收，見下）。

## 1D 介面（交給 cpp-ui；排隊用 `ui/src/stores/engine.ts`）

- 目標：玩家看得到預告與進行中的大事。
- 可以改的路徑：`ui/src/stores/engine.ts`（加 `cityEvents: () => cityEventsView(...)`，一個區段）、主畫面的頂列或城市地圖（`ui/src/components/CityMap.vue` 或 `DistrictStateTags.vue` 旁邊加一列「大事」標籤）、牆報（`ui/src/dialogs/BoardDialog.vue` 最上面一則「城市公告」）。
- 不可以做的事：不改引擎；不加測試用頁面；engine.ts 同一時間只能一張單在改（和 0cx、0cy、0df、0cs-2D～6D 排隊）。
- 驗收：`ui` 的元件測試：給一份帶大事的狀態，標籤與牆報公告顯示名字與剩幾天。

## 整張的驗收（基於實際遊戲；讀正式包）

已經寫成 `engine/tests/pending/0cs-1-city-events.pack.test.ts`（目前會失敗；packGame 寫法照 `engine/tests/features/0cl-sea-gaps.test.ts`，輔助在 `engine/tests/pending/fixtures/0cs-pack.ts`；重建之前用 `CPP_0CS_PACK=<暫存包>`；做完搬到 `engine/tests/features/0cs-1-city-events.pack.test.ts`）。事件與旗標的對照見「介面（0cs 第 0 波定）」第 6 點：

1. 正式包有 14 筆 `city_event`，id 都對得上正式包裡事件與任務讀的旗標（掃整包的 `flag` 條件，`city_event:` 開頭的每一個都對得到一件大事或它的 `soon_flags`）。
2. 開新遊戲、用效果開緋夜祭的預告 → `city_event:hiyasai_eve` 立著；過三天 → 緋夜祭進行中，舊港 `b_oldport_container_city` 的 `ev_st_port_hiyosai` 進得了候選；夏祭進行中，歌舞伎 42 番 `b_kabuki42_mid_north` 的 `ev_st_42_festival_block` 進得了候選（用導演的候選問，不擲骰）。
3. 原本讀大事旗標的 15 件事件：每一件讀的條件，在那件大事對的階段時成立（逐件列；其中幾件只是權重倍率或有替代條件，見第 6 點）。
4. `nb_pudding_3`、`pth_idol` 讀大事的任務點：大事進行中打得開。
5. 沙暴：用固定種子快轉 120 天，至少開過一次、區域狀態 `sandstorm` 在鏽帶出現過、`ev_st_rust_sandstorm` 進得了候選。
6. 輿論戰在大事進行中翻到它的卡。
7. 動態牆在預告那天有一則城市傳聞。

## 完成時回報

改了哪些檔、測試結果、遇到的規格問題；正式包要總指揮重建（`python3 tools/import/build_all.py`）。不變式寫「(待編號)」。
