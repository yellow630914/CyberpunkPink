# IMP-doc-ids（匯入計畫 I1、I2；文件代理，2026-12-05）

- 交給：文件代理
- 狀態：**做完**；`python3 tools/docs/check.py` 62 個檔案 0 個問題。
- 裁決：使用者 2026-12-05 照建議。I1 (a)＝以 DATA 區清單為準，補冠冕區與地下層，其餘寫法改齊；I2 (b)＝ITEMS 各表第一欄後加 `id` 欄（I2 原本的 (c)「沿用引擎現有 id」併進來）。
- 只動了 `docs/`；沒動 `engine/`、`ui/`、`tools/`。產生物品 id 用的腳本放在 scratchpad（`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/`：`gen.py` 產生、`apply.py` 寫回、`lex1～4.txt` 與 `common.txt` 是中英詞表、`overrides.txt` 是逐筆指定的 id），沒進 repo。

## 1. I1：區 id

### 1.1 定案的組

| 區 | id | 依據 |
|---|---|---|
| 蜂巢 | `hive` | DATA 12 節的清單 |
| 四十二番街 | `kabuki42` | 同上 |
| 舊港 | `oldport` | 同上 |
| 櫻町 | `sakuramachi` | 同上 |
| 鏽帶 | `rustbelt` | 同上 |
| 玻璃岸 | `glass_shore` | 同上 |
| 冠冕區 | `crown` | 設計書原本就只有這一種寫法（FACTIONS 一處） |
| 地下層 | `under` | **設計書裡地下層的 id 只出現在 UI.md（`under`，色票與 `data-district`）與 QUESTS 的出身 id（`under`）**；引擎 `engine/data/rules/district_states.json`、`origins.json` 與 `ui/src` 也都是 `under`。沒有第二種寫法，所以沿用，不另提 `undercity`。（缺點：和出身 id 同字，但兩者指的是同一個地方，不衝突。） |

### 1.2 改了哪些地方（只改當 id 用的字；中文名不動）

| 檔案：行 | 舊 → 新 |
|---|---|
| `docs/world/FACTIONS.md`:394 | `district_mult` 的 `street42` → `kabuki42`、`old_port_corp` → `oldport`（見第 4 節 1） |
| `docs/systems/NPC_SYSTEM.md`:729 | `haunts` 的 `42nd/mid_n` → `kabuki42/mid_n`（只換區那一段，街區 id 不動） |
| `docs/systems/TRADE.md`:358 | `market.district` 的 `sakura` → `sakuramachi`（同一行 `unless_style: sakura` 是風格 id，沒動） |
| `docs/systems/SERIES.md`:197 | `where.district` 的 `old_port` → `oldport` |
| `docs/systems/DATA.md`:673 | `audience` 範例的 `old_port` → `oldport` |
| `docs/systems/DATA.md`:703 | 效果 `["fame", "42nd", 3]` → `"kabuki42"` |
| `docs/systems/DATA.md`:1591 | `district_weight` 的 `sakura` → `sakuramachi` |
| `docs/systems/DATA.md`:2518 | `start.district` 的 `42nd` → `kabuki42`（同一行的 `block: 42nd_upper_kaleido_street` 是街區 id，不在這張單） |
| `docs/systems/DATA.md`:1965 | **新增**：「區 id 以這份為準（使用者 2026-12-05，import-plan I1）」一段，放在第 12 節欄位表後面、1949 行那份清單旁，列八個區 id 並說明別的寫法不再使用、以及同名的 `sakura` 是別種 id |
| `docs/systems/DOWNTIME.md`:723 | `districts` 的 `sakura`、`rust` → `sakuramachi`、`rustbelt` |
| `docs/systems/EVENTS.md`:834 | `where.district` 的 `42nd` → `kabuki42` |
| `docs/systems/OPINION.md`:371 | `district_state` 範例的 `district: sakura` → `sakuramachi` |
| `docs/content/COMMISSION_MAPS.md`:120 | `district_weight` 的 `sakura` → `sakuramachi` |
| `docs/content/COMMISSION_TEMPLATES.md`:2039 | `district_weight` 的 `sakura`、`42nd` → `sakuramachi`、`kabuki42` |
| `docs/art/UI.md`:148、1497～1498 | 區色票與 `data-district`：`ave42` → `kabuki42`、`sakura` → `sakuramachi`、`glass` → `glass_shore`、`rust` → `rustbelt`（`under`、`hive`、`crown`、`oldport` 本來就對）。**只改文件，`ui/src` 沒動，見第 4 節 3** |

