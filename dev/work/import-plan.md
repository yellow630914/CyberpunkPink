# 匯入準備盤點（PLAN 第 1 節第 3、4 步；cpp-data，2026-12-05）

- 性質：盤點與建議，不改程式、不改 `engine/data`、不 commit。結論供總指揮與使用者排程。
- 前提更正（總指揮 2026-12-05）：潤色四批**已經全部做完**（git log「潤色第 1 批」到「潤色第 4 批 A3」）。所以下面只評估「文件現在的樣子能不能轉成世界包」，不再排潤色。
- 資料來源（我實際查的，不是引用 DATA 1.2）：
  - 用 `createKernel(allFeatures())` 跑出實際種類：**159 種，內容 64、可蓋 95**（DATA 1.2 寫 158／94，差一種；種類表每一格都對得上，只是總數字沒更新）。可蓋的 95 種 = 規則表 62（`*_rule`）＋小表 13（`action_kind`、`away_job`、`battle_mode`、`battle_status`、`damage_type`、`effect_cap`、`home_mod`、`pr_action`、`shop_kind`、`shop_type`、`staff_job`、`topic_kind`、`weapon_class`）＋帶內容的可蓋 20（`npc`、`quest`、`counter`、`event_scope`、`show`、`deep_sea`、`evergleam_zone`、`npc_life`、`affinity_template`、`rel_tag`、`opinion_card`、`city_card`、`stream_template`、`footage_angle`、`net_region`、`net_facility`、`net_affix`、`facility_type`、`district_state`、`audio_asset`）。
  - **159 種都有欄位表**（`engine/data/schemas/<種類>.json` 159 張，`PENDING` 清單已空；DATA 開頭「目前寫好 46 張」是舊的）。
  - 有效果種類 124、條件種類 115（`k.effects.kinds()`、`k.conditions.kinds()`）。
  - 現況筆數：`engine/data` 的基本世界與規則包，以及 `ui/src/data/demo/` 的示意包（`demoPack()`，介面開局載的那一份），都用同樣的方法數過。
- 最高準則（不審核）在這份計畫裡的落點：轉換工具**只做格式轉換**——取本遊戲認得的欄位、型別不對的丟掉並列在報告，不掃詞、不改寫、不刪情節、不標「不合規」。唯一的年齡規則是現有的：`npc`、`origin` 等 `age`／`min_age` 低於 18 由種類自己的 `validate` 擋（H5，不新增）；文件裡「沒有年齡」「年齡不明」的人物（桃桃七號、澪、兔子、狐面）照原樣不填 `age`，**不替他們補數字**。

## 0. 一眼看完的結論

1. **先開始的**：批 2 的 ENEMY_ROSTER（敵人）與 ITEMS（表格最整齊）、批 4 的 COMMISSION_MAPS（52 張格子圖，可以機械轉）與 COMMISSION_TEMPLATES（類型、詞條、連動、直播目標都有 JSON 或整齊的表）、批 1 的世界書拆條（`lore_entry`）、勢力（基本欄位）、設施種類、交通線。這些的欄位都穩，轉換規則明確。
2. **要等決定的**：批 1 的區／街區／要地的**格子版面**（文件裡沒有，39＋31 張街區與橋接區、約 70 層要地、約 27 層任務區域，引擎的 `block` 一定要有 `map`）；勢力之間的關係與好感來源（引擎的 `faction` 只有四欄）；區的曝露度容忍等欄位（`district` 沒有）。
3. **要等詞彙或種類**：批 2 的 SKILL_TREES、NIGHT_LESSONS（散文要翻成封閉的效果鍵，現有 54 個技能裡 49 個內海欄還是 `pending` 文字；而且文件沒有 id）；批 3 的事件（要先把「中文效果詞」對到效果種類，有四個詞在 `k.effects.kinds()` 查不到）；批 4 的任務線（內嵌委託、輿論設定與直播目標，要先拆）；指南與其他六種「引擎還沒有種類」的內容（M7 之後第一批）。
4. **M7 還沒收尾的工單幾乎不動欄位**：`M7-chains-a`、`AL`、`H`、`P`、第 31 張冒煙完全不碰內容欄位；`M7-media-followups` 只加（一個效果、一個規則表的欄位）；`M7-engine-followups` 只有兩處碰到資料的語意（任務區域 `gen` 的出口、`npc_news` 的數字放行路徑）；`AX`（黑市、月台市、洗錢店）是**加資料**不是改欄位。**所以欄位已經夠穩，可以開始轉換；M7 收尾後重跑一次檢查即可**（轉換器讀欄位表，欄位表變了會自己報）。真正會讓欄位大改的，是還沒有種類的七項與下面第 4 節列的差距。
5. **要使用者決定 7 題**（第 6 節）。最卡的是 D1（正式的基本世界放哪裡，`engine/data` 要不要保留給測試）與 D5（街區等版面誰畫）。

## 1. 每種內容種類一列

欄位說明：

- **穩定度**：穩＝欄位表與 `validate` 已定，沒有未完成工單會改它；小改＝可能加欄位或改值的寫法（理由寫在後面）；會改＝格式還沒定，或文件的欄位和引擎對不起來。
- **現況**：E＝`engine/data` 現有筆數（暫定示意，測試與冒煙用）；U＝介面示意包（`ui/src/data/demo/`）筆數；**正式**＝已是設計書的正式內容。**目前沒有任何一個種類的資料是正式內容**：`engine/data` 的 `SOURCES`／`PROVISIONAL` 都標暫定，示意包明寫「正式內容匯入時整包換掉」。
- **批**：PLAN 1.1 的潤色批次；「批外」＝這個種類的設計在潤色四批的文件之外（系統文件），沒有被潤色改過。
- **轉換**：A＝機械（表格或欄位固定，查字典即可）；B＝半機械（結構固定，但條件與效果要查中文字典）；C＝要人或 AI 把散文翻成結構。
- DATA 節與欄位表：欄位表一律是 `engine/data/schemas/<種類>.json`，以它為準（DATA 1.3）。

### 1.1 世界（`world`）

| 種類 | 功能 | DATA 節 | 設計書（批） | 轉換 | 穩定度 | 現況 |
|---|---|---|---|---|---|---|
| `faction` | core | 1.2、8；faction.json | CORPORATIONS、GANGS、FACTIONS（批 1） | A（基本欄位） | **會改**：只有 `id`、`name`、`short`、`class` 四欄；FACTIONS 第 9 節的樣本與第 3、7 節的關係表、好感來源沒有對應欄位（差距 G2、決定 D3） | E 29（只有四欄）、U 1 |
| `district` | world | 12；district.json | DISTRICTS 1.1～2（批 1） | A | 小改：DISTRICTS 1.1／第 2 節的曝露度容忍、對獸化的態度、增援時間、子網的蕾絲色、街頭事件表**沒有欄位**（G4、D4）；`security`、`style` 只是一句話 | E 0、U 8 |
| `block` | world | 12；block.json | DISTRICTS 1.3、SITES 2～9（批 1） | A（設施表）＋版面缺 | 穩（格式）；但每一筆要有 `map`（`special_map`），**版面沒有設計稿**（G1′、D5） | E 0、U 40（8 塊手畫，其餘用 `BLOCK_TEMPLATE`） |
| `special_map` | core | 9.3、9.4；special_map.json | COMMISSION_MAPS（批 4，52 張圖）；街區、橋接區、要地、任務區域的版面**沒有稿** | A（委託面）／缺 | 穩 | E 4、U 48 |
| `site`（要地） | sites | 14.4、15；site.json | SITES 2～10（批 1） | B | 穩（M7-world-gaps 的 `hazard`、`alarm_minutes` 已做）；17 處，版面同上缺 | E 0、U 1 |
| `area`（任務區域） | sites | 14.4；area.json | SITES 11（批 1） | B | 小改：`M7-engine-followups` 第 11 項改 `gen` 的出口檢查（非標記的出口種類不比名字），只影響用 `gen` 的區域 | E 0（`AREA_PACK` 單獨 1，不在基本世界）、U 1 |
| `facility_type`（可蓋） | world | 12；facility_type.json | SITES 16 設施總表（批 1） | A（功能欄）＋B（睡眠、診所、改裝等各功能自己讀的欄位） | 穩；別的功能多讀的欄位照樣放這一筆（欄位表只列常見幾個，其餘 JSON 分頁） | E 46、U 25 |
| `transit_line`、`transit_rule` | transit | 12.1 | DISTRICTS 1.2.1（批 1） | A | 穩 | E 0、U 5 線＋1 規則 |
| `job`（打工） | work | 8；job.json | LIFE 2.4、DOWNTIME 4（批 1 的 LIFE；DOWNTIME 批外） | B | 穩 | E 0、U 3 |
| `residence`（住處） | home | 13 | DOWNTIME 7、LIFE（批外／批 1） | B | 穩 | E 0、U 3 |
| `shop`（店） | trade | 13；shop.json | SITES 13、TRADE、ITEMS 11 的貨單（批 1 的 SITES） | B | 穩；**AX 會加資料**（黑市、月台市、洗錢店，`launder`、`fixed_products` 欄位已有） | E 0、U 6 |
| `district_state` | core | DOWNTIME 6 | DOWNTIME（批外） | A | 穩（M7-district-state 已做） | E 16 |
| `curtain_night`、`curtain_table` | curtain | 10；CYBERSPACE 8.8 | CYBERSPACE（批外） | B | 小改：PLAN 5.3 簾後館的數字、約 40 種文化敵人還沒寫 | E 0、U 2／3 |
| `auction_house`、`auction_lot`、`auction_bidder` | auction | 7.8 | 批外（LEWD_SYSTEM、DATA 7.8） | B | 穩 | E 0、U 1／10／5 |
| `lore_entry`（世界書） | lore | 15.6；PROMPTS 9 | WORLD、CORPORATIONS、GANGS、CULTURE、DISTRICTS、LIFE、FACTIONS、SITES、NPCS（批 1，全部） | C（拆散文，見 3.4） | 穩：`P`（匯入條目可改字）只動工坊與介面，不動欄位 | E 6、U 7 |

### 1.2 內海（`net`）

| 種類 | 功能 | 設計書（批） | 轉換 | 穩定度 | 現況 |
|---|---|---|---|---|---|
| `net_map`、`net_site` | netrun、dive | CYBERSPACE 8.10；固定子網在 QUESTS 的流竄 AI 線（批 4） | B | 穩 | E 0／1、U 1／6 |
| `net_region`、`net_facility`、`net_affix`（可蓋） | netrun | CYBERSPACE 8.1～8.9（批外） | A | 穩（M7-net-gaps 已做） | E 5／6／0、U 1／2／2 |
| `maze_table`、`deep_sea`、`evergleam_zone` | maze、deep、evergleam | CYBERSPACE 8.2、8.6、8.9（批外） | A | 穩；`evergleam_zone` 的給與取暫定 | E 2／8／2 |

### 1.3 人物（`people`）

| 種類 | 功能 | DATA 節 | 設計書（批） | 轉換 | 穩定度 | 現況 |
|---|---|---|---|---|---|---|
| `npc`（可蓋） | core | 8；npc.json | NPCS（批 1，約 90 位完整條目）；中間人在 NPCS 第 2 節 | **C** | 小改：`look.body` 的值先存中文詞「之後補英文 id」（CHARACTER 1.2 暫定）；`bridge`、`sink`、`tendencies`、`paths`、`affinity_gates`、行程等數值欄位文件多半只有散文（G6′） | E 109（**只有 id 與名字**）、U 12 |
| `npc_gen`、`name_pool` | npcs | NPC_SYSTEM 3 | 批外 | A | 穩 | E 0、U 8／3 |
| `npc_life`（可蓋） | npcs | NPC_SYSTEM 9 | 批外 | B | 穩 | E 2、U 0 |
| `rel_tag`、`affinity_template` | npcs | 8 | 批外 | A | 穩（內建 5 與 4） | E 5 |
| `tendency_tag` | lewd | LEWD_SYSTEM 1.1 | 批外 | A | 穩 | E 0、U 9 |
| `night_skill`、`night_resonance` | scene | 3.1 | NIGHT_LESSONS（批 2：64 技能含 10 個體位、25 共鳴） | B／C | 小改：`scene` 欄的用法多半是散文；id 文件沒有（G7） | E 0、U 11／2 |
| `position`、`solo_pose` | scene | 3.2 | NIGHT_LESSONS 體位一覽（批 2，13 列）、LEWD_SYSTEM 3.5 | **A**（表格有人數、位置與上位、連接、感載倍率、標籤） | 穩 | E 0、U 6 |
| `origin` | core | CHARACTER 2 | 批外 | B | 小改：PLAN 5.2「出身特質在潤色那一步一起寫」還掛著，要先確認 CHARACTER 4 是否寫完（D9） | E 7、U 0 |
| `lifepath_entry` | creation | CHARACTER 3、5.5 | 批外 | A | 穩 | E 0、U 31 |
| `rogue_ai` | lure | EVENTS 4.8 | LURE_EVENTS、NPCS 8.3（批 3） | B | 穩 | E 0、U 5 |

### 1.4 技能（`skills`）

| 種類 | 功能 | DATA 節 | 設計書（批） | 轉換 | 穩定度 | 現況 |
|---|---|---|---|---|---|---|
| `attribute`、`skill`（基本功） | core | 1 | 批外（CORE_RULES、SKILLS） | — | 穩，**算規則不算內容**，不匯入 | E 6／18 |
| `perk`（特質與缺陷） | core | CHARACTER 4 | 批外；PLAN 5.2 | B | 小改：同 `origin`（D9） | E 29（暫定：部分借自 `ui/src/data/creation.ts`） |
| `path`（路數） | abilities | 2 | SKILL_TREES（批 2：8 棵樹、40 共鳴） | B／C | 小改：共鳴的 `effect` 現有 `pending: true`；現實／內海／輿論的效果鍵是封閉清單，M7-drone-tree 才加過鍵 | E 2（槍手、掮客）、U 0 |
| `ability`（技能） | abilities | 2 | SKILL_TREES（批 2：216 個）；敵人招牌行動另在 ENEMY_ROSTER（`enemy: true`） | **C** | **會改（詞彙）**：現有 54 筆裡 49 筆的內海或輿論欄是 `{pending, text}`；`hull_hp`、`pop_min` 等鍵是 M7 才補的（G8） | E 54、U 1 |

### 1.5 物品（`items`）

| 種類 | 功能 | DATA 節 | 設計書（批） | 轉換 | 穩定度 | 現況 |
|---|---|---|---|---|---|---|
| `item` | core | 7.x；item.json | ITEMS 4～7、1.5（批 2）；EQUIPMENT | A（表格有價、級、合法、牌子）＋B（效果欄） | 穩；ITEMS 第 10 節的樣本是舊寫法（G3） | E 19、U 86 |
| `blueprint`（設計圖） | core | 7.1 | ITEMS 3（批 2） | B | 穩；`require`、`optional` 要從「槽」欄推 | E 0、U 17 |
| `part`（零件）、`quirk` | core | 7.2 | ITEMS 2、CRAFTING 4（批 2／批外） | B（`cells` 要等於 `stats`＋`affinity`＋`traits` 折格，`tools/balance/items_audit.py` 已有同一套算法可借） | 穩 | E 0、U 38／10 |
| `deck`、`construct`、`skin`、`quickhack` | deck、hack | 7.3～7.5 | ITEMS 11（批 2） | B | 穩 | E 0／4／0／0、U 3／8／2／0 |
| `malware`、`tuning` | malware、tuning | — | CYBERWARE 5、LEWD_SYSTEM 4（批外） | B | 穩 | E 0、U 1／2 |
| `mech_frame`、`mech_weapon` | mech | 7.6 | ITEMS 14.2、14.4（批 2） | B | 穩（M7-drone-tree 已做） | E 1／0、U 6／5 |
| `vehicle`、`vehicle_mod`、`vehicle_shop` | vehicles | 7.6 | ITEMS 14.3（批 2） | B | 穩；M7-data-rules 已寫 | E 15／4／3、U 2／2／1 |
| `unreg_preset` | unreg | 7.8 | CRAFTING 11.1（批外） | A | 穩 | E 0、U 6 |

### 1.6 敵人（`enemies`）

| 種類 | 功能 | DATA 節 | 設計書（批） | 轉換 | 穩定度 | 現況 |
|---|---|---|---|---|---|---|
| `enemy` | enemies | 6.1、6.2 | ENEMY_ROSTER 第一～五部分（批 2，224 個 `####` 兵種標題） | **A**（每個兵種的「位階等級種類站位打法戰敗」表＋「樣子、數值修正、武器、招牌行動、AI、掉落、成人場景」條列；`tools/data_enemies_gen.py` 就是它的前身） | 穩（制式兵種）；小改（簾後館約 40 種、永晝園約 50 種還沒寫，`form_a`／`form_b`、`fragment` 的格式「在 ENEMY_ROSTER 與 DATA 定」，PLAN 5.3） | E 170、U 26 |
| `encounter`、`enemy_trait` | enemies | 6.1、ENEMIES 5 | 批外（ENEMIES 13）；各處的具名遭遇寫在 QUESTS | B | 穩 | E 10／0、U 2 |
| `pr_opponent` | opinion | 6.3 | ENEMY_ROSTER 第六部分（批 2） | B | 穩 | E 0、U 2 |
| `defeat_event` | defeat | 5 | DEFEAT_EVENTS（批 3，64 筆） | B | 小改：PLAN 5.3 要新增 `kind: stage` 與 `df_stage_*` 五筆、`df_polluted_evergleam`；PLAN 5.2 二十九種的分法還沒定（`tuning`、`fed`、`drained`、`tinkered`、`taken`） | E 1、U 11 |

