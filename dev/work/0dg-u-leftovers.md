# 0dg：待修 U 剩下的四項（核對後補做）

- 交給：cpp-ui（2026-12-10）。來源：待修清單 U 列、0au／0ar／0at 的紀錄。
- 最高準則：玩家匯入的世界包內容不篩、不改寫。這張只處理內建資料與引擎句的顯示；資料本身的字要在設計書或匯入工具改，列在下面交回。
- 不變式：2905　名字尾巴的等級記號，旁邊已有等級徽章或等級字的畫面都不重複。
- 測試：`ui/tests/fix/0dg-u-leftovers.test.ts`。

## 核對結果

| 項 | 結果 | 證據 |
|---|---|---|
| 1 引擎句「距上次睡一覺才過了 0 分」 | 已修（0au） | `engine/src/features/rest/ops.ts` `sleepGapBlock` 是「剛睡醒，要再過 N 才能再睡；累了可以先喘口氣。」；`sites/areaRun.ts` 營地版「剛在營地睡醒，要再過 N …」；全 engine/ui 原始碼已沒有「才過了」的句子（測試檢查） |
| 2 移動報告的位置 | 已修（0ao 的 U15＋0au 的 archiveRows） | 完整日誌 `logEntryOf` 用 location 變更的抵達地；封存列 `archiveRows` 用下一則動身前的位置，最後一則用 `stores/engine.ts` 傳的 `state.reports[0].location`。規格（DATA「走進」）明寫報告 location 是動身前，引擎不改 |
| 3 資料裡的規格引用與匯入骨架字 | 顯示層沒東西可修；資料端還有，見下表 | 0at 已清大部分（ability、item、enemy 說明等）；正式包再掃一遍剩下的列在下面。`npc.note` 的「匯入骨架（IMP-nn）」102 筆：ui 沒有任何畫面顯示（測試檢查），只有 AI 與編輯器讀，與 0at 結論一致 |
| 4 物品名的等級數字，其他畫面 | 修了 | 原來只有背包、商店、裝備、機庫幾處套 `withoutGradeMark`；補上 15 個檔（下表） |

## 項 4 補的畫面

建角第 6、9 步卡片（GearStep、CyberStep）、機庫升級與換機（garage/ChangePanel）、機甲視窗副標題（MechDialog）、戰鬥的機甲欄（combat/MechPanel）、義體修理（BodyRepairDialog）、機甲槽位換零件（garage/SlotsPanel）、組裝的零件清單與設計圖與成品（craft/PartList、AssemblePane、ProductList）、橋的面板（body/BridgePanel）、身體分頁的詳細（character/BodyTab）、車庫的自己的車（GarageDialog）、內海分頁構裝詳細（character/NetTab）、名冊的派工（RosterDialog）。

只在旁邊有等級徽章或等級字（「II 級」）時才去尾巴；等級不相符的名字（例如「M-40 戰時型 I」等級不是 1）不動。日誌與系統句子裡的物品名不動（沒有徽章，等級記號是資訊）。

## 要資料端改的（不在 ui 處理，也沒改 engine/packs、tools/import/out）

正式包 `engine/packs/base/pack.json` 目前還有、玩家看得到的開發字（由 `tools/import/` 的來源文件或 `player_text.py` 處理）：

| 種類 | 欄位 | 筆數 | 例子 |
|---|---|---|---|
| commission_modifier | text | 33 | `party_tonight`：「違反 `no_collateral` 的機會變大。`cm_party_tonight`」（委託的未知項揭露時顯示） |
| quest | endings[].reward.text | 38 | 反引號內部 id（`fx_kuga_resigned` 等）、「數字待平衡」「暫定」「原文如此」（rg_onemore、rg_july、fc_rose、cp_rei 等） |
| quest | nodes[].options[].success.text、nodes[].text、fail.text | 約 5 | `bq_jo`「（數字待平衡）」、`fc_angel`「（數字待查）」、`oth_return`「計數器要宣告在引擎資料」 |
| quest | nodes[].options[].success.effects[].text（rumor） | 1 | `rg_onemore`「AUDIT-events E16 的轉換規則」 |
| quest | endings[].summary | 1 | `vl_moretti` 含 `_name`、`_asked`、`_walked` |
| night_skill | requires.conditions[].text | 3 | `nt_sense_entangle_3`「設計圖 tags 有 `tentacle`」 |
| ability | text | 1 | `sk_pilot_feedback_buffer`「骨架 `backlash` 陣列」 |
| enemy | signature[].text | 1 | `en_kd_prog_cam`「全隊戰敗改走 `exposed`」 |
| defeat_event | versions…text | 2 | `df_stripped_rustladder`「`time` 推到夜晚」 |

不用改（掃描的誤報）：「引擎蓋」「引擎空轉」「規格」當一般詞、「骨架」當身體或機械的骨架、「草稿」當瑪姬的畫稿。`design_note`、`lore_entry.content`、`npc.note` 只給 AI 與編輯器看，不顯示。

## 交回

- 沒碰 `engine.ts`（工作區裡它的改動是別張單的橋容量）。
