# M7-engine-followups-ui（介面接上 M7-engine-followups 第二輪的查詢；寫的人 cpp-architect，2026-12-05）

- 交給：cpp-ui（sonnet）。
- 目標：引擎補好的查詢與入口接到畫面上，拿掉介面自己推算或寫死的部分。B12b 擋著的「指南收集」「待處理清單」從這張解開。
- 規格出處（只讀這幾節）：
  - docs/art/UI.md 3.3（待處理）、3.6（指南）、3.14（搭車）。
  - dev/work/M7-engine-followups.md 上半（每一項的引擎介面）。
  - dev/adr/0030。
- 開工條件：
  - M7-engine-followups 第二輪已經提交。
  - 第 2、3 兩項各功能的回答在細單 M7-engine-followups-feature；還沒做完時清單是空的，畫面照樣要能顯示「沒有要處理的事」。
  - 開工前 `git status` 看要改的檔有沒有別人未提交的修改；有就停下來回報。
- 可以改的路徑：`ui/src/`（主要是 `stores/engine.ts`、`stores/game.ts`、`lib/useGuides.ts`、`lib/pendingItem.ts`、`dialogs/PendingDialog.vue`、`dialogs/GuideDialog.vue`、`dialogs/CharacterDialog.vue`、`components/home/ShiftBox.vue`、搭車與中間人的畫面）。
- 不可以做的事：
  - 不改 `engine/`；覺得少了什麼，停下來回報。
  - 畫面不自己推算規則（DC、間隔、誰能做什麼都問引擎）。
- 驗收：
  - `cd ui && npx vue-tsc --noEmit`。
  - 跑改到的畫面自己的測試（`ls ui/tests` 找）。
  - 每一項照下面的「做完是」逐條對。

## 要接的（每一項：引擎給什麼 → 介面怎麼改 → 做完是）

1. **指南的紀錄**（UI 3.6；不變式 1820、1821）
   - 引擎給：
     - `game.guides()` → `{ got, seen, unseen }`（id 陣列，照收進來的順序）。
     - `game.markGuide(id, 'got' | 'seen')` → 有沒有變。紀錄寫進存檔，是一份 system 報告 `guide.mark`，不算回合、不進回退；回退、撤退、讀檔都跟著存檔走。
   - 介面怎麼改：
     - `lib/useGuides.ts` 的 `trigger` 改成 `markGuide(id, 'got')`，回 true 才跳指南；`markSeen` 改成 `markGuide(id, 'seen')`；`unseen` 讀 `guides().unseen`。
     - `stores/game.ts` 拿掉 `guides` 與 `START_GUIDES`。新局是空的；示範模式要預先收幾張的話，建好局之後逐一 `markGuide`。
     - 記錄列表如果會列 system 報告，略過 action 是 `guide.mark` 的。
   - 做完是：收過的指南存檔讀檔後還在；撤退與回退之後也還在。
   - 順帶：M7-plan §9.16 BX 選了 (b)，存檔外層 legacy 的舊欄位可以照那一題一起清。
2. **待處理清單**（UI 3.3；不變式 1822、1823）
   - 引擎給：`game.pendingList()` → `PendingItem[]`，每一列是 `{ id, kind, title, body?, blocking, due, ref?, owner }`。
     - 已經排好：擋路的在前，再照期限。
     - `due` 是總分鐘，沒有期限是 null。
   - 介面怎麼改：`PendingDialog.vue` 的清單改讀它（拿掉 `g.pending`）。
     - kind 對照色塊與字：bill 帳單、favor 人情、roster 名冊、channel 頻道、commission 委託、defeat 戰敗、contract 契約、event 事件；查不到的用「事件」。
     - 期限用遊戲時間的格式顯示。
     - 「處理」照 owner 與 ref 開對應的畫面：defeat 戰敗、bills 帳單、roster 名冊、fixer 手上的委託、contract 契約、director 事件視窗。
     - 「稍後」只記在介面這一側（同一個 id 不再跳出），不寫存檔。
     - 擋路的那幾件在觸發時直接開對話框。
     - 鈴鐺件數用 `pendingList().length`。
   - 做完是：介面裡沒有自己推算待處理的程式；`lib/pendingItem.ts` 只剩畫面用的型別，或者刪掉。
3. **搭車：改目的地、車上能做的事**（UI 3.14；DISTRICTS 1.2.1；不變式 1824、1825）
   - 引擎給（從 `@engine/src/features/transit` import）：
     - `rideUses(k, state)` → `RideUse[]`，每一列是 `{ id, name, owner, how, kind?, block, minutes?, hint? }`。
     - `destBlock(k, state, dest | null)`。
     - `setDest(k, state, dest | null)` → 報告 `transit.dest`。
   - 介面怎麼改：
     - 車廂畫面的動作列照 `rideUses` 一列一顆鈕，block 不是 null 時灰掉、滑上去看原因。
     - `how: 'action'` 的走 `game.act`，kind 是行動種類。
     - `how: 'draft'` 的照 owner 與 id 找入口：
       - transit 的：`transit.wait` 等車、`transit.advance` 坐一站、`transit.alight` 下車、`transit.dest` 換目的地。
       - 別的功能的：`gear.sort` 開背包、`media.tapes` 開素材、`live.start` 開播、`director.window` 看窗外（`windowDraft`，由細單 M7-engine-followups-feature 提供）。
       - 不認得的 id 不顯示。
     - 換目的地：列出這條線的站，每一站問 `destBlock` 決定能不能選；選了用 `game.commit(setDest(...))`。只改記號、沒有正文，不走 `commitNarrated`。
   - 做完是：介面沒有寫死車上能做的事；換目的地之後路線條上的目的地跟著變。
