# M6-data-rules

- 交給：cpp-data（sonnet）
- 目標：M6 的規則表資料檔（**不含內容**：沒有任務線、骨架、碎片、海域、群落的地圖、NPC 日子的列這些內容）；`event_scopes.json` 補新的觸發點；戰鬥狀態補新的；全規則表逐格對預設的測試跟著補。
- 規格出處：每張 M6 工單的「新的格式與鍵」與 dev/adr/0021 第十三節「內容種類」；DATA 第 10 節（`net_region` 的三筆：沉船帶、深海、永晝園）、第 14 節（`story_rule`、`counter`）；EVENTS 3.1、3.3 節（觸發點與範圍）；dev/work/M5-data-rules.md 的做法。
- 可以改的路徑：`engine/data/rules/`（新檔：`mech_rules.json`、`story_rules.json`、`counters.json`、`later_rules.json`、`rel_tags.json`、`affinity_templates.json`、`reef_rules.json`、`wreck_rules.json`、`deep_rules.json`、`colony_rules.json`、`evergleam_rules.json`、`evergleam_zones.json`、`mark_rules.json`；改：`net_regions.json`、`battle_statuses.json`、`event_scopes.json`、`netcombat_rules.json`、`deck_rules.json`、`npc_rules.json`、`work_rules.json`、`gear_rules.json`）、`engine/tests/data/M6-data-rules.test.ts`（新）、dev/invariants.md（1158～1162）。
- 可以用的介面：每個功能的 `DEFAULT_…` 與 `ruleProblems`；`engine/tests/data` 既有的「資料與預設逐格對」的寫法。
- 不可以做的事：不改 `engine/src`（資料和預設對不上時以設計書為準，**回報**，不改程式）；不加內容；`deep_sea`、`npc_life`、`quest`、骨架、碎片都不寫（是內容，等匯入）；共同的規定見 dev/work/M6-plan.md。

## 要做的

1. 每一張新的規則表照功能的 `DEFAULT_…` 寫成資料（數字照設計書；設計書和預設對不上的列出來）。
2. `net_regions.json` 加三筆：沉船帶（`wreck`：`pressure: 'trace'`、`pursuit: false`、`unplug_trace`）、深海（`deep`：`pressure: 'sink'` 與深海的 `sink`）、永晝園（`evergleam`：永晝園的 `sink`）——照 DATA 第 10 節的表與樣本。
3. `counters.json`：四個內建計數器（`wall` −6～12、`hizakura` −3～3、`contract` −3～3、`truth` 0～6，起始 0；名字與說明照 STORY_QUESTS 1.2）。`story_rules.json`：十五個前綴、`board_text_max`、`retry_hours`、`legend_hint`。
4. `rel_tags.json`：五個關係標籤。`affinity_templates.json`：五個模板，**都沒有 `gates`**（數字等使用者，W45）。
5. `battle_statuses.json`：`mech_link_jam`、`mech_gun_lock`、`mech_gear_push`、`link_down`、`mark_bind`、`mark_tease`。
6. `event_scopes.json`：觸發點 `colony`、`evergleam_rest`（範圍 `rogue_ai`）、`deep_sea`、`wall`（範圍 `net`）、`cam_found_chance`（範圍 `street`）；`work` 的 `where.with` 不用改範圍。
7. 測試：每一張新表「資料 = 預設」逐格對；`net_region` 三筆過 netrun 的檢查；`tags` 都在核心的清單裡。

## 驗收條件（`engine/tests/data/M6-data-rules.test.ts`）

- 每一張新表載入不丟錯、和預設逐格一樣（不一樣的那幾格寫成 `it.fails` 並在回報列出）。
- `net_regions.json` 的三筆過 `regionProblems`。
- 全規則表的既有測試全過；`npx tsc --noEmit` 0 錯。

## 依賴

所有 M6 的引擎工單（第十八步）。第三、四波沒做的話那幾張表不寫。

## 完成時回報

改了哪些檔、測試結果、資料與預設對不上的表、設計書要跟著改的數字。

