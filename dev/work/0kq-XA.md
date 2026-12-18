# 0kq-XA：A 組（裝備）41 筆盤點的處理

- 來源：`dev/work/0kq-A.md`；使用者 2026-12-18 決定「盤點其餘項目都照建議處理」。做的人：cpp-lead 派的子代理。不提交；沒有改 `ui/src/stores/engine.ts`、引擎的 TypeScript 程式。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理。
- 結果：`docs/gear/ITEMS.md` 的「（未生效）」從 106 處到 0 處；每一筆盤點的「已處理」寫在 `dev/work/0kq-A.md` 的最後一欄。

## 一、做了什麼

- 改寫說明（約 30 筆）：刪掉標記句，或改成實際做的樣子（`docs/gear/ITEMS.md` 的說明欄），重建正式包。
- 近似（9 筆）與補機制（2 筆）：

| 項目 | 做法 | 改在哪 |
|---|---|---|
| 甲殼背甲 | 睡一覺回復率 +5 個百分點（既有衍生數值 `sleep_recover_pct`） | `tools/import/cyber_extra.py` |
| 貓之手 | 行動「爪爆發」：0 點行動點、每場一次，掛新狀態 `claw_burst`（下一次攻擊傷害骰 +1），自己感載 +4（exact） | `cyber_extra.py`、`engine/data/rules/battle_statuses.json`（一筆資料） |
| 白銀出勤包 | 行動「白銀急救」：2 點行動點、每場一次，回 8 點生命、止血、傷口算處理過（同急救凝膠 I），只能救自己 | `cyber_extra.py` |
| 燭龍、電漿劍 | 四張設計圖 `fx: {type: thermal}`（骰數 −1、護甲 ×0.5、命中燃燒；沿用現有熱能） | `ITEMS.md` 基礎欄 |
| 最後一發 | 設計圖 `effects: [{battle_status: last_shot_aim}]` | `ITEMS.md` 基礎欄；`tools/import/items.py` 新讀武器設計圖的 `effects` |
| 冷卻劑 | 副作用 `sync_cap_max` −2（一小時內同步最高只到標準檔） | `tools/import/consumables.py` |
| 抓鉤槍 | 運動檢定 +2（掛 athletics 技能；原本的 climb 標籤沒有人讀） | `consumables.py` |
| 迴圈攝影機 | 內海一半接 `lost_track`（I 一回合、II 兩回合）；現實一半仍寫不出 | `consumables.py` |
| 沉默的鉻 | `scan_block` 本來就有效，只改說明與帳本 | `tools/import/accessories.py` |
| 濾心、腺囊、睡蓮 | 做不到，刪句或改說明（見回報） | `ITEMS.md` |

## 二、新不變式（3991～3996）

不寫進 `dev/invariants.md`；總指揮統一編號。

1. （不變式 3991）**甲殼背甲裝上之後，衍生數值 `sleep_recover_pct` +5**（兩個等級都有；沒裝是 0）。測試：`engine/tests/features/0kq-XA-gear.test.ts`「甲殼背甲」；`tools/import/tests/test_0kq_xa.py`。
2. （不變式 3992）**貓之手的行動「爪爆發」花 0 點行動點、每場只能用一次；用了之後單位有狀態 `claw_burst`、感載恰好 +4**。測試：同上「貓之手」。
3. （不變式 3993）**白銀出勤包的行動「白銀急救」花 2 點行動點、每場只能用一次，回 8 點生命**。測試：同上「白銀出勤包」。
4. （不變式 3994）**燭龍與電漿劍四張設計圖的 `fx.type` 都是 `thermal`**（「同上」的列不會繼承，所以每一列明寫）。測試：同上「燭龍與電漿劍」；`tools/import/tests/test_0km_w8b.py`。
5. （不變式 3995）**最後一發在攜帶格時，戰鬥一開始單位就有狀態 `last_shot_aim`**（設計圖的 `effects` 走被動 `battle_status`）。測試：同上「最後一發」。
6. （不變式 3996）**正式包裡設計圖與物品的說明都沒有「（未生效）」**。測試：同上「說明裡不留」；`tools/import/tests/test_0kq_xa.py`。
