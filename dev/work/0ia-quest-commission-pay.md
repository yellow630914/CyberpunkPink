# 0ia：任務線內嵌的委託沒有報酬與預付、歷練點出現兩次

- 來源：測試 batch4 N5（阿蓮「押金」做完現金不動、結算頁沒有報酬或尾款；「歷練點 +20；小麥（留在家）+6、雷（留在家）+6」那一行出現兩次）。使用者指定優先。
- 交給：cpp-feature（commission、quest、資料與匯入）
- 規格出處：COMMISSION_TEMPLATES「報酬的公式」；LIFE 第 9 節「先付三成」；QUESTS 阿蓮 ① 行規與 ①a 押金。
- 做法（改動小的）：
  - 預付比例放在委託資料：`commission.advance = { pct, flags? }`（flags：旗標成立時用它的比例，多個取最大）。匯入從 QUESTS 的「預付與報酬」那一行讀；押金是 `{ pct: 30, flags: { fx_lian_terms_good: 40 } }`。
  - 阿蓮 ① 行規成功多立 `fx_lian_terms_good`（失敗只立 `fx_lian_terms`）：兩種結果能分開。
  - 任務線（quest）開委託時，照旗標把比例放進 `setup.terms.advance_pct`（quest 讀自己的旗標，不 import commission）。
  - commission 新檔 `pay.ts`：報酬 = 基準[等級] × 規模係數 × 類型係數（十位）；預付 = 報酬 × 比例；尾款 = 報酬 − 預付。只在 `origin.by === 'quest'` 時算（中間人的委託付款不變）。接下時（進副本那份報告，快照之後）付預付，做完（commission.finish）付尾款；現金直接寫 `cash` 變更（不走效果預算：效果的預算會把大於該區上限的正數夾掉）。結算頁的結果行寫「報酬／預付／尾款」；`result.quest_pay` 帶數字。
  - 歷練點：內嵌的委託做完時，歷練點由委託照規模給（小 20），任務點寫的 `xp` 不再給第二次（quest `Run.noXp`）。
- 暫定（要使用者看的）：
  1. 基準、規模係數、類型係數目前是 `pay.ts` 的常數（照設計書），沒有放進 commission_rule；要不要搬進規則資料。
  2. 附帶條件的加減（+15%／−25%）與評價加成這一版不算（任務線的委託沒有附帶條件）。
  3. 失敗：預付不退、不補尾款（LIFE 第 9 節「不退」）；COMMISSION_TEMPLATES 寫「撤退與委託失敗時要退」，兩份設計書對失敗的說法不同，這裡先照 LIFE。撤退回到進副本之前，預付跟著快照回去（自動退）。
  4. 所有任務線內嵌的委託（不只押金）都會付報酬，沒有 `advance` 的用預設三成；其他任務點寫的 `歷練點` 在委託做完時也不再另外給（同一個理由）。
- 測試：`engine/tests/features/0ia-quest-commission-pay.test.ts`（公式、押金行規成功 40%／失敗 30%、尾款補齊、撤退退預付、歷練點只一行且只加一份）。
- 不變式 3123：任務線的委託接下時付預付、做完付尾款，兩次加起來等於報酬；結算的歷練點只給一份。

## 完成紀錄

- 改：`engine/src/features/commission/{pay.ts（新）,run.ts,close.ts,model.ts}`、`engine/src/features/quest/run.ts`、`engine/data/schemas/commission.json`、`tools/import/lib/q_embed.py`、`docs/content/QUESTS.md`、重建 `engine/packs/base/pack.json`。
- 重驗（給測試 session）：新局 → 阿蓮雜貨接開頭 → 行規（交涉）→ 接下押金：現金立刻 +C$76（成功）或 +C$57（失敗）；做完三段：現金再 +C$114 或 +C$133，總共 +C$190；結算頁寫「報酬 C$190：預付 … 尾款 …」，歷練點那行只有一行、主角歷練點只 +20；中途撤退：現金回到接下之前。
