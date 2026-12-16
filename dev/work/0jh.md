# 0jh：存檔保留找不到的世界包記錄

- 做的人：cpp-architect（引擎外殼是 coreDirs，本單直接實作）。ADR：dev/adr/0121。不變式：（3641）、乙、丙（見下面，總指揮編號）。
- 來源：測試 session 0jc-packs-load（`dev/待修清單.md` 0jh）；使用者 2026-12-16 照建議定案「存檔保留找不到的世界包記錄」。
- 最高準則：只改記錄方式，包照原樣套、照原樣記，沒有加任何檢查或過濾。

## 問題
讀過一次「世界包不見」的存檔後再存，存檔就不記得那個世界包；之後把世界包匯回來按「繼續」仍是原版。
根因：`engine/src/shell/game.ts` 的 `reloadState` 讀檔時用 `compareSavePacks(next.packs, now)` 比對後，把 `next.packs` 改記成「現在套上的包」，找不到的那一包從記錄裡消失；0jc 的讀檔照 `state.packs` 從本機找包套上，記錄沒了就套不回去。

## 改了什麼（引擎；介面沒動，`ui/src/stores/engine.ts` 沒碰）
- `engine/src/shell/packs.ts`：新的純函式 `packsAfterLoad(saved, now)`（從 `engine/src` 匯出）：照存檔記的順序，現在套上的記現在的版本，現在沒套上的（找不到、或整包 `rejected`）原樣留在原位；現在套上、存檔沒記的照疊的順序接在後面；同一個 id 只留第一筆。
- `engine/src/shell/game.ts`：
  - `reloadState(next, fromVersion, now, why)` 多一個參數 `why: 'load' | 'swap'`。`load`（讀檔）記 `packsAfterLoad(next.packs, now)`；`swap`（`setPacks` 換包）照舊只記現在套上的。結果是空的就拿掉欄位（和以前一樣）。`compareSavePacks` 照舊，所以包還沒回來時每次讀都再提醒一次（預期的）。
  - `restoreFrom`（撤退、回到快照）讓 `next.packs` 跟著現在的走，不退回快照那一刻（快照之後換過包時，記錄原本會寫著已經拿掉的包、漏掉新換上的；同一類的錯，順手用最小改法處理，見 ADR 第三節）。
  - `Game.packs`、`load`、`setPacks`、`rewind`、`appliedPacks` 的說明照新的行為改。
- `engine/src/core/types/state.ts`：`GameState.packs` 的說明寫明讀檔後它不等於「現在套上的包」，要問現在套上哪些包看 `Game.packs` 或載入報告。
- 文件：DATA 15.5（「讀檔之後」那一條改寫、`setPacks` 那一條補一句、`rejected` 那一句補「開局、換包時」）；UI 15.3「讀檔時包不見了或版本變了」那一條補一句；dev/adr/0024 第 721 行加註被 0121 改掉；dev/invariants.md 第 1390、1391 條照新的行為改句子，加三條 3641～3643。

## 查過、不用改的（把 `state.packs` 當「現在套上的包」的地方）
- 引擎：`Game.packs`、`newGame` 沒給 `packs` 時用的、載入報告都看 `appliedPacks`／`loadWorld`，不讀 `state.packs`；功能、AI 提示、存檔的 meta（存檔清單）都沒用到。
- 介面：只有 0jc 的 `engine.ts` `load(raw, packSource)` 讀存檔的 `state.packs`，意思本來就是「這份存檔要哪些包」，保留找不到的正是它要的。「世界包與載入報告」對話框、開新局的世界頁、讀檔提醒（`saves.remindPacks`）都畫載入報告（`report.packs`、`report.save`），不會把找不到的包畫成套上了；ui 的測試確認載入報告與 `packsInUse()` 沒有它。

