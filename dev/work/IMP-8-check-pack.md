# IMP-8-check-pack（匯入計畫 I7 (b) 的收尾；cpp-feature；總指揮 2026-12-05）

- 交給：cpp-feature
- 狀態：**做完（2026-12-05）**。
- 目標：規則包不自給自足（使用者 2026-12-05 對 I7 選 (b)），`check-pack` 對「規則包指名的內容不在這個基本世界裡」這類錯，訊息直接講清楚哪條規則要哪個 id，提示改成「正式基本世界一定要帶它，或用自己的包蓋掉這條規則」；`--fill-legacy` 的提示涵蓋所有「引用斷了」的錯，並說它是轉換期的權宜做法。
- 規格出處：DATA 15.1（規則包不自給自足）；`dev/work/import-plan.md` 第 9 節 I7；`dev/work/IMP-1-cli.md`、`dev/work/IMP-6-rules-kinds.md` 第 4 節第 3 點；`dev/project.md` 最高準則。
- 改的路徑：`engine/src/studio/world/cli.ts`、`engine/scripts/check-pack.ts`（只改 `--help` 文字）、`engine/tests/studio/IMP-1-cli.test.ts`、`dev/`、`docs/`。沒有動 core、shell、features、data、ui、`tools/import`，沒有改載入規則與規則包資料。

## 1. 做了什麼

- base 模式檢查正式基本世界時，規則包永遠疊在下面一起看：本來就是（命令列預設的 `--stack` 是 `@rules`，報告的 `stackedOn` 是 `rules`），這次寫進 `cli.ts` 檔頭與 `--help`，並加一條 note：自訂 `--stack` 沒有規則包時說「規則包要疊在下面一起看」（不擋、不當錯）。
- 規則包（`role: rules`）擁有的、指名了基本世界內容的斷引用（「X 的勢力／物品／敵人 Y 查不到／不在內容裡」，或 `引用了不存在的 種類/id`），錯誤訊息換成：「規則包的 種類/id（欄位 …）要勢力（faction）／物品（item）／敵人（enemy） Y，這個基本世界（含前面疊的包）裡沒有它。正式基本世界一定要帶它，或用自己的包蓋掉這條規則。」；`kind`、`id` 是那條規則，`path` 是欄位。
- notes 多一條「規則包不自給自足」：共幾條、按種類列出要的 id（空殼時是勢力 4、物品 7、敵人 3）。
- 任何「引用斷了」的錯（原本只認「引用了不存在的」，現在含「查不到」「不在內容裡」「X 不存在」）、而且沒有補缺時，notes 多一條 `--fill-legacy` 提示，並說明它是轉換期的權宜做法、最後的整合不補。補了或本來就齊就沒有。
- 規則以外的斷引用（輸入的包自己引用不存在的東西）照引擎原訊息報，不改寫。
- 報告格式不變（只多了訊息文字與 notes；沒有新欄位）。

## 2. 測試

- `engine/tests/studio/IMP-1-cli.test.ts`：2034 的「不補（嚴格）」改成斷言新訊息與提示；檔案最後新增 2048、2049、2090、2091（見 `dev/invariants.md` 的 IMP-8-check-pack 區）。
- 跑過：`npx vitest run tests/studio/ tests/data/M7-data-packs.test.ts tests/core/layers.test.ts`（11 個檔案、273 條全過）、`npx tsc --noEmit`（0 個錯）、`python3 tools/docs/check.py`。
- 實跑：`npm run check-pack -- packs/base/pack.json`（空殼）退出碼 1、27 條錯、每條都是「規則包的 … 要 … ，這個基本世界裡沒有它」，兩條 notes（不自給自足、`--fill-legacy` 權宜）；`-- @base` 退出碼 0、0 錯 0 警告、沒有 notes、`stackedOn` 是 `rules`。

## 3. 發現

- 「用自己的包蓋掉這條規則」只對玩家的包成立（玩家的包可整筆取代任何內建的東西，DATA 15.3）；base 模式內建的包之間同 id 整批擋下，所以正式基本世界裡不能蓋規則包的規則，只能帶齊那 14 個 id。提示的文字照使用者的話寫，沒有改。
- 少的是某個勢力時（例：拿掉 `nectar`），載入的第一關（引用檢查）先擋下，其他種類（人物、敵人）的引用斷了照原訊息報，`bodywork_rule` 那一條要等這些補齊才會現形；這是引擎「一關一關擋」的行為，沒有改。