### 1.7 事件、任務、媒體

| 種類 | 功能 | DATA 節 | 設計書（批） | 轉換 | 穩定度 | 現況 |
|---|---|---|---|---|---|---|
| `event`、`event_scope`（可蓋） | director | 4 | EVENTS_CITY（433）、ADULT_EVENTS（99）、LURE_EVENTS（136）（批 3；括號是標題上有 id 的筆數）；範圍在 EVENTS 3、4 | **B** | 小改：加性——「線索池」做出來之後 `rumor` 效果會先揭露線索；`M7-media-followups` 加 `buzz.end` 效果；兩者都不改既有欄位 | E 51（範圍 14）、U 17（範圍 3） |
| `quest`（可蓋）、`counter` | quest | 14 | QUESTS（133 節）、BOND_QUESTS（75 節）、STORY_QUESTS（批 4） | **B／C** | 穩；傳奇終幕 `variants` 只查格式（等 M6-legend）；`系列` 種類做出來可能加 `series` 的連結（加性） | E 0（計數器 4）、U 3 |
| `commission`（手寫的副本） | commission | 9 | 內嵌在 QUESTS 的任務點裡（批 4）；COMMISSION_TEMPLATES 的共通約定 | B（要從任務點拆出來） | 穩 | E 0、U 0 |
| `fixer`、`commission_type`、`commission_modifier`、`commission_link` | fixer | 9.x、FIXER | NPCS 第 2 節、DISTRICTS 12；COMMISSION_TEMPLATES（19 型、詞條六類、連動）（批 4） | A／B | 穩 | E 0、U 2／3／2／6 |
| `stream_goal`、`stream_template` | live | 9.2、11 | COMMISSION_TEMPLATES 的 JSON（批 4）、COMMISSIONS 11 | **A**（`goal_*` 一筆一個 JSON，欄位就是欄位表） | 穩；`M7-media-followups` 的「直播收播產生熱度」是引擎行為，不改欄位 | E 0（模板 5）、U 5 |
| `topic`、`opinion_card`、`city_card`、`topic_kind`、`pr_action` | opinion | 9.1、OPINION | OPINION、COMMISSION_TEMPLATES 的 `opinion_setup`（批 4） | B | 穩 | E 0（牌 8、城市卡 6）、U 1 |
| `show`、`footage_angle` | channel、media | 11 | MEDIA（批外） | A | 穩；CP（`episode`）只加 `media_rule.consent.hows` 一個字串 | E 6／7 |

### 1.8 引擎還沒有種類的七項（M7 之後第一批，高優先；PLAN 3.1、UI 15.2.2）

| 項目 | 設計書出處（批） | 現況與影響 |
|---|---|---|
| 系列 | SERIES 3、4、11（批外）；任務線的 `id` 同時是系列 id（DATA 14.2） | 沒有種類。QUESTS 每條線都寫「系列 id」，匯入時先當 `quest` 的 id，系列種類做出來再補成員表（加性） |
| 線索池與線索事件 | SERIES 5.2～5.4（批外） | 沒有種類。事件的 `rumor` 效果現在從閒話挑字，做出來之後改成先揭露線索（SERIES 5.3） |
| 城市的大事 | LIFE 8.2（批 1，13 件） | 沒有種類。EVENTS 2.4 列了效果 `city_event`，但 `k.effects.kinds()` 查不到（G5）；LIFE 8.2 的表可以先進世界書，內容種類出來再轉 |
| 動態牆的路人模板 | MEDIA 13.2（批外） | 沒有種類；事件的 `feed` 欄位已有（寫在事件裡的貼文不受影響） |
| 稱呼範例 | UI 15.2.2、NPC_SYSTEM（批外） | 沒有種類；`affinity_template` 不是它 |
| 競技場的場地 | LEWD_SYSTEM 6、CYBERSPACE 3.3、SITES（批外） | 沒有種類（有 `arena_foe`、`arena_rule`） |
| 指南 | GUIDES（批 4；55 張，寫好 6 張、其餘 49 張「實作時寫」） | 沒有種類。`M7-engine-followups` 第 1 項只做「看過沒」的紀錄（`Game.guides()`），指南的標題與頁還在介面的資料；`ui/scripts/build-content.mjs` 在建置時從 GUIDES.md 抽 |

### 1.9 規則表（不走匯入）

PLAN 1：規則表不算內容，留在引擎。**62 張 `*_rule`**（`creation_rule`、`sync_rule`、`gear_rule`、…、`audio_rule`、`bodywork_rule`）與 **13 張小表**（上面列的 `action_kind` 等）都在規則包（`RULES_PACK`，`role: rules`），欄位表標 `readonly`，只在編輯器的「規則」頁列。處理方式：

- 不轉換、不改數字。數字由平衡的工作階段負責。
- 匯入後要**對一次引用**：規則包裡有幾個欄位會指到內容的 id（例：`net_enemy_rule.credential_item`「等內容匯入再補」、`bodywork_rule.faction`、`vehicle_rule` 的改裝折扣、`event_scope` 的 `where`、`home_rule` 對家具的引用）。內容換掉之後這些引用可能斷，`checkRefs` 會報；斷的由 cpp-data 改規則包的**內容引用欄位**（不碰數字）。
- `perk`、`origin`、`attribute`、`skill` 在 `BASE_PACK`（不可蓋的種類），但 PLAN 把它們分成「規則」與「內容」：`attribute`、`skill` 是規則，`perk`、`origin` 是內容（D9）。

## 2. 四個批次各自的匯入準備度

依賴順序（轉換與載入都照這個順序，引用才查得到）：**勢力 → 區與地圖 → 設施與店 → 人物 → 物品 → 敵人 → 技能 → 事件 → 任務與委託 → 世界書**。批 1 是批 2～4 的地基：事件與任務的 `where`、`cast`、`foes`、`item` 都指到批 1、2 的 id。

### 批 1：WORLD、CORPORATIONS、GANGS、CULTURE、DISTRICTS、LIFE、FACTIONS、SITES；NPCS

- 產出的種類：`lore_entry`（全部八份世界文件）、`faction`、`district`、`block`、`special_map`（街區與橋接區）、`site`、`area`、`facility_type`、`transit_line`、`job`、`shop`、`npc`（含八位 `fixer`）、`residence`；城市的大事（種類不存在）。
- 欄位穩不穩：這一批的種類**都穩**；唯一的結構性缺口是 `faction` 與 `district` 的欄位（G2、G4）。
- 缺什麼：
  1. 街區（39）、橋接區（31）、要地（17 處約 70 層）、任務區域（10 處約 27 層）**沒有格子版面稿**（DISTRICTS 1.3 的「手工量」還是一筆待做的工作；COMMISSION_MAPS 只畫了委託副本的 52 張）。沒有 `map`，`block` 載不進去。
  2. NPCS 是散文：外觀、性格、想要、怕、秘密、傾向、鉤子、住處、台詞、行程。引擎 `npc` 要的 `look.body`（14 欄的詞條值）、`bridge`、`sink`、`tendencies`、`paths`、`affinity_gates` 在文件裡有的有、有的要推（G6′）。目前 `engine/data` 的 109 位 NPC 只有 id 與名字。
  3. 區的曝露度容忍、獸化態度、增援、子網色沒有欄位（D4）。
  4. 勢力關係表（FACTIONS 第 3 節）、好感與敵對值的「特有來源與效果」（第 7 節）沒有種類可放（D3）。
  5. 世界書拆條有規格（PROMPTS 9.2），但「揭露後」條目要用的旗標 id 要等批 4 的任務線定案（`gate.flags`）。
- **建議**：**可以先開始，但分兩段**。第一段（不等任何決定）：`lore_entry`、`faction`（四欄）、`facility_type`、`transit_line`、`fixer`、`district` 與 `block` 的 metadata（沿用示意包的版面當佔位）。第二段（等 D3、D4、D5）：版面、勢力關係、`npc` 的結構欄位。

### 批 2：SKILL_TREES、NIGHT_LESSONS、ITEMS、ENEMY_ROSTER

- 產出的種類：`ability`＋`path`、`night_skill`＋`night_resonance`＋`position`、`item`＋`blueprint`＋`part`＋`quirk`＋`construct`＋`skin`＋`quickhack`＋`mech_frame`＋`mech_weapon`＋`vehicle*`、`enemy`＋`pr_opponent`。
- 欄位穩不穩：物品與敵人**穩**；技能與夜課的**效果詞彙還沒封閉**（49／54 筆 `pending`），欄位本身穩。
- 缺什麼：
  1. SKILL_TREES、NIGHT_LESSONS 沒有 id 欄。`docs/art/icons/skills.csv` 有 280 個 id（216 技能＋64 夜課），但是圖示用的雜湊式 id（`sk_gun_01501a`），和引擎現有 54 個語意式 id（`sk_gunner_instinct`）**一個都對不上**（G7、D2）。
  2. 技能的現實／內海／輿論三欄是散文；要翻成 `meat`、`net`、`opinion` 的操作樹（DATA 2 的封閉鍵清單）。這是整份計畫裡最難的 C 類轉換。
  3. ITEMS 的零件表是整齊的表格，但效果欄是散文，`stats`、`affinity`、`traits`、`drawback` 要從裡面抽；`cells` 照 CRAFTING 的折格算（`items_audit.py` 已有算法）。設計圖的 `require`／`optional` 要從「槽」欄推。
  4. ENEMY_ROSTER 224 個 `en_` 標題對引擎 170 筆：共有 158；文件有、引擎沒有的 66 筆是 M1 當時不轉的網內類（蕾絲、程式、守衛程式、野生蕾絲、迷宮館遊戲敵人、深海生物、機師、遺魂……）；引擎有、文件沒有獨立標題的 12 筆是永晝園的住客 `en_ev_*`（文件第 4329 行只用一句話列名）。「跟著主人的小東西」（`attached`／`overlay`：星旗的無人機、飛劍、攝影機、獵犬……）的條目在轉換腳本裡手寫，不在名單裡。
- **建議**：**敵人與物品可以先開始**（敵人是最成熟的轉換：格式固定、先例已有）；**技能與夜課先做骨架**（id、名字、階、層、前置、種類、容量、消耗、份量；效果欄放 `pending` 文字，和現有的做法一致），效果的翻譯等詞彙（D6）。體位（`position`）是表格，可以直接轉。

### 批 3：EVENTS_CITY、ADULT_EVENTS、LURE_EVENTS、DEFEAT_EVENTS

- 產出的種類：`event`（約 668）、`defeat_event`（64）、`rogue_ai` 的蠱惑事件、`npc_life` 的幾列。
- 欄位穩不穩：**穩**（`event` 欄位表完整，含 `feed`、`later`、`adult_scene`；唯一的新增是加性的）。
- 缺什麼：
  1. 每件事件是條列：「在哪、條件」「類型；權重；間隔」「開場」「選項」。「效果的寫法」在 EVENTS_CITY 開頭有一份中文詞對效果名的字典，但其中 `city_event`、`condition`、`lock`、`fight` 四個詞在 `k.effects.kinds()` 查不到（G5，要確認是改名、選項的專用鍵，還是還沒登記）；DEFEAT_EVENTS 開頭明說四個效果「照舊寫成 `flag tuning:…`，匯入時換成正式的效果名」（引擎已有 `tuning`、`hostility_floor`、`record_leak`；`condition habit` 要確認）。
  2. 「條件」（`where`、`when`、`requires`）是中文片語，要查條件種類（115 種）。
  3. 事件引用批 1、2 的 id（區、街區、設施、NPC、勢力、物品、敵人），所以要排在它們之後。
  4. PLAN 5.2、5.3：戰敗事件的種類分法、`df_stage_*` 五筆、`df_polluted_evergleam` 還沒寫（文件裡沒有，不是轉換的問題）。
- **建議**：**寫轉換器可以馬上開始，載入要等批 1、2 的 id 在**。轉換器先做「骨架＋已知字典」，認不得的詞列成報告（不猜）。LURE_EVENTS 的格式最固定（三個選項、強度三段），先做；ADULT_EVENTS、EVENTS_CITY 次之；DEFEAT_EVENTS 等 G5 確認。

### 批 4：QUESTS、BOND_QUESTS、STORY_QUESTS、COMMISSION_TEMPLATES、COMMISSION_MAPS、GUIDES

- 產出的種類：`quest`（QUESTS 133 節＋BOND 75 節）、`counter`、`commission`（內嵌）、`commission_type`／`commission_modifier`／`commission_link`、`stream_goal`、`topic`＋`pr_opponent` 的 `opinion_setup`、`special_map`（委託面 52 張）、（指南：無種類）。
- 欄位穩不穩：**穩**。文件是依 DATA 14 寫的（開頭寫明「引擎載入時會檢查」），含十四段 JSON；傳奇與終章故意擱置。
- 缺什麼：
  1. QUESTS 是條列加內嵌的 JSON：任務點（`at`、條件、`kind`）、結局、互斥、期限、內嵌的 `commission`、`opinion_setup`、`goal_*`，轉換器要把內嵌的拆成獨立種類。
  2. 「旗標」與「計數器」的讀寫關係由載入時的內容警告檢查（14.12），轉換完才看得到問題。
  3. GUIDES 沒有種類，也只寫了 6 張。
  4. COMMISSION_MAPS 完全是機械可轉：圖例、`layout`、`zones`、`cells`、`spots`、`controls`、`links` 都有定案的記法。
- **建議**：**COMMISSION_MAPS、COMMISSION_TEMPLATES 先開始**（A 類）；**QUESTS 等批 1～3 的 id 在、且事件轉換器做完**再做（共用同一本字典）；GUIDES 等指南種類（M7 之後第一批）。

### 總表

| 批 | 可以先開始 | 要等 | 等什麼 |
|---|---|---|---|
| 1 | `lore_entry`、`faction`（四欄）、`facility_type`、`transit_line`、`fixer`、`district` 與 `block` 的 metadata | 版面、勢力關係、`npc` 結構欄位、區的欄位 | D5、D3、G6′、D4 |
| 2 | `enemy`、`item`、`blueprint`、`part`、`position`、骨架型的 `ability`／`night_skill` | 技能與夜課的效果翻譯 | D2（id）、D6（詞彙） |
| 3 | 轉換器（字典與報告） | 載入與匯入 | 批 1、2 的 id；G5 |
| 4 | `special_map`（委託面）、`commission_type` 等、`stream_goal` | `quest`、`commission`（內嵌）、指南 | 批 1～3；指南種類 |

## 3. 匯入的做法

### 3.1 現有的工具能用到哪裡

| 工具 | 現在做什麼 | 匯入時怎麼用 |
|---|---|---|
| `tools/data_enemies_gen.py`（282 行） | 把 ENEMY_ROSTER 的條列轉成 `enemy`（讀 `keep.json`，那個中間檔**不在 repo**，所以跑不起來；`FOLLOWERS` 把跟班寫進腳本） | 當敵人轉換器的起點：欄位對照、武器與 AI 的解析、`attached` 的做法可以搬；要改成直接讀 ENEMY_ROSTER、把 `FOLLOWERS` 搬成資料檔 |
| `ui/scripts/build-content.mjs`（173 行） | 讀 SKILL_TREES、NIGHT_LESSONS、GUIDES 的表格，輸出介面用的 `content.generated.ts`（**介面的形狀，不是引擎的形狀**），解析不了的列警告後略過 | 借它的表格解析與「警告不失敗」的做法；輸出要另寫成引擎的欄位 |
| `tools/balance/items_audit.py` | 逐表讀 ITEMS，算份量、價、牌子係數 | 借它的表格讀法（`rows()`）與折格算法，轉 `part`、`blueprint` 的 `cells`；匯入後再跑它的檢查當第二道 |
| `engine/src/studio/world/`（`parsePackJson`、`readPack`、`exportPack`、`checkWorld`、`buildUsage`） | 世界包的讀、寫、檢查、用在哪 | **匯入後的驗證直接用**（3.5）；轉換器的輸出就是它吃的世界包 JSON |
| `engine/src/shell/packs.ts` 的 `previewWorld`、`loadWorld` | 不開局先試載入，回載入報告 | 同上 |
| `engine/data/schemas/*.json`＋`studio/schema` 的 `checkEntry`、`blankEntry` | 每一筆的欄位檢查、空白的一筆 | 轉換器可以讀欄位表當目標（哪些欄位必填、`enum`），輸出前先 `checkEntry` |
| `engine/data/index.ts` 的 `SOURCES`／`PROVISIONAL` | 每種資料的出處與暫定的說明 | 出處的慣例（3.6）照它 |
| `tools/docs/check.py` | 查斷掉的連結與章節 | 轉換器不用它；`dev/work` 不在它的檢查範圍（它只掃 `README.md` 與 `docs/`），這份文件照樣跑過一次 |