## 不變式（3641～3643）
1. （3641）：`packsAfterLoad(saved, now)` 照存檔記的順序，現在套上的記現在的版本、現在沒套上的（找不到或整包沒套上）原樣留在原位，現在套上、存檔沒記的照疊的順序接在後面；同一個 id 只留第一筆；不改傳進來的。測試：`engine/tests/shell/0jh-keep-missing-packs.test.ts`「甲」。
2. （3642）：讀檔之後 `state.packs` 是 `packsAfterLoad(存檔記的, 現在套上的)`（沒有就沒有這個欄位）：找不到的包讀過一次再存，存檔照樣記得；包回來再讀（介面 `saves.loadRaw`，含「繼續」）套得回去、`report.save` 沒有提醒；包還沒回來時每次讀都再提醒一次。`Game.packs`、載入報告、介面的 `packsInUse()` 只有實際套上的。測試：同檔「乙」、`ui/tests/editor/0jh-keep-missing-packs.test.ts`、`engine/tests/core/M7-core-pack.test.ts`「拿掉一個包之後讀檔」。
3. （3643）：換包（`setPacks`）之後 `state.packs` 只記這次實際套上的（等於 `Game.packs`），`report.save` 照舊拿換之前的記錄比；撤退、回到快照之後 `state.packs` 跟著現在的走。測試：`engine/tests/shell/0jh-keep-missing-packs.test.ts`「丙」。


## 改到的既有測試
- `engine/tests/core/M7-core-pack.test.ts`「拿掉一個包之後讀檔」：原本斷言讀檔後沒有 `packs` 欄位（舊行為），改成斷言記錄留著（`[{ id: 'quests', version: 2 }]`）、`Game.packs` 是空的。

## 驗證
- `cd engine && npx tsc --noEmit -p .`：0 錯。
- engine：`tests/shell/0jh-keep-missing-packs.test.ts`、`tests/core/M7-core-pack.test.ts`、`tests/shell/M7-engine-followups.test.ts`、`tests/core/save.test.ts`、`tests/core/game.test.ts`、`tests/core/shell-m2.test.ts`、`tests/studio/M7-studio-world.test.ts`、`tests/studio/M7-engine-followups.test.ts`、`tests/studio/IMP-1-cli.test.ts`、`tests/smoke/invariants-doc.test.ts`、`tests/core/layers.test.ts`、撤退相關的 `tests/shell/M7-engine-followups-r2.test.ts`、`tests/features/M7-log-memory.test.ts`、`tests/features/M6-quest-run.test.ts`、`tests/core/ai-m5.test.ts` 全過。拿掉引擎的修改時，新測試 8 條有 6 條紅（確認測得到）。
- ui：`tests/editor/0jh-keep-missing-packs.test.ts`（2 條，拿掉引擎的修改時都紅）、`tests/editor/0jc-load-packs.test.ts`（4 條）、`tests/editor/M7-ui-editor-io.test.ts`、`tests/deferred/M7-deferred-entry.test.ts`、`src/stores/saves.test.ts` 全過。
- 紅（和本單無關，原本就紅）：`engine/tests/features/M2-fix-review.test.ts`「應修 3」兩條（換回改之前的 game.ts 一樣紅）；`ui/tests/formal/UI-formal-load.test.ts` 一條（寫死別的 session 的 scratchpad 路徑 `formal-run.json`，這個環境沒有）。
- `python3 tools/docs/check.py`：0 個問題。
- 沒跑整套測試。

## 拿不準的
- 讀了一份有包不見的存檔、接著在遊戲中換包（`setPacks`），找不到的那一包記錄就不留了（ADR 第二節）。現在介面沒有「遊戲中換包」的入口（只有 0jc 讀檔流程會呼叫 `setPacks`，作用在讀檔前那一局、之後被整份換掉），所以不影響現在的玩法；之後做換包畫面時，畫面可以把「存檔記著、瀏覽器裡沒有」的包列出來讓玩家知道換包會忘記它。
- 讀檔提醒的句子（「這份存檔用過的世界包現在沒有」）沒改；包有給但整包沒套上（`rejected`）時也是這一句，嚴格說不是「沒有」而是「沒套上」（原本就是這樣，0jg 正在改提醒的文字，可以一併考慮）。
