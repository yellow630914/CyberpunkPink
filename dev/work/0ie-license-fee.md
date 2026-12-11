# 0ie：0es 修正——授權鎖不分買法，一律照售價買、每週收授權費

- 交給：cpp-feature（cyberware、trade）＋ cpp-ui（商店、帳單視窗；沒改 store）
- 狀態：做完（2026-12-11），待總指揮驗收。工作區改動，沒有 commit。
- 依據：使用者 2026-12-11（`docs/log/DECISIONS.md` 末尾，0es 修正；取代 0es 的三種買法）。0es 的原稿在 `dev/work/0es-part-traits.md`（買法的那些段落作廢，保養費照舊）。

## 一、做了什麼

規則（一種做法）
- 有授權鎖（特性 `license_lock`）的義體成品**一律照售價買下**，買下時成品掛上鎖 `{ kind: 'subscription', holder?, owed: 0 }`。沒有買斷、訂閱、契約的選擇，也沒有契約那一條（橋權讓渡）。
- 之後每週帳單收**授權費**＝售價 × `subscription_rate`（3%），帳單項目寫「<義體名>授權費」、順序 2、扣帳戶（id 前綴不變，還是 `cyber_sub.<uid>`）。
- 沒付成就鎖（`off: { why: 'lock' }`）、功能停止，欠的記在 `lock.owed`。**欠款時所有有授權鎖的件一起鎖**；沒欠的那幾件的 off 多一個 `group: true`（記「因為別件欠款一起鎖」）。
- **付清欠款解鎖**：補繳（`payLockDraft`）付清那一件之後，若已經沒有任何一件還欠著，`group` 的也一起解開（報告多一句「一起鎖住的…也解開了」）；之後的週結算也一樣。
- 玩家把某一件的授權費停掉：只鎖那一件（不算欠），不連累別件。
- 保養費（upkeep）照舊，沒動。

債務下坡（0es 回報的問題）
- 帳單欠繳第 1 週發的 `cyber_lock { on: true, why: 'debt' }`（不帶選擇器）改成**鎖所有有授權鎖、還沒停著的件**（原本是「照槽順序第一件非橋、還沒停著的」，連沒有授權鎖的件也會鎖；DOWNTIME 5.2「訂閱件全部鎖住」）。沒有授權鎖的件與橋不鎖。
- 欠的授權費那一件，原本被 `debt` 鎖住的會換成 `lock`（`debt` 的 off 補繳解不掉）；所以**授權費沒付成的鎖一律是 `lock`，補繳就解得開**。房租等其他帳造成的 `debt` 鎖，照舊欠繳歸零（bills 發 `on: false, why: 'debt'`）才解。
- `bills/settle.ts` 不用再改（0es 已經讓下坡的效果照「這一週變更套上去之後」的狀態解）。

## 二、改了哪些檔

引擎
- `engine/src/features/trade/license.ts`（重寫：只剩掛點 `trade.license`，回傳 `{ lock }`；`licenseLock()`）、`checkout.ts`（拿掉 `CartLine.license`、`PricedLine.license`、買法檢查與報告的買法字；`PricedLine.lock` 留著，由掛點回答；今天的優惠那一列也帶鎖）、`model.ts`（拿掉價格拆解的「授權」步驟與 `QuoteOpts.license`）、`view.ts`（拿掉 `ShelfRow.license`、`LicenseChoice`）、`index.ts`（匯出改成 `licenseLock`）
- `engine/src/features/cyberware/license.ts`（重寫：`licenseAnswer` 回 `{ lock }`；`LOCK_TEXT` 改成一段授權鎖說明；拿掉 `BUYOUT_TEXT`、`lockText`）、`lock.ts`（`subscriptionPieces` 重寫成「一起鎖、一起解」；`planLock` 的不寫選擇器鎖所有有授權鎖的件；帳單項目名「授權費」；`DEBT_OFF`）、`crack.ts`（`payLockDraft` 解一起鎖的；`note` 只有授權鎖有）、`model.ts`（拿掉規則表 `license_upfront`；`CyberOff.group`）、`index.ts`（註解與匯出）
- `engine/data/rules/cyber_rules.json`、`engine/data/schemas/cyber_rule.json`：拿掉 `license_upfront`（欄位表本體與 examples）
- 沒碰 `engine/src/core`、`ui/src/stores/engine.ts`、零件被動效果（0ic）。

