# 0iu-C：0ir／0h5 抽驗的 16 件小事

做的人：cpp-* 子代理。不提交。來源：`dev/待修清單.md` 的 0iu 一列、測試 session 的 `dev/reports/0s-verify/{0ir-sea,0ir-image-commission,0h5-adult-tags}.md`（測的版本是 b72f7887，比 0is、0iu-A、0iu-B 早，所以有幾件已經不是現在的樣子）。

原則：找根因、在根上改；資料問題從設計書改再轉進 pack；自由行動（AI）自己寫錯的不改，除非是我們沒給 AI 該有的能力；遊戲結果不審核。

## 逐項：原因與做法

| 項 | 原因 | 做法 |
|---|---|---|
| 1 選項被內容篩選藏掉，敘述還寫兩條路 | 設計書 QUESTS 的三個任務點（蜜腺 ②、夜鶯 2a、黑泉 2b）敘述寫死「你可以……也可以……」；選項會被篩選藏掉，敘述不能預先數出來 | `docs/content/QUESTS.md` 三處敘述改成「……由你決定」，設計備註留括號（轉進 pack 的 `design_note`，玩家看不到）。重建 pack |
| 2 歡場開頭代班之後沒有下一步 | 任務點 3c 設的是 `event_seed`（看不見的機制）；事件 `ev_q_org_pleasure_editor` 檢定失敗只再種一次（0hb 的設計：「下一班他還會來」），不設 `org_pleasure_got`；日誌的下一步不列「被事件旗標擋著」的任務點，所以玩家看到線停在進行中、什麼提示都沒有 | 資料：3c 的敘述寫明「這一班沒談出結果，下一班（黃金時段或深夜）他還會再來，等他把話說出口，再回來找夢露」。事件失敗後的畫面提示要新介面，記在待決定 1 |
| 3 夜鶯 2a 兩個選項的結果寫法不同 | 已經被 0is（33678456）修掉：現在兩個選項成功時的 `success.text` 一樣。測試版比它早 | 只補測試固定 |
| 4 車上 +78，拆解寫 ＝80 | 商店賣分頁的拆解（`focusQuote`）永遠是空車時引擎給的那一列，不含車裡同類別的收購遞減 | `ui/src/lib/lifeView.ts` 新增 `sellLineInCart`、`sellQuoteInCart`（價與拆解取同一列）；`ShopDialog.vue` 的拆解改用它 |
| 5 賣分頁「×0.94」標籤不跟車 | 標籤讀的是 `r.decay`（空車時的值） | 標籤改讀車裡那一列的 decay 步（`sellDecayOf`） |
| 6 背包構裝說明出現兩次 | 背包標題下面已經寫了構裝說明（`data-construct-desc`），`ItemInfo` 又寫一次 | `ItemInfo.vue` 加 `noDesc`；`BagDialog.vue` 構裝時打開 |
| 7 背包賣價畫帳戶圖示，錢進現金 | 背包「賣給這裡」寫死 `kind="acc"`；商店結帳預設先用現金晶片（不收現金的店才用帳戶） | `BagDialog.vue` 用 `sellPoolOf(shop)`：引擎 `view.pay.cash` 能付現金就畫現金，否則帳戶（和商店畫面預設同一個規則） |
| 8 輿論戰時段名照回合號，不照時鐘 | `SLOTS[round-1]` 是固定六個名字；現在每回合 120 分鐘，開戰時刻也不固定 | `opinion/model.ts` 新增 `slotNameAt(k, state, minutesFromNow)`（照 `segmentOf`；委託副本與直播裡時間照階段算，回 null）；`run.ts` 的 `Run.slotName`、`turn.ts` 的結束回合紀錄、`view.ts` 的 `slot`／新欄位 `slots`、`OpinionScreen.vue` 的回合圓點都用它。`SLOTS` 常數不動（`OPINION_SLOTS` 的測試照舊） |
| 9 結算後果寫三遍；分出勝負後結束回合沒灰 | 後果：(a) 結算的摘要＝每一拍接起來，卡片又把每一拍列一次，「後果：…」那一拍和下面的後果清單是同一件事；(b) 公信力 −3（結果那一列）與 +1（街頭格加成）是兩筆同類效果，分兩行。結束回合：現在的程式已經是 `ReasonButton`（`aria-disabled`，不是 `disabled`），原因是引擎的 `warBlock`；測試版的按鈕仍可被腳本點（點了只出提示） | (a) `OpEnd.vue`：摘要和每一拍相同時不另寫摘要，濾掉「後果：」那一拍；(b) `opinion/after.ts` 新增 `mergeFlat`：沒有對象的公信力、訂閱各加總成一筆，合起來是 0 就不寫。結束回合：不改程式，補測試固定（`data-endturn`、`data-cap`、`data-concede` 都是 `aria-disabled`、沒有 `disabled` 屬性） |
| 10 押金第二階段對講機事件：保全、儲藏室沒交代；手還按在門板上 | `cm_body_found` 的開場原文寫「找到了你們綁起來的那個保全」「儲藏室」，而它的條件近似成「第二階段以後」，讀不到前面真的有誰被制伏；選項「用那個保全的對講機」同理。「手還按在主管室的門板上」不在資料裡，是 AI 開場改寫自己加的（自由行動，不改） | `docs/content/EVENTS_CITY.md`：事件改名「痕跡被發現了」，開場與選項 2 不提人與地點，原因寫進「備註」列。重建 pack |
| 11 保險櫃寫「擲一次」卻能再按 | `RunHere.vue` 的按鈕字寫死「（擲一次）」；引擎規則是失敗加警戒、可以再試（警戒滿了更難） | 按鈕字改「（擲骰；沒過警戒會上升，可以再試）」 |
| 12 第 2 段撬開的主管室門，第 3 段又上鎖 | 每個階段重生一份地圖實例，門的狀態不帶過去；設計書 QUESTS 押金第三段甚至寫「主管室的門鎖著時照一般的門鎖開」 | 不改，待決定 2 |
| 13 警戒到 100 只看到評價扣分 | `crossLine` 的句子只寫「評價 −1」；實際效果是最後一個階段的遭遇升一級、要動手的檢定變難 | `explore/alert.ts` 的 `crossLine` 把這兩件事寫進句子 |
| 14 任務日誌缺分隔 | `quest/views.ts` 的 `nextNodes` 把多條缺的條件說明 `join('')` 接在一起 | 改成 `join('；')`（和 `waitingOf` 同一種） |
| 15 琥珀行程寫半夢，第 1 天晚上看不到她 | 行程資料是對的（`b_kabuki42_mid_north` 一樓，黃金時段與深夜）；名冊寫「現在在這一塊」，可是她在格子圖上、不在視野內，`nearBlock` 回「不在你看得到的地方」，兩句互相矛盾 | `npcs/cells.ts` 的原因句改「在這一塊裡，只是你現在看不到：走近一點找找。」；`docs/systems/NPC_SYSTEM.md` 同步；更新 `M6-npc-people`、`0gz-meet-visible` 兩個測試的期望 |
| 16 人稱：夢事件「順著牠」、無燈海「深海對他很溫和」 | 夢事件的「牠」是流竄 AI 的專案慣例（`docs/content/LURE_EVENTS.md`：「順著牠」是這一類選項的名字，引擎的誘惑效果也用「牠」），不是錯。錯的是 `SinkStrip.vue` 的「他」：對的是玩家，專案慣例用「你」（同檔 Hint 已寫「深海對你比較溫和」） | `SinkStrip.vue`：「深海對你很溫和」 |