**沒有的**：沒有任何「讀設計書產生世界包」的工具。（命令列的世界包檢查 2026-12-05 已做：`cd engine && npm run check-pack -- <包.json>`，見 [IMP-1-cli](IMP-1-cli.md)；之前 `checkWorld`／`previewWorld` 只被 `ui/src/stores/editor.ts` 與 `stores/engine.ts` 叫。）

### 3.2 要新寫的東西與建議的做法

建議放在 `tools/import/`（Python 3，只用標準庫，沿用 `tools/balance`、`data_enemies_gen.py` 的先例；不放進 `engine/`，因為引擎不 import 設計書）：

```
tools/import/
  lib/md.py            讀 Markdown：標題（含「（`id`）」）、表格、條列、JSON 圍欄；每個回傳值帶行號
  lib/pack.py          寫世界包：欄位順序固定、種類照字母排（和 exportPack 一致）
  dict/*.json          字典（資料，不寫在程式裡，可以逐條審）：中文效果詞→效果種類、中文條件片語→條件種類、
                       勢力短名→id、等級 I～V→1～5、位階、地名→區與街區 id、物品名→id
  <文件>.py            一份文件一支：world.py、factions.py、npcs.py、items.py、enemies.py、events.py、quests.py、maps.py、lore.py……
  build_pack.py        把各支的輸出合成一個世界包（manifest、content、sources）
  coverage.py          文件的 id 對世界包的 id，雙向對帳（文件有包沒有、包有文件沒有）
  out/                 轉換輸出（<種類>.json＋<種類>.src.json）；是產物，要不要提交見 D1
```

原則：

1. **照原樣轉寫**：不改數值、不補沒寫的欄位、不改文字（潤色已經做完）。表格寫「照表」的就留空由引擎預設（敵人的 `mods` 寫「照表」→ 不寫）。
2. **認不得就列報告，不猜**：每支轉換器輸出 `unresolved`（行號、原文、原因）。三類：字典查不到的詞、欄位對不起來的格、型別不對被丟掉的欄位。報告是回給總指揮的「規格問題」，不是默默略過。
3. **字典是資料**：效果詞、條件詞、地名、勢力短名各一個 JSON，由 cpp-data 初稿、總指揮抽看。字典缺一條，轉換器就多一行 `unresolved`，補完重跑。
4. **欄位表當目標**：轉換器啟動時讀 `engine/data/schemas/<種類>.json`，輸出前自己先過 `required`／`enum`；欄位表變了（M7 收尾後）會直接報，不用人工追。
5. **C 類（散文→結構）分兩步**：轉換器先把能機械取的欄位（id、名字、階、層、價、級、牌子、容量、消耗）取出來，產生「待翻譯清單」；再交給文件代理或 cpp-data 用欄位表與封閉鍵清單逐筆翻譯，**每一筆翻完就過 `checkEntry`**。翻不出來的留 `pending`（引擎現有的做法）並列在報告。
6. **年齡**：轉換器不處理年齡規則（交給 `validate`）；`age` 欄文件沒寫就不填。

### 3.3 世界包的形狀與放哪裡

- 兩種做法（D1）：**(a)** 另開一個正式基本世界包（`role: base`），和 `engine/data` 的暫定包並存，介面開局改載它；`engine/data` 留給測試。**(b)** 就地覆蓋 `engine/data` 的基本世界，整批換掉。
- 理由與風險寫在 D1：(b) 會讓數百個依賴 `CORE_PACK` 的測試與冒煙紅掉（它們用 `npc_lian`、`en_*`、`ev_*` 這類 id）；PLAN 與 project.md 都說「內容類是暫定示意資料，不再匯入新內容，正式內容經世界編輯器匯入」，沒有說測試怎麼辦。
- 不論哪種，**驗證時把轉換後的包當 `role: base` 放進 `builtin`**（`checkWorld` 的 `builtin` 欄位）；要走「玩家包的路」（編輯器匯入）驗證時，再包成 `role: player`、`needs.packs: ['rules']` 疊在規則包上（`parsePackJson` 只收 `player`）。兩條路用同一套 `checkWorld`，吃的是同一種 JSON，這就是 PLAN 2「和玩家的世界包走同一套驗證」的意思。
- 規則包（`RULES_PACK`）不變。
- **2026-12-05（IMP-1-cli 的發現）**：規則包單獨載入有 39 條引用斷了，全部指向 `skill`（`action_kind` 等引用 `skill/perform`……；`attribute`、`skill` 現在放在 `BASE_PACK`）。所以正式基本世界**一定要帶 `attribute` 與 `skill`**，不然載不進來；D9 說這兩個是規則、不匯入，建議把它們挪進規則包（見 IMP-1-cli 第 4 節的選項與 D10）。正式包放 `engine/packs/base/pack.json`（現在是空殼；`id: base`、`role: base`），轉換的中間產物留在 `tools/import/out/`。

### 3.4 世界書條目怎麼從 `world/` 拆出來（PROMPTS 9.2）

規格：由 `world/` 的文件拆成條目，每類一檔（`districts`、`factions`、`npcs`、`net`、`wild_ai`、`culture`），格式是酒館世界書（`uid`、`comment`、`key`、`keysecondary`、`content`、`order`、`constant`、`disable`）加 `extensions.cpp`（`mode`、`adult`、`topics`、`tasks`、`districts`、`layer`、`gate`、`variants`）；**只寫散文**；用繁體；城市常駐條目放 `shared/blocks.json` 的 `city`，不在這裡。

做法：

1. **單位**：一個條目＝一個有標題的段落（`###`）。DISTRICTS 各區一條（`mode: district`，`districts: [區 id]`）；CORPORATIONS 與 GANGS 各勢力一條（`mode: keyword`，`key` 取勢力全名、短名、英文名）；CULTURE 各文化一條；NPCS 每位人物一條（`key` 取名字與稱呼）；WORLD、LIFE 的規則性說明（用語、法律、錢）併成少數 `constant` 以外的關鍵字條目。
2. **秘密**：NPCS 的「秘密」與主線真相拆成「公開」與「揭露後」兩條，後者用 `gate.flags`（PROMPTS 9.3）。旗標 id 要從批 4 的任務線取，所以**公開的條目先轉，揭露後的等批 4**。
3. **成人旗標與題材**：`extensions.cpp.adult`、`topics` 只照原文章節標示（例：CULTURE 的對應節、NPCS 的「傾向」）轉成欄位，不自行判斷、不刪句。
4. **轉換不是自動的**：標題與 `key` 可以機械取，「只寫散文」要求把表格與規則性文字去掉，這一步是 C 類。建議：腳本先切段、列清單，文件代理依清單逐條整理成散文，我再轉成 `lore_entry` 過檢查。
5. **預算**：PROMPTS 9.6 有字數預算與預設條目；整批條目數量與字數要在轉換後用 `studio/prompts/lore.ts` 的預算工具試一次（超出預算的條目會被標 `over_budget`，那是排序與 `mode` 的問題，不是刪字的理由）。
6. 現有的 6 筆（E）與 7 筆（U）示意條目整批換掉。

### 3.5 匯入後怎麼驗

由淺到深，每一層過了才進下一層：

| 層 | 做什麼 | 工具 | 通過標準 |
|---|---|---|---|
| 0 轉換報告 | 每支轉換器的 `unresolved` | `tools/import/` | 只剩已知、已列給使用者的 |
| 1 對帳 | 文件的 id 與包的 id 雙向對 | `tools/import/coverage.py` | 兩邊差集為空，或每一筆差集都有理由（例：具名敵人不在名單裡） |
| 2 schema | 每一筆照欄位表與年齡檢查 | `studio/schema` 的 `checkEntry`；`checkWorld(ctx, { schema: true, trial: false })` | 0 個 `error` |
| 3 載入 | 包當 `base` 進 `builtin`，建 kernel：`validate`、`checkRefs`、各功能的 `ready` | `previewWorld` 或 `checkWorld(…, { trial: true })` | 載入報告 `status: ok`、`excluded` 為空、`problems` 空；引用不斷 |
| 4 內容警告 | 旗標讀寫關係、未宣告的計數器、效果與條件引用的種類 | 載入報告的 `warnings[]`；`studio/world` 的 `buildUsage`／`undeclaredCounterMsg` | 警告逐條有人認領（真問題改資料；設計如此的記進本文件） |
| 5 規則包引用 | 規則包裡指到內容 id 的欄位（1.9） | `checkRefs` | 0 斷 |
| 6 現有測試 | `engine/tests/data` 的資料測試（`schemas.test.ts` 等）對新包重跑一遍 | `npx vitest run tests/data` | 全過 |
| 7 冒煙 | 用新包開局，跑主幹（固定種子、AI 關閉）；第 31 張冒煙的情境改載新包 | `cpp-smoke`、`tests/smoke` | 主幹不斷 |
| 8 抽看 | 總指揮抽看每批各種類的前十筆、最長一筆、最怪一筆（在編輯器裡看） | UI 世界編輯器（「和內建比較」「用在哪」） | 無異議 |

驗證的命令列：**已做（IMP-1-cli，2026-12-05）**：`cd engine && npm run check-pack -- [選項] <包.json>...`，輸出 JSON 報告（錯誤、警告、每種內容的筆數、載入報告），有錯退出碼 1。層 2、3、4、5 都從這裡跑：base 模式（包當 `role: base` 放進 builtin；預設疊在規則包上）是整份正式世界的最後關卡，player 模式（包成玩家的包、疊在規則包與暫定基本世界上）給小的、玩家寫的包；`--fill-legacy` 讓還沒做完的包（空殼、切片）沒寫的種類從暫定基本世界補；內建的包載入失敗時**列出全部**問題（引擎的訊息只留前 5 條）。用法與報告欄位見 [IMP-1-cli](IMP-1-cli.md) 第 1 節。

### 3.6 出處怎麼記（交代的要求：每一批資料在檔案或欄位裡註明出處）

- 不在每一筆裡加欄位（引擎只收認得的欄位，多的鍵 `validate` 會擋或警告，而且那會讓玩家包的格式和基本世界不一樣）。
- 每個輸出檔旁邊放 `<種類>.src.json`：`{ "<id>": { "doc": "docs/content/EVENTS_CITY.md", "section": "街頭／蜂巢・白天", "line": 21 } }`，另有一筆 `_batch`：`{ "batch": 3, "date": "...", "tool": "tools/import/events.py", "unresolved": N }`。
- 提交到 `engine/data/index.ts` 的 `SOURCES` 那種一行一種類的出處，匯入完成後由 cpp-data 補一份。
- 暫定的東西照現有做法寫進 `PROVISIONAL`。

## 4. 文件與資料的差距清單

我抽查到的；每一條標「文件」「引擎」哪一邊要動、是否擋匯入。

| # | 差距 | 在哪 | 誰要動 | 擋匯入？ |
|---|---|---|---|---|
| G1 | **PLAN 1.1 提的「SITES 12.3 模板 24 對 30」已經修了**（SITES 12.3 與 DISTRICTS 1.3 都寫 30 張；commit 5c9649a「SITES 補六張模板」）。PLAN 1.1 那一句「留給第 4 批」過期了；COMMISSIONS 第 384 行還寫「約 24 張起」；DATA 1.2 的總數 158／64／94 實際是 159／64／95 | PLAN 1.1、COMMISSIONS、DATA 1.2 | 文件代理（小） | 否 |
| G1′ | **街區、橋接區、要地、任務區域沒有版面稿**：`block`、`site`、`area` 都要有 `map`。DISTRICTS 1.3 的手工量（39＋31＋約 70 層＋約 27 層）至今只有示意包的 8 塊手畫街區與通用樣板 | DISTRICTS 1.3、SITES | 要有人畫（D5） | **是**（世界跑不起來） |
| G2 | **FACTIONS 第 9 節的樣本與引擎不符**：樣本有 `kind`、`major`、`patron`、`branch`、`turf`、`favor_start`、`origin_bonus`、`favor_sources`、`favor_effects`、`hostility_*`、`rules` 與 `relations[]`；引擎 `faction` 只有 `id`、`name`、`short`、`class`（`class` 的值也不同：樣本 `kind: street/public`、引擎 `class: corp/street/public`） | FACTIONS 9、`faction.json` | 使用者決定 D3，再由 cpp-architect（種類）或文件代理（刪樣本） | 部分：基本欄位不擋 |
| G3 | **ITEMS 第 10 節的樣本是舊寫法**：`legality: "registered"`（引擎 enum 是 `register`）、`trade_category`、`license_price`、`base: { dice, range, mag… }`（引擎的設計圖是平的 `dice`、`range`、`mag`）、`drug` 當獨立種類（引擎是 `item` 的 `category: drug`）。DATA 7.1、7.2 與欄位表才是準的 | ITEMS 10 | 文件代理（改樣本或刪），不擋 | 否（轉換器照欄位表，不照樣本） |
| G4 | **DISTRICTS 1.1、第 2 節的欄位沒有對應的資料欄位**：曝露度容忍 0～3、對獸化的態度、增援時間、子網的蕾絲色、街頭事件表；`district` 欄位表只有 `security`、`style`（一句話）。`sites/alarm.ts` 的註解也寫「那一區的預設增援時間沒有資料欄位」 | DISTRICTS、`district.json` | D4 | 否（先放進世界書與 `security` 文字） |
| G5 | **效果的中文詞字典與引擎的效果清單對不上**：EVENTS_CITY 開頭的字典與 EVENTS 2.4 有 `city_event`、`condition`、`lock`、`fight`，`k.effects.kinds()`（124 種）查不到；DEFEAT_EVENTS 另寫 `flag tuning:…`、`hostility_floor`、`record_leak`、`condition habit`（前三個引擎有登記，`condition` 沒有）。有些可能是選項專用的鍵（`fight`）或改名（`lock`→`cyber_lock`），需 cpp-architect 或 cpp-data 對照 EVENTS 2.4 確認 | EVENTS 2.4、EVENTS_CITY、DEFEAT_EVENTS | 先由 cpp-data 列對照表交總指揮；缺的效果由 cpp-architect 決定補或改文件 | **是**（對批 3、4 的事件） |
| G6 | **`city_event` 與「城市的大事」種類**：LIFE 8.2 十三件大事、EVENTS 2.4 的效果 `city_event`，引擎兩樣都沒有；任務與事件寫了這個效果就載不進去 | LIFE 8.2、EVENTS 2.4 | M7 之後第一批（種類） | 對用到的事件是 |
| G6′ | **NPCS 的欄位和 `npc` 對不上的幾處**：(1) 文件「行程」六個時段對 `haunts`；(2) 「傾向」散文對 `tendencies`（軸與標籤的等級）；(3) `bridge` 四個參數、`sink`、`paths`、`attrs`、`skills`、`affinity_gates`（六位中間人各三道）文件多半沒有明寫，在 QUESTS 與 NPC_SYSTEM 裡；(4) `look.body` 十四欄要從「外觀」一段推（值是中文詞，且「之後補英文 id」）；(5) 「沒有年齡」者 `age` 不填 | NPCS 1.2、DATA 8 | cpp-data 翻譯時逐項列「文件沒寫」清單，不補數值 | 否，但 `npc` 會很稀 |
| G7 | **技能沒有 id**；`skills.csv` 的 id（雜湊式）與引擎現有 54 個（語意式）完全不同；SKILL_TREES 的「前置」欄寫的是技能名，要靠 id 對照表才能轉成 `after` | SKILL_TREES、NIGHT_LESSONS、`skills.csv` | D2 | **是**（技能與夜課） |
| G8 | **技能效果詞彙**：現有 54 筆中 49 筆的 `net` 或 `opinion` 是 `{ pending, text }`；SKILL_TREES 的現實欄也有 DATA 2 清單以外的寫法時要停下來問（例：機師樹的機甲鍵是 M6、M7 才補的）。共鳴的 `effect` 同樣有 `pending: true` | SKILL_TREES、DATA 2 | D6 | 否（允許 `pending`）／是（要完整） |
| G9 | **ENEMY_ROSTER 與引擎的筆數**：文件 224、引擎 170（見批 2）；「預定新增」兩段（簾後館八種文化約 40 種、永晝園約 50 種碎片）文件第 4330 行寫「還沒寫」；`en_ev_*` 十二筆只在一行裡列名 | ENEMY_ROSTER 末尾、PLAN 5.3 | 文件代理補寫（或延後） | 否 |
| G10 | **QUESTS 內嵌的東西不是獨立條目**：`commission`、`opinion_setup`、`goal_*`、獨特零件（ITEMS 12 的零件在 QUESTS 的結局裡引用，要先有） | QUESTS、COMMISSION_TEMPLATES、ITEMS 12 | 轉換器拆 | 否 |
| G11 | **DATA 還說「目前寫好 46 張欄位表」**，實際 159 張全有 | DATA 開頭、1.3 | 文件代理（小） | 否 |
| G12 | **指南**：UI 3.6 列 55 張，GUIDES 只寫 6 張，且引擎沒有種類；`ui/scripts/build-content.mjs` 另外從 GUIDES.md 抽到介面（兩份資料來源） | GUIDES、UI 3.6 | M7 之後第一批 | 對指南是 |
| G13 | **介面也有一份從文件抽的內容**：技能樹、夜課、指南由 `build-content.mjs` 在建置時從 SKILL_TREES／NIGHT_LESSONS／GUIDES 抽出，不讀世界包。匯入之後世界包裡也有同一批技能，**會有兩個來源**（D8） | `ui/` | 使用者決定、cpp-ui | 否，但會分岔 |
| G14 | **`tools/data_enemies_gen.py` 的輸入 `keep.json` 不在 repo**；跟班條目寫在腳本裡 | `tools/` | cpp-data 重寫時處理 | 否 |

