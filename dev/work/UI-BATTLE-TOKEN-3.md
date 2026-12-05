# UI-BATTLE-TOKEN-3　戰鬥紀錄改讀 `data.guard`（UT2-1 (b) 的介面端）

## 做了什麼
- `ui/src/lib/battleLog.ts` 的 `logLines`：命中、落空那一拍（`tag` 是 `hit`／`crit`／`miss`）有 `data.guard`（原本的目標；`data.target` 是替他挨打的人）時，直接標 `guard: { from: data.guard, to: data.target }`，字後補「（本來打 X，被 Y 擋下）」。
- 原本的接法（護衛那一拍後面緊接同一個攻擊的人打向護衛的人的命中或落空）留著當退路；已經由 `data.guard` 標過的拍子跳過，不會重複補字。
- 照 `tag` 分（SM4 (a)）：只在 hit／crit／miss 讀 `data.guard`；`tag: 'status'` 的護衛拍，`data.guard` 是護衛的人，仍只走 `tokenBeat` 的「擋下」。
- 沒改 `engine.ts`，沒動 engine/、tools/、docs/content/。

## 測試
- `ui/tests/battle/UI-BATTLE-TOKEN-2.test.ts` 新增一條：命中被擋（中間插了別的拍子也接得上、單獨一拍也標）、落空被擋、沒被擋（不標、字不變）、護衛 status 拍不誤判、兩種都有時不重複補字。
- `cd ui && npx vitest run tests/battle/UI-BATTLE-TOKEN-1.test.ts tests/battle/UI-BATTLE-TOKEN-2.test.ts`：2 檔 27 條全過。
- `npx vue-tsc --noEmit`：0 錯。

## 問題
無。

## 總指揮審定（2026-12-05）

- 收下。命中、落空讀 `data.guard`，前後兩拍接起來的寫法留作退路；護衛 status 拍照 `tag` 分開。UT2-1 結案。
