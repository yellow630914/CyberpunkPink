# 0ji：測試 session 最新一輪重驗的介面問題

- 做的人：cpp-ui。來源：`dev/reports/0s-verify/0jg-0jh-packs.md`、`0jd-0je-misc.md`、`0jf-dungeon.md`（分支 claude/0s-real-ai）。
- 最高準則：只改顯示、文字、視窗先後，沒有新增系統，沒有處理任何玩家匯入的東西。不變式 3645～3648。

## 處理
1. **標題畫面讀檔，世界包報告一閃就關**：根因是 `App.vue` 的 `watch(route.path → ui.closeAll())`。標題讀檔後 `router.push` 換頁，換頁完成後 closeAll 把剛打開的報告關掉；遊戲裡讀檔不換頁所以沒事。改：`SaveDialog.vue` 的 `landed()` 在標題畫面讀的，等 `router.push(to)` 完成再 `nextTick` 後才 `sv.reopenPackReport()`；`TitleScreen.vue` 的 `goOn`（繼續）同樣先 `await router.push('/')` 再打開；`stores/saves.ts` 的 `reopenPackReport` 已有報告開著就不再開第二個。
2. **刪世界包後自動多一個「我的世界包 1」**：**是既有設計，不改**。`stores/editor.ts` 的 `remove` 寫明「刪的是正在編的就換到剩下的第一個，一個都不剩就開一個空的新包」：編輯器的 `pack` 永遠要有一個「正在編的包」，沒有「沒選包」的狀態；要改成清單空著得新增「沒有正在編的包」這個狀態（編輯器各頁都要處理），超出「不加邏輯」。建議之後若要改，由使用者決定要不要做空狀態頁；或最小的做法是刪完提示一句「編輯器需要一個包，幫你開了一個空的」（沒做）。
3. **中間人店的開頭小視窗蓋住店的選項**：`dialogs/QuestDialog.vue` 的 `mode`：開頭（intro）在最上面的對話框是中間人的店（`fixer`）時讓出，店關掉之後才出現（做法比照 0jd 的 `elsewhere`）。
4. **中間人不在店裡，原因沒寫營業時間**：引擎那一句。`engine/src/features/fixer/board.ts` 的 `fixerAway` 改成「阿蓮現在不在店裡（營業時間：19:00～15:00）。」；`shop.ts` 抽出 `hoursText`、新增 `shopHoursText`（同一份店的營業時間資料、同一個寫法）。店沒寫營業時間時維持原句。
5. **輿論戰結算卡「後果」寫兩次**：引擎 `engine/src/features/opinion/turn.ts` 的 `closeDraft`：結果句已收進前面的步驟（`tail`）時，摘要不再接「後果：…」那一拍，只留其他拍與結果句；紀錄不變（0jd 的 3628 仍成立）。
6. 「出發要按兩次」：依工單不動。

## 不變式（3645～3648）
- （3645）標題畫面讀檔／「繼續」：換頁完成後才打開世界包報告，已開著不重複開：`ui/tests/fix/0ji-small-ui.test.ts`（原始碼檢查；實際的畫面要測試 session 再驗）。
- （3646）開頭小視窗不蓋在中間人的店上：`ui/tests/quest/M6-ui-quest.test.ts`「0ji」。
- （3647）中間人本人不在，原因接營業時間：`engine/tests/features/0r-3-host.test.ts`「0ji」。
- （3648）輿論戰結算摘要只留結果句，沒有「後果：」：`engine/tests/features/M5-opinion.test.ts`「結果那一句只出現一次」補的斷言。

## 順手改到的既有測試
- `ui/tests/fix/0jg-small-ui.test.ts` 不變式 3640 的正則放寬（`closeAll` 之後、`reopenPackReport` 在 push 完成後）。

## 驗證
見交回報告。