## 新不變式（3449～3461）

1.（3449）正式包的任務點，只要有選項掛了內容篩選標籤，敘述裡不寫「也可以」「兩條路」等先數出選項的字；蜜腺、夜鶯、黑泉的敘述是「由你決定」且玩家字裡沒有設計備註。測試：`engine/tests/features/0iu-c.test.ts`。
2.（3450）歡場「代班」任務點的敘述寫明「這一班沒談出結果，下一班他還會再來」。測試：同上。
3.（3451）夜鶯 2a 兩個選項成功時的結果文字相同且不是空的。測試：同上。
4.（3452）賣分頁一列的價與拆解取自車裡同一列（引擎的結帳預覽），車裡有同類別的賣時拆解多一步收購遞減，標籤倍率同源。測試：`ui/tests/fix/0iu-c.test.ts`。
5.（3453）背包構裝的說明只寫一次（`ItemInfo` 的 `noDesc`）；「賣給這裡」的價錢用實際收錢的錢包（`sellPoolOf`）。測試：同上。
6.（3454）輿論戰的時段名照開戰時刻加每回合分鐘數算（`slotNameAt`；09:12 起是上午、中午、中午、下午、下午、黃金時段；委託副本與直播裡沒有時段名）；`view.slots` 與回合圓點、結束回合紀錄同源。測試：`engine/tests/features/0iu-c.test.ts`、`ui/tests/opinion/M5-ui-opinion.test.ts`（0iu-C 一節）。
7.（3455）輿論戰分出勝負後，結束回合、佔領、認輸是 `aria-disabled`（不用 `disabled` 屬性）；結算的後果同一種數字（公信力、訂閱）只一行（`mergeFlat`），結算卡不重複寫同一句。測試：`engine/tests/features/0iu-c.test.ts`、`ui/tests/opinion/M5-ui-opinion.test.ts`。
8.（3456）`cm_body_found` 的名稱、開場、選項不出現「保全」「儲藏室」「綁」「門板」。測試：`engine/tests/features/0iu-c.test.ts`。
9.（3457）副本的檢定按鈕不寫「擲一次」，寫失敗可以再試。測試：`ui/tests/fix/0iu-c.test.ts`。
10.（3458）警戒跨過 100 的句子寫出「最後一個階段」「變難」「評價」。測試：`engine/tests/features/0iu-c.test.ts`。
11.（3459）任務日誌下一步缺多個條件時用「；」分開。測試：同上。
12.（3460）在格子圖上、視野外的人，原因句寫「在這一塊裡，只是你現在看不到」，不說他不在。測試：`engine/tests/features/M6-npc-people.test.ts`、`0gz-meet-visible.test.ts`。
13.（3461）沉溺條對玩家用「你」。測試：`ui/tests/fix/0iu-c.test.ts`。

