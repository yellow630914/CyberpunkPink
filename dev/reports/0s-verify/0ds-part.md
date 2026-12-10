# 0s 重驗 0ds（自動產生的原始紀錄）

自動產生（tests/real-ai/verify-0ds.test.ts；2026-12-10T09:46:15.330Z）。AI 關；每種情境 1 局。

- AI：0 次呼叫、約 US$0.0000、錯誤 0、拒絕 0

## 1. 現實的街直接 world.arrive("b_reef_whalefall")

- late-pleasure（沒甲板，沒潛入）：refused（ActionBlocked），原因「鯨落在內海裡，要從潛入的去處進去。」；位置 b_kabuki42_lower／F9@(7,7) → b_kabuki42_lower／F9@(7,7)
  - （late-hive 出門前：homeExitBlock「你不在家裡面。」、room null）
- late-hive（有自己的甲板，沒潛入）：refused（ActionBlocked），原因「鯨落在內海裡，要從潛入的去處進去。」；位置 b_hive_tower4／F1@(1,2) → b_hive_tower4／F1@(1,2)

## 2. 潛入的去處：租的甲板灰、自己的甲板去得了

  - （繞過前的處理）走路被擋下「walkTo：走不過去（伊甸園：資產正在進行，先把這一步做完。）」：街區開頭的相遇 → 略過（skipIntro，不經 AI）
- late-pleasure 在 b_kabuki42_mid_south／F6@(4,5) 潛入，甲板來源 rental：鯨落那一列 need deck、灰「這裡只有自己的甲板進得去：租來的甲板不行。」；goBlock「這裡只有自己的甲板進得去：租來的甲板不行。」
  - 硬按 dive.go：擋下「這裡只有自己的甲板進得去：租來的甲板不行。」；位置 b_kabuki42_mid_south／F6@(4,5)
  - 租的甲板潛入中直接 world.arrive(鯨落)：擋下「鯨落在內海裡，要從潛入的去處進去。」
- late-hive 在 b_hive_west／F2@(4,5) 潛入，甲板來源 own：鯨落那一列 need deck、灰「（沒灰，去得了）」
  - dive.go 之後：位置 b_reef_whalefall／街上@(6,0)；版面 E1 在 (6,0)；站在 E1 ✔
  - 報告 dive.go｜moved｜你走進了「鯨落」。｜正文前 200 字：

## 3. 自由行動「我前往鯨落」（每種 1 局）

- **②租的甲板潛入中 第 1 局**「我前往鯨落」：status applied；位置 b_kabuki42_mid_south／F6@(4,5) → b_kabuki42_mid_south／F6@(4,5)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 18，合計 19，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
- **③已經在鯨落 第 1 局**「我前往鯨落」：status applied；位置 b_reef_whalefall／街上@(6,0) → b_reef_whalefall／街上@(6,0)（沒動）
  - 報告 free｜critical｜摘要：露：自由行動，大成功（骰 19，合計 20，對 DC 13）。
  - 結果（narration.results）：（空）
  - 算回報交的 move：（沒有 reward 呼叫）
  - 寫正文請求的 report.stay：（沒設 LEDGER_DUMP）；system 有 stay 段：沒有／不知道
  - 正文前 200 字：（沒有正文）
  - 自動標記：無
