# 0gt：戰敗面板要讓玩家看到「委託還在」

工單：`dev/待修清單.md` 0gt。來源：0fv K2（`dev/work/0fv-battle-load.md`）。使用者 2026-12-11 裁決：押金第 1 階段戰敗維持「戰敗不等於委託失敗」（`df_robbed_nora_roof` 的 `fails_commission: false`），只補畫面說明。負責：cpp-ui。

## 不變式
- 3037：人在委託副本裡、引擎的戰敗檢視說這一次接受不會讓委託失敗時，戰敗面板在玩家按下任何按鈕之前就寫出「這一趟沒有失敗，委託還在，可以重來或先去準備。」；算失敗或不在副本裡時沒有這一句。

## 做了什麼
- 資料全是現成的：`engine.defeatFlow.view().accept.fails_commission`（引擎 defeatView）與 `engine.defeatFlow.commission()`（引擎 commissionView）。沒有動 `stores/engine.ts`，也沒有動引擎。
- `ui/src/lib/afterBattleView.ts`：新 `commissionKept(v, inCommission)` 與常數 `COMMISSION_KEPT_NOTE`；只把引擎的旗標轉成一句話，不判斷規則。
- `ui/src/components/combat/DefeatPanel.vue`：左欄最上面多一段 `data-defeat-kept`（綠色左線，用 `--ok` 代幣），之後才是敘事與事件。右欄後果格原本就有「委託：「X」繼續」，保留。
- 測試 `ui/tests/fix/0gt-defeat-kept.test.ts`（4 條）：函式三種組合；面板在不失敗＋副本、算失敗、不在副本三種情況的輸出。
- 裁決已在 `docs/log/DECISIONS.md`（0fv K2 那一筆），沒有再新增。

## 限制
- 測試裡「人在副本裡」是替換 `defeatFlow.commission` 這一個查詢，沒有真的跑押金副本（`features/commission` 有 0ew-3 未提交的改動）；旗標 `fails_commission` 是真引擎算的。真實流程請測試 session 照下面步驟驗。

## 驗證
- `npx vitest run tests/fix/0gt-defeat-kept.test.ts tests/after/M2-ui-battle-after.test.ts`：37 條全過。
- `npx vue-tsc --noEmit`、`python3 tools/docs/check.py`：見最後回報。

## 給測試 session 的確切步驟
1. 新局（AI 關）。找阿蓮的委託台，接「押金」，進第 1 階段選現實，進入戰鬥。
2. 讓主角輸（空手即可，或在戰鬥畫面按投降）。
3. 戰敗面板出現後，不要按任何按鈕，先看左欄最上面：期待有綠線的一句「這一趟沒有失敗，委託還在，可以重來或先去準備。」；右欄「這一次的後果」的「委託」列寫「「押金」繼續」。
4. 按「接受結果」：回到委託頁，仍在第 1 階段，主畫面日誌有「這一趟沒有失敗：你回到這個階段選分支之前，委託還在。」。
5. 對照：在會算失敗的戰敗（例如其他 `fails_commission: true` 的委託階段）輸，面板沒有那一句，後果格寫「算失敗」。
6. 手機寬度（寬 390）再看一次：那一句在左欄最上面，不被擋住、不橫向捲動。