共 17 處替換（含 DATA 新增的那一段）。DATA 1949 行那份清單範例只有六個，沒改範例（它是診所的預設區），清單旁的新段補了冠冕區與地下層。

### 1.3 查過、刻意沒改的（同字不同種）

- `sakura`：緋櫻映畫的格子 id（DATA 9.1、COMMISSION_TEMPLATES、QUESTS 的 `scores`／`cells`，共 60 多處）、QUESTS 的出身 id（`sakura` 櫻町出身）、TRADE 的風格 id `unless_style: sakura`。
- `old_port`（QUESTS 1424、1425）：霜那一條線的連動旗標，不是區。
- `port`、`redlight`、`corp`、`nomad`（QUESTS 42 行的出身 id）：出身 id，不是區 id。注意引擎 `origins.json` 的出身 id 是 `oldport`、`pleasure`，和 QUESTS 的 `port`、`redlight` 不同（不在這張單，見第 4 節 4）。
- `gen_42nd_0012`（DATA 1419，生成 NPC 的 id）、`42nd_upper_kaleido_street`（DATA 2518，街區 id）、`hive_*`、`hive/east_wing` 等街區與要地 id：不在這張單。
- `docs/mockups/*.html`、`docs/book/`（產出物）、`docs/art/*.svg`：沒查也沒改。

## 2. I2：ITEMS 加 id 欄

### 2.1 做了什麼

- 設計書是 `docs/gear/ITEMS.md`。IMP-2 的名單（`tools/import/dict/items.json`）涵蓋 83 張物品表、1,748 列；其中 19 列是分類用的粗體列（3.2 的「手槍」等 12 個、14.2 的「軍工企業」等 4 個、14.3 的「機車」「汽車」「浮空車」），**不是物品**，id 欄留空。所以「1,729」其實是 1,710 個不同名字加 19 個分類列；實際有 id 的是 1,729 列。
- 83 張表每張都在第一欄後面插 `id` 欄（表頭 `id`、分隔列 `---`、每列用反引號包 id）；欄數逐列檢查過，每列正好多一欄，原有欄位的內容逐格與改前相同。
- 同一個東西在兩處的共用一個 id：3.1 的型號表（`蜂巢通用型（-100）` 等 10 列）與設計圖（19 列同名重出現，如 `拼裝橋 初版`）、`束帶`、`攝影臂`。結果 1,729 列共 **1,700 個不同的 id**，沒有一個 id 對到兩個不同的東西。
- 新增 ITEMS 1.6 節「物品的 id」（規則與前綴表），1.1 欄位表多一列 `id`。
- 全部 id 符合 `[a-z][a-z0-9_]*`，沒有流水號；英文是意譯（`標準晶片-100` → `part_standard_chip_100`）或音譯（`八岐` → `yamata`、`緋袴` → `scarlet_hakama`）。

### 2.2 前綴表

| 前綴 | 種類 | 不同 id 數 |
|---|---|---|
| `part_` | 零件（含 12、13 節具名的 V 級零件） | 724 |
| `wear_` | 7.1 服裝成品 | 211 |
| `cyb_` | 3.1 義體設計圖與型號、13 節的甲板設計圖 | 144 |
| `it_toy_` | 7.3 成人道具 | 109 |
| `skin_` | 11.8 SKIN | 102 |
| `wpn_` | 3.2 武器設計圖、13 節的槍 | 88 |
| `acc_` | 7.2 飾品 | 70 |
| `cs_` | 11.2～11.5 構裝與駭入程式（含 12 節沉船帶的） | 60 |
| `arm_` | 3.3 與「補的設計圖」的護甲與服裝設計圖 | 45 |
| `it_` | 5.2 消耗品（含束帶） | 38 |
| `drug_` | 4.2 藥、12 節的一筆 | 30 |
| `tool_` | 6 工具、13 節的醫療器材 | 20 |
| `mw_` | 14.4 機甲的武裝、13 節的武裝掛點 | 15 |
| `cargo_` | 5.3 貨物 | 14 |
| `mf_` | 14.2 機甲 | 13 |
| `vh_` | 14.3 載具 | 7 |
| `ammo_` | 5.1 彈種 | 6 |
| `cs_body_` | 11.6 構裝體 | 4 |
| 合計 | | 1,700 |

前綴和使用者例子（`wpn_`、`arm_`、`cyb_`、`drug_`、`part_`）一致；`veh_`、`mech_` 改用引擎已經在用的 `vh_`、`mf_`（見 2.3）。

