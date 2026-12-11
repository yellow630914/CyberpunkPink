# 0el：正式包的戰鬥消耗品、腳本、束帶、醫療包、特殊彈（匯入器補對照表）

- 交給：cpp-data（總指揮派工）
- 狀態：做完（2026-12-10），待總指揮驗收。工作區改動，沒有 commit。
- 背景：`dev/work/盤點-道具效果落差.md` 第 1～4、14 項；`dev/待修清單.md` 0el。
  正式世界只載規則表加正式包，匯入器原本只替藥物寫 `use`，所以戰鬥消耗品沒有「用」、腳本沒有 `script` 標籤、束帶與鎖橋器沒有 `restraint`、醫療包沒有 `medkit`、特殊彈沒有 `ammo`。

## 一、對照表的出處

檔案：`tools/import/consumables.py`（`ENTRIES`，83 筆；每筆的 `basis` 寫文件與節，匯入器把它記進 `engine/packs/base/` 對應的 `item.src.json` 的 `use_mechanics`，格式「文件 節」）。

| 範圍 | 出處 |
|---|---|
| 醫療（凝膠、冷卻劑、止血、喚醒）、投擲物、煙幕、鶴、立牌、雜訊包 | `docs/gear/ITEMS.md` 5.1 節；`docs/systems/COMBAT_SYSTEM.md` 第 4 節（道具行動的 AP 與目標） |
| 腳本（橡皮擦、回填、退熱、開明、干擾彈、斷藥、現形、共振、迴圈攝影機、誤報） | `docs/gear/ITEMS.md` 5.2 節 |
| 束帶、鎖橋器 | `docs/gear/ITEMS.md` 5.1 節；`COMBAT_SYSTEM.md` 第 7 節（制伏；鎖橋器不會用掉） |
| 醫療包 | `ITEMS.md` 5.1 節（醫療包）；標籤名照引擎 `rules.aid.kit_tag`（`medkit`） |
| 特殊彈 | `ITEMS.md` 第 6 節；武器類別 id 照 `engine/data/rules` 的武器類別表 |
| 數字的寫法（欄位形狀） | 示意世界 `engine/data/rules/items.json`、測試 `M1b-ordnance` |

只用現有的引擎效果：`heal`、`vent`、`afterglow`、`cleanse`、`status`、`soft_cover`、`decoy`、`throw`、`implant`、`load`、`check`、`net.trace`、`net.ram`、`net.jam`、`net.crack`、`drug`。引擎沒有的一律進 unresolved，沒有繞過去的寫法。

## 二、寫了什麼（匯入後正式包 `engine/packs/base/pack.json`）

- 68 件戰鬥消耗品有 `use`（72 件裡扣掉迴圈攝影機 2 件、誤報 2 件）：
  - 醫療：凝膠 I～IV（治療加 cleanse first_aid，AP 1／對隊友 2）、冷卻劑 I～IV（`afterglow`、`vent`、`drug`；`drug` 欄位寫 60 分鐘、橋敏感 −20、成癮每劑 2、戒斷 3 天橋敏感 −10）、止血、喚醒。
  - 投擲：破片、祝融（熱能）、EM、桃（神經）、共感（愉悅）、閃光、炸藥；範圍 1～4 由引擎管；骰數、命中、掩體倍率照表。
  - 煙幕 I～III、鶴 I～II、立牌、雜訊包。
  - 腳本 26 件有 `use`（modes 只有 net）。
- 30 件腳本都有 `script` 標籤（含沒有 `use` 的迴圈攝影機、誤報各 2 件）。
- `it_zip_tie`、`it_bridge_lock` 有 `restraint`；鎖橋器 `consumable: false`。
- `tool_medkit_1..3` 有 `medkit`。
- 6 種特殊彈有 `ammo {fits, fx}`：穿甲、空尖、神經、EM、燃燒、蜜。
- 醫療品加 `medical` 標籤、投擲物加 `throwable` 標籤（引擎的醫療技能加成與投擲查詢吃這兩個標籤）。

匯入器改動：新檔 `tools/import/consumables.py`；`tools/import/items.py` 只動三處（`import consumables`；`do_item` 在 style_pick 之前補 `use`/`ammo`/`drug`/`consumable`/合併 `tags` 並把缺口寫進 `c.u`；藥物來源區塊後補 `use_mechanics`）。0ej 同時改的 `blueprint_traits` 等區段沒有碰；重建的包含 0ej 的結果。新測試 `tools/import/tests/test_0el.py`。

## 三、unresolved 與待使用者裁決（照規格寫不出或規格不清，沒有猜）

匯入器 `item.unresolved` 多了 71 筆（涉及 51 件；engine-gap 51、ambiguous 16、approx 4）。重點：

