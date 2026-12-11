# 0hf + 0hk + 0he：委託引擎與任務點的幾個問題

- 狀態：做完（2026-12-11），待總指揮驗收；不 commit、不 stash。主工作區的 `engine/packs/base/pack.json` 已重建（`python3 -I tools/import/quests.py`、`build_all.py`）。
- 來源：`dev/待修清單.md` 0hf、0hk、0he 三列；報告在 `origin/claude/0s-real-ai:dev/reports/0s-verify/`（`batch2-commission.md`、`batch2-0h0-0h2.md`、`batch1-pleasure.md`）。
- 最高準則：沒有新增任何審核；沒有動玩家匯入的任何東西。提示詞資料沒有改，版本維持 0.3.25。
- 範圍調整（使用者 2026-12-11 裁決，總指揮轉達）：**不做** 咖啡扣 5／貨架 6、超商咖啡擲骰售完、正文自編 C$ 3（併入 0hn）；正文把辦公室寫成天井市場、記憶寫錯天數、NPC 的事接到下一位（併入 0hm）；他／她的人稱不修、不加提示詞規則（0he「女性 NPC 寫他」跳過）。

## 規格出處

- [COMMISSIONS](../../docs/systems/COMMISSIONS.md) 2.3 節（階段、警戒 60／100）、[SITES](../../docs/world/SITES.md) 12.5 節（警戒 100：目標轉移或最後一段變難一級）、[QUESTS](../../docs/content/QUESTS.md) 1a（押金）。
- [DATA](../../docs/systems/DATA.md) 14.4 節（`design_note` 只給 AI 與世界編輯器看）。
- [TRADE](../../docs/systems/TRADE.md) 231 行（買登記類一定要用帳戶）；[LEWD_SYSTEM](../../docs/systems/LEWD_SYSTEM.md) 第 9 節（內容篩選）。

## 做了什麼

### 0hf

| 項 | 原因 | 改法 |
|---|---|---|
| 1 遭遇卡的敵人和實戰不同 | 卡上寫的是位階名（嘍囉）與資料的組名「欠租人找來的**兩個**打手」；開戰時 `enemy_pick` 用亂數游標挑，游標每做一件事就往前走，卡片時挑到的和開戰時挑到的不是同一個（還有出戰人數縮減） | `UnitRef` 加 `stable: true`（委託守衛的 `foeRef` 帶）：`pickEnemy` 對 stable 的用游標 0 挑，卡片時與開戰時挑到同一個；遭遇卡（`explore/contact.ts` `contactView`）把 stable 的 `enemy_pick` 解成真正的兵種名；資料的組名不寫人數（`QUESTS.md` 兩處） |
| 2 戰敗都在蜂巢公寓屋頂醒來 | **設計如此**：押金的 `defeat_event: df_robbed_nora_roof`（QUESTS 1a「戰敗事件 robbed、醒在這一階段的開頭」）；網路面開戰也帶同一個事件（`setup` 傳 `def.defeat_event`，netrun 的 GIVEN_KEYS 契約，ADR 0018） | **沒改**，見下面「要決定」 |
| 3 空保險櫃無限威嚇 | 檢定失敗 +5 警戒到 100 沒有後果；警戒 100 規則只在「開最後一段時已經 ≥ 100」才算 | `checkGoal` 在最後一段警戒已滿（`checkAtFull`）時，動手的檢定 DC 照「等級 +1」算（SITES 12.5 的「最後一段變難一級」），摘要註明；仍然可以重試 |
| 4 押金路線顯示英文 | 分支沒寫 `name` 時直接顯示 `assault`／`stealth`／`talk` | `model.ts` 加 `BRANCH_KIND_NAME`（正面強攻、潛進去、交涉、…），`branchName` 沒有 `name` 時用它；交涉的目標句改成「和…談妥了，大大方方走到…（要打也行）」，不再和潛行同一句 |
| 5 委託台第 2 段沿用第 1 段 | 生成的委託，單一圖頁的圖會連用，崗與入口也照抽同一個 | `fixer/gen.ts`：同一圖頁再用時，崗避開上一段的崗、第一個入口輪替（亂數用法次數不變；第一段與各段目標和以前一模一樣） |
| 6 把辦公室寫成天井市場 | AI 正文 | **不做**（併入 0hm） |