## 5. 建議的開工順序

**M7 收尾的工單不擋這條路**（理由在第 0 節第 4 點）。需要等 M7 的只有四件：①**第 7 步裡 `area` 的轉換**（`gen` 的出口）等 `M7-engine-followups` 第 11 項；②**指南種類與其他六種新種類**是 M7 之後第一批；③`AX` 的店資料與 `shop` 轉換可以同一批做，**不必等 AX**（AX 是加資料）；④最後一次欄位表對帳在 M7 全部收尾（第 31 張冒煙完成）之後。

每一步的括號是「交給誰」。同時最多兩個子代理（project.md），所以相鄰兩步可以並行的我標了「∥」。

| 步 | 做什麼 | 交給 | 前置 | 產出與驗收 |
|---|---|---|---|---|
| 0 | 使用者回第 6 節 D1～D9 | 使用者 | — | 決定寫進 DECISIONS |
| 1 | 命令列驗證工具：`engine/` 的匯入檢查（讀包路徑，跑 `checkWorld`／`previewWorld`，輸出 JSON 報告）。**已做（2026-12-05，[IMP-1-cli](IMP-1-cli.md)）**：`npm run check-pack`；對 `BASE_PACK`（`@base`）0 錯、0 警告；空殼正式包 `engine/packs/base/pack.json`（加 `--fill-legacy` 過；不補時卡在規則包引用 `skill`，見 D10） | cpp-feature | D1 | 能對 `BASE_PACK` 跑出 0 錯（自證）：**達成** |
| 2 | `tools/import/lib`（md、pack、coverage）與字典骨架；把 `data_enemies_gen.py` 的欄位對照搬進來 | cpp-data ∥ 1 | — | 單元自測：對 ENEMY_ROSTER 轉出的前 20 筆與 `engine/data/world/enemies.json` 逐欄 diff 為 0<br>**狀態（2026-12-05）：完成**（工單 [IMP-2-lib](IMP-2-lib.md)）。前 20 筆逐欄 diff 為 0；`lib/md.py`、`lib/pack.py`、`lib/coverage.py`、字典骨架（`dict/*.json`）與 `enemies.py` 都在 `tools/import/`；44 個單元測試全過。區 id、物品 id 沒有設計書依據，字典留空（要使用者決定，見工單第五節） |
| 3 | **切片 A（機械）**：`maps.py`（COMMISSION_MAPS→`special_map`）、`enemies.py`（ENEMY_ROSTER→`enemy`、`pr_opponent`）、`factions.py`、`facility.py`（SITES 16）、`transit.py`、`stream_goal`／`commission_type`／`commission_modifier`／`commission_link`（COMMISSION_TEMPLATES） | cpp-data | 1、2 | 層 0～3 過；覆蓋對帳<br>**狀態（2026-12-05）：機械部分完成**（工單 [IMP-3-slice-a](IMP-3-slice-a.md)）。進包 286 筆（enemy 143、faction 29、facility_type 43、special_map 19、stream_goal 2、commission_modifier 50），層 0～3 過；commission_type／commission_link／pr_opponent／transit_line 必填欄位設計書沒有成欄，只出 partial；題目 L1～L11（第 9 節格式）見工單第 4 節<br>**重跑（2026-12-05，IMP-3b-slice-a-rerun）**：文件補了欄位（DOC-L-fields）之後轉換器改讀新欄位，進包 306 筆（special_map 30 個模板 52 張圖、commission_link 9，其餘同前）；`commission_type`、`pr_opponent`、`transit_line` 仍 0 筆（`brief`、`strength`、權重、站的街區待補），check-pack 仍是同樣 21 條別批的錯；工單 [IMP-3b-slice-a-rerun](IMP-3b-slice-a-rerun.md) |
| 4 | **切片 B（物品）**：`items.py`（ITEMS→`item`、`blueprint`、`part`、`quirk`、`construct`、`skin`、`quickhack`、`mech_*`、`vehicle*`，借 `items_audit.py`）；`position` | cpp-data ∥ 5 | 3 | 層 0～3；`items_audit.py` 對轉出的包再過一次<br>**狀態（2026-12-05）：機械部分完成**（工單 [IMP-4-slice-b](IMP-4-slice-b.md)）。進包 281 筆（construct 124、skin 102、mech_frame 29、mech_weapon 14、vehicle 12）；`item`（556）、`blueprint`（317）、`part`（724）、`quickhack`（19）、`position`（14）必填欄設計書沒有成欄，只出 partial；`quirk`、`vehicle_mod`、`vehicle_shop` 設計書沒有表；層 0～3 過（對 slice-ab-lore 剩 5 條錯：2 條 `mw_shotgun_cannon` 類型待補、3 條二手車沒有 id）；題目 T1～T11（第 9 節格式）見工單第 7 節 |
| 5 | **世界書拆條**：切段清單（腳本）→ 散文整理（文件代理）→ `lore_entry`（cpp-data） | 文件代理＋cpp-data | 無（公開條目）；揭露條目等第 9 步 | PROMPTS 9.6 的預算試跑<br>**狀態（2026-12-05）：前半完成（切段與機械欄位；工單 [IMP-5-lore](IMP-5-lore.md)）**。`tools/import/lore.py` 讀八份 `docs/world/`，284 個標題切成 266 段（18 個標題只有子標題），其中 143 段出條目骨架（勢力 28、人物 80、文化 30、人物以外的有標題段落 5）全過欄位表，8 個區條目 `districts` 留空標 `pending_district_id`（I1），NPCS 的 79 段「秘密」與 WORLD 2.3「真相」標揭露後、先不出條目；待整理清單在 `tools/import/out/lore.todo.json`。**後半：散文整理完成（IMP-5-lore-prose，224 條）；正式欄位完成（2026-12-05，工單 [IMP-5c-lore-entries](IMP-5c-lore-entries.md)）**：`tools/import/lore_build.py` 產出 `out/lore_entry.json` 247 筆（區 8、勢力 30、關係 3、人物 85、文化 30、內海與蕾絲 4、世界 19、日常 13、傳聞 13、流竄 AI 42），uid 1001 起，K1～K11 照裁決拆分，過欄位表與引擎規則；`check-pack --fill-legacy` 層 0～3 過（21 條錯與只有切片 A 時逐條相同）；9.6 預算試跑：一般情境送 2,400～5,500 字，關鍵字組 5,000 是真正的限制。**揭露後條目（81 條 `reveal`）未做**，等第 9 步旗標；新的待決 P1～P8 見工單 |
| 6 | **版面**：街區、橋接區、要地、任務區域的格子圖 | 依 D5（畫圖的代理＋cpp-data 轉 `special_map`） | D5 | 每張過 `specialMapProblems`（連通、標記數量） |
| 7 | **切片 C（世界與人）**：`district`、`block`、`site`、`area`、`job`、`residence`、`shop`、`fixer`；`npc`（骨架：id、名字、年齡、性別、勢力、職業、住處、`note`；結構欄位逐項列「文件沒寫」） | cpp-data | 3、6（版面）、D3、D4 | 層 0～5 |
| 8 | **字典與事件轉換器**：效果與條件字典、`events.py`（LURE→ADULT→CITY）、`defeat.py`；認不得的詞出報告 | cpp-data（字典給總指揮抽看；G5 先交 cpp-architect 對照） | 3、4、7 的 id；G5 | 層 0～4；報告的未解詞逐一處理 |
| 9 | **任務與委託**：`quests.py`（拆內嵌的 `commission`、`opinion_setup`、`goal_*`）；之後補世界書的「揭露後」條目 | cpp-data | 8 | 層 0～4；旗標與計數器的警告歸零或有理由 |
| 10 | **技能與夜課**：先骨架（id、前置、種類、容量、消耗、份量）；再效果翻譯（文件代理＋cpp-data；每筆過 `checkEntry`；翻不出的留 `pending`） | cpp-data；翻譯用文件代理（sonnet） | D2、D6 | 骨架 216＋64＋25＋40 筆 |
| 11 | **移出這次匯入，放 roadmap（使用者 2026-12-05）**。原：**新種類出來之後**（M7 之後第一批）：指南、系列、線索池、城市的大事、動態牆路人、稱呼範例、競技場場地 | cpp-architect（種類）→cpp-data（轉）→cpp-ui | 該批工單 | 補進同一個包 |
| 12 | **整合**：`build_pack.py` 合成正式基本世界；對規則包的引用對一次（1.9）；介面改載（依 D1） | cpp-data、cpp-ui | 3～10 | 層 0～7 全過 |
| 13 | **M7 收尾之後重跑**：欄位表變動由轉換器自己報；第 31 張冒煙改用新包 | cpp-data、cpp-smoke | M7 全部 | 層 0～7 |
| 14 | 匯入完成後的完整審查與白箱／邊界（project.md 已定） | cpp-reviewer、cpp-tester-* | 12 | 照 project.md |

可以先動的是第 1、2、3、5（公開條目）；第 4 緊接著；其餘要等決定或前一步。

## 6. 需要使用者決定的題

格式：前因／選項與後果／建議／不決定會卡什麼。

**D1. 正式的基本世界放哪裡，`engine/data` 的暫定資料怎麼辦**
- 前因：PLAN 說內容類整批換掉；但 `engine/data` 的暫定資料同時是數百個測試與冒煙的夾具（例：用 `npc_lian`、`en_*`、`ev_*`）。另外介面開局載的其實是 `ui/src/data/demo/` 的示意包（區、街區、版面、商店、打工、住處等都只在那裡，`engine/data` 沒有任何街區）。所以要換的有兩份。
- 選項：(a) 新增一個正式基本世界包（例：`content-pack/base/`，`role: base`），`engine/data` 與示意包原封不動留給測試，介面開局改載新包——測試不紅、可以並存與對照，代價是 repo 多一份大資料、兩份內容會分岔，之後的修正要記得改哪一份。(b) 就地覆蓋 `engine/data` 的基本世界——只有一份資料，代價是大量測試要重寫夾具（工作量大、風險高），測試也從此依賴正式內容（內容一改測試就紅）。
- 建議：(a)。測試照 project.md 本來就該「自帶最小假資料」，把 `engine/data` 逐步縮成測試夾具；正式包放在介面載入的位置。
- 不決定會卡：第 1、12 步（驗證工具的目標與最後的整合）；其他轉換可以先做，輸出放 `tools/import/out/`。

**D2. 技能與夜課的 id**
- 前因：SKILL_TREES、NIGHT_LESSONS 沒有 id；引擎現有 54 個技能用手寫的語意 id（`sk_gunner_instinct`），圖示用的 `skills.csv` 是 280 個雜湊 id（`sk_gun_01501a`），兩邊一個都不重疊。技能名是中文，沒有現成的英文 id。
- 選項：(a) 沿用現有 54 個語意 id，其餘 226 個用 `skills.csv` 的雜湊 id——不用想名字，圖示對得上，但同一棵樹裡兩種風格並存、現有 54 筆要和 csv 的名字對一次。(b) 全部用 `skills.csv` 的雜湊 id，現有 54 筆改 id——一致、圖示對得上，但要改所有引用（任務、出身、測試、存檔）。(c) 全部重新取語意 id——可讀，但要替 280 個中文名取英文名，等於「補沒寫的東西」，而且和圖示對不上。
- 建議：(a)，並產生一份「技能名→id」對照表（`tools/import/dict/skills.json`）讓前置欄能轉；之後想統一再由使用者決定。
- 不決定會卡：第 10 步（技能與夜課）。

**D3. 勢力之間的關係、好感與敵對值的來源要不要變成資料**
- 前因：FACTIONS 第 3 節（關係表）、第 7 節（各勢力特有的好感與敵對來源與效果）寫得很完整，但 `faction` 種類只有名字、短名、類別；引擎怎麼用這些（好感段、敵對段、主從作用）由規則表與程式處理，沒有地方放「誰是誰的金主」「這家的好感怎麼漲」。
- 選項：(a) 只當世界書（AI 看得到、玩家看不到數字）——不用改引擎，立刻可匯入，但這些設計不會影響遊戲規則。(b) 加欄位或新種類（例：`faction` 加 `relations`、`favor_sources`）——設計落地，但要 cpp-architect 設計、cpp-feature 實作讀取，是新工單。(c) 先 (a)，之後 M7 後再 (b)。
- 建議：(c)。這一批文件的潤色已完成，先讓世界跑起來；關係與好感來源本來就是 PLAN 5.3 還掛著的「FACTIONS 第 7 節和 QUESTS 的勢力線逐家再對一次」。
- 不決定會卡：批 1 的勢力不卡（先用四欄）；卡的是之後要不要把第 3、7 節拆進資料。

**D4. 區的曝露度容忍、獸化態度、增援時間、子網色**
- 前因：DISTRICTS 1.1 與第 2 節各區都有這幾個值，`district` 欄位沒有；引擎裡似乎也沒有東西讀它們（曝露度只讀到 SKIN 與場景的曝露度；增援的預設時間 `sites/alarm.ts` 註解寫沒有資料欄位）。
- 選項：(a) 只寫進世界書與 `security`／`style` 的文字——不動引擎，設計不生效。(b) 加欄位（`district` 加 `exposure_tolerance`、`beast_attitude`、`reinforce_minutes`、`lace_color`）並實作讀取——設計落地，是新工單（DOWNTIME 的區域狀態與 `exposure` 已有地方可接）。
- 建議：(a) 先匯入，(b) 列進 M7 之後的待辦。
- 不決定會卡：不卡批 1 轉換；只決定這些值之後會不會生效。

**D5. 街區、橋接區、要地、任務區域的格子版面誰畫、什麼時候畫**
- 前因：`block`、`site`、`area` 都要有 `map`。文件沒有這些版面（DISTRICTS 1.3：街區 39、橋接區 31、要地約 70 層、任務區域約 27 層；「整個專案最大的一筆內容工作，排程上分批做：先蜂巢、四十二番街、舊港」）。目前只有示意包的 40 塊街區（8 塊手畫、其餘通用樣板）。
- 選項：(a) 先用示意包現有的版面當佔位，匯入時 `block`、設施表與出口照文件，版面之後逐區替換——世界馬上跑得起來，但街道長得都一樣。(b) 依 DISTRICTS 的順序先畫前期三區（蜂巢、四十二番街、舊港）的 16 塊街區與其橋接區、要地，其餘區沿用佔位——工作量中等，前期的體驗是真的。(c) 全部畫完才匯入——最完整，但擋住批 1 以後所有要引用街區的轉換。
- 建議：(a) 開始，並行做 (b)；版面的設計與轉成 `special_map` 另開工單（畫的人看 `docs/art/street-*.svg` 的區域圖與 DISTRICTS 各區的地標表）。
- 不決定會卡：第 6、7 步與第 12 步的整合；不卡批 2～4 的轉換器開發（它們用佔位 id 試載入）。

**D6. 技能效果的翻譯做到多完整才算「匯入完成」**
- 前因：SKILL_TREES 的現實／內海／輿論三欄是散文，要翻成 DATA 2 的封閉操作樹。引擎現有的 54 筆已經允許 `{ pending: true, text }`（49 筆）。216 技能＋40 共鳴要逐筆讀懂再寫，量很大，也最容易「翻錯」。平衡是另一個工作階段，數值照原樣轉。
- 選項：(a) 允許 `pending`，只翻設計書已寫得清楚、封閉鍵清單裡有的——快，引擎上有的技能效果先生效，其餘仍顯示文字；(b) 全部要翻完才算完——完整，但要新增或補封閉清單的鍵，可能回頭動引擎（欄位與效果詞彙）。
- 建議：(a)，翻不出的列成清單，交給引擎補詞彙的批次。
- 不決定會卡：第 10 步的驗收標準。

**D7. 轉換工具誰寫、寫在哪**
- 前因：project.md 的分工是 cpp-data 改資料、cpp-feature 改程式；`tools/data_enemies_gen.py` 先例是 cpp-data 寫的（M1-data-enemies）。`engine/` 裡的檢查工具涉及 `engine/` 的程式，要 cpp-feature。
- 選項：(a) `tools/import/`（Python）由 cpp-data 寫，`engine/` 的驗證入口由 cpp-feature 寫（我上面的排法）；(b) 全部交 cpp-feature；(c) 全部 cpp-data（包括 vitest 檢查入口）。
- 建議：(a)。
- 不決定會卡：第 1、2 步（可以同時開工，不卡別的）。

**D8. 介面的技能樹、夜課、指南要不要改成讀世界包**
- 前因：`ui/scripts/build-content.mjs` 在建置時從設計書抽這幾份給介面，不經世界包；匯入之後世界包裡也有技能與夜課，會有兩個來源（G13）。指南的種類還沒有。
- 選項：(a) 維持現狀（介面抽文件），世界包另走；(b) 介面改讀引擎的 `path`／`ability`／`night_skill`（讓玩家改的世界包也能改技能樹畫面）；(c) 先 (a)，指南種類出來時一起改成 (b)。
- 建議：(c)。
- 不決定會卡：不卡轉換；卡「玩家用世界包改技能，畫面看得到嗎」。