### 2.3 沿用引擎 id：18 個（新產生 1,682 個）

比對範圍：`engine/data/world/*.json` 與 `engine/data/rules/*.json`（`rules/items.json`、`constructs.json` 也是物品，所以一併比；使用者只點名 world，這是擴大一點，見第 4 節 5）。

| 名字相同（7） | 沿用的 id |
|---|---|
| 束帶 | `it_zip_tie` |
| 鎖橋器 | `it_bridge_lock` |
| M2 止血針 | `it_stop_bleed` |
| 醒腦針「拍醒」 | `it_wake_up` |
| 雜訊包 | `it_noise_pack` |
| 街車 | `vh_street_1` |
| 二手轎車 | `vh_sedan_1` |

| 引擎是「名字＋等級」、ITEMS 是一列一系列（11），沿用去掉等級的系列名 | 引擎的 id |
|---|---|
| 夜櫻 → `vh_yozakura` | `vh_yozakura_2`、`_3`、`_used` |
| 咆哮 → `vh_howl` | `vh_howl_2`、`_3`、`_used` |
| 騾子 → `vh_mule` | `vh_mule_2`、`_3`、`_used` |
| 改裝車 → `vh_rigged` | `vh_rigged_2`、`_3` |
| 雲梭 → `vh_cloudshuttle` | `vh_cloudshuttle_2`、`_3` |
| 御劍 → `mf_sword` | `mf_sword_3` |
| 煙霧彈 → `it_smoke` | `it_smoke_1`、`_2` |
| 急救凝膠（膠） → `it_medgel` | `it_medgel_1`～`_4` |
| 冷卻劑（冰） → `it_coolant` | `it_coolant_1`～`_4` |
| 腳本「本子橡皮擦」 → `it_script_eraser` | `it_script_eraser_1`～`_4` |
| 程式「拖把」 → `cs_mop` | `cs_mop_1`～`_4`（`constructs.json`） |

規則寫進 1.6：一列涵蓋好幾級的，id 是系列名，資料裡的一筆寫成 `<id>_<級>`。

### 2.4 其他設計書裡的物品 id 一起對上

設計書的資料範例原本各用各的 id，對照 ITEMS 的列之後換成 ITEMS 的 id：

| 檔案 | 舊 → 新 |
|---|---|
| `ITEMS.md`（第 10 節、7.2、7.3 的範例） | `barrel_starbelle_longtongue_2` → `part_long_tongue_m2`；`pistol_orihime_2` → `wpn_generic_pistol_frame_200`；`acc_holster_leg` → `acc_holster_leg_strap`；`acc_eden_vow_collar` → `acc_contract_collar`；`it_eden_vacuum_cocoon_3` → `it_toy_vacuum_cocoon_3`；`drug_redline` 本來就對 |
| `CRAFTING.md` 第 14 節 | `ear_nectar_bio_2` → `cyb_bio_beast_ear_sprout`；`skin_calico_2` → `part_calico_sprout`；零件參照 `cochlea_cat_2`、`nerve_live_2`、`ear_muscle_2`、`genome_cat_2` → `part_cat_cochlea_sprout`、`part_live_nerve_sprout`、`part_ear_muscle_bloom`、`part_cat_genome_sprout` |
| `DATA.md` | `bp_rifle_starbelle_3` → `wpn_m3_rifle`；`bp_maid_armored_hizakura_3` → `arm_hizakura_armored_maid_3`；`cs_nightpatrol_3`（與 `series`）→ `cs_night_patrol_3`；`cs_gatekeeper_4`（與 `series`）→ `cs_body_gatekeeper_4`；`skin_maid_homeec` → `skin_housekeeping_maid_dress`；`skin_magical_transform` → `skin_magical_girl_transform` |
| 本來就對、沒動 | DATA 的 `it_toy_pulse_2`（`it_toy_pulse`＋級）、`mf_mustang_4`、`vh_yozakura_2`；NETRUNNING 的 `it_script_eraser_1`、`it_noise_pack`、`cs_mop_1`；DATA 的 `qh_cam_loop`（快駭的 id，是另一種東西，不是物品） |

## 3. 驗收

- `python3 tools/docs/check.py`：62 個檔案，0 個問題。
- ITEMS 改前改後逐列比對：改了 1,914 行（83 個表頭、83 條分隔列、1,748 個資料列），每行都只是第二格多一個 id；欄數一致、其他格逐格相同。
- id 唯一性：不同東西 0 個撞號；不合 `[a-z][a-z0-9_]*` 的 0 個。