引擎寫不出（engine-gap）
1. 迴圈攝影機 I～II、誤報 I～II：只掛 `script` 標籤，沒有 `use`。`untargeted` 是整邊的、比規格強；沒有延後增援的效果。
2. 凝膠的「傷口算處理過」（actor 的 `treated`）從戰鬥效果寫不到。
3. 冷卻劑「深檔與全檔可能開不了」寫不出。
4. EM 手榴彈與 EM 彈只能關一件義體，規格的智慧槍沒涵蓋。
5. 現形 II（相鄰兩格）、「下一回合結束看得見」寫不出。
6. 共振「每層餘韻的加成、怪癖」寫不出。
7. 鎖橋器「關掉對方的橋」寫不出。
8. 醫療包：檢定加成照等級、可用 5 次、補充，都寫不出（只有標籤）。
9. 腳本的「現實」那一半：一件東西的 `use` 只能服務一個戰場。引擎的現實快駭是另外的 `cs_*`，所以腳本只寫 net。
10. 共感煙霧與蜜彈的 sink 豁免：規格沒給 DC，所以沒寫豁免；只有愉悅傷害類型自帶的 sink +1。

規格不清（ambiguous）、我的暫定讀法
11. 熱能與 EM 類型的骰數：表上的數字照寫，但引擎對這兩種類型自動 −1 骰，實際擲出是表上的數字減 1。要使用者定：表上的數字是已經扣過的，還是引擎該不扣。
12. 止血、喚醒的 AP：照示意世界 ap 1、對隊友 2（暫定）。
13. 煙幕 AP：1（照示意世界；「投擲物的型」的 2 AP 當作是擲出去傷人的那種）。
14. 干擾彈 III 的檢定加成當作累加（+2）。
15. 鶴 II「同一格的人」當作 `who: self`。

近似（approx）
16. 開明：DC 用公式 7 + 3×等級，不是地圖 DC；追蹤度 +1／失敗 +5 照規則表寫死。

## 四、驗證

- Python：`cd tools/import && python3 -m unittest discover -s tests` 全過（1141 條，含新 `test_0el`）。
- 重建：`python3 -I tools/import/build_all.py` 成功；`cd engine && npm run -s check-pack -- packs/base/pack.json`：`ok: true`、0 錯（1017 條警告是舊的）。
- 引擎測試：`engine/tests/features/0el-consumable-use.test.ts`，105 條全過。載整份正式包（`RULES_PACK` 疊 `pack.json`），用 `allFeatures()`。
  - 每一件有 `use` 的消耗品：現實戰場看得到「使用道具」的選項；內海的腳本看得到 `net_script` 的選項。
  - 效果：凝膠、冷卻劑、止血、喚醒、七種投擲、煙幕、立牌、鶴；腳本（回填、退熱、橡皮擦加雜訊包、干擾彈、斷藥、現形、共振、開明）；束帶與鎖橋器制伏；醫療包標籤；特殊彈上膛、`fx`、燃燒、神經彈打感載。
- 相關測試：`M1-combat`、`M1-combat-edge`、`tests/smoke` 共 39 個檔案 497 條全過。
- `npx tsc --noEmit`：沒有 0el 檔案的錯誤；有的是別的 session 的測試檔（0ds、formal-full-game、commission-defeat 等），不是這張單。
- `python3 tools/docs/check.py`：67 個檔案，0 個問題。
- 瀏覽器（Playwright＋chromium，無頭）：正式世界、建角、AI 關，直接呼叫 store 給 2 件道具並開一場 2 對 1 現實戰鬥，在畫面上走玩家的流程。
  - 「使用道具」選單列出急救凝膠 II、M24 破片手榴彈 II；選手榴彈、選敵人、Enter：紀錄「露 用M24 破片手榴彈 II投擲」、遮蔽受 22 傷、敵人受 9 物理傷害，行動點 7→5，道具用掉。
  - 再選急救凝膠，對自己：紀錄「露 使用急救凝膠 II」，行動點 5→4；露的生命當時是滿的，所以畫面上沒有數字變化。
  - 截圖（不在 repo）：`/tmp/claude-0/-home-user-CyberpunkPink/59ded358-0440-5225-ba4d-18b6cdad343b/scratchpad/shots/0el/`：`01-start.png`、`02-item-menu.png`、`03-grenade-target.png`、`04-grenade-used.png`、`05-medgel-target.png`、`06-medgel-used.png`。
  - 瀏覽器那一輪中途另一個 session 正在改 `engine/src/shell/image/tasks.ts`（缺 `storyboardFallback`），所以截圖是用工作區複本（只把該檔換回 HEAD）跑的；與這張單無關。

## 五、測試 session 要再驗

- 真的玩一次：醫療包、束帶制伏、特殊彈上膛在正式世界的玩家流程。
- 熱能與 EM 的骰數裁決（上面第 11 項）定了之後，數字要不要改。
- 冷卻劑的 `drug`（成癮、戒斷）在長局裡是不是太重。
- 開明的近似、煙幕 AP。
- 腳本在內海實際放一次（模式是 net 的 `net_script`）。

## 六、不變式（2965～2967）

- 2965 正式包裡每一件有 `use` 的戰鬥消耗品，在戰鬥裡看得到「用」，用了效果照資料寫的發生。
- 2966 腳本都有 `script` 標籤；束帶與鎖橋器有 `restraint`，鎖橋器用不掉；醫療包有 `medkit`；特殊彈有 `ammo`，裝得進列在 `fits` 的武器類別。
- 2967 匯入器對照表裡寫不出的部分一定進 unresolved，不用近似的效果蒙過去（唯一的近似是開明，已標 `approx`）。