**D9. `perk`（特質）與 `origin`（出身）算不算這次要匯入的內容，CHARACTER 4 寫完了沒有**
- 前因：PLAN 5.2：特質清單與七個出身特質「在潤色那一步一起寫；在那之前引擎用暫定示意資料」。潤色已經做完，但 CHARACTER 第 4 節是系統文件，不在潤色四批內，我沒有查到「寫完」的紀錄；現有 `perk` 29 筆有一部分借自介面的 `TRAITS`。
- 選項：(a) 算內容，轉換前要先確認 CHARACTER 4 的清單完整；(b) 算規則，不匯入，維持現狀；(c) 先 (b)，等 CHARACTER 4 確認寫完後轉。
- 建議：(c)，並請總指揮確認 PLAN 5.2 這一行是否還有效。
- **清單已寫完（2026-12-05，DOC-perks）**：CHARACTER 4.5 節；`perk` 68 特質＋20 缺陷、`origin` 七個出身特質對上；QUESTS 出身開場沒有引用特質 id，沒有斷點。見 [DOC-perks](DOC-perks.md)。
- 不決定會卡：`origin`、`perk` 的轉換；`QUESTS` 的出身開場（七種出身）引用出身特質，不確定時會有斷引用。

**D10. `attribute`、`skill` 放哪個包**（IMP-1-cli 的發現；2026-12-05；**使用者裁決 (a)，已完成：IMP-6-rules-kinds（2026-12-05）**——24 筆挪進規則包；實測指向 `skill` 的斷引用清掉了，但規則包單獨載入還剩 27 條指向 `faction`／`item`／`enemy`，見 [IMP-6-rules-kinds](IMP-6-rules-kinds.md) 第 4 節、I7）
- 前因：規則包單獨載入有 39 條引用斷了，全指向 `skill`；`attribute`、`skill` 因為不可蓋放在 `BASE_PACK`（`engine/data/index.ts` 的 `BASE_KINDS`）。D9 說它們是規則、不匯入。結果：正式的基本世界如果沒帶這兩個種類，整個 builtin 載不進來（空殼過不了嚴格檢查，要加 `--fill-legacy`）。
- 選項：(a) 把 `attribute`、`skill`（24 筆）挪進規則包——規則包自給自足、正式基本世界不用複製、空殼不補也過；要改 `BASE_KINDS` 與 `engine/tests/data/M7-data-packs.test.ts` 的分法（cpp-data／cpp-architect 的小工單）。(b) 正式基本世界原樣複製這兩個種類——不動引擎，但兩邊各一份，日後改要記得兩處。(c) 維持現狀、轉換期一律 `--fill-legacy`——最後的整合（第 12 步）會卡住，到時還是得選 (a) 或 (b)。
- 建議：(a)，在第 3 步（切片 A）開工前做，免得每張轉換單都自己帶 `--fill-legacy`。
- 不決定會卡：第 12 步的整合；不卡轉換（先用 `--fill-legacy`）。

## 7. 這次盤點沒有做的事（誠實列出）

- 沒有逐份文件抽查所有欄位：抽查的是批 1～4 每份文件的標題、表頭、各種類的一到數筆樣本，以及與欄位表、DATA 節的對照；上面的筆數用標題計數與指令算出，是「約」。
- 沒有核對 G5 的四個效果詞：只確認它們不在 `k.effects.kinds()` 清單；它們可能是選項專用鍵或舊名（交 cpp-architect 對照 EVENTS 2.4）。
- 沒有評估 `ui/` 的畫面接線（匯入後介面開局要改載新包，屬 D1／第 12 步）。
- 沒有改任何檔案，除了這份文件；轉換用的暫存腳本與輸出都在 scratchpad。


## 7. 使用者裁決（2026-12-05）

- D1：正式基本世界另開一個正式包。示意包（ui/src/data/demo）與 engine/data 的示意資料保留，**但之後新寫的測試一律改用正式包**；舊測試隨匯入逐批改到正式包。
- D6：使用者問「現在還有無法實現的功能嗎」——盤點結果見 dev/work/skill-gaps.md（59 欄中 50 能寫、6 差小鍵、3 缺機制；全部 216 技能粗估 25～30% 有一欄落在後兩類）。等使用者決定。
- D2、D3、D4、D5、D7、D8、特質清單（D9）：照建議。

## 8. 開工紀錄

