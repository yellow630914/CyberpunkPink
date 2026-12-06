# M7-small-8：MA16 場景 needs 查條件細節、MA14 charges 次數句提 on_missed

出處：dev/work/M7-skill-mech-a.md 第 9 節 MA14、MA16，總指揮審定都選 (a)／(b)。沒有用 ADR 與不變式編號。

## 做了什麼

### MA16（engine/src/features/scene/index.ts）
- `ready` 補查：物品 `scene.needs`、夜課技能 `scene.needs`、`deep.scene.needs`，每一條呼叫 `k.conditions.validate`，有問題丟 `ContentError`（和 actions、roster、auction 等其他種類同一套、同嚴重度，check-pack 算錯誤）。
- 訊息格式：`night_skill/<id>：scene.needs[i]...：<原因>`。
- 最外層的 `{ kind: 'target', of }` 是場景自己讀的包裝、不是登記的條件種類，所以查裡面的 `of`。
- 只做格式檢查，沒有加任何內容審查。

### MA14
- `engine/src/core/battle/run.ts`（`statusTrigger`）：玩家看到的那一拍，`on_missed` 觸發時寫「（這一層還能再發動 N 次；沒打中也算一次）」，其他觸發的句子不變。
- `engine/src/core/battle/rules.ts`：寫資料時的格式錯誤句改成「charges 要和 on_turn_start、on_attacked、on_hit_taken、on_missed、guard 其中一個一起寫（觸發或擋下才會用掉；on_missed 是沒打中也算一次）」。
- 兩處都在 core/battle（L4），因為句子就在那裡，依派工單的「句子在 engine 就改 engine」改了，只動句子、沒動介面。

## 測試
- 新增 `engine/tests/features/M7-small-8.test.ts`（5 條）：no_such_kind 被抓、any／target 裡的壞條件、欄位多寫與缺欄位、deep.scene 與物品、寫對的不受影響。沒有對應的 pending 測試，所以沒有要轉綠的。
- 改既有測試：
  - `M7-DD2.test.ts`、`M7-DD7.test.ts`：鎖舊的 charges 句子，改成新句子。
  - `M7-skill-mech-a.test.ts`：加 `tst_mirror2` 與一條次數句測試。
  - `M4-night-resonance.test.ts`、`M4-scene-seats.test.ts`：原本鎖「needs 的條件種類沒人註冊，用的時候才說『這個條件現在還判斷不了。』」，改成載入時就擋下（見下面問題 1）。

## 問題
1. **與 ADR 0019 P31 相衝**：P31 寫「沒有人註冊的條件種類當作不成立，用的時候才說判斷不了」，nightclass 的 requires 也照此跳過未登記的種類；但 MA16 的例子要求 `{ kind: no_such_kind }` 被抓。我照 MA16 做，scene.needs 的未登記種類現在是載入錯誤（與 actions、roster 等多數種類一致）。play.ts 的「判斷不了」fallback 保留但已走不到。nightclass 的 requires 仍然跳過未登記的種類，沒有動，要不要一起改由總指揮決定。
2. docs/systems/DATA.md 第 599 行還寫「（這一層還能再發動 N 次）」，沒提 on_missed 的補句；docs 不在本單範圍，沒改。
3. ui/ 沒有寫死 charges 的句子（只有守衛的「還能再擋」，沒動）。

## 總指揮審定（2026-12-06）

- 收下 MA16。場景的 needs 載入時查條件，嚴重度和事件、行動等其他種類一致：沒登記的條件種類一律在載入時報錯，條件本來就是這樣檢查的。只查格式，不審內容。
- 規格問題 1：ADR 0019 P31 的「沒登記的當不成立」只留給夜課的 `requires`，scene.needs 改成載入時擋。夜課 requires 先不動，保持寬鬆，對匯入的包比較友善。列進白箱：兩處嚴格程度不同。
- 規格問題 2：DATA.md 那一句總指揮已補上 on_missed 和 `missed` 觸發。
- 收下 MA14 的句子改動和跟著改的既有測試。
- 全套兩條紅燈：
  - M7-data-params：M7-small-9 收尾後已綠。
  - defeat 白箱：錯誤句是 defeat_event 新寫法刻意改的，總指揮已把正規式改成新句，34 項全綠。