### 0hk

- **琥珀的桌子**：節點 `text` 裡「（工單 0hk 設計備註：寫法：…）」原本整句玩家看得到。改走 0bl 的工單備註機制：資料轉出時搬進 `design_note`；引擎新增 `writeHints`（`quest/prose.ts`）把「寫法：…」放進寫正文請求的 `<story>`（「這一段的寫法：…」），玩家畫面看不到。DATA 14.4 已補這個例外。
- **夢露找不到**：引擎把夢露放對了（19:00、23:00 與上午在吧檯 (3,1)；下午可能去中城段・南，半夢只剩酒保）。灰掉的原因是玩家在門口（距離 5）看不到她（視野半徑約 3）、原因句又沒說她在哪。`npcs/room.ts` `counterOf` 的原因句改成「夢露在吧檯（離你 5 格）：要站到夢露旁邊才行。」。
- **正式包掃描**：下面「沒修的寫作指示外露」列出其他同類的地方，沒有動。
- 自由行動買咖啡、超商咖啡、C$ 3：不做（0hn）。

### 0he

- 「你醒來的時候肩上壓著外套」：`ev_st_sleep_coat` 已經只在 `sleep_out`（睡醒）觸發（0h2、`0g0-coat-event`），batch1 報告在修之前；batch2 沒再遇到。視為已修。`ev_ad_downed_*` 的「你醒來的時候」要受傷且在晚間才出，不衝突。
- 星旗零件 M1／優惠槍要帳戶：**照規格**（TRADE 231「買登記類一定要用帳戶（掃橋）」）。說明本來就有：引擎 `registeredBlock` 給原因、商店有「登記類掃橋」標籤與提示。沒改。
- 女僕的內容篩選開關：**規格沒有**。LEWD_SYSTEM 第 9 節「可關閉的細項」列的是：主角非自願、對象非自願、契約支配、NTR、人偶晶片失憶、黑帶、男／女／男娘／TS／扶他對象、性別流動，以及「每一個流竄 AI 的題材」（溺愛、御姐、妹系、NTR、窺視、暴露、束縛、痛、支配、服從、戀物、獸化、變形、觸手、群交……）。`女僕` 在規格裡是**扮相**（LEWD_SYSTEM 1.2 的風格表：`maid`、流竄 AI 女僕長），是傾向標籤不是題材，沒有開關。`fc_hizakura` 第 5 個選項標 `tendency:女僕` 所以玩家關不掉。**沒有加開關**，要不要加（規格要先改：第 9 節加一項或把扮相納入篩選）由總指揮／使用者決定。
- 女性 NPC 寫他：依裁決跳過。

## 沒改、要總指揮決定

1. **戰敗醒在屋頂（0hf-2）**。建議：(a) 網路面不帶 `defeat_event`（或每個面各自指定）；押金戰敗事件改寫中性一點，不寫死在屋頂；(b) 或押金改用種類 `robbed`，由 `choose.ts` 在該勢力的事件裡擲選（會多出 `df_robbed_nora_den` 等較重的）。(a) 動 netrun 契約（ADR 0018），所以沒擅自改。
2. **押金第 3 段的「威嚇」檢定在空保險櫃**：COMMISSIONS 2.3 已定「最後一段的檢定沒有主遭遇」，所以那裡沒有人可威嚇。建議把這個檢定的基本功改成機械／駭入類（資料），或目標移到有人的地方。目前只有「警戒滿了就變難」。
3. **沒修的寫作指示外露**（正式包 `text` 裡仍有設計用語；修法同琥珀：括號「（工單 NNN 設計備註：…）」進 `design_note`）：`rg_excuse` 節點 2 失敗文字、`rg_yours` 節點 3 選項 1 成功（「沒有固定的人可以寫成效果」）、`rg_ako` 結局報酬（「取名字時 AI 的提議會避開舊名；V 級報酬」）、`oth_return` 節點 5（「DC 18 …隊友替你擲」）與結局 0／1 報酬（「正文留一句…」）、`bq_akari` 節點 2 選項 3、`bq_lulu` 節點 1 選項 2 成功（「檢定與親密度的寫法同…」）、`os_echo` 節點 0（「這兩句只當敘述」）、`fc_nora` 節點 7（「強度照原本寫 2…」）、`fc_kunlun` 節點 1（「之後它說的話照選的人格寫」「II 級」）、`ev_st_bridge_road_walker` 成功文字（「原寫…收成情報」）、`df_fed_sweetheart_backroom` 戰敗段落（「這一段只寫到…不進成人場景…」；戰敗事件沒有 `design_note` 欄位，要先決定欄位）。使用者裁決任務紀錄的「I 級」與 DC 顯示照規格保留。
4. **生成委託的圖頁連用**：單一圖頁的地圖仍會連用（`sheetsFor`），只是崗與入口換了；真要不同的圖要資料給多張圖。
5. 自由行動買東西的價格來自道具底價（外殼 `rewardFormat.ts` 沒乘區域食物倍率 ×1.10）：核心的事，併入 0hn 時再看。