- 2026-12-05：第 8 步（IMP-25，cpp-data）轉換器完成、進包少：`events.py`（LURE→ADULT→CITY）、`defeat.py`、`lib/ev_*.py`、`dict/events.json`、27 個測試（共 264 個過）；事件 679 件進包 10、戰敗事件 64 件進包 0，其餘整件放 `*.partial.json` 並列原因；check-pack 31 個錯誤不變（原因是 `stream_goal.check.event` 列舉太窄，不是事件）；BL1～BL12 待裁決（沉溺範圍條件、觸發點對照、`district`／`job` 等切片 C 的 id、代名詞、必填欄位、戰敗事件的登場與繼承）。見 [IMP-25](IMP-25.md)。
- 2026-12-05：DRAW-5 完成（文件代理；AU2 第五批）：地下層與垃圾滑道 29 張（街區 6、橋接區 6、要地 7 層、任務區域 10 層）、2,511 格，寫進 `docs/content/LAYOUTS.md` 第 41～48 節；`special_map` 132 份 0 錯、出口 148 個全相反、佔位 0；`area.partial` 10 筆（垃圾滑道的入口設施四號塔沒有，BH4）；單元測試 `test_area_data_ay7` 等資料代理改。見 [DRAW-5](DRAW-5.md)。
- 2026-12-05：IMP-23 完成（cpp-data；DRAW-4 後續）：橋接區的 F 進設施表、`build_slice_a.py` 讀 `transit.convert()` 讓 5 條交通線整條進包並做引用檢查、單元測試改驗新狀態（236 個全過）；SITES 7、8 節 15 個要地入口寫回落層、BF5／BF7 的名字與站表寫回、11.1 補走私洞／骨場深處／荒地邊緣；覆蓋盤點（地下層與垃圾滑道、布丁的遊樂場未畫）；`special_map` 115 份 check-pack 0 錯，交通線引用 `block` 要等切片 C（BG1）；問題 BG1～BG7，見 [IMP-23](IMP-23.md)。
- 2026-12-05：IMP-22 完成（cpp-data；DRAW-3 後續）：單元測試的寫死數字改成從 LAYOUTS 數（234 個全過）；SITES／DISTRICTS 照 DRAW-3 的站名、設施與要地落層改寫，11.1 補神社坡防空洞與維修井；QUESTS 5116 改指 `map_st_paradise` 的 `f1`；重轉切片 A 後 check-pack 31 錯 9 警（31 錯全是已知 `commission_type`），`special_map` 0 錯；問題 BE1～BE5，見 [IMP-22](IMP-22.md)。
- 2026-12-05：IMP-21 完成（cpp-data；BB2、AX6）：`maps.py` 讀 LAYOUTS 的 `battle:` 固定寫法寫進 `special_map.battle`（熔爐 f4 `{ cover: "medium" }`）；QUESTS 7 處任務階段的 `map` 從暫用模板換成正式地圖（`map_pylon`、`map_bathhouse`、`map_depot`、`map_fence`、`map_paradise_1f`、`map_st_forge` 的 `f4`、`map_mascot_belly`），`spot` 欄未寫；單元 234 個過、check-pack `special_map` 0 錯；問題 BC1～BC4，見 [IMP-21](IMP-21.md)。
- 2026-12-05：IMP-20 完成（cpp-data；讀 LAYOUTS）：`maps.py` 新入口 `convert_layouts`，街區 16、橋接區 13、要地 6、任務區域 2、任務專用 `quest` 7 共 44 份進 `special_map`（切片 A 包 31 → 75，引擎 `specialMapProblems` 0 錯 0 警）；`block_exits.json`（AY2，AY5 佔位 5 塊）、`area.partial.json`（AY7，缺等級與敵人）、交通站填 `block`／`at` 8／21（AY8，仍 0 條線進包）；AW2 四件委託事件 `category: opportunity`；AY3、AY4 入口落層寫回 SITES；單元 232 個過；問題 BA1～BA7，見 [IMP-20](IMP-20.md)。
- 2026-12-05：IMP-19-catchup 完成（cpp-data；各引擎工單完成後轉換器與規則資料跟上的八項）：獵犬變體與四件委託事件、狀態列 67→70、`terms` 重產、`tg_voyeur`／`workplace`、區與街區 `mods`、`rogue_<id>` 計數器、後座力與無人機、特質 86 筆、`effect.opinion`、`mirror_foe` 陣列與事件任務的寫法函式；單元 217 個過，check-pack 切片 A＋B 31 錯（全是直播目標，等事件轉換）；問題 AW1～AW11，見 [IMP-19-catchup](IMP-19-catchup.md)。
- 2026-12-05：AUDIT-events 完成（cpp-architect；事件轉換前的內容覆蓋稽核，798 件）：塞不進去・大量 10 題（範圍表缺觸發點 75、蠱惑三段強度 82、選項層級篩選 50、委託第幾階段 25、城市的大事 23 等）、無法生效・大量 6 題（暫時狀態 179、生成角色不照性別 55、委託連動 67、沒人發的觸發點 69 等）、少量 18 題逐筆改寫 164 件；要補的引擎合成三張工單（A 導演與登場角色小補、B 暫時狀態、C 委託的連動與階段），城市的大事沿用 G6，其餘改規則資料或轉換規則；見 [AUDIT-events](AUDIT-events.md)。
- 2026-12-05：DOC-items-fill 完成（文件代理；GP1）：ITEMS 物品、設計圖、零件缺的欄逐筆補上（大小、等級、合法、侵入度、重量、帶在哪裡、材質、狀態，加 2.13 節屬性的詞對 stats 鍵）；進包 blueprint 208→210、item 447、part 0；工具還要讀的欄與問題見 [DOC-items-fill](DOC-items-fill.md) 的 AB1 起。
- 2026-12-05：DOC-cell-priority 完成（文件代理；GP6）：ENEMY_ROSTER 三十個輿論對手補預設 `cell_priority` 權重（照先後遞減、其餘 1）與 `offer_per_grade`（2000／3000），字樣「（預設，待平衡）」；`tools/import/pr_opponent.py` 還不讀權重、進包仍 0（另外 25 個對手有 actions 的 `when` 待補），見 [DOC-cell-priority](DOC-cell-priority.md)。
- 2026-12-05：IMP-14-pr-opponent 完成（cpp-data；匯入 AC4）：`pr_opponent.py` 讀 `cell_priority` 權重 JSON 與 `once` 的 `offer_per_grade`（JSON 內與「`offer_per_grade`：2000（預設，待平衡）」兩種寫法），`strength` 不寫（選填）；欄位都齊的才進包，仍 **0 筆進包**（25 個 `actions` 的 `when` 待補、其餘 5 個只差 `visit` 的 `squad` 待補，AD1～AD3）；`commission_templates.py` 讀 `net` 行（五型）；165 個測試過；check-pack @slice-a 131→132（新增 1 條是文件改的 `ent_hyped` 連動，與本批無關），見 [IMP-14-pr-opponent](IMP-14-pr-opponent.md)。
- 2026-12-05：M7-engine-followups-4 完成（cpp-architect；L5、S1～S3、T1～T11 的 (c)、DOC-L-fields 第 3 節；世界書 P2、P3、P5、GL 不在這一批）：物品、設計圖、零件設計書沒寫的欄位改選填、載入時補暫定值（待平衡）；零件份量收 0.5；`toy`；快駭逐級陣列；構裝 `far`；武器類 `whip`、`jam`；`pr_opponent.strength` 選填；連動 `from`／`to` 收陣列、id 全域（`mind_panic_off`）、種類多 `trouble`、`op_*` 三筆是結果連動的共用預設、`major_only`；詞條的種類、作用在、適用、權重、互斥；直播事件多六種、目標的 `check.value`（解開 7 條目標，其餘排路線圖）；建角「超出 N」。不變式 2110～2123、dev/adr/0035；check-pack @base 0 錯。轉換器要跟著改的與 GP1～GP10 見 [M7-engine-followups-4](M7-engine-followups-4.md)。
- 2026-12-05：DOC-net-field 完成（文件代理；Y2）：COMMISSION_TEMPLATES 竊密、抹除、竄改、心智、網內打撈五型加 `**內海的欄位**（`net`）` 一行（照欄位表核過）；`employers` 沒補，待裁決（Z2）。見 [DOC-net-field](DOC-net-field.md)。
- 2026-12-05：IMP-12-net-batch 完成（cpp-data；I4）：`enemies_net.py`＋`build_net_batch.py`＋`dict/enemy_net.json`＋32 個測試（共 153 個過）；網內類 83 筆轉出、71 筆進包（program 30、lace 28、human 13；構裝 68），12 筆缺必填欄或詞對不上沒進包；`check-pack`（含網內類的包）錯誤由 21 降到 6（別批的 5 條擋住它們，見工單）；`commission_type` 仍 0（`decisive`／`opinion` 設計書只有散文）。見 [IMP-12-net-batch](IMP-12-net-batch.md)。
- 2026-12-05：IMP-4-slice-b 完成（cpp-data；第 4 步切片 B）：`items.py`＋`build_slice_b.py`＋`dict/items_map.json`＋14 個測試；進包 281 筆（construct 124、skin 102、mech_frame 29、mech_weapon 14、vehicle 12），`item`／`blueprint`／`part`／`quickhack`／`position` 必填欄設計書沒有成欄只出 partial（含 I7(b) 的 7 個道具：缺 `size`）；引擎已有的 39 個 id 沿用同一個 id、逐欄差異寫在工單第 3 節（引擎資料沒改）；`check-pack`（層 0～3，加 `--fill-legacy`）剩 5 條錯，全是設計書待補（`mw_shotgun_cannon` 傷害類型、二手車 id）；題目 T1～T11 見工單第 7 節。
- 2026-12-05：IMP-3b-slice-a-rerun 完成（cpp-data；第 3 步切片 A 重跑）：轉換器改讀 DOC-L-fields 補的欄位（簡稱、設施 id、單張圖 id、`need`、`brief`／`branches`、連動 `from/to/type`、詞條 `effect`、輿論對手的欄位塊、交通線的欄位表），字典改讀表；待補的格子不寫、必填欄待補整筆不進包。進包 286 → 306 筆；check-pack 仍剩 21 條別批的錯；修好 6 個因設計書改了而壞的測試（改比結構、不寫死行號）；107 個測試過。見 [IMP-3b-slice-a-rerun](IMP-3b-slice-a-rerun.md)。
- 2026-12-05：DOC-L-fields（文件代理；L1～L4、L6～L11 照使用者裁決）：FACTIONS 加「簡稱」欄、`district_mult` 拿掉舊港 0；SITES 16 加 `id` 欄（不帶前綴，沿用引擎）；COMMISSION_MAPS 單張模板補圖 id 與名稱、101 個入口補 `need`；COMMISSION_TEMPLATES 類型 id 改 `ct_type_poach`／`ct_type_entertain`，十九型補 `brief`（全待補）與 `branches`、連動補 `from`／`to`／`type`、詞條補 `effect`；DISTRICTS 1.2.1 交通改逐線欄位（站待街區）；ENEMY_ROSTER 30 個輿論對手補欄位（數字待平衡）；QUESTS 出身 id 改成規則表的 `pleasure`、`oldport`。check.py 0 個問題；待補清單、給架構師的 10 條與 R1～R7 見 [DOC-L-fields](DOC-L-fields.md)。下一步 cpp-data 重跑切片 A。
- 2026-12-05：DOC-police-i11（文件代理）：FACTIONS 8 節補市警、鎮溺隊兩小節（J4）、I11 兩處小修；check.py 0 個問題。見 [DOC-police-i11](DOC-police-i11.md)。
- 2026-12-05：IMP-10-ui-districts 完成（cpp-ui；I10 介面部分）：`ui/src` 的區 id 換成 `kabuki42`、`sakuramachi`、`glass_shore`、`rustbelt`（17 檔；`vue-tsc` 乾淨、相關 14 個測試檔 240 條過）；沒動 `engine.ts`。引擎資料的 `district_states.json` 等仍是舊 id，待轉換時對齊（[IMP-10-ui-districts](IMP-10-ui-districts.md)）。
- 2026-12-05：IMP-11-engine-districts 完成（cpp-data；I10 引擎部分）：`engine/data` 14 個檔與 `tests/data` 2 檔的區 id 換成新 id（只換 id；`engine/src` 沒動）；`tsc` 乾淨、`check-pack @base` 0 錯、相關 tests 與 ui 示意測試過。存檔裡的 `location.district` 舊值需要遷移，已交架構師（[IMP-11-engine-districts](IMP-11-engine-districts.md)）。
- 2026-12-05：第 5 步後半（IMP-5-lore-prose，文件代理）：`tools/import/lore/prose.json` 224 條散文（人物 85、文化 29、街頭 16、企業 12、合併新寫 40 含勢力關係與市警、鎮溺隊、流竄 AI 公開 42），81 條帶 `reveal`；不加 adult、topics、警語，只拿掉表格、規則、數字、語言、鉤子與秘密；市警與鎮溺隊的補段全文與 K1～K11 見工單 [IMP-5-lore-prose](IMP-5-lore-prose.md)。下一步 cpp-data 照 ref 填骨架、補 id。
- 2026-12-05：IMP-7-dicts 完成（cpp-data；I1、I2 落地）：`build_dicts.py` 直接讀 ITEMS 表格 `id` 欄（1,710 個名字、1,700 個 id、分類列 19 略過），`dict/districts.json` 填入八個區 id（讀 DATA 12 節）與別名；`lore.py` 八個區條目照出骨架（骨架 143→151，J5 (a)，`ref` 不變）；工具測試 63 個全過。引擎 id 比對：items.json 與 constructs.json 的 23 個 id 全部對得上（5 同 id、18 為系列名＋級），世界資料 vehicles／mech_frames 一致；無新的待決。工單 [IMP-7-dicts](IMP-7-dicts.md)。
- 2026-12-05：IMP-8-check-pack 完成（I7 (b) 落地：check-pack 對「規則包指名的內容不在這個基本世界裡」每條講哪條規則要哪個 id、提示「一定要帶它或蓋掉」，`--fill-legacy` 說成權宜做法；不變式 2048、2049、2090、2091；工單 [IMP-8-check-pack](IMP-8-check-pack.md)）。
- 2026-12-05：IMP-6-rules-kinds 完成（D10／I6 (a)：`attribute`、`skill` 24 筆挪進規則包；工單 [IMP-6-rules-kinds](IMP-6-rules-kinds.md)）。新發現 I7：規則包單獨載入還剩 27 條斷引用（faction、item、enemy），等使用者決定。
- 2026-12-05：IMP-1-cli 完成（命令列的世界包檢查 `npm run check-pack`、空殼正式包 `engine/packs/base/pack.json`、不變式 2030～2037；[IMP-1-cli](IMP-1-cli.md)）。發現規則包引用 `skill`，見 D10。
- 2026-12-05：使用者把同時的子代理上限調成四個（M7 收尾兩個、匯入兩個）。派 IMP-1-cli（cpp-feature；第 1 步，命令列的世界包檢查與空殼正式包；invariants 2030–2039）與 IMP-2-lib（cpp-data；第 2 步，tools/import 的共用程式、字典骨架、敵人轉換的起點）。
- 2026-12-05：第 2 步（IMP-2-lib，cpp-data）完成：`tools/import/` 新增共用函式庫（md、pack、coverage、schema、refs）、字典骨架、`enemies.py`（舊 `tools/data_enemies_gen.py` 的欄位對照搬來，改讀 ENEMY_ROSTER；`FOLLOWERS`、`OVERRIDE_W` 改成資料檔）。前 20 筆與 `engine/data/world/enemies.json` 逐欄比對差異 0（跟班的 `attached` 是引擎資料沒重跑，另算）；全部可轉的 143 筆過欄位表與引用檢查，83 筆網內類本步不轉。發現的新問題：設計書各處的區 id 寫法互相矛盾（`sakura`／`sakuramachi`、`kabuki42`／`street42`／`42nd`、`oldport`／`old_port`、`rust`／`rustbelt`），ITEMS 沒有 id 欄——兩者都沒有轉換依據，等使用者決定（工單第五節）。
- 2026-12-05：IMP-2-lib 完成（tools/import 的 md、pack、coverage、schema、refs 與字典骨架；enemies.py 前 20 筆逐欄差異 0；整份 143 筆進包、83 筆網內類略過、4 筆未過）。
- 2026-12-05：第 5 步最後一段（IMP-5c-lore-entries，cpp-data）：`tools/import/lore_build.py` 讀 prose.json＋骨架＋原文表格，出 `out/lore_entry.json` 247 筆（id `lore_<類>_<三位序號>`、勢力 `lore_fac_<勢力 id>`、uid 1001 起；不寫 adult、topics）；K1 人物關係表拆成 79 位人物與 6 個流竄 AI 條目末一句「認識的人：……」（只放關係欄）、K3 萌的行為另出一條、K8 勢力關係三條、K9 傳聞 12 個地方各一條、K10 各區談身體併進八個區條目（區條目由本張單依 DISTRICTS 整理，補進 prose.json）、K11 流竄 AI `gate.minSink: 50`；K2 用語規定出 `out/lore.style_block.json`（引擎沒有對應的內容種類）；K5 內海層 id 引擎沒有，只出總述。`check-pack --fill-legacy`（和切片 A 合成 `out/slice-a-lore.pack.json`）lore_entry 247 筆 0 錯 0 警告；PROMPTS 9.6 預算試跑用引擎的 `answerLore`。揭露條目這次不出。測試 `test_lore_build.py` 21 個過；工具測試另有 6 個因別的工作階段改了設計書而失敗（非本張造成）。新的待決 P1～P8 與設計書被改動的提醒見工單 [IMP-5c-lore-entries](IMP-5c-lore-entries.md)。
- 2026-12-05：第 5 步前半（IMP-5-lore，cpp-data）：`tools/import/lore.py` 讀 WORLD、CORPORATIONS、GANGS、CULTURE、NPCS、LIFE、FACTIONS、DISTRICTS，照 3.4 的單位切段並機械取出 `comment`、`key`、`mode`、出處與原文標示的成人旗標／題材（原文沒有明確標示，所以全部不寫），輸出待整理清單 `out/lore.todo.json`（原文逐字、表格與規則性文字標提示）、骨架 `out/lore.skeleton.json`、`out/lore.unresolved.json`、`out/lore.stats.json`。266 段；出骨架 143；區條目 8 筆不出（I1）；揭露後（秘密 79、真相 1）先標不出；18 個單元測試全過，工具全部 62 個過。散文整理交文件代理。新的待決見工單 IMP-5-lore 第五節（J1～J6）。
- 2026-12-05：IMP-3-slice-a 完成（cpp-data；第 3 步切片 A）：七支轉換器＋`build_slice_a.py`，進包 286 筆、`check-pack` 對規則包＋本包（加 `--fill-legacy`）剩 21 條錯全是其他批還沒轉（網內敵人 12 個深海 id、`map_wall_ferry`）；必填欄位缺的四種只出 partial；題目 L1～L11（第 9 節格式）見工單第 4 節。
- 2026-12-05：DOC-drafts（文件代理；S4、S5、R4 使用者裁決）：COMMISSION_TEMPLATES 十九型 `brief` 擬 19 句、類型特有連動名稱擬 81 個（皆標「（擬）」待使用者抽看）；`branches` 12 型（潛行 9、交涉 3）寫「無」；基本功 id `performance`／`seduction`／`negotiation` 改成 `perform`／`seduce`／`negotiate`（DATA、EVENTS、SKILLS、COMMISSIONS、COMMISSION_MAPS、COMMISSION_TEMPLATES）。連動 `type` 37 筆、`from`／`to`、數字、輿論對手條件、`squad`、`scouted` 情報 id 維持（待補／待平衡）。check.py 0 個問題；一覽與待補見 [DOC-drafts](DOC-drafts.md)。下一步：cpp-data 重跑（轉換器要認「（擬）」與 `branches` 的「無」）。
- 2026-12-05（總指揮）：R4 的引擎那一半：`engine/data/world/maps.json` 3 處與 schemas 範例 3 處（defeat_event、event、job）的舊基本功 id 改成 perform／negotiate／seduce（原本指向不存在的基本功）；tests/data、tests/studio 806 條過，check-pack @base 0 錯。
- 2026-12-05：DOC-net-gaps 完成（文件代理；U6、U8、U9、U12）：渡口格子圖（COMMISSION_MAPS 第 33 節）、12 筆蕾絲顏色、守衛程式動作改寫進招牌行動、19 型 `decisive`／`opinion` 欄位；轉換器讀不到的與拿不準的見 `dev/work/DOC-net-gaps.md`（X1～X7）。
- 2026-12-05：IMP-13-converters 完成（cpp-data；DOC-net-gaps X1、X2）：`commission_templates.py` 讀 `decisive`／`opinion` 行，`commission_type` 0 → 19 筆進包；`maps.py` 讀標記屬性與「引擎讀的地圖種類是 `X`」，`map_wall_ferry` 的 kind 成 `subnet`；敵人的招牌行動與顏色本來就讀得到。測試 153 → 161；check-pack 切片 A＋世界書 6 → 131 條（新增的 126 條全是 commission_type 指向還沒進包的連動與直播目標）。見 [IMP-13-converters](IMP-13-converters.md)。
- 2026-12-05：DOC-slice-b 完成（文件代理；IMP-4 的 T4、T5、T7、T9、T10）：體位解鎖技能 id、機甲三支快駭、二手車三筆與改裝／車店表、霰彈砲傷害類型、駭入程式的管理動作欄都補進設計書；`items.py` 重跑 vehicle 12 → 15，其餘等工具改（IMP-15）；問題 AA1～AA10 見 `dev/work/DOC-slice-b.md`。
- 2026-12-05：IMP-15-items 完成（cpp-data；DOC-items-fill AB1～AB7、DOC-slice-b AA1、AA2、AA5、AA6、AA7(1)）：`items.py` 讀 ITEMS 補的欄（成人道具 `toy`、零件 cells／大小／重量／狀態／屬性、設計圖的選配詞與侵入度／重量／帶在哪裡／大小、7.1 五張設計圖、快駭的對象／需要／效果碼／各級蓋掉與逐級 legal／price、駭入程式 `admin`、霰彈砲、改裝與車店、體位一覽）；item 447→556、blueprint 210→291、part 0→719、quickhack 0→19、mech_weapon 14→15、vehicle 12→15、vehicle_mod 0→4、vehicle_shop 0→3、position 0→14（不進合成包）；`check-pack`（只切片 B）0 錯；單元測試 188 個過。題目 AE1 起見 [IMP-15-items](IMP-15-items.md)。
- 2026-12-05：DOC-items-apply 完成（文件代理；DOC-items-rewrite AE1～AE10 照總指揮審定與「近似代替刪除」套用）：ITEMS 2.13 補固定寫法，500 個零件屬性欄改寫（`說明：` 開頭的句子轉換器要略過；`fx`、`effects` 句型見 2.13），無人機 8 筆另列「無人機設計圖」表（`kind`、等級、物品 id），能量武器歸 `jam`／`rifle`；`items.py` 重跑：blueprint partial 37 → 6、part partial 5（12 節型字典）、unresolved 575 → 512；轉換器待 cpp-data 讀新寫法（問題見 DOC-items-rewrite.md「套用紀錄」AG1～AG8）。
- 2026-12-05：DOC-events-apply 完成（文件代理；AUDIT-events 審定的改內容部分）：E2 蠱惑改兩段（LURE 82 件掛 `lure_mode`）、E4 金額取中間值、E5 擲骰改固定值、E14 `wall_crossed`／`malware`／`bond` 改成現有觸發點、E15 倍率改固定現金，加上 E17～E34 逐筆改寫與 E11 表外 8 處；問題 AH1～AH15 見 `dev/work/AUDIT-events.md` 末尾「套用紀錄」。
- 2026-12-05：IMP-16-items-syntax 完成（cpp-data；AG5、AG7）：`items.py` 讀 ITEMS 2.13 新寫法（略過「說明：」、零件 `fx`／`effects`、`、` 親和、括號逗號、12 節型表、部位、類：干擾／步槍），無人機設計圖 → `out/drone_def.json`＋同名物品（`wpn_` → `drn_`）；partial 22 → 4、unresolved 512 → 127、進包 1,900 → 1,926，check-pack 0 錯；問題 AI1～AI8。見 [IMP-16-items-syntax](IMP-16-items-syntax.md)。
- 2026-12-05：IMP-17-converters 完成（cpp-data；AK1、AK2、AI2、AF2、E1／E28／E32／AH14）：沉船帶構裝 partial 4→0、零件 `style_tag` 96 件（unresolved 114→0）、commission_link 78→99、事件範圍表／`mascot` 計數器／`startable` 加 `scan`、會員旗標登記；`test_net_batch` 是 `flee_below` 改選填造成，已修；單元 202 全過，切片 B check-pack 0 錯；問題 AL1～AL10 見 dev/work/IMP-17-converters.md。
- 2026-12-05：IMP-18-opinion-enemies 完成（cpp-data；跟上引擎補丁第 5 批與文件改寫）：輿論對手 30 筆讀 `signature`、`first_capture`、`capture_when`、`squad`（進包 28，2 筆卡 `cred_def` 缺 `lt`／`gte`）；網內敵人進包 77→79／83（`defeat` 五種寫法、`mode` `none`／`employer`、`copy`、`prefer_by_color`、`ram` 0）；詞條 43→50 進包（`effect.opinion` 待工單 C 略過）；勢力 `hostility_mult` 14 筆；切片 A＋B 的 check-pack 36→33 錯（剩 31 直播目標、2 筆 `鞭` 原型）；問題 AO1 起，見 dev/work/IMP-18-opinion-enemies.md
- 2026-12-05：AUDIT-quests 完成（cpp-architect；任務轉換前的內容覆蓋稽核：QUESTS 121 條線、BOND_QUESTS 66 條線、STORY_QUESTS）：塞不進去・大量 6 題（零件報酬約 150、一點兩個動作 85、流竄 AI 好感約 97、奪的線每位夥伴的旗標 38、城市的大事 41 等）、無法生效・大量 5 題（`bond` 開頭沒人發 63 條線、步驟間隔約 75、退化 49、長期修正 37 等）、少量 14 題逐筆改寫 94 處（含 AH8 擴大成 13 處、AH9、AH12）；要補的引擎只有兩小項，併進已排的工單：D 加「`item` 收零件」、A 加「旗標名結尾的代號」，其餘改內容或轉換規則；問題 AJ1～AJ12；見 [AUDIT-quests](AUDIT-quests.md)。
- 2026-12-05：DOC-opinion-mods 完成（文件代理；M7-engine-followups-5 的文件套用）：詞條 50 個 `effect` 改新鍵（輿論 7 個 `effect.opinion` 待工單 C）、輿論對手第六節 `when`／收買／`squad`／`signature` 全寫齊（30 個對手，轉換器可重跑）、網內敵人 `defeat` 寫法、倒影固定構裝、`employer` 說明；問題 AM1～AM6，見 [M7-engine-followups-5](M7-engine-followups-5.md)。
- 2026-12-05：DOC-quests-apply 完成（文件代理；AUDIT-quests 審定的改內容部分）：Q4 流竄 AI 好感改計數器 `rogue_<id>`（QUESTS 77 筆；LURE 92 筆因重複事件不能帶計數器維持刪除；cpp-data 要在 counters.json 補各隻）、Q7 BOND `bond` 開頭 41 條線改 `start.kind: npc`、Q10 長期修正 37 處四類改寫、AJ6／AJ7 補 BOND 通則、Q12～Q25 逐筆套用（含 Q18 跳段 13 處、Q23 mascot 計數器、Q24 補 `ev_ad_well_champion`）；`check.py` 0 個問題；沒套的與問題 AN1～AN8 見 AUDIT-quests 末尾「套用紀錄」。
- 2026-12-05：AUDIT-skills 完成（cpp-architect；技能轉換前的內容覆蓋稽核：特質 68＋缺陷 20、八棵樹 216 個技能、夜課 64 個技能與 11 列體位；照使用者新方向「保留機制、缺的補引擎」，不套收束）：無法生效・大量 3 題（特質的情境標籤沒人發 32、戰鬥檢定不讀特質 24、內海欄近似 40 欄）、塞不進去・大量 1 題（夜課非連接技能 30）、少量 7 題（pending 13 欄、日常與預備 8、夜課連接另外規則 11、延伸 10、體位 3、欠人情 1、特質戰鬥數值 5）；建議 M7-perk-stats 多收 S1、S2、S10、S11，新開 M7-night-skills 與 M7-skill-mech（a 戰鬥判定、b 潛網探索、c 輿論與日常），A 加一行（事件檢定帶 category）；快駭已涵蓋；問題 AQ1～AQ13，見 [AUDIT-skills](AUDIT-skills.md)。
- 2026-12-05：AUDIT-sliceC 完成（cpp-architect；切片 C 轉換前的內容覆蓋稽核：區 8、街區 39＋橋接區 31、要地 18、任務區域 10、打工 19、住處 9、店、中間人 8、NPC 骨架 80 位）：塞不進去・大量 9 題（id 沒寫 140、設施只有名字 375 項、出口指到非街區約 25、街區事件傾向 40 塊、街區的人 39、NPC 骨架欄位 80、要地入口條件 56、打工階段 19、打工沒有雇主 16），無法生效・大量 0；少量 9 題逐筆改寫 73 處；要補的引擎只有一項「區與街區的常駐修正」（`district`／`block` 的 `mods`，`districtStatesAt` 多吐常駐的一筆），工單 C、DD 碰不到，建議另開小單 M7-engine-E；其餘改內容或轉換規則；問題 AS1～AS8；見 [AUDIT-sliceC](AUDIT-sliceC.md)。
- 2026-12-05：AUDIT-layouts 完成（cpp-architect；地圖版面轉換前的內容覆蓋稽核：街區 39＋橋接區 31、要地約 75 層、任務區域約 27 層、委託地圖 31 筆 53 張、遭遇點變成戰鬥的那一段、任務的專用地圖；住處、車廂、網內確認不用畫）：塞不進去・大量 3 題（四種地圖沒有版面且示意包佔位放不下 16 塊街區的設施、委託地圖要由規則推的權重 26／室內 30／黑暗 4 張、入口條件 43）、無法生效・大量 3 題（控制區的燈與防爆門在戰鬥裡用不到 28、入口種類沒人讀而分支隨機配入口 102、踩點位置沒人讀 135）、少量 7 題逐筆改寫 54 處（遭遇點小機關 17、人群與煙霧 7、任務專用地圖 7 張與任務戰鬥場地 7 等）；要補的引擎只有一張小單 M7-engine-F（探索開戰時照控制區給節點與 `soft`、入口多 `route` 讓生成器照它配分支），E、DD 碰不到地圖，C 同檔但不擴、F 排在 C 之後；佔位由轉換器照每一筆產生，正式版面用 ASCII 寫進設計書、不做繪圖工具；問題 AU1～AU9；見 [AUDIT-layouts](AUDIT-layouts.md)。
- 2026-12-05：DOC-layouts-apply 完成（文件代理；AUDIT-layouts 審定的改內容部分）：AUD-L7～L13 約 54 處逐筆改寫（遭遇點小機關只留掩體、人群煙霧 `soft`、專用地圖暫用現有模板、骨場固定、光線）、AUD-L3 的 43 個入口「待補」清掉（`scouted` 改 `route`、其餘寫進名字）、控制節點與入口 `route` 寫好標「待工單 F」；沒畫正式版面；`maps.py` 試跑 unresolved 123→95；問題 AX1～AX6，見 `dev/work/AUDIT-layouts.md` 末尾「套用紀錄」。
- 2026-12-05：DRAW-1 完成（文件代理；AU2 第一批）：蜂巢、四十二番街、舊港的街區 16、橋接區 13、要地 26 層、任務區域 6 層，共 61 張、5,529 格，寫進 `docs/content/LAYOUTS.md`；`parse_sheet` 全部讀進（0 unresolved），引擎 `specialMapProblems` 0 問題；轉換器要另寫讀 LAYOUTS 的函式（讀法見 [DRAW-1](DRAW-1.md)）；問題 AY1～AY10 待審定。
- 2026-12-05：DRAW-2 完成（文件代理；AU2 第二批）：7 張任務專用地圖（電塔、月台市的澡堂、軍需庫、試驗田的圍牆、樂園 1F、爐頂、吉祥物的肚子）共 9 層、963 格，寫進 `docs/content/LAYOUTS.md` 第 16 節；`parse_sheet` 全部讀進（0 unresolved），引擎 `specialMapProblems` 0 問題；QUESTS 的 `map` 7 處等轉換器讀得到 LAYOUTS 再一次換（清單在 [DRAW-2](DRAW-2.md)）；問題 AZ1～AZ4 待審定。
- 2026-12-05：DRAW-3 完成（文件代理；AU2 第三批）：櫻町、冠冕區街區 9、橋接區 6、要地 24 層，共 39 張、3,661 格，寫進 `LAYOUTS` 第 17～26 節；樂園 1F 併進要地（AZ3）；試讀 0 unresolved、`special_map` 0 錯；單元測試 8 個待資料代理；見 [DRAW-3](DRAW-3.md)。
- 2026-12-05：DRAW-4 完成（文件代理；AU2 第四批）：玻璃岸、鏽帶 43 張（街區 8、橋接區 5、要地 18 層、任務區域 12 層）、4,115 格，寫進 `docs/content/LAYOUTS.md` 第 27～40 節；`special_map` 115 份 0 錯、佔位街區 0、交通 5 條線全進包；BF1～BF9 見 [DRAW-4](DRAW-4.md)。

