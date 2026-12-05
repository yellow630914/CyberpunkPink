# IMP-17-converters：轉換器與規則資料收尾批（cpp-data，2026-12-05）

- 狀態：**完成**。依據：[IMP-16-items-syntax](IMP-16-items-syntax.md) 末尾的「文件補齊紀錄」與「總指揮審定 AK1～AK6」（AK1、AK2、AI2）、import-plan AF2、[AUDIT-events](AUDIT-events.md) 的「套用紀錄」與「總指揮審定」（E1、E28、E32、AH14）。
- 動的檔：`tools/import/items.py`、`lib/part_attrs.py`、`commission_templates.py`、`dict/items.json`（重跑）、`README.md`、`tests/`（test_items_syntax 新增 2、test_net_batch 改 1 加 1、test_slice_a、test_dicts 各改一處）；`engine/data/rules/event_scopes.json`、`counters.json`、`event_rules.json`；`engine/tests/data/` 的 M2、M4、M5 三個資料測試跟著改；`docs/systems/DATA.md` 14.7 加一條。沒動 `engine/src/`、`ui/`、事件類設計書；沒 commit。
- 出處：轉換器輸出每筆的 `doc`、`section`、`line` 在 `out/<種類>.src.json`；`style_tag` 的 id 讀 LEWD_SYSTEM 第 2 節風格表（`items.load_style_tags`，執行時讀，不寫死）。

## 1. 前後數字

| 項目 | 前 | 後 |
|---|---|---|
| construct partial（沉船帶 4 筆） | 4 | **0**（進包 131 → 135；級 V、legal `banned`、原型 `shotgun`、骰、距離、RAM、遮蔽、防護、行動點、`admin` 都讀到） |
| items 轉換 unresolved | 114 | **0**（風格 105＋9 全部讀成 `style_tag`） |
| part 有 `style_tag` | 0 | **96**（22 個風格 id 全用到；風格標籤欄「—…」的 18 件跟著衣服，不寫） |
| `dict/items.json` 舊 `part_` id（5 件） | 5 | 0（重跑字典，改為 `wpn_last_shot`、`wpn_singing_phoenix`、`cyb_open_once_more`、`cyb_silver_duty_pack`、`cyb_who_taught_you`；`cyb_no_trace` 行號換表） |
| commission_link 進包 | 78 | **99**（文件 101 列；23 列陣列寫法讀進；剩 1 筆 `verified` 兩型內容不同被擋，另 1 筆 `cornered` 同內容併為一筆，記在 skipped） |
| `check-pack --fill-legacy slice-b.pack.json` | 0 錯，185 警告 | **0 錯**，180 警告 |
| `tools/import` 單元測試 | 199（1 失敗） | **202，全過** |
| 事件範圍表 | adult 3、rogue_ai 8、street 7、home 4、live 1 個觸發點 | adult 13、rogue_ai 12、street 9、home 5、live 2 |
| 計數器 | 4 | 5（加 `mascot`，0～20，起始 0）；`mascot` 範圍的 `flags_at` 刪掉 |
| `event_rule.startable` | `opinion` | `opinion`、`scan` |

`slice-ab-lore.pack.json` 的 `check-pack --fill-legacy` 還有 37 個錯，全是別批的（見第 3 節），切片 B（物品）本身 0 錯。

## 2. 做了什麼

| 項目 | 做法 |
|---|---|
| AK1 構裝（沉船帶） | `do_construct_v` 改讀 13 節新表：類（武器構裝、防護構裝、工具構裝、駭入程式 → `weapon`／`defense`／`tool`／`hack`）、級、合法、牌子、原型（欄；「類」欄括號裡的「霰彈槍原型」不再用）、傷害（開頭的骰）、距離、RAM、遮蔽倍率、防護、行動點、管理動作（JSON → `admin`）。沒有傷害類型欄，照 11.2 武器構裝的做法寫 `neural`（干擾原型寫 `jam`）。價不寫（表上沒有，「不賣」） |
| AK2 字典 | 重跑 `build_dicts.py`（只留 `items.json`；`districts.json` 只有行號更新，還原沒帶進來） |
| AI2 風格 | 零件的「風格標籤」欄與屬性欄的「風格：X」→ 括號前的中文名 → LEWD 表 id → 零件 `style_tag`（引擎 `gear/look.ts` 與 `gear/index.ts` 讀的就是這一欄）。兩欄都有且不同時取標籤欄並記 unresolved（現在 0 筆） |
| AF2 連動 | `_enum_cell` 讀 `[`meat`, `net`]`（也認舊的「`meat`、`net`」）→ 陣列，順序照原文、不重複、至多 3 個；`type` 認 `trouble`；同 id 同內容的跨類型重複併成一筆（記 skipped），內容不同的才擋 |
| E1 | `event_scopes.json`：adult 加 enter_block 0.12、walk 0.06、enter_bridge 0.25、enter_facility 0.08、transit_stop 0.06、work 0.15、home 0.1、rest 0.2、daily 0.1、weekly 1；rogue_ai 加 daily 0.1、enter_block 0.06、walk 0.03、enter_facility 0.04；street 加 sleep_out 0.25、npc_life 0.5；home 加 npc_life 0.5；live 加 live_secret 1（數字照報告，待平衡） |
| E28 | `counters.json` 加 `mascot`；刪 `mascot` 範圍的 `flags_at` |
| E32 | `event_rules.json` 的 `startable` 加 `scan`（引擎的 `security` 功能已登記 `scan` 活動） |
| AH14 | `eden_guest`、`angel_member`、`mirrorhall_guest` 登記在 DATA 14.7（新增一條，標暫定）；寫入處等事件轉換時補 |
| `test_net_batch` | 原因：提交 0a2efc9 把 `enemy.json` 的 `ai.flee_below` 改成選填（沒寫是 0），舊測試還預期「沒有 flee_below 要被擋」。**不是**引擎補丁第 5 批造成。測試改成「沒有 `focus` 才被擋」，另加一個「沒有 `flee_below` 照收、不補 0」 |