畫面
- `ui/src/dialogs/ShopDialog.vue`（拿掉選買法面板與車裡列的買法字）、`ui/src/lib/lifeView.ts`（`CartRow.license` 等拿掉；帳單標籤「訂閱」改「授權費」）

規格文件
- `docs/gear/CYBERWARE.md` 第 5 節（買法表改成一種做法）、`docs/systems/DOWNTIME.md` 5.1 表第 2 項與 5.2 第 1 週、`docs/systems/FIXER.md` 第 4 節的項目名。

測試
- `engine/tests/features/0es-license-upkeep.test.ts`（重寫授權鎖的部分，22 筆；保養費的部分不動）、`ui/tests/life/0es-license-ui.test.ts`（5 筆）
- 跟著改：`engine/tests/features/M4-cyber-lock.test.ts`（兩處字：「授權費」）、`M4-followups.test.ts`（`cyber_lock` 不寫選擇器的兩筆與接帳單的一筆，改成鎖有授權鎖的件）

## 三、新不變式（請總指揮改寫 dev/invariants.md 的 3125、3126；3127 不動）

- **3125**：帶授權鎖的義體成品一律照售價買下（沒有買斷、訂閱、契約的選擇）；買到的那一件帶 `lock { kind: 'subscription', holder?, owed: 0 }`；沒有授權鎖的成品與橋不掛鎖。
  - 驗收：`engine/tests/features/0es-license-upkeep.test.ts`
- **3126**：授權鎖每週在帳單第 2 項收授權費（成品價 × `subscription_rate`，項目名「授權費」）；沒付成就鎖住、功能停止、欠的記進 `lock.owed`；欠款時所有有授權鎖的件一起鎖（債務下坡的鎖也是所有有授權鎖的件）；付清欠款全部解鎖（授權費沒付成的鎖是 `lock`，補繳解得開）。
  - 驗收：`engine/tests/features/0es-license-upkeep.test.ts`、`engine/tests/features/M4-followups.test.ts`

## 四、請總指揮看的事

1. **舊的 `lock.kind: 'contract'` 還在**（不是 0es 做的，是 M4 的授權鎖原型）：核心 `engine/src/core/content/product.ts` 的 `LOCK_KINDS`、cyberware 的 `readLock`／`cyber_install` 的 `lock` 欄位、`battle.ts` 的 `isContract`（戰鬥 loadout 的 `implants[].contract`，技能「解鎖匠」的條件 `other_contract` 用它）、M4 的測試（`M4-cyber-lock`、`M4-cyber-battle`、`M4-craft-salvage`）都還認 `contract`。0es 加的契約（買法、`LOCK_TEXT.contract`）已全部拿掉，但這條舊路沒動：核心是 architect 的範圍，技能條件是 abilities 的。要不要整條拿掉（含改 `other_contract` 的條件與那些測試），請決定；現在沒有任何買法會產生 `contract` 的鎖。
2. **玩家看不到「買了之後每週要付多少」**：照工單拿掉 `ShelfRow.license` 與價格拆解的「授權」步驟之後，商店畫面不再有任何地方寫「這件有授權鎖、每週收售價的 3%」。若要提示，建議在 `ShelfRow` 加一格 `fee_weekly?: number`（引擎給、畫面只顯示），或寫進零件 `license_lock` 的說明文字。這次沒加。
3. **範圍仍只有義體（不含橋）**：武器、護甲、橋的授權鎖沒有「功能停止」的實作（見 0es 第三節 5），買下來不會掛鎖。
4. 「一起鎖」的標記是 `piece.off.group`（`CyberOff` 多一格）：存檔裡的舊義體沒有這一格，不影響（照 project.md 不寫遷移）。
5. 帳單欠繳第 1 週，若授權費已經讓所有件鎖住，債務下坡那一發會落空，報告多一句「身上沒有符合的義體可以鎖。」（效果的原有說明，不影響結果）。

## 五、驗收

- `engine`：`npx tsc --noEmit` 乾淨；`0es-license-upkeep`（22）、`M4-cyber-lock*`、`M4-followups`、`M2-bills*`、`M2-trade`、`M5-curtain-board-bills`、`M4-craft*`、`M4-cyberware*`、`tests/core/layers`、`tests/data/schemas`、`M7-data-params`、`M7-names-data`、`tests/smoke/invariants-doc`、`M4-security-m4`、`M4-validators.whitebox`、`M4-fuzzplay` 都過。
- `ui`：`vue-tsc --noEmit`、`tests/life` 的結果見回報。
- `python3 tools/docs/check.py`：0 個問題。
