# 0jg：測試 session 重驗的小介面問題（cpp-ui）

來源：`0iz-queen.md`（問題 3、4、6）、`0jc-packs-load.md`（問題 1、2、3）。只改文字、顯示與按鈕反應，沒有新增系統、沒有任何檢查（最高準則）。

## 問題與修法

1. 「出發：進入這一段」第一次按不動、選的路被清掉。原因：`StageDialog.vue` 監看 `() => [stage, step]`，來源每次回傳新陣列，Vue 比的是陣列參考，所以引擎的 view 只要重算（正文還在寫、狀態一動）就算「變了」，把 `sel` 清成 null，按鈕又變回「先選一條路。」。不是 busy。修：來源改成字串 `${stage}|${step}`，只在第幾段或哪一步真的變了才清。
2. 待處理中間人指名那一列：`PendingDialog.vue` 標題後面加「（區名）」，區名取中間人資料的 `district` 再查區的名字（只讀，不判斷）。
3. 〔網〕〔網〕：兩處。引擎 `shell/ai/regex.ts` 的 `netBlock` 把 `<net>` 內每行前面加〔網〕，但模型常常自己已在行首寫了〔網〕，現在行首已有的先去掉再加，只留一個。UI `lib/engineView.ts` 的 `netMarked`（日誌顯示）也把連續的〔網〕收成一個，舊存檔已經疊了兩個的也看得正常（只動標記，不動字、不跨行）。
4. 世界包名字：`lib/packView.ts` 新增 `packNames(report, stored)`，先用載入報告裡現在套著的包名、再用瀏覽器存的名單，最後才是 id。原本提示用的是 `useEditor().stored`，剛讀檔時名單還沒載完所以退回 id。提示（`saves.ts`）與報告（`WorldReport.vue`）都用它。
5. 讀檔畫面讀取不開報告：`remindPacks` 已經開了 `packs`，但 `SaveDialog.vue` 的 `landed()` 接著 `closeAll()` 又把它關了。新增 `saves.reopenPackReport()`（有提醒才開），`landed()` 關窗後呼叫，與 F9 一致。
6. 提示改白話（`packView.saveNotes`）：
   - 找不到：「這份存檔用過的世界包「X」現在找不到，這次照原版內容讀進來；已寫在紀錄裡的字不會改。」
   - 版本不同：「這份存檔用過的世界包「X」版本不一樣了（存檔記的是 v1，現在是 v2），這次用現在的版本讀進來；已寫在紀錄裡的字不會改。」
   - 報告裡原本那句技術說明改成「這只是提醒，存檔照常讀得進來。」

## 不變式（3636～3640）

- （3636）階段對話框只在「第幾段、哪一步」變了才清掉選好的路。測試：`ui/tests/fix/0jg-small-ui.test.ts`。
- （3637）待處理中間人指名那一列寫中間人所在的區名。測試：同上（原始碼檢查）。
- （3638）網內標記只留一個。測試：同上（`netMarked`、`liveParagraphs`）與 `engine/tests/shell/0e3-opening-door-net-wrap.test.ts` 最後一組（`processProse`）。
- （3639）世界包提示與報告用世界包的名字（沒有名字才用 id），句子是白話。測試：`0jg-small-ui.test.ts`；更新了 `ui/tests/editor/0jc-load-packs.test.ts`、`M7-ui-editor-io.test.ts` 裡舊句子的比對。
- （3640）從讀檔畫面讀取世界包對不上的存檔，關窗後也打開載入報告。測試：`0jg-small-ui.test.ts`。

## 驗證

- `ui` 的 `vue-tsc --noEmit` 無輸出；engine `tsc --noEmit -p .` 無輸出。
- ui 測試：0jg-small-ui、0jc-load-packs、M7-ui-editor-io 共 36 個過；engine：0e3-opening-door-net-wrap 21 個過。

## 拿不準的

- 世界包已刪掉（missing）時，存檔只記 id 與版本，名字查不到，提示只能寫「mine」。要寫名字，得讓存檔記包名：引擎改動，交 cpp-architect 決定。（現在套著或瀏覽器裡還有的包都會寫名字。）
- `App.vue`、`NewGameScreen.vue` 還有幾個 `watch(() => [..])` 回傳新陣列的來源（App 那幾個加了 `as const` 且解構比較，可能同樣每次重算都觸發），這次沒動，建議另查。
- 待處理那一列的區名放在標題後面的小字；若中間人就在玩家所在區也照樣寫。
- 世界包提示在讀檔畫面讀取時 toast 仍是 2.6 秒，但報告會跟著打開，不再需要停久。