## 總指揮補充
- 資料檔缺：`channel_rule.overdraw`（M6-fix-carry；M5-data-rules 測試現在紅）、`netcombat_rule.body`、`deck_rule.body_repair`、構裝店設施 `construct_shop: true`、戰鬥狀態 `body_heavy`（M6-construct）、`mech_rule.eject_chance`／`pilot`（M6-mech-enemy）。
- （M6-mech-counter）battle_statuses 規則表補四個狀態 mech_link_jam、mech_gun_lock、mech_gear_push、link_down（預設在 hack 的 DEFAULT_MECH_STATUSES）；三支機甲快駭的內容資料（匯入或示意）。

## 總指揮補充（使用者 2026-12-03 的裁決：M6-sites）

- 多一張新表 `engine/data/rules/area_rules.json`（`area_rule`，照 M6-areas 的 `DEFAULT_AREA_RULES`），可以改的路徑與「資料 = 預設」的測試跟著多這一張。`event_scopes.json` 不用為要地改（範圍 `site` 已經有 `enter_floor`、`open`、`rest`）。`site`、`area`、`net_map` 是內容，不寫。
- 步驟換到第二十步（dev/work/M6-plan.md 的新步驟表）：M6-sites、M6-areas、M6-net-maps 都做完之後。

## 總指揮補充（2026-12-03 第三、四波做完之後）

先讀 dev/work/M6-plan.md 末尾每一張工單的「留」，凡標「M6-data-rules」「資料」的都屬這張。清單（逐項做，做不到的回報）：

- **規則表同步**：tests/data 的舊紅 `work_rule`、`npc_rule`（M2-data-rules）、`channel_rule`（M5-data-rules）資料與預設不一致——讓資料等於預設（或回報該改哪邊）。`netrun_rule` 的 `blind_spot_*` 已加；`colony_rule` 的 `wall_ais`、`rest_minutes`；`wreck_rule.trace.vortex_trace`；`deep_rule.terrain`；`evergleam_rule`、`evergleam_zone`；`partner_affinity` 40、`nl_poached`／`nl_relation`、chute map、`later_rule`、figure weighting、`mark_rule`／`mark_bind`／`mark_tease`、reef/wreck 規則與空的 d6 表。
- **物品**：雜訊包（無牌 I，誰都能用，−10；價格照 ITEMS）、腳本「本子橡皮擦」、程式「拖把」（ITEMS 對應列）。戰鬥端走 `net_script`、只讀快取格——沒有甲板的人怎麼帶進戰鬥，照 ITEMS 讀法做或回報。
- **深海**：八筆 `deep_sea`（含 `terrain`、`habit`、沉積）、敵人 `en_deep_reflection`（倒影）、`deep_rule.bosses`。
- **永晝園**：ENEMY_ROSTER 永晝園住客的數值（碎片 10～12 筆即可，`loot: { sediment, chance }`）、永遠的接待員。
- **渡口**：渡口的 `net_site`（`ns_wall_ferry`，`colony: { wall: true, name: '渡口', map }`）與它的 `special_map`（入口 E、3 個 `rogue_spot`、1 個 `colony_rest`、1 個 `colony_stall`）；攤子事件 `nt_colony_stall`（改寫自 EVENTS_CITY `nt_deep_trader`，觸發點 `colony_stall`）；`event_scopes.json` 的 `rogue_ai` 範圍收 `colony`、`colony_ai`、`colony_stall`。
- **沉船帶**：漩渦碎片的出現點（`wreck_vortex` 效果，放進殘骸表或一件沉船帶事件；照 CYBERSPACE 8.5）。
- **事件改寫**：EVENTS_CITY 環礁四件（`nt_atoll_white_lace`、`credential`、`pink_lace`、`archive`：+5／+10 追蹤度 → 敵對值 +1／+2；+15／+20 → 打一場；白蕾絲的 requires 拿掉）；`cm_net_trace30/60/90`（觸發點 `trace`，已在 `commission` 範圍登記）；深海 `passing_ai` 的事件一件。若這些事件已有資料檔就改資料，沒有就照設計書新增；設計書的 ⚠ 由總指揮拿掉，你只回報。
- 不改 engine/src（只改 engine/data 與 tests/data）；需要程式改動的回報。