## 改的檔

引擎：`engine/src/features/commission/{model,goal,guards,run,index}.ts`、`engine/src/features/enemies/pick.ts`、`engine/src/features/explore/contact.ts`、`engine/src/features/fixer/gen.ts`、`engine/src/features/quest/{prose,run}.ts`、`engine/src/features/npcs/room.ts`。
文件：`docs/content/QUESTS.md`（押金組名、琥珀的桌子）、`docs/systems/DATA.md`（14.4 `design_note` 的「寫法」例外）、`docs/world/SITES.md`（12.5 警戒 100 的實作）。
資料：`engine/packs/base/pack.json`（重建）、`tools/import/out/*`。
測試：新 `engine/tests/features/0hf-0hk.test.ts`；改 `M2-commission-run.test.ts`（`stable: true`、新增「警戒滿格 DC +2」）、`0r-3-host.test.ts`、`0ci-gen-reach.test.ts`（第一段與目標逐字不變，後段只要求崗與第一個入口和前一段不同）、`0ew-4-data.pack.test.ts`（組名）。

## 新不變式3087

- A. 委託守衛的 `enemy_pick` 帶 `stable: true`，stable 的挑法不看亂數游標；遭遇卡上的敵人名就是開戰的敵人。
- B. 分支沒寫 `name` 時用種類的中文名，不露英文 id。
- C. 任務點 `design_note` 裡「寫法：」的指示只進 `<story>`，玩家的 `text` 不含。
- D. 生成委託：同一圖頁連用的階段，崗與第一個入口和上一段不同。
- E. 設施裡顧店的人不在旁邊時，灰掉的原因說出她在哪、離幾格。
- F. 最後一段警戒滿格（`hard_alert`）時，目標是檢定的動手 DC 照等級 +`hard_grade_up` 算。

## 測試結果

- 相關 vitest 113 個檔：110 過、3 個檔 5 項失敗，**都不是這張單造成的**：
  - `tests/features/M7-engine-followups-5.test.ts`（2 項，2166）：測試讀 `ext.guards.G1`，但 HEAD 的守衛已經是 `main`／`extra`（FIX-scale 之後），本來就壞；要改測試的人另外處理。
  - `tests/data/M7-data-params.test.ts`（1 項）：效果種類數目對不上，是別張單（netcombat 一批未提交的改動）。
  - `tests/features/0hj-0hb-0hc.test.ts`（2 項）：0hj／0hb／0hc 那張單還在做。
- `npx tsc --noEmit`：這張單的檔沒有錯；剩下的是別的單（0hj 測試檔、`tmp-0h*`）。
- `python3 tools/docs/check.py`：0 個問題。
- `python3 -I -m unittest discover -s tools/import/tests`：1203 項，1 項錯誤（`test_0e8.TestCaptiveLead.test_no_forced_scene_with_target_unwilling_need`，`AttributeError: 'list' object has no attribute 'get'`），和 ADULT_EVENTS 那批別人的改動有關，不是這張單。
- 沒有為「交涉的目標句」與「卡片真名」單獨加測試（改動小、被既有的委託與探索測試間接蓋到）；有加的：stable 挑法、分支中文名、writeHints 與正式包琥珀的桌子、押金組名、警戒滿格 DC +2、生成委託後段不沿用。