## 9. 等使用者：匯入第 2 步之後（IMP-2-lib 回報，2026-12-05）

- I1. **區 id 用哪一組**（卡第 3 步以後所有帶區的轉換、世界書的區條目）：設計書互相矛盾（櫻町 sakura／sakuramachi；四十二番街 kabuki42／street42／42nd；舊港 oldport／old_port／old_port_corp；鏽帶 rust／rustbelt；冠冕區只有 crown；地下層沒有統一）。(a) 以 DATA 1945 行的清單為底（hive、kabuki42、oldport、sakuramachi、rustbelt、glass_shore），補冠冕區與地下層，再派文件代理把其餘寫法改齊／(b) 照引擎暫定資料或示意包的 id／(c) 使用者自訂。建議：(a)。 **【完成 2026-12-05：IMP-doc-ids。八個區 id＝hive、kabuki42、sakuramachi、crown、oldport、glass_shore、rustbelt、under；17 處設計書改齊；見 [IMP-doc-ids](IMP-doc-ids.md) 第 1 節。】**
- I2. **物品 id**（卡第 4 步，1,729 個物品只有中文名）：(a) cpp-data 自動產生英文 id／(b) 設計書 ITEMS 各表第一欄後加 `id` 欄（文件代理）／(c) 沿用引擎現有 id，沒有的才補。建議：(b)。 **【完成 2026-12-05：IMP-doc-ids。ITEMS 83 張表加 `id` 欄，1,729 列、1,700 個 id（沿用引擎 18、新產生 1,682）；分類粗體列 19 列留空；見 [IMP-doc-ids](IMP-doc-ids.md) 第 2 節。】**
- I3. 引擎示意的 enemies.json 不重跑（D1 正式包另開，engine/data 留給測試）。建議：不動。
- I4. 網內敵人（83 筆：蕾絲、程式、化身等）與打法欄不在選項裡的 18 格：排在切片 A 之後單獨一張。建議：照這樣。（已做：IMP-12-net-batch，結果與待決定的題見工單。）
- I5. 暫定讀法：敵人只轉有橋的人、沒橋的人、機器、吉祥物（從引擎現有資料反推）；跟班的數值是舊腳本手訂的，原樣搬成資料檔；舊的 tools/data_enemies_gen.py 等匯入完成再刪。建議：照暫定。
- I6（＝D10）. `attribute`、`skill` 放哪個包：規則包單獨載入有 39 條引用指向 `skill`，正式包沒帶這兩種就載不進來。(a) 挪進規則包（24 筆；改 BASE_KINDS 與 M7-data-packs 的分法，小單）／(b) 正式包原樣複製一份／(c) 轉換期一律加 `--fill-legacy`，第 12 步再選。建議：(a)，第 3 步開工前做。**已做（IMP-6-rules-kinds，2026-12-05）；發現新題目 I7（規則包還引用 faction、item、enemy）見該工單第 4 節。**
- 2026-12-05：IMP-1-cli 完成：`cd engine && npm run check-pack -- <包.json>`（base／player 兩種模式、可疊多個包、`--fill-legacy`）；對 @base 0 錯 0 警告；空殼正式包 `engine/packs/base/pack.json`；32 條新測試。
- 2026-12-05：IMP-5-lore 前半完成（tools/import/lore.py：8 份文件 266 段切段，143 條骨架過欄位表；待整理清單 out/lore.todo.json；62 條自測）。後半（散文整理、正式欄位、揭露後條目、預算試跑）等下列題目。
- J1. 世界書條目的 id 與 uid：(a) `lore_<類>_<序號>`（勢力 `lore_fac_<勢力 id>`），uid 從 1001 起／(b) 設計書段落加 id／(c) 自訂。建議：(a)。
- J2. 題材 id（`topics`）：LEWD_SYSTEM 沒有完整的題材 id 表。(a) 先不寫，有表再批次轉／(b) 一律 `tendency:<標籤>`／(c) 使用者給對照。建議：(a)。
- J3. NPC 的「傾向」那一行：原文寫「只供 AI 寫反應，不開成人線」、沒標成人向。(a) 留在公開條目、不標 adult／(b) 拆成 adult 條目／(c) 逐位。建議：(a)（拆開是我們自己加的判斷，和不審核、照原文衝突）。
- J4. 單位沒說的段落：FACTIONS 19 段併成一條「勢力關係」散文；流竄 AI 42 列先出公開條目 42 條；市警與鎮溺隊沒有自己的段，請文件代理補兩段。建議：照這樣。**【2026-12-05 補段完成（DOC-police-i11）：FACTIONS 新增 8.1 市警、8.2 鎮溺隊，原 8.1 順延為 8.3；lore.py 重跑後 `new:` 兩條可撤】**
- J5. 四十二番街的上、中、下城：(a) 一條，整理時三段寫在同一條／(b) 三條用關鍵字區分／(c) 等街區 id。建議：(a)（也卡 I1）。
- J6. 文化與併條條目的關鍵字：(a) 文件代理整理時順便提，單字詞配 keysecondary／(b) 使用者逐條審。建議：(a)。
- I7（IMP-6 的發現）. 規則包單獨載入還剩 27 條斷引用：`facility_type`（3 條）→ `faction` bare／doujin／honey；`bodywork_rule` → `faction` nectar；`wreck_rule`、`deep_rule`、`evergleam_rule`（20 條）→ `item` 7 個 id；`deep_rule` → `enemy` 3 個 id（原本被 `skill` 的錯擋在後面）。選項：(a) 規則表裡的預設引用改成不指向內容（改欄位值，要動 engine 資料與可能的功能 `ready`，屬架構師）／(b) 正式基本世界不得缺這三種、這些 id 由匯入保證存在（規則包不自給自足，規則包單獨載入不是支援的用法，check-pack 的規則包檢查改成疊在基本世界上）／(c) 轉換期一律 `--fill-legacy`，第 12 步再選。建議：(b)，並把 check-pack 的嚴格檢查改成「規則包＋正式基本世界」一起看；(a) 的做法等內容穩了再說。
- I8（IMP-6 的發現）. 玩家的包能不能蓋 `attribute`、`skill`：工單原本寫「玩家的包和基本世界照樣不能蓋」，實際上只有基本世界不能蓋（內建包之間同 id 整批擋下）；玩家的包本來就能整筆取代任何內建的東西（DATA 15.3），挪包前後行為相同（不變式 2047），這次沒改。選項：(a) 維持，玩家的包照樣能蓋（和其他內建內容一致）／(b) 改成玩家的包不能蓋這兩種（要動核心，屬架構師）。建議：(a)，玩家改自己的遊戲不由我們擋，和最高準則一致；工單那句是我寫錯。
  - **使用者 2026-12-05：I8 照建議 (a)，維持。I7 選 (b)**：正式基本世界一定要帶這 14 個 id；`check-pack` 的嚴格檢查改成「規則包＋正式基本世界」一起看，`cli.ts` 的「加 `--fill-legacy`」提示改寫（小單 IMP-8-check-pack，等名額；DATA 15.1 已改）。**【完成 2026-12-05：IMP-8-check-pack，見 [IMP-8-check-pack](IMP-8-check-pack.md)。】**
- I9（IMP-doc-ids 的發現）. FACTIONS 394 的 `old_port_corp` 改成 `oldport`、值 0，但 DATA 說 `district_mult` 是正數，0 不合；「舊港不加」也只對企業與市警成立。建議：架構師對 `district_mult` 能不能寫 0（或改成用 1 表示不加），轉換第 3 步之前定。（總指揮處理，不問使用者）
- I10（IMP-doc-ids 的發現）. 介面程式的區 id 還是舊的（`ui/src/styles/tokens.css`、`ui/src/data/districts.ts` 用 `ave42`、`sakura`、`glass`、`rust`）；引擎 `maps.json` 的 `district_weight` 用 `sakura`，`origins.json` 出身 `oldport`、`pleasure` 對 QUESTS 的 `port`、`redlight`。處理：介面跟著改（另開小單，避開 `engine.ts`）；引擎資料照 I3 不重跑，第 3 步轉換時對齊。（總指揮處理，文件與實作同步）**介面部分 2026-12-05 完成**（[IMP-10-ui-districts](IMP-10-ui-districts.md)）；**引擎部分 2026-12-05 完成**：`engine/data` 指「區」的舊 id 已改齊（只換 id，不重跑轉換），見 [IMP-11-engine-districts](IMP-11-engine-districts.md)；存檔遷移待架構師（該單第 4 節）。
- I11（IMP-doc-ids 的小事，留給文件代理）：3.1 四列只寫「一分咲／三分咲／五分咲／滿開」沒寫系列（id 暫給 `cyb_hizakura_arm_*`）；CRAFTING 14 耳肌範例從二級換成 `part_ear_muscle_bloom`（ITEMS 沒有二級）。**【2026-12-05 完成（DOC-police-i11）：名稱補成「緋櫻義臂・一分咲」等；耳肌範例的零件改 `part_ear_muscle_seedling`（I），見 [DOC-police-i11](DOC-police-i11.md)】**
- K1～K11（IMP-5-lore-prose 的發現，2026-12-05）：全文（前因、選項、建議）在 [IMP-5-lore-prose](IMP-5-lore-prose.md) 第六節。摘要：K1 關係表拆進各人物、鉤子不放／K2 用語規定放共用文風區塊／K3 萌的行為另出一條／K4 藥條目改成感覺描述，接受／K5 內海總述＋各層／K6 一般人的一天附在生成 NPC 的任務上／K7 共用關鍵字先維持／K8 勢力關係拆三條、魔法少女拿掉「鎮溺隊」key／K9 傳聞依地方拆／K10 橋接區一條、各區談身體拆進區條目／K11 流竄 AI 一律 minSink 50。**使用者 2026-12-05：K1～K11 全照建議。**
- L1～L11（IMP-3-slice-a 的發現，2026-12-05）：全文在 [IMP-3-slice-a](IMP-3-slice-a.md) 第 4 節。多數是設計書缺欄位（勢力簡稱、設施 id、單張模板圖 id、委託三種的欄位、交通線、輿論戰對手、地圖裝置詞），建議由文件代理補；L4 類型詞以 `fits` 樣本為準；L5 直播目標要的事件請架構師加；L10（＝I9）「舊港不加」改寫成 1；L11 出身 id 以規則表為準、改 QUESTS。**使用者 2026-12-05：L5 先加幾個好做的事件（架構師挑），其餘進 roadmap（PLAN 3.1）；其他 L 題全照建議。**
- N1（IMP-11）. `perks.json` 的 `place:sakura` 判為區標籤、改成 `place:sakuramachi`（同檔有 `place:hive`）。總指揮：維持。
- N2（IMP-11）. 舊存檔裡的區 id（`ave42`、`sakura`、`glass`、`rust`：所在區、區域狀態、區的量表）讀進來對不到區。(A) 加一步改名遷移（`shell/save.ts` 的 `MIGRATIONS`，STATE_VERSION +1）／(B) 示意存檔不保留。建議：(A)，使用者在試玩、手上可能有存檔，遷移只是改名、成本小；排進架構師下一批（M7-log-memory 回來後，避免 STATE_VERSION 衝突）。**使用者 2026-12-05：(B) 作廢**——現在沒有舊存檔；匯入做完、白箱跑完之前都不用考慮舊存檔，之後以存檔轉移的方式兼容（寫進 project.md）。
- P1～P8（IMP-5c-lore-entries 的發現，2026-12-05）：全文在 [IMP-5c-lore-entries](IMP-5c-lore-entries.md)。摘要：P1「認識的人」只放關係欄／P2 內海先只出總述，等架構師決定能否指到網內分區／P3 用語規定請架構師加 `style` 共用區塊／P4 跨兩邊的導言放「企業與街頭」那條／P5 預算與排序先不動，看遊玩／P6 `ai_kinds` 拿掉 key「AI」／P7 文件定了再派 IMP-5d 重跑並把 ref 對回／P8 吉祥物 id 維持 `lore_fac_mascot`。**使用者 2026-12-05：P4、P6、P7、P8 照建議；P1、P2、P3、P5 使用者提問（世界書是不是動態、內海依現在地點分、文風只給正文、排序要穩定以適配快取），並要求重新盤點世界書機制——盤點中。** **擬稿使用者 2026-12-05 定案（「（擬）」已拿掉；原則：這類文字我們寫大概，由玩家的 AI 潤色，寫進 project.md）。** **S4、S5 使用者 2026-12-05 照建議**：S4 由文件代理照原文效果擬草稿（標「擬」），使用者抽看後定案；S5 `branches` 待補的 12 型當成沒有那種分支，寫空。另：`tools/import/tests` 有 6 個因設計書剛改而失敗（寫死舊現況），DOC-L-fields 回來後由 cpp-data 重跑切片 A 時一起修。
- R1～R7（DOC-L-fields 的拿不準，2026-12-05；總指揮處理）：R1 設施 id 不帶前綴（沿用引擎）、R2 無宿眾簡稱寫全名、R3 舊港照裁決不列、R5／R6 文件代理取的單張圖 id 與交通線／站 id 照用（切片 C 再對）、R7 `branches` 照現在的讀法——都維持。R4 樣本裡的基本功 id（`performance`、`seduction`、`negotiation`）改成規則表的（`perform`、`seduce`、`negotiate`），之後派文件小單。DOC-L-fields 第 2 節「待補」清單（19 型 `brief`、81 個連動名稱、連動種類詞等）要使用者決定誰來寫；第 3 節 10 條給架構師，併進下一批。
- S1～S5（IMP-3b-slice-a-rerun，2026-12-05）：全文在 [IMP-3b-slice-a-rerun](IMP-3b-slice-a-rerun.md) 第 7 節。S1 `pr_opponent.strength` 改選填、S2 連動 `from`／`to` 改陣列、S3 連動種類詞加列舉值（其餘改寫成三種）——欄位表的事，併進架構師下一批；S4（＝待補文字誰寫）、S5（`branches` 待補 12 型：沒有就寫空）等使用者。
- T1～T11（IMP-4-slice-b，2026-12-05）：全文在 [IMP-4-slice-b](IMP-4-slice-b.md) 第 7 節。item、blueprint、part、quickhack、position 因必填欄設計書沒有，0 筆進包（I7 的 7 個物品 id 也卡在 `item.size`）。建議：T1 各表加「大小」欄／T2 part `cells` 可小數、其餘選填＋文件補 stats 對照／T3 blueprint `desc` 選填、其餘文件補／T4 quickhack 加欄、欄位表逐級陣列／T5 體位加 id 欄／T6 quirk 進 roadmap／T7 補傷害類型、construct 加遠距骰／T8 加兩個 weapon_class（鞭、干擾）／T9 二手車與改裝、車店補 id／T10 管理動作欄／T11 item 加 `toy` 類。**使用者 2026-12-05：選 (c) 兩者併用**——描述類欄位改選填；文件寫得出的照補（體位 id、快駭目標與效果、二手車 id、管理動作欄等）；大小、重量等數值給暫定預設並標待平衡；T6 進 roadmap，T7、T8、T11 照建議。
- **世界書重新盤點（使用者 2026-12-05）**：世界書只管氛圍（可有少量變體）；注入資料照現狀（事件、地點、牽涉的人）；判定大多不帶世界書，正文才帶；參考 Elondia；本專案依情況調用查詢世界編輯器的內容（事實回到內容的描述欄，由程式查好注入）；在這之下要有足夠的快取命中率（DeepSeek 自動前綴、Gemini／Claude 自己標，Elondia 兩種都已處理，照它）。設計交 cpp-architect：M7-context-design（ADR 0036）。IMP-5d 與世界書轉換的後續先停，等設計定案。**使用者 2026-12-05：A～C 方向確認（事實回到內容描述欄、程式依情況查好注入、世界書縮回氛圍且預設只給正文）；D（AI 自己用工具查）放進 roadmap 的 Agent 模式。**
- **使用者 2026-12-05：I1～I6 全照建議。**（I1 (a)、I2 (b)、I3 不動、I4 另開、I5 照暫定、I6 (a)）
- **使用者 2026-12-05：J1、J3～J6 照建議**（J1 (a)、J3 (a)、J4 照這樣、J5 (a)、J6 (a)）。**J2 使用者 2026-12-05 選 (a)**：題材 id 先不寫，等有完整的題材 id 表再批次補；在那之前世界書條目照送。
- 2026-12-05：派 IMP-doc-ids（文件代理；I1 區 id 統一、I2 ITEMS 加 id 欄）與 IMP-6-rules-kinds（cpp-data；I6 屬性與基本功搬進規則包）。第 3 步等這兩張回來。
- 2026-12-05：DOC-perks 完成（文件代理；D9 前置）：CHARACTER 4.5 節特質 68、缺陷 20 的清單，沿用引擎 29 筆 id；詳見 [DOC-perks](DOC-perks.md)。

