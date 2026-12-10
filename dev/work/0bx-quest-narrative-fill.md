# 0bx 任務點的敘事補寫與三項整理（cpp-data）

使用者裁決（2026-12-10，`docs/log/DECISIONS.md` 該日第一條，接續 0bl）。出處報告：`dev/reports/0bl-quest-split.md` 第三節第 2 點、「漏網檢查」最後一點、第四節。

1. **流竄 AI 線起源節點**（rg_tail 等 9 條的第 2 點）：「地點是牠的原點固定子網 `rg_xxx_origin`（場景描寫）。」只把代號搬進 `design_note`，括號裡的場景描寫留在 `text`，整理成通順的一句玩家敘事（只用原文已有的字重組，不新寫）。
2. **【退化…】註記**：任務點文字裡整段【退化（…關掉）：…】（含【】）搬進 `design_note`，`text` 不留。
3. **被搬空 `text` 的任務點補寫敘事**（做完 1 之後再數一次）：
   - 依據：這一點的 `design_note`、同線前後點的 `text`、設計書原文（`docs/content/QUESTS.md`）、`docs/world/NPCS.md`。
   - 寫法照該線既有語氣：第二人稱「你」、繁體中文、一到三句，只寫情境與動機；不寫機制、數字、旗標名、DC；不和 `design_note` 的事實衝突。
   - 補寫的字寫回設計書原文（任務點標題行底下，在「委託副本：…」表之前的一行敘事），再重轉；不只改 pack.json。

做法與限制：
- 照規格原樣轉寫，不改數值、不補沒寫的東西；平衡另一個工作階段做。
- 轉換器改在 `tools/import/player_text.py` 的 `split_design_text`（`_RE_DEGRADE`、`_RE_ORIGIN`）；補寫的字放在 `docs/content/QUESTS.md`。
- 規格裡看不懂、互相矛盾、缺的值不猜，列在報告。
- 驗證：`python3 -I tools/import/build_all.py` 重轉並合成 `engine/packs/base/pack.json`，與改前的差異只有這三類；tools/import 全部 python 測試（含 `test_player_text` 的漏網檢查）、`engine/tests/features/M6-quest*`、`engine/tests/smoke`、check-pack、`python3 tools/docs/check.py`（0 個問題）。
- 不變式：2867：有 `design_note` 的任務點，`text` 不得為空；`text` 不得含【退化…】。

報告：`dev/reports/0bx-quest-narrative-fill.md`。