## 4. 拿不準的與要使用者決定的

1. **`old_port_corp`（FACTIONS 394）**：我判斷是「區 id＋身分後綴」（原文 FACTIONS 265 行：「舊港的企業與市警不加，幫派照加」，這一筆是市警／企業那一格），不是勢力 id，所以只留區的部分改成 `oldport`、值照舊 0。但 DATA 1337 說 `district_mult` 的值是「正數」，0 不是正數；而且「舊港企業不加」只對企業與市警成立、對幫派不成立，這一筆放在哪個勢力的 `standing` 底下要看上下文。建議：不動，列給架構師在 FACTIONS／DATA 對一下 `district_mult` 能不能寫 0。
2. **地下層 `under`**：沒有設計書明寫「地下層 id 是什麼」，是從 UI.md 與出身、引擎反推。若要用更長的 `undercity`，要連 UI、引擎的 `district_states.json`、`origins.json`、`ui/src` 一起改，不建議。
3. **UI 程式跟文件不一致**：`docs/art/UI.md` 的區 id 改齊後，`ui/src/styles/tokens.css`（`[data-district="ave42"]`、`"sakura"`、`"glass"`、`"rust"`）與 `ui/src/data/districts.ts`（`'glass'`、`'rust'` 等）還是舊寫法。這張單不能動 `ui/`。建議：派介面代理（cpp-ui）一張小單跟著改，或使用者說「UI 維持現狀、文件註明對照」。
4. **引擎資料的區 id**：`engine/data/world/maps.json` 的 `district_weight` 用 `sakura`（第 12、333 行），`engine/data/rules/origins.json` 的出身 id 是 `oldport`、`pleasure`（QUESTS 是 `port`、`redlight`）。引擎暫定資料（I3 不重跑）與正式包無關，但第 3 步轉換時要注意。
5. **比對引擎 id 擴到 `engine/data/rules`**：使用者只點名 `engine/data/world`，我也比了 rules 的物品（`items.json`、`constructs.json`）。這 11 個系列 id 與 7 個同名 id 都是正式包要接的，若不想擴大，把 `it_*`、`cs_mop` 改回自產 id 即可（會多 6 個 id 與引擎現有的不同）。
6. **前綴的取捨**：`veh_`、`mech_` 照引擎改用 `vh_`、`mf_`；構裝 `cs_`（引擎已有 `cs_mop`）；成人道具用 `it_toy_`（DATA 原有的 `it_toy_pulse_2`）。
7. **飾品、成人道具的 id 取括號裡的叫法**（`acc_contract_collar` 而不是 `acc_oath`），藥取街名；好處是讀得懂，代價是括號文字改了 id 會跟著變。逐筆指定的例外：`乖孩子（項圈）`、`鎖具`／`樂園（鎖具）`、兩個香氛噴霧、`閃亮亮（玩具變身手環）`、`真空繭（拘束衣）`（取名字不取括號）。
8. **CRAFTING 14 的範例 `ear_muscle_2`**：ITEMS 沒有二級的耳肌（只有苗 I、花 III），範例換成了最近的 `part_ear_muscle_bloom`（III），範例原本的意圖是「二級」，要的話由 CRAFTING 的負責人決定改成 `part_ear_muscle_seedling`。
9. **3.1 的四列沒有系列名**：3.1 有四列只寫 `一分咲／三分咲／五分咲／滿開`（緋櫻的臂），沒寫是哪個系列；我依牌子與部位給 `cyb_hizakura_arm_s1`、`_s3`、`_s5`、`_full`，名字欄沒改。建議之後補名字（例：緋櫻義臂・一分咲），讓 id 與名字對得上。
10. **匯入工具要跟著改**：`tools/import/build_dicts.py` 讀 ITEMS 表格第一欄之後的欄位時要認得新的 `id` 欄（表格第二欄），`tools/import/dict/items.json` 的 `id` 可以改成直接讀表；這不在這張單（不能動 `tools/`），派 cpp-data。
11. **`tools/import/dict/districts.json`** 的 `id` 欄（目前全是 null）現在可以填了：蜂巢 `hive`、四十二番街 `kabuki42`、櫻町 `sakuramachi`、冠冕區 `crown`、舊港 `oldport`、玻璃岸 `glass_shore`、鏽帶 `rustbelt`（地下層不在那份名單裡）。同樣是 cpp-data 的事。
