# DOC-followups（文件代理，2026-12-05）

只改 `docs/` 與 `dev/work/`；`python3 tools/docs/check.py`：62 個檔案，0 個問題。沒 commit。

## 1. 逐筆「出處｜原文 → 改寫後」

| 出處（審定） | 檔案 | 原文 → 改寫後 |
|---|---|---|
| GE3 | DISTRICTS 地下層「越深越怪」 | `tags: [舊網]` → `tags: [old_net]` |
| GE3 | EVENTS_CITY：`ev_st_under_soft_voice`、`si_dc_2019`、`si_sanct_wall`（舊網節點的三件） | 沒有標籤 → 各加一行「**標籤**：`old_net`」 |
| GE5 | DISTRICTS 冠冕「全程掃描」 | `mods: { scan: 2 }` → `mods: { scan: 2, events: [{ categories: ['trouble'], mult: 1.5 }] }`（暫定；加說明 `scan` 只在搭車閘門讀） |
| GD1 | ITEMS 3.2 無人機表 | 刪「帶在哪裡」欄（8 列＋表頭＋分隔線）；原註「引擎不讀」→「無人機放快取格，格數有限，帶一台就少一個道具」 |
| AQ8 | NIGHT_LESSONS 抱起來 | 「近似：原本 A 每回合自己感載 +1，改成 A 的倍率 1.1」＋倍率 A 1.1 → 「A 每回合自己感載 +1，寫 `position.per_round { a: { load: 1 } }`，和膝上共用同一個鍵」＋倍率 A 1.0、B 1.25 |
| CD4 | WORLD 7.1「不要用來指」欄 | 委託：「案子」只出現在角色的口語裡 → 「案子」（敘述與介面一律寫委託；「案子」只出現在角色的口語裡）<br>流竄 AI：「妖精」是街上的叫法，只出現在角色口語與街頭文字 → 「妖精」（街上的叫法；只出現在角色口語與街頭文字，敘述與介面不用）<br>傳奇：ElondiaRPG 叫史詩 → ElondiaRPG 原本的叫法「史詩」（這裡一律叫傳奇）<br>背包、備忘錄、組裝：奇幻的用詞換掉 → ElondiaRPG 原本的奇幻用詞（已經換掉，不再沿用）<br>名媛：戴晶片的服務業者叫**人偶** → 戴晶片的服務業者（那叫**人偶**）<br>**`lore.style_block.json` 的 `terms` 要請 cpp-data 重新產生**（我不動 engine/） |
| AP1 | ENEMY_ROSTER 巡邏無人機 | 武器「小口徑槍，手槍類…」→「小型手槍，手槍類…」（轉換器 `weapon_class` 認得名字裡的「手槍」），加近似註記 |
| AP1 | ENEMY_ROSTER 護盾無人機 | 站位「掛在它保護的人那一格」→「掛在 3」；AI 的「那個人換位時它跟著換」→ 近似註記（固定掛 3，一般場景首領與潛網者在後排） |
| AM（followups-5 末尾）`party_tonight` | COMMISSION_TEMPLATES | 刪「人群算半掩」→ 事件 `cm_party_crowd` 給我方狀態「人群掩護」（`until: battle`，迴避 +2） |
| 同上 `crowded` | COMMISSION_TEMPLATES | 刪「被護送的人敵方命中 −2」→ 事件 `cm_crowd_shield` 給被護送者「被護送中」（`hit_against` −2）；非角色時隊上每人 −1。「敵方不用 `lethal`」維持刪（打法是敵人資料） |
| 同上 `hounds` | COMMISSION_TEMPLATES、ENEMY_ROSTER | 刪「電磁傷害 +2」→ `attached` 改指 `en_bs_hound_emp`（`mods.armor: -2`）；ENEMY_ROSTER 獵犬操作員條目補一行說明 |
| 同上 `target_drunk` | COMMISSION_TEMPLATES | 刪「接待契合起始 −1 檔」→ 事件 `cm_drunk_target_fit`（決定性階段）給「對方醉了」（`until: scene`，`scene_fit_start` −1，暫定） |
| 同上 `double_booked` | COMMISSION_TEMPLATES | 刪「輿論對手換成另一個主播」→ `effect` 改 `{ opinion: { strength: 1 }, also: [{ stage: decisive, foes_add: [...] }] }` |
| 同上 `reporter_on_site` | COMMISSION_TEMPLATES | `live_footage` 寫成事件 `cm_reporter_footage`（`commission_link`，沒有連動時給 `opinion.voice 3`）；「敵方不用 `lethal`」維持刪 |
| 新狀態列 | EVENTS 2.4.1 | 加三列：人群掩護、被護送中、對方醉了（ids 見下「問題」AV3） |
| 新事件 | EVENTS_CITY（委託副本內，內海面之前） | `cm_party_crowd`、`cm_crowd_shield`、`cm_drunk_target_fit`、`cm_reporter_footage`（都是階段開始必定擲到、不佔名額、單一不擲選項） |
| GC5 | COMMISSION_TEMPLATES（`verified`、`expose_verified`）與 QUESTS 兩處 | `"deny_first_null": true` → `"opponent_pr_first_round": -1`（類型連動的說明文字同步標近似） |
| GC5 | COMMISSION_TEMPLATES 滅火 | `"opponent_fuel": -1` → `"opponent_cost": { "fuel": 2 }`；`"reveal_opponent": true` → `"wind": 1`；`opinion` 欄那句「沒有鍵」改寫 |
| AR13 | SKILLS 1.8 | 補「觸發記號（連段）的寫法範本」：`status`（`kind: mark`）＋`branch { needs: { status } }`＋`unstatus` |

