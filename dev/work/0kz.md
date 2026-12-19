# 0kz：串流正文寫完後在視窗裡消失

## 現象
任務「帳」那一步擲交涉成功後，「結果」小視窗在 AI 寫正文時一段一段顯示正文；AI 一寫完，正文整段消失，只剩結算句（「預付四成。」）和「好」。主畫面日誌裡有完整一份。0ko 只修了「視窗整個收起來」，沒修到這個。

## 原因
引擎寫完正文時，先把正文存進該報告的 `narration.text`、再把即時正文（`liveTexts`）收掉。畫面的 `LogLiveText show-text` 只畫即時正文（`liveOf(report)`），所以寫完那一刻沒東西可畫；QuestDialog 的「有即時正文才讓位給結算句」判斷也跟著回到結算句。結果卡（EventBody）更糟：結果卡是選完那一刻做的快照，prose 是當時的摘要，寫完之後快照不會更新。

## 盤點（寫完之後正文還在不在畫面上）
| 處 | 結論 | 為什麼 |
|---|---|---|
| QuestDialog 結果卡 | 有問題，已修 | 只畫即時正文；寫完退回 `result.texts`（結算句） |
| EventBody 結果卡（選完的結果） | 有問題，已修 | 同上，而且 `result.prose` 是選完當下快照的摘要，寫完不會更新 |
| EventBody 開頭（openLive／bodyText） | 沒問題 | 寫完讀 `e.event.openText()`（報告的 narration），`bodyIsAi` 也跟著 |
| SpoilsPanel 戰利品 | 有問題，已修 | 只有 LogLiveText，寫完什麼也不畫（結算行是 narration.results，不是正文） |
| SceneGate 略過的結果 | 有問題，已修 | 同上，只剩 narration.results 的行 |
| SceneDebrief 成人戰報 | 沒問題 | 寫完由 `debrief.text`（`scene.debrief()` 讀現在的報告）畫在「整場的文字」；設定「折疊成人內容」時收進摺疊是原本的設計。LogLiveText 加 `live-only` 避免重複 |
| DefeatPanel 開頭敘事（storyLive） | 沒問題 | 寫完 `defeatStory(reports)` 讀報告的 narration.text；加 `live-only` 避免重複 |
| BattleBoard 紀錄（每回合小段） | 沒問題 | 寫完 `proseOf` 讀 `textOf`；加 `live-only` 避免重複 |
| LogView | 沒問題 | 紀錄的 prose 來自報告（reactive）；LogLiveText 沒給 show-text，不畫字 |
| 其他 LogLiveText 使用處 | 無 | grep 的結果就是上面這些 |

## 改法
- 新 `ui/src/lib/useReportText.ts`：一份報告「現在該給玩家看的正文」。即時正文有字用它（寫作中、停掉、沒寫成但已寫到的字）；否則讀存好的（`textOf`，被收回的沒有）；都沒有是空。
- `LogLiveText.vue`：`show-text` 的字改讀它，寫完後仍畫存好的完整正文（同一個 `.live` 區塊、帶 `data-no-convert`，加 `data-live-kept` 標記是存好的）；新增 `live-only`，給外面自己畫存好那一份的畫面（SceneDebrief、DefeatPanel、BattleBoard）用，寫完就不畫。外層的顯示條件也加上「有字」。
- `QuestDialog.vue`、`EventBody.vue`：「有正文就用正文換掉結算／摘要」的判斷改用 `useReportText(...).has`，與 LogLiveText 同一份，兩者不會並列也不會都不畫。
- 各狀態：寫作中（即時字，有游標、停止鈕）、寫完（存好的，無停止鈕）、停掉（已寫的字留著，重寫鈕）、重寫剛開始（即時還沒字，先留著舊的存好的）、沒寫成（missing，無正文，回結算句）、被收回（textOf 沒有，回結算句）。

## 驗證
`ui/tests/fixui/0kz-live-text-stays.test.ts`；改了 `ui/tests/ai/M7-live-text-ui-2.test.ts` 三處（原本斷言「寫完後 LogLiveText 不畫字／結果卡退回結算句」，那正是這張單要修的行為，改成斷言寫完後正文還在）。

## 新不變式（4258～4258）
1. （不變式 4258）串流正文寫完之後，顯示它的視窗仍畫完整正文：即時正文被收掉、字存進報告的 narration 時，LogLiveText（show-text）、任務結果卡、事件結果卡、戰利品、略過場景的結果改畫存好的那一份，不退回結算句或摘要；寫作中、寫完、停掉、重寫、沒寫成、被收回各狀態都有對的畫面。自己另外畫存好正文的畫面（成人戰報、戰敗開頭、戰鬥回合小段）用 live-only，不重複。

## 修改的既有不變式
- 0ko 的不變式沒有改。M7-live-text-ui-2 測試裡「寫好之後即時正文拿掉、卡上是報告的正文」與「LogLiveText showText 寫好後不畫」兩處的寫法改了（見上）；如有對應的不變式文字寫「寫好之後 showText 不畫字」，請總指揮改成「寫好之後改畫存好的正文」。
