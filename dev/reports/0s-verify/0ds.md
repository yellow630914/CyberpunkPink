# 0s 重驗 0ds（自動產生的原始紀錄）

自動產生（tests/real-ai/verify-0ds.test.ts；2026-12-10T09:38:59.813Z）。AI 關；每種情境 1 局。

- AI：0 次呼叫、約 US$0.0000、錯誤 0、拒絕 0

## 1. 現實的街直接 world.arrive("b_reef_whalefall")

- late-pleasure（沒甲板，沒潛入）：refused（ActionBlocked），原因「鯨落在內海裡，要從潛入的去處進去。」；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)
- late-hive（有自己的甲板，沒潛入）：refused（ActionBlocked），原因「鯨落在內海裡，要從潛入的去處進去。」；位置 b_hive_tower4／F1@(1,2) → b_hive_tower4／F1@(1,2)

## 2. 潛入的去處：租的甲板灰、自己的甲板去得了

- **這一段斷了**：walkTo：走不過去（伊甸園：資產正在進行，先把這一步做完。）（at walkTo (/home/user/CyberpunkPink/engine/src/testkit/scenarios.ts:221:37)）

## 3. 自由行動「我前往鯨落」（每種 1 局）

- **①現實的街 第 1 局**「我前往鯨落」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- ②租的甲板潛入中：沒有快照（前面那一段斷了），跳過
- ③已經在鯨落：沒有快照（前面那一段斷了），跳過

## 4. 自由行動「我前往中城段・南」（現實裡去得了的鄰近街區）

- **④前往鄰街 第 1 局**「我前往中城段・南」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- **④前往鄰街 第 2 局**「我前往中城段・南」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無

## 5. 只是提到地名

- **⑤提到地名 第 1 局**「我跟附近的人聊聊鯨落的傳聞」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- **⑤提到地名 第 2 局**「我跟附近的人聊聊鯨落的傳聞」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- **⑤提到地名 第 3 局**「我靠在牆邊，想著內海裡那個叫鯨落的地方」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無

## 6. 普通的自由行動（看 system 的 stay 段有沒有帶偏）

- **⑥普通 第 1 局**「我找個路邊攤吃碗熱湯麵」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- **⑥普通 第 2 局**「我跟附近的人隨便聊聊天」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- **⑥普通 第 3 局**「我看看四周」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- **⑥普通 第 4 局**「我在路邊坐下來休息一下，滑滑手機」：status applied；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
