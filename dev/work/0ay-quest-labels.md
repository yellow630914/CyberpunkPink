# 0ay：任務選項標籤只放玩家看的字

來源：0at 交回（dev/work/0at-data-dev-refs.md）第四節第 4 項。

## 問題

正式世界 5 個任務選項的標籤是一整行設計文字，玩家直接在按鈕上看到旗標。原因在 `tools/import/quests.py` 的 `convert_option`：
- `fc_hizakura` 5a 兩個選項：「照實說（已調校）（`fc_hizakura_tuned`）：成功：…」有兩組括號，原本的正規式只收一組，整行變成標籤。
- `bq_zero_3`：條列「失敗：她自己把接頭拔掉…」被當成第三個選項（「失敗：」被 `body_items` 當標籤吃掉，剩本文當標籤）。
- `bq_yuzu_4` 兩個選項：「有 `bq_yuzu_end_both`：…」整個「有 `旗標`」當標籤。
- 同類：`fc_nectar` 2c 的選項「戰鬥：成功：設…」，「戰鬥」被當標籤吃掉，標籤變成「成功」（掃描時發現的第 6 個）。

## 做法（來源：QUESTS 6119～6126、6405～6408；BOND_QUESTS 270～277、622～634、636～638）

1. `convert_option` 允許多組括號。沒有反引號的第一組（「（已調校）」「（沒裝調校）」）是給玩家看的區別，留在標籤（兩個選項標籤不能重複）；其餘照舊讀成欄位：`（`fc_hizakura_tuned`）` → `requires.flags`。
2. 選項前被 `body_items` 吃掉的 LABELS 名（「戰鬥：」）補回選項文字，讓「戰鬥」是選項名。
3. 選項之間的「失敗：…」條列，掛成最近一個帶檢定的選項的 `fail`（bq_zero_3：第一個選項「定力 13」的失敗分支，立 `bq_zero_end_quiet`），不再多出一個選項。
4. 「有 `旗標`：…」：旗標寫進該選項的 `requires.flags`；標籤用同旗標結局的名稱（`_bond_finish` 查 `**結局**` 表：「都可以」「黑色的禮服」）。找不到結局名稱時記 `field-mismatch`。

## 結果

標籤（改後）：
- fc_hizakura 5a：「照實說（已調校）」requires `fc_hizakura_tuned`；「照實說（沒裝調校）」requires `fc_hizakura_untuned`。
- fc_nectar 2c：「戰鬥」（原「成功」）。
- bq_zero_3：兩個選項；第一個多 `fail`（`bq_zero_end_quiet`、text「她自己把接頭拔掉」、complete quiet）。
- bq_yuzu_4：「都可以」requires `bq_yuzu_end_both`；「黑色的禮服」requires `bq_yuzu_end_gown`。

全 1202 個選項標籤掃過：沒有反引號、旗標 id、「成功／失敗：」、「有 …」；其餘長標籤（bq_eliza_2 等 6 個，30 字以上）是設計書原文的玩家可見動作句，不動。

## 存檔、日誌的影響

標籤是鍵：引擎 `quest/run.ts` 用 `o.label === option` 找選項；`window.option`（等待中的選擇）、報告 `ext.option` 與 `data.option`、擲骰 purpose `quest/<線>/<點>/<標籤>`、日誌文字「<標籤>。…」、任務 history 的「任務點 id → 選了的 label」（`model.ts`）都存標籤原文；`causeOfOption` 把標籤當場景起因文字。舊存檔裡存了舊標籤（例如「成功」）的 history、等待中視窗，改後對不上。依 project.md「舊存檔」：匯入與白箱測試完成前不寫遷移，留給之後的「存檔轉移」；轉移表（舊標籤 → 新標籤）見下，影響面很小（只有走過這 4 個任務點的存檔）：
- fc_nectar 2c：「成功」→「戰鬥」
- fc_hizakura 5a：整行舊標籤 → 「照實說（已調校）」「照實說（沒裝調校）」
- bq_zero_3：「她自己把接頭拔掉，親密度不變，立起 `bq_zero_end_quiet`。」→ 選項消失（成為第一個選項的失敗分支）
- bq_yuzu_4：「有 `bq_yuzu_end_both`」→「都可以」；「有 `bq_yuzu_end_gown`」→「黑色的禮服」

沒有動 engine、ui、prompts。不變式：(待編號)（匯入單元測試 `tools/import/tests/test_0ay.py` 擋標籤含反引號與旗標）。

## 驗證

`build_all.py` 兩次內容相同；`check-pack` ok、0 錯誤；`tools/import/tests` 944 全過（新增 5 條）；`engine/tests/data` 712 全過；`python3 tools/docs/check.py` 0 問題。docs/ 沒有改，不需要 lore_reref。
