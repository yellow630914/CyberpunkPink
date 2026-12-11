# 0fv：戰鬥中讀檔，打完被送回標題（K14、K2）

工單：`dev/待修清單.md` 0fv。來源：`dev/reports/0s-feature/commission-combat.md` 的 K14、K2；總指揮補充 `dev/reports/0s-verify/0ft-0fu-0ew.md` 第 5 項（戰鬥中按「繼續」回到主畫面）。負責：cpp-ui。

## 不變式
3026
- 讀檔讀到打到一半的戰鬥之後，離開標題一定換到戰鬥畫面；打完回哪一頁由引擎狀態決定（委託還在就回委託頁，否則回主畫面），不看網址的 `from` 是不是 /title、/combat 這類頁。

## 根因
1. `App.vue` 的「引擎開了戰鬥就全域換到戰鬥畫面」只看 `inBattle || pendingDefeat` 的變化。從標題「繼續」讀檔時，讀檔當下人還在 /title（在不換頁的名單裡），開關變 true 但沒換頁；之後 `router.push('/')`，開關沒再變，所以永遠不會換到戰鬥。玩家落在主畫面（0ft-0fu-0ew 第 5 項），要按委託的階段名才進得去；那一次進戰鬥畫面帶的 `from` 是當下的網址，可能是 /title 這類頁，`leave()` 照 `from` 走，就被送回標題（K14）。
2. `useBattle.leave()`（現實戰鬥）直接 `router.push(from)`，沒有檢查 `from` 能不能當「打完回去」的頁。

## 改了什麼
- 新 `ui/src/lib/battleReturn.ts`：`usableFrom`（標題、建角、編輯器、工坊、三個戰場、成人場景不能當回去的頁）、`battleReturn(from, {commission})`：from 能用就用（from 是 `/` 而委託還在時改回委託頁），不能用就看引擎有沒有進行中的委託（`engine.commission.view()`）→ `/commission`，否則 `/`。只整理路徑，不寫規則。
- `ui/src/lib/useBattle.ts`：`leave()` 的現實戰鬥分支改用 `battleReturn`（內海仍走 `netBattleLeaveTo`）。
- `ui/src/App.vue`：換到戰鬥畫面的 watch 多看 `route.path`，離開標題之後才接上。
- 測試 `ui/tests/fix/0fv-battle-return.test.ts`（6 條）。
- 沒有動 `ui/src/stores/engine.ts`。

說明：戰鬥的 `origin` 沒有「誰發起」欄位，所以「這場是委託的」只能用「委託還在」代替；副本進行中世界是鎖在副本裡的，實務上等價。若之後要精確，需要引擎在 `BattleOrigin` 補欄位（回報 cpp-architect）。

## K2：押金第 1 階段戰敗，「接受結果」後還停在第 1 階段
結論：照規格與資料這是預期行為，不是引擎壞掉，也不是 UI 沒推進。
- 押金（`fx_lian_c_1a`）寫 `defeat_event: df_robbed_nora_roof`；該戰敗事件 `fails_commission: false`（`engine/packs/base/pack.json` 1143 行）。
- `engine/src/features/commission/close.ts` 的 `onDefeatAccepted`：`fails_commission` 不是 true 時「不回退，人留在這個階段，回到選分支之前」，並寫「這一趟沒有失敗：你回到這個階段選分支之前，委託還在。」。COMMISSIONS 第 8 節：「戰敗不等於委託失敗，由旗標控制」，所以規格允許。
- 問題在內容與回饋：教學委託第 1 階段主角空手單挑打不過（測試報告 K15 之 15），又不算失敗，玩家只能原地重打。這是內容設計（要不要讓押金的戰敗事件算失敗、或讓新角色帶得出夥伴／有武器），請總指揮決定，交 cpp-content 或 cpp-feature；0ew-3 在改 `features/commission`，本單不碰。
- UI 回饋：那句「委託還在」是引擎的 lines，只進主畫面日誌，戰敗面板按下去就跳走，玩家看不到。若要改，屬於 UI 提示（可另開單）。

## 驗證
- Playwright（AI 關，照玩家操作）：新局 → 戰鬥開打 → F5 快速存檔 → 重新整理到標題 → 「繼續」。修之前落在 `#/`（沒有戰鬥畫面）；修之後落在 `#/combat?from=/`，戰鬥紀錄接得上，打得完（勝利、「結算」可按）。
- `npx vitest run tests/fix/0fv-battle-return.test.ts tests/after tests/fixui`：除 `tests/fixui/M6-fix-ui-first.test.ts` 一條（special_map 視線的內容檢查，來自 0ew-2 未提交的 explore 改動，與本單無關）外都過。
- `npx vue-tsc --noEmit`：只剩 `WorkDialog.vue` 的兩條（0gi 在改），本單沒有新的錯。
- `python3 tools/docs/check.py`：見最後報告。

## 給測試 session 的確切步驟
1. 新局（AI 關），開一場戰鬥：委託副本（阿蓮「押金」第 1 階段選現實 → 進入）或任何會開戰的地方。
2. 在戰鬥畫面按 F5 快速存檔。
3. 重新整理頁面（落在標題），按「繼續」（或先到標題再按「繼續」）。
4. 期待：直接回到戰鬥畫面（網址 `#/combat`），紀錄接得上；不是主畫面。
5. 打完按「結算」→ 戰利品「離開」：委託的戰鬥回委託頁，其他回主畫面，網址不是 `#/title`。
6. 打輸的一場：按「接受結果」或「回到這個階段開始時」：不跳標題；押金會留在第 1 階段（K2，預期，見上）。
