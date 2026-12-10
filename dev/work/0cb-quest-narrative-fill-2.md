# 0cb 沒有正文的任務點補寫敘事（cpp-data）

使用者裁決（2026-12-10），接續 0bx（`dev/work/0bx-quest-narrative-fill.md`）。出處：`dev/reports/0bx-quest-narrative-fill.md` 第二節第 5 點：另有約 79 個任務點在設計書裡本來就沒有正文（只有檢定、選項或結算），引擎在玩家畫面組「線名：點名。」。使用者決定這些也補寫。

## 範圍

從正式包（`engine/packs/base/pack.json`，唯讀）列出所有沒有 `text` 的任務點，對回 `docs/content/QUESTS.md` 的位置：共 79 個、43 條線，全部在 QUESTS.md（BOND_QUESTS.md 等沒有）。其中 5 個有 `design_note`（只是戰敗事件或結果的備註，不是正文）。

- `org_pleasure`：3a（1）
- `org_under`：3a（1）
- `pth_fixer`：2a、4d、4e、4f、4g（5）
- `pth_idol`：3d（1）
- `fx_chihaya`：5b、5c（2）
- `fx_lu`：4a（1）
- `cp_nana`：1b（1）
- `cp_amber`：2a（1）
- `cp_akari`：3（1）
- `cp_rei`：2a（1）
- `cp_shiori`：1c（1）
- `cp_jo_mech`：2a（1）
- `cp_mashiro_mech`：1a（1）
- `rg_treat`：3a（1）
- `rg_silk`：3a（1）
- `rg_onemore`：3、4（2）
- `rg_curio`：2b（1）
- `rg_awoo`：2e（1）
- `rg_atelier`：2b（1）
- `fc_hizakura`：2a、5a（2）
- `fc_nectar`：2d、3a、3b（3）
- `fc_eden`：1a、1b（2）
- `fc_blackspring`：3b（1）
- `fc_honey`：1、1b、3b（3）
- `fc_rouge`：4a、5a、5b、5c、5d（5）
- `fc_chrome`：4a、4b（2）
- `fc_tokko`：3a、4a、4b、4c（4）
- `fc_nora`：1a、1b、3a、3b（4）
- `fc_whisper`：1c（1）
- `fc_festival`：1、2a、3a、3b（4）
- `fc_strippers`：2a、3a（2）
- `fc_doujin`：2a（1）
- `fc_guard`：1、2a、3a、3c（4）
- `fc_lonestar`：3a、3b、3c（3）
- `fc_bare`：2a、2b（2）
- `fc_banquet`：3a（1）
- `fc_orihime`：1a、2a、2b（3）
- `fc_sweetheart`：2a（1）
- `fc_police`：1a、1b（2）
- `fc_suppress`：2a（1）
- `oth_balloon`：3b（1）
- `oth_peach7`：2a（1）
- `oth_return`：2（1）

## 做法

- 依據：這一點的 `design_note`、選項與結算、同一條線前後點的 `text`、設計書原文、`docs/world/NPCS.md`。
- 寫法照 0bx：照該線既有語氣，第二人稱「你」，繁體中文，一到三句，只寫情境與動機；不寫機制、數字、旗標名、DC；不和 `design_note` 的事實衝突。
- 寫在設計書該點標題行底下一行（縮排 3 格，在檢定、戰鬥、選項、結算各欄之前），轉換器把它當敘述留在 `text`。
- 設計書寫不清楚、要推斷的地方，不硬猜重要事實，寫中性的情境句，並列在報告。

## 限制（0by 同時在改轉換器與內容包）

- 只改 `docs/content/QUESTS.md` 的設計書文字，加上本單與報告。
- 不動 `tools/import/`、`engine/`、`ui/`、`dev/待修清單.md`、`dev/invariants.md`、`docs/log/DECISIONS.md`；不跑 `build_all.py`；不改 `pack.json`。內容包由總指揮在 0by 交回後重新合成。
- 最高準則：只處理我們自己的內建設計書文字；所有角色都是成年人，沒有血腥、沒有懷孕。

## 驗證

- 暫存區的小腳本：把 `tools/import/quests.py` 的 `convert()` 在記憶體跑一遍（不寫檔），對每一個補寫的點，`player_text.split_design_text` 之後 `text` 必須與補寫的字逐字相同、沒有被搬走的片段：79 / 79。
- `python3 tools/docs/check.py`：0 個問題。

報告：`dev/reports/0cb-quest-narrative-fill-2.md`。
