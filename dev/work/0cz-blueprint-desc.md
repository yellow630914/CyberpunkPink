# 0cz：325 張設計圖補說明文字

來源：0cd 回報物品資訊裡 325 張設計圖（武器 82、護甲 96、義體 147）沒有說明文字；待修清單「工單排隊」0cz。執行：cpp-data（內容）。

- 狀態：完成（待總指揮重建正式包、驗收）
- 改動的路徑：
  - 設計書：`docs/gear/ITEMS.md` 新增 3.6 節「設計圖的說明」（說明文字的來源）。
  - 匯入：`tools/import/blueprint_desc.py`（新）；`tools/import/items.py` 的 main 在 `blueprint_extra.apply` 之後呼叫它。
  - 測試：`engine/tests/features/0cz-blueprint-desc.test.ts`（驗收）、`tools/import/tests/test_0cz.py`（轉換單元）。
- 不可以做的事：不改引擎與欄位表（`blueprint` 的 `desc` 本來就是選填欄）；不改 `ui/src/stores/engine.ts`、`dev/invariants.md`、DECISIONS、待修清單；不整包重建（`build_all.py` 由總指揮在交回後跑）；不 commit。
- 最高準則：只補我們自己內容的說明文字；不掃詞、不改寫任何玩家匯入的東西；年齡限制（H5）沒有動。所有角色是成年人，不寫血腥。

## 1. 目標

正式包 `engine/packs/base/pack.json` 的每張武器、護甲、義體設計圖都有非空的 `desc`：一到兩句，只寫用途與手感，不重複數值，不用沒頭沒尾的短句與 AI 套話（NPCS 1.3 節）。

## 2. 現況（查清楚的）

- 引擎：`engine/data/schemas/blueprint.json` 本來就有 `desc`（選填，「設計圖的說明是效果，不一定有 desc」，載入時當空字串）。
- 設計書：ITEMS 3.1～3.3 節與第 7、12、13 節的設計圖表只有「基礎／另外／備註」欄，那是效果與數值，沒有說明文字的欄；`tools/import/items.py` 的欄位表理由也寫「設計圖表沒有說明文字的欄」。所以包裡 325 張都沒有 `desc`（武器 82、護甲 96、義體 147，與包核對一致）。
- 這 325 張包含 3.1～3.3 節的系列、7.1 節補的設計圖（帽子、手套、連身、改造、蜜裁）、第 12、13 節結局報酬與獨特的 9 張。

## 3. 做法

- 說明寫在 ITEMS 3.6 節的一張表（`系列｜設計圖的 id｜說明`）。一列一個系列、id 欄列出該系列在包裡的每一張：同一系列各級只差零件等級的上限（3.1 節），所以共用一段。共 122 列。
- `blueprint_desc.py` 讀那張表，把說明原樣寫進對應 id 的 `desc`；出處（檔、節、表上行號、系列名）進 `blueprint.src.json` 的 `desc` 欄；報告寫 `out/blueprint.desc.json`（沒有說明的設計圖、表上多出來的 id、重複的 id）。
- 欄名取 `設計圖的 id`，不叫 `id`，是為了 `items.py` 的 `rows()` 不把這張表當成設計圖列。

## 4. 驗收

- `engine/tests/features/0cz-blueprint-desc.test.ts`：三種都在、沒有空的 `desc`、每條說明是完整句（句號結尾、最多兩句、不是一個詞）。不變式 2889。正式包重建之前這個測試預期失敗。
- `cd tools/import && python3 -m unittest tests.test_0cz`：設計書每張設計圖都有一列、沒有多出來或重複的 id。
- `python3 tools/docs/check.py` 0 個問題。