4. **設施種類與中間人的店**（DATA 12；不變式 1826）
   - 引擎給：
     - `worldView` 的 `facility` 多了 `functions`（facility_type 的功能清單）與 `npc`；`facilities[]` 每一間多了 `functions`。
     - fixer 的 `fixersHere(k, state)` → `{ id, name, npc, open, reason }[]`：這一間的店主是哪幾位中間人，肯不肯見你（同 board 的判定）。
     - `facilityFunctions(k, type)`。
   - 介面怎麼改：「這裡」的服務與中間人的店改讀這兩個，拿掉 `stores/engine.ts` 裡直接讀 `facility_type` 內容（例：`.board === true`）的地方。
   - 做完是：中間人的店顯示的中間人來自 `fixersHere`，不是示意資料。
5. **機甲整備**（不變式 1827）
   - 引擎給：`servicesHere` 從 `@engine/src/features/mech` 匯出了。
   - 介面怎麼改：機甲整備畫面改用它，拿掉示意資料。
6. **角色卡的屬性來源**（不變式 1828）
   - 引擎給：`game.k.stats.attrBreakdown(state, actor, attr)` → `{ base, parts, raw, value, capped }`。
     - `parts` 是 `{ label, value, source? }[]`，0 的不列。
     - `value` 同 `effectiveAttr`，夾在 1～24。
   - 介面怎麼改：`stores/engine.ts` 的 `characterCard` 的 `src` 改成 parts 組出來的一句（例：「反射增幅器 +3、藥 +20（上限 24）」）；沒有 parts 是 null。
7. **夥伴的好感數字**（M7-plan §9.16；不變式 1829）
   - 引擎給：
     - home 的 `ShopPartnerView` 多了 `affinity`（現在的親密度）與 `gain`（這一班會加多少：今天第一次是 1，否則 0；沒有親密度這個量表是 0）。
     - work 的 `PartnerView` 也一樣。
     - 常數 `SHOP_PARTNER_AFFINITY_GAIN`、`PARTNER_AFFINITY_GAIN`。
   - 介面怎麼改：`components/home/ShiftBox.vue` 與打工的夥伴列顯示 `gain`，0 就不顯示；說明句裡的「+1」與「每天第一班」改讀引擎給的。
8. **借來的甲板、開門**（不變式 1830、1831）
   - 引擎給：
     - deck 的 `removeBlock` 對借來的甲板回一句原因（和 installBlock 同一句）。
     - explore 的 `unlockBlock(k, state, at, how)` 回第一個原因或 null。
   - 介面怎麼改：
     - 卸借來的槽的按鈕照 `removeBlock` 灰掉。
     - `stores/engine.ts` 的 `hackDoorBlock` 原本試做一份草稿再丟掉，改成 `unlockBlock(..., 'hack')`；撬鎖、破門的按鈕也照它。
9. **監視器清單**（不變式 1832）
   - 引擎給：explore 的 `cameras(k, state)` → `{ id, name, at, zone, zoneName?, seen, looped, controlled, block }[]`。這張圖的每一支都列，`seen` 是那一格看過沒。
   - 介面怎麼改：`stores/engine.ts` 的 `cameras` 改用它，自己濾 `seen`（沒看過的照舊不列）；顯示已迴圈、已接管。
10. **插圖的場景清單**（M7-plan §9.11；不變式 1836）
    - 引擎給：`game.images.scenesOf(reportId)` → `{ key, n, current, versions }[]`，照第幾張排。
    - 介面怎麼改：`loadImageScenesAll` 不再掃 `store.list('')` 全部再自己切前綴；改成對要顯示的紀錄逐則問 `scenesOf`，或在打開那一則時才問。
11. **AI 工坊的預覽用那一步開始時的狀態**（不變式 1839）
    - 引擎給：
      - `game.prompts.recent(task)` 每一列多了 `state`，是那一步開始時的狀態。
      - `buildPreview(game, task, input, { state })` 與 `runTrial` 收它；`runTrial` 對 recent 來源已經自動帶上。
      - `stepStateOf(game, source)` 從 `@engine/src` 匯出。
    - 介面怎麼改：`stores/engine.ts` 的 `prompts.preview` 遇到來源是「最近的輸入」時，帶 `{ state: stepStateOf(game, source) }`。
    - 做完是：預覽的 continuity 和原本那一次一樣，沒有這一次自己寫進去的那一則。

## 完成時回報

- 改了哪些檔、vue-tsc 與測試結果、紅燈（沒有寫「紅 0」）。
- 每一項做完沒有；沒做的寫原因。
- 介面還在自己推算、應該再要引擎給的地方。
