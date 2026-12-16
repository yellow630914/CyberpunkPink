# 0jd：0iz 剩下的小介面問題（彈窗與輿論戰）

## 問題與處理
1. **耳語事件視窗標題只寫「事件」**：事件視窗普遍用固定的「事件」當標題（不是只有耳語）。`wa_mm_queen_thin` 資料有 `name`「牆薄一點」。
   改：`stores/engine.ts` 加 `event.name()`（讀開著那個事件的資料 name，沒有看 title，都沒有是 null）；`dialogs/EventDialog.vue` 標題用它，沒有維持「事件」。「先放著」的設計不動。
2. **蜜腺「接受流動體驗」結果只寫「沉溺不低於下限」**：那句是 0is 之前把設計說明（design_note）誤放在結果文字裡。HEAD（8af812cd）的 pack 已經在 0is-B（c6b338b3）搬進 design_note，結果現在是「一週的流動體驗過去，你的身體輕了一些，也比之前安靜」；測試 session 看的是更早的版本。這一單沒有另外改程式；`quest.node` 沒寫結果字時本來就用「任務點名：選了「選項名」。」。
3. **結果小窗疊在成人場景開場視窗上**：`dialogs/QuestDialog.vue` 的 `elsewhere`（讓出條件）加上 `eng.scene.active()`：場景開著時任務視窗（含結果卡）不顯示，場景結束後結果卡再出現（先後出現，不會卡住）。
4. **輿論戰分出勝負後**：
   - 「結束回合」「佔領」「認輸」「技能」灰掉時，原因改用引擎給的 `v.end_turn`（已分出勝負：「這場輿論戰已經分出勝負了，先結算。」），沒有才用「現在不是你可以動的時候。」（`components/opinion/OpSide.vue`）。
   - 紀錄重複：結算那一份報告前面收進了「分出勝負」那一步的結果句，結算又寫一次。`engine/src/features/opinion/turn.ts` 的 `closeDraft`：收進來的前幾步已有同一句就不再寫那一拍（敘事白話照留，摘要最後仍是結果句）。這一處是引擎的文字重複，不是規則；請 cpp-architect 知悉。

## 不變式（3626～3629）
- （3626）事件視窗標題用事件資料的 name／title，沒有維持「事件」：`ui/tests/world/M2-ui-world.test.ts`。
- （3627）輿論戰分出勝負後，灰掉的結束回合原因是「已經分出勝負」那一句：`ui/tests/opinion/M5-ui-opinion.test.ts`。
- （3628）輿論戰結算的紀錄裡結果句只出現一次：`engine/tests/features/M5-opinion.test.ts`。
- （3629）引擎開了成人場景時任務視窗讓出：`ui/tests/quest/M6-ui-quest.test.ts`（原始碼檢查）。

## 驗證
`cd ui && npx vue-tsc --noEmit`；上面四個測試檔；`python3 tools/docs/check.py`。

## 拿不準的
- 問題 2 若測試 session 在 HEAD 上仍看到那句，請回報任務點編號。
- 場景結束後結果卡會再出現一次（場景也有自己的結算）；若覺得多餘，可改成場景開著時直接標記結果已讀。