- **特質清單（DOC-perks 回報，2026-12-05）V1～V4**，詳見 `dev/work/DOC-perks.md`：
  - V1. 慾望類只帶 `adult`，跟傾向有關的才帶 `tendency:*`：建議接受。**使用者 2026-12-05：照建議。**
  - V2. `fl_in_debt`、`fl_wanted` 跟「那件事」生命軌跡的債／敵對值重疊：建議只從生命軌跡來，建角不能另選。**使用者 2026-12-05：照建議。**
  - V3.（使用者要求列出來再決定）⚑ 的建議 `stats` id（約 13 個）交給引擎工單接：建議要，與 CHARACTER 5.2 補的幾格（成人場景契合／感載／主動權、休息回復、感載消退）一起做。**使用者 2026-12-05：(a) 開引擎工單接（M7-perk-stats），排在 M7-engine-followups-4 之後。**
  - V4. `origin_oldport` 改成「懂碼頭的規矩」舊港交涉 +2、`origin_under` 改成自己的隱匿 +2：建議接受。**使用者 2026-12-05：照建議。**

- **網內敵人（IMP-12-net-batch 回報，2026-12-05）U1～U13**，詳見 `dev/work/IMP-12-net-batch.md` 第 7 節。我的整理：
  - 引擎欄位（併進引擎工單）：U2 構裝 `ram` 允許 0（建議）；U3「鞭」「干擾」武器類別：T 系列 (c) 已在 M7-engine-followups-4 裡做，回來後重跑即可；U4 `flee_below` 改選填（建議）；U5 動態複製的寫法交架構師；U7 打法加 `none`（「不攻擊」），capture／neural 與「照雇主」交架構師對應；U10 化身 `human`＋`constructs` 維持（建議）。
  - 文件要補（派文件代理，照「寫個大概」）：U6 `map_wall_ferry` 格子圖；U8 9 筆蕾絲顏色；U9 守衛程式的「動作」放哪個欄位；U12 19 型委託的結構化 decisive／opinion。
  - U1 構裝 id 機械產生 c1…：**使用者 2026-12-05：照建議。**
  - U11（更正：不是說明文字，是戰敗的規則，要架構師給 `defeat` 結構）網內敵人戰敗欄約 30 格不是單一事件 id：
    - 「照同場的主人」（守衛程式 11 格）：程式的戰敗跟著同場的蕾絲／主人。
    - 「不打敗人」（5 格）：這個敵人不會打倒你。
    - 「斷線」「斷線，沉溺暴漲」「斷線，扣押金」（遊戲區 5 格等）：內海的斷線結果，不是戰敗事件。
    - 「`pinned`（保全收人之後照 `lab`／`contract`／`triage`／`fed`）」（4 格）：兩段式，先 `pinned`，被保全收走後接勢力的後續事件。
    - 依顏色分支（`nc_lace_flux`、`lace_gatekeeper` 的黑色變體）。
    - 建議：`defeat` 允許 `inherit`（照同場主人）、`none`（不打敗人）、斷線結果（`disconnect` 加沉溺暴漲／扣押金）、兩段式 `{event, then}`；顏色分支用變體各寫各的。併進 U2～U7 那張引擎工單。**使用者 2026-12-05：照建議，戰敗欄除了單一事件也能寫這幾種。**
  - U13 順序：切片 B 的 5 條錯先修（等 followups-4 後的文件補欄與 B 重跑），再看網內 6 條。

- **網內與委託型補欄（DOC-net-gaps 回報，2026-12-05）X1～X7**，詳見 `dev/work/DOC-net-gaps.md` 第 2 節：
  - X1、X2 轉換器要照新格式讀 `decisive`／`opinion` 與渡口標記屬性、渡口 kind 寫 `subnet`：直接派 cpp-data（IMP-13-converters）。
  - X3 渡口標記借用 `$`：建議維持。
  - X4 `scene` 的 `with` 先寫 `target` 佔位：交架構師（併進 U 系列引擎工單）。
  - X5 討債、蜜罐、造勢、洗白欄位只收一個值，各取一個：建議接受（另一種做法留在散文，交給玩家的 AI）。
  - X6 `decisive.at` 與地圖 `fits` 是否都有 T／X：匯入後白箱或探針查。
  - X7 流形蕾絲的 `ai.prefer` 粉黑不同：併進 U 系列引擎工單。

- **轉換器讀新格式（IMP-13-converters 回報，2026-12-05）Y1～Y5**，詳見 `dev/work/IMP-13-converters.md`：
  - Y1 `commission_type` 19 型進包後，126 條引用指到還沒進包的連動（101 列只進 49）與直播目標：建議不擋，等連動與直播目標補好自然消失。
  - Y2 內海型缺 `net` 欄位行：之後派文件代理補一行，轉換器再讀。
  - Y3（＝X4）`scene` 的 `with: target`、Y5 地圖標記鍵 `rogue_spot`／`colony_rest`／`colony_stall` 補成選填鍵：併進 U 系列引擎工單。
  - Y4 COMMISSION_MAPS 33 節「轉換器目前讀不到」的說明過時：已刪（總指揮）。

- **內海型 net 欄位（DOC-net-field 回報，2026-12-05）Z1～Z3**，詳見 `dev/work/DOC-net-field.md`：Z1 設施／目標是推的，建議維持；Z2 `employers` 不補（補了會收窄委託人）；Z3 主面不是內海的型不寫 `net`，用預設。三題都照建議，小事，不另問使用者。轉換器下一次重跑時讀 `net` 行（併入下一張 cpp-data 工單）。

- **輿論對手預設權重（DOC-cell-priority 回報，2026-12-05）AC1～AC5**，詳見 `dev/work/DOC-cell-priority.md`：
  - AC1 原規則讓最後一格與「其餘」同為 1：總指揮已把 30 個對手列出的格子全部 +1（列 N 格就 N+1…2，其餘 1）。
  - AC2「夜鶯直播或萬華鏡（看東家）」兩格同給：照代理的做法。AC3 `offer_per_grade` 2000／3000 是預設：照做。
  - AC4 `pr_opponent.py` 不讀權重 JSON 與 `once` 的 `offer_per_grade`：派 cpp-data（IMP-14-pr-opponent）。
  - AC5 **使用者 2026-12-05：(a)。** 引擎在 `when` 加變數（誰佔著哪格、你上一回合出了什麼、剩餘點數、收買是否被拒等，併進 M7-engine-followups-5），文件代理再補收買條件、找上門的 `squad` 與招牌招式的 `signature`（AD2、AD5）。**招牌招式不補引擎（使用者 2026-12-05）**：寫不出來的改寫成現有效果能做的。原題：30 個對手裡 25 個的行動有條件或派誰沒寫，進不了包：約 49 條條件 `when` 寫不進文法（佔著哪一格約 15、你上一回合做了什麼約 8、剩幾點約 4、收買沒寫條件約 11、收買被拒之後約 3 等），29 條「找上門派誰」（`squad`）沒寫。

- **ITEMS 缺欄逐筆補（DOC-items-fill 回報，2026-12-05）**，詳見 `dev/work/DOC-items-fill.md`：設計書補完（合法性逐筆、零件材質／大小／重量／狀態、2.13 屬性→stats 對照）。轉換器讀不到新欄（AB1～AB7），派 cpp-data（IMP-15-items）。代理拿不準的 11 項判斷（第四節，例如 V 級獎勵零件一律違禁、貓之手許可、不賣的授權寫參考價）照它的判斷，屬平衡範圍。

- **輿論對手轉換器（IMP-14 回報，2026-12-05）AD1～AD5**，詳見 `dev/work/IMP-14-pr-opponent.md`：權重與收買價讀到了，仍 0 筆進包。AD1（＝AC5）等使用者；AD2 5 個對手只缺找上門的 `squad`、AD5「招牌招式」要寫成 `signature` JSON：跟 AC5 的文件代理一起補；AD3 `once` 有待補時整筆留 partial（不讓漏掉的找上門悄悄進包）：照代理的做法；AD4「一句話」當 `desc`：照做。

## 匯入流程追加：轉換前的內容覆蓋稽核（使用者 2026-12-05 同意）
- 前因：輿論對手（AC5）、委託詞條（GP10）都是「引擎照 DATA 的一個樣本做，設計書其餘內容從沒逐筆核對」，匯入時才一題一題冒出來。
- 做法：每一種內容轉換之前，先派 cpp-architect 做稽核：把設計書裡那一種的全部文字逐筆對照引擎現有能力（欄位、條件文法、效果種類、掛點），寫不出來的一次列出（附前因後果、選項、建議），使用者一次決定，引擎一次補，再轉。
- 順序：事件 → 任務 → 技能 → 切片 C → 街區版面。事件的稽核已派（AUDIT-events）。
- **稽核報告的結構（使用者 2026-12-05）**：
  1. 分「塞不進去的」（欄位、條件文法、id 寫不出，轉換就卡住）與「無法生效的」（進得了包，但引擎不照它做）。
  2. 各再分「大量」「少量」，共四個象限；報告開頭說明分界。
  3. 少量的：評估直接改寫內容成引擎現有能做的寫法，逐筆列「原文 → 改寫後（出處）」。（2026-12-05 起由總指揮審定後動手，不再逐題給使用者看；使用者在試玩時再看。）
  4. 大量的：列出引擎各要補哪幾種能力，評估能否合併成較少的通用機制，寫合併方案與工作量。

- **切片 B 補欄（DOC-slice-b 回報，2026-12-05）AA1～AA10**，詳見 `dev/work/DOC-slice-b.md`：載具 12→15 進包。AA1、AA2、AA5、AA6、AA7(1) 轉換器的事，追加給 IMP-15；AA3 **使用者 2026-12-05：刪掉駭鏈路的控制版，不改引擎**（ITEMS、DATA、ENEMIES 已改；引擎 `mech_link_jam` 狀態仍留給其他用途）；AA7(2) 斷路「持續到敵人的下一回合結束」寫 `turns` 2：照代理（語意對應，不是設計）；AA8 14.2 加「說明」欄（a）、AA9 兩個非牌子名不寫 `brand`（a）、AA10 騾子座位 2、車斗 4 人寫在特性（a）：小事，照建議。

- **物品轉換器（IMP-15 回報，2026-12-05）**：item 556、blueprint 291、part 719、quickhack 19、vehicle_mod 4、vehicle_shop 3 進包；切片 B 0 錯。AE1～AE10 照收束原則走「改寫內容」：派文件代理先列「原文 → 改寫後」給使用者看（DOC-items-rewrite），同意後才動。AE11 已因 AA3 刪控制版而消失。construct 的鞭／干擾字典與 `far` 留給下一張轉換器工單。

- **委託連動（使用者 2026-12-05）**：保留，補齊沒進包的 51 列（種類照每型「類型特有的連動」原文搬進表格；兩面的照新的陣列寫法）。派文件代理（DOC-links-fill），排在下一個匯入空位。

- **邊緣功能盤點（使用者 2026-12-05）**：第 11 步七種新內容（指南、系列、線索池、城市大事、動態牆路人、稱呼範例、競技場場地）移出這次匯入，放 roadmap。怪癖：引擎的怪癖池空的時候製作照樣跑（失敗只是沒有多一筆怪癖），不卡任何東西，照舊不做。其餘（31 條直播目標、交通線的街區、81 條揭露後條目、特質 13 個數值效果）保留原定做法。

- **DOC-links-fill 完成（2026-12-05）**：COMMISSION_TEMPLATES 連動表 51 列補齊（`type`、`to`、`from`；兩面的改陣列寫法），`commission_link` 進包 49 → 78（剩 23 列是陣列寫法轉換器讀不到）；問題 AF1～AF7，見 dev/work/DOC-links-fill.md。

- **委託連動補齊（DOC-links-fill 回報，2026-12-05）**：`commission_link` 進包 49→78；剩 23 列是轉換器不讀陣列寫法。AF1～AF7 總指揮決定：AF1 輿論面一律 `ease` 維持；AF2 轉換器讀陣列（也認舊的「a、b」），併進下一張 cpp-data 工單；AF3 `bought_slot`、`decoy_news` 的 `from` 照代理；AF4 `verified` 統一 [`meat`, `net`]；AF5「大勝才給」先不加欄，只有輿論結果連動用（引擎預設）；AF6、AF7 照代理。
- **無人機更正**：DOC-items-rewrite 原提案刪 8 筆無人機設計圖，總指揮查證後不刪（它們是玩家取得無人機的來源），見該檔開頭第 3 點。
- 2026-12-05：DOC-items-gaps 完成（文件代理；AI2～AI4、AI7、AI8）：LEWD 風格表加 id、6 零件代價改「命中 −1」、型表 5 件改設計圖（blueprint 進包 320→325、part 724→719）、沉船帶 4 件構裝補欄（轉換器 `do_construct_v` 還不讀新欄，partial 仍 4）；unresolved 127→114。見 [IMP-16-items-syntax](IMP-16-items-syntax.md) 末尾。

- 2026-12-05：使用者要求全部稽核與改寫完成後給一張總表（出處｜原本｜改成什麼｜為什麼），見 dev/project.md。各套用紀錄要保留逐筆原文與改寫後。
- 2026-12-05：DOC-sliceC-apply 完成（文件代理；AUDIT-sliceC 的內容改動）：設計書補 id、打工雇主與階段、NPC 資料對照表、橋接區限制事件；問題 AT1～AT15 見 [AUDIT-sliceC](AUDIT-sliceC.md) 套用紀錄。
- 2026-12-05：IMP-24 完成（cpp-data；DRAW-5 後續）：四號塔加投口（LAYOUTS 2.2，F9～F11）、`test_area_data_ay7` 不寫死（237 個全過）、SITES 9.1／9.2／11／4.3 與 DISTRICTS 1.3 寫回、SITES 11.1 補貓道迷宮／雨季的排水道／垃圾滑道三張表、`maps.py` 讀 `days: N`；切片 A `special_map` 132 份 0 錯，unresolved 96→95；問題 BJ1～BJ5，見 [IMP-24](IMP-24.md)。