## 2. 沒做的與原因

- **AR9（CHARACTER 4.5 命中、先攻、迴避）**：跳過。`M7-perk-stats` 已處理（CHARACTER 4.1、4.5 的 `steady_hands`、`smells_trouble` 已改成 `effects[{"mod":…}]`，說明第 573 行有紀錄）。
- **`lore.style_block.json`／`terms` 重新產生**：在 engine/，不在我的範圍。
- **followups-5 末尾表中「維持刪」的各列**（`curfew`、`target_moved`、`old_building`、`on_alert`、`mech_present`、`ex_acquaintance`、`netvigil_sweep`、`pink_nest`、`old_hardware`、`cargo_fragile`、4 個空 `effect`）：照原建議不動；本來就寫了原因。
- **七個輿論詞條**：工單 C 已自己改完，我只動了 `double_booked`（不在七個內）。

## 3. 問題（AV1 起）

| 編號 | 前因 → 後果 | 建議 |
|---|---|---|
| AV1 | QUESTS 1321 的 `"named_first_cut_null": true` 也不在 `from_links` 可用鍵裡（DATA 9.1 的表沒有），GC5 沒列到；載入會被擋。 | 同 `deny_first_null` 的做法，改成 `opponent_pr_first_round: -1`（近似），下一輪文件代理順手；或請轉換器略過 |
| AV2 | `hounds` 的 `en_bs_hound_emp`、`cm_*` 四件事件都只寫在文件；`enemy_followers.json` 與轉換器要產生變體與事件。 | 派 cpp-data 下一張轉換器單；變體只加 `mods.armor: -2` |
| AV3 | 三個新狀態 id（`cd_crowd_cover`、`cd_escorted`、`cd_drunk_partner`）是我取的；`condition_defs.json` 還是 67 列，EVENTS 2.4.1 已註明「規則資料待補」。 | cpp-data 補三列；若想換名字，同步改事件與表 |
| AV4 | GC5 的 `opponent_cost: { fuel: 2 }`（料貴 1 點）假設「料」行動的 id 叫 `fuel` 且原本花 1 點；我沒核對 OPINION 的行動表。 | 轉換時由 check-pack 抓；若 id 不同就改成實際的料行動 id |
| AV5 | `deny_first_null` 改 `opponent_pr_first_round: -1` 比原文弱（原文是「第一次否認無效」）；`leak_contents` 的「看得到對手的牌」只剩風向 +1。 | 接受近似；等 AI 輿論要用到時再開 `from_links` 新鍵 |
| AV6 | `cm_party_crowd` 的迴避 +2 只給我方（敵人不吃掩護），`cd_drunk_partner` 的 −1 檔數字暫定。 | 接受；試玩看平衡後再調 |

## 總指揮審定 AV1～AV6（2026-12-05）
- 全部照建議。AV1 已由總指揮直接改（QUESTS 1321 `named_first_cut_null` → `opponent_pr_first_round: -1`，近似：名單上的第一刀無效 → 對手第一回合公關點 −1）。
- AV2、AV3、AV4 交 cpp-data（下一張轉換器單）：`en_bs_hound_emp` 與四件新事件、`condition_defs.json` 補三列、`opponent_cost.fuel` 核對 OPINION 行動表；`lore.style_block.json` 的 `terms` 重新產生。AV5、AV6 接受，平衡時再看。