## 待決定（要使用者拍板，我沒有自己定）

1. **代班的編輯沒談成時，玩家看不到任何提示**（項 2）。→ **已決定 (a)**（使用者 2026-12-16），由 dev/work/0iw-a.md 第 2 節做完。現在只靠任務點敘述一句話。要讓玩家在失敗當下看到「他一直沒說，下一班他還會來」有三條路：(a) 給 `event_seed` 效果一個選填的 `text`，失敗時結果框顯示（要動導演的效果與匯入器，是新欄位，我沒有做）；(b) 任務日誌的下一步允許列出被事件旗標擋著的任務點（會改所有任務線的日誌行為）；(c) 維持現在這樣，只靠敘述。我建議 (a)：範圍最小，也能給其他 `event_seed` 失敗（華夢晶片故障、擂台輸了）一個說法。
2. **同一張地圖跨階段，已經打開的門要不要保持開著**（項 12）。現在每階段重生地圖，門重新上鎖，設計書也這樣寫。建議：同一件委託的同一張地圖，前一階段已開的門在後一階段維持開著，這會改副本的地圖狀態（要帶門狀態過階段，屬於 commission 的核心行為），要另開單。若認為上鎖才合理，需要的是敘述上交代「有人把門鎖回去了」。
3. 項 16 的夢事件「順著牠／問牠是誰」：照專案慣例流竄 AI 用「牠」，我沒改。測試 session 認為對象是人；若你希望夢事件裡改成「她」，要連 `LURE_EVENTS.md` 的慣例一起改。

## 沒做的

- 茶水間事件（0ir-M 待決 3）不在本單。
- 「牆薄一點」保底已由 0it 處理。
- 項 10 的「手還按在主管室的門板上」與項 2 的 AI 自己寫的句子屬自由行動，不處理。

## 改動的檔案

資料與文件：`docs/content/QUESTS.md`、`docs/content/EVENTS_CITY.md`、`docs/systems/NPC_SYSTEM.md`、`engine/packs/base/pack.json`（重建，`lore_entry` 仍 328）。
引擎：`engine/src/features/opinion/{model,run,turn,view,after}.ts`、`engine/src/features/explore/alert.ts`、`engine/src/features/quest/views.ts`、`engine/src/features/npcs/cells.ts`。
介面：`ui/src/lib/lifeView.ts`、`ui/src/dialogs/{ShopDialog,BagDialog}.vue`、`ui/src/components/{ItemInfo.vue,commission/RunHere.vue,opinion/OpEnd.vue,outside/SinkStrip.vue}`、`ui/src/screens/OpinionScreen.vue`。
測試：新 `engine/tests/features/0iu-c.test.ts`、`ui/tests/fix/0iu-c.test.ts`；改 `ui/tests/opinion/M5-ui-opinion.test.ts`（加一節）、`engine/tests/features/{M6-npc-people,0gz-meet-visible,M5-opinion}.test.ts`（期望字改）。