測試：`engine/tests/data/`（全目錄 M2～M7 資料測試）與導演、任務、輿論桌、冒煙的相關檔，共 1,111 個，1 個失敗（見下，不是這批）。

## 3. 剩下讀不懂或不在這批的

| 項目 | 筆數 | 內容 |
|---|---|---|
| `commission_link` 擋 1 筆 | 1 | `verified` 在 `ct_type_smear`（from `meat`）與 `ct_type_expose`（from [`meat`, `net`]）內容不同，同 id（AL1） |
| `commission_type` 查不到連動 | 1 | `ct_type_mind` 的 `gives.net` 寫 `cm_mi_glimpse`，那是詞條 id，不是連動（AL2） |
| `commission_type` 查不到直播目標 | 31 | `goal_*` 直播目標的事件還沒進包（stream_goal 進包 9／文件 46）（AL3） |
| `deep_sea` 敵人不在內容 | 5 | 深海的 `en_deep_*`，網內敵人批之外（舊問題） |
| `engine/tests/data/M7-data-params-2` | 1 失敗 | `commission.json`、`commission_modifier.json` 的 `reinforce`／`checks` 欄少 `requiredWhen`；是另一個架構師正在改的 schema，不是這批；不修 |

## 4. 問題（AL1 起）

| 編號 | 前因 → 後果 | 建議 |
|---|---|---|
| AL1 | `verified`（COMMISSION_TEMPLATES 約 1071、1144 行）兩型寫了同 id、不同 from。連動 id 是全域的，只進了前一筆。 | 照文件第 80 行的規則，把 `ct_type_expose` 那筆改名 `expose_verified`（文件代理）；轉換器不用動 |
| AL2 | `ct_type_mind` 第 950 行的 `cm_mi_glimpse` 在「→ 給的連動」，但它是詞條 id。 | 文件改成真的連動 id（或補一列連動）；內容決定，交文件代理 |
| AL3 | 31 個 `goal_*` 查不到：stream_goal 要引用事件，事件還沒轉。 | 不處理，等事件轉換完再重跑切片 A |
| AL4 | `part.json` 欄位表沒有 `style_tag`（引擎程式讀、`gear/index.ts` 驗，欄位表不擋多的欄，所以 0 錯）；編輯器看不到。 | 併入引擎工單 D（和 `fx`、`item.drone` 一起）加欄位定義 |
| AL5 | 引擎測試的風格值（`gothic`、`neon`、`cafe`、`work`、`t_cos`）和 LEWD 表（`goth`、`neon_punk`、`nightlife`、`workwear`）不同；`maid`、`knight`、`sakuramachi` 相同。 | 測試是自帶假資料，不動；真資料用 LEWD 的 id |
| AL6 | `cs_restore_point` 的屬性第 4 條「被動：拔線檢定 +2」只是構裝的其中一條屬性；`construct.passive` 是整件都被動。 | 照現況放 `_raw`，不寫 `passive` |
| AL7 | 沉船帶表沒有「傷害類型」欄，轉換器照 11.2 的做法寫 `neural`（`cs_service_down`）。 | 認可；若要別的類型，13 節表加一欄 |
| AL8 | E32：事件裡 `start { activity: scan }` 會不會撞上事件視窗，需要引擎實跑，沒跑。 | 事件轉換後用冒煙測一次（一件事件開 scan） |
| AL9 | E1 的數字都是報告給的暫定值；`adult` 範圍的觸發點變多，`cooldown_hours` 4、`repeat_days` 5 沒調。 | 平衡階段一起看；現在不調 |
| AL10 | `angel_member` 同時是旗標與委託詞條 id（COMMISSION_TEMPLATES 常配詞條）。 | 兩個命名空間不衝突，DATA 14.7 已註明；不改名 |

## 總指揮審定 AL1～AL10（2026-12-05）
- 全部照建議。AL1、AL2 總指揮已直接改 COMMISSION_TEMPLATES（`ct_type_expose` 的 `verified` → `expose_verified`；950 行的 glimpse 改成散文）。AL4 併入引擎工單 D。AL8 事件轉換後冒煙測一次。
- QUESTS 兩件爆料委託副本（fx_viv_c_master、cp_penny_c_story）的 verified 一併改 expose_verified。
