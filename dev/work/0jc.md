# 0jc：讀檔時把那一局開局用的玩家世界包套回去

- 做的人：cpp-ui。不變式：3622～3625。
- 來源：測試 session 瀏覽器實測（`dev/待修清單.md` 0iz 的一項）。

## 問題
用世界編輯器另存「我的世界包」，開新局在「世界」那一步打開它，牆報板確實是改過的任務；重新整理後按標題的「繼續」（或讀別局的手動存檔），牆報板與任務日誌變回原版，也沒有任何提示。
根因：`engine.ts` 的 `load` 只叫 `game.load`，不換包。重新整理後現在套上的包是空的，引擎讀檔又把 `state.packs` 改記成現在套上的，所以存檔裡的包記錄也被洗掉。

## 改了什麼（都在 ui；引擎沒動）
- `ui/src/stores/engine.ts`：`load(raw, packSource?)`。給了 `packSource` 就先讀存檔 `state.packs`，照存檔的順序用 id 向它要包，用 `usePacks` 套上，再 `game.load`；存檔沒記包就換回不疊包。`game.load` 回傳原因或丟錯時，包換回讀檔前那一組。新增 `packsInUse()`（現在疊著的包）。不給 `packSource` 行為不變（回退用）。包原樣套上，不檢查不過濾。
- `ui/src/stores/editor.ts`：瀏覽器裡的包（IndexedDB 是非同步）多一份記憶體副本，`packById(id)` 給讀檔同步查；`warm()` 在還沒讀過時讀一次。`refreshList`、`load`、`storedPacks` 讀到清單就更新副本，`useStorage` 清掉。
- `ui/src/stores/saves.ts`：`loadRaw`（標題繼續、手動、自動、快速、匯入、F9 全走這裡）呼叫 `e.load(..., id => editor.packById(id))`；例外退回時也把包換回原樣。
- `ui/src/App.vue`：啟動時 `warm()`。`ui/src/screens/TitleScreen.vue`：「繼續」讀檔前先 `await warm()`（重新整理後第一個動作就是繼續也套得到）。
- 提示：沿用既有的 `saves.remindPacks`（讀檔後 `report.save` 有 missing／changed 就 toast「這份存檔用過的世界包現在沒有：名字 v版本」或「版本變了：…」並打開載入報告）。包套回來之後這條才真的有意義，沒有新增系統。
- 引擎的 `reloadState` 本來就把 `state.packs` 記成現在套上的，包套回來後再存一次還是那幾包（有測試）。
- 文件：`docs/art/UI.md` 15.3 讀檔那段加一條。

## 不變式（3622～3625）
1. （3622）讀檔（`saves.loadRaw` 的所有入口）前先把存檔記的玩家世界包（id、順序）從本機的包套回來；存檔沒記包就換回不疊包。測試：`ui/tests/editor/0jc-load-packs.test.ts` 第 1、2 項。
2. （3623）包找不到或版本不同，照樣讀進來（找不到用原版內容、版本不同用現在存著的），玩家看得到提示並打開載入報告。測試：同檔第 3 項。
3. （3624）讀檔失敗（引擎回傳原因、或丟錯）時，疊著的包換回讀檔前那一組，原本那一局不變。測試：同檔第 4 項。
4. （3625）套回來之後再存，`state.packs` 還是那幾包。測試：同檔第 1 項。

## 驗證
- `cd ui && npx vue-tsc --noEmit`：0 錯。
- `npx vitest run tests/editor tests/deferred tests/flow/0ap-ui-flow.test.ts tests/creation/M7-fix-creation-start.test.ts tests/fix/0ip-m.test.ts src/stores/saves.test.ts src/stores/engine.test.ts src/stores/engine.whitebox.test.ts`：12 檔 242 項過（含新加的 4 項）。
- `python3 tools/docs/check.py`：0 個問題。
- 沒跑整套測試；沒有實際開瀏覽器驗（改的是 store 與一個畫面的小動作）。

## 拿不準的
- 讀檔要同步查包，所以用記憶體副本；副本沒讀好時（`warm` 還沒完成）讀檔會當作沒有包。App 啟動與「繼續」都等過 `warm`，只剩 F9 快速讀檔在開頁後瞬間按下的極小窗口。
- 套包這一步會呼叫引擎的 `setPacks`：它用「現在這一局的狀態」換內容，所以現在這一局若有進行中的戰鬥對不上新包，讀檔會被擋下並回傳那個原因；而且成功的 `setPacks` 會清掉現在這一局的回退（引擎規定換包後不能回退），讀檔本來就清回退，影響很小，但讀檔失敗時現在這一局的回退也已經被清了。要避免得由引擎提供「讀檔時一併換包」的單一入口，建議交 cpp-architect 評估。
- 玩家的包被刪或改過 id 就是「找不到」，用原版內容讀進來，提示由既有的 `saveNotes` 句子負責（文案沒改）。
