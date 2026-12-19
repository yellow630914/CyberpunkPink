# 0ld 日誌分層：實作紀錄與不變式（4303～4307）（2026-12-19）

決定見 `docs/log/DECISIONS.md` 2026-12-19；盤點原稿 `dev/work/0ld.md`。方案 C：顯示時才算、不存進報告。

## 做法
- `ui/src/lib/logTier.ts`：`tierOf(report, textInfo, cfg)`、`defaultTierOf(action)`（預設層，完全相同優先、再前綴最長）、`logShown`、`archiveShown`、固定第 4 層 `LOG_FIXED_TIER4`。
- 預設 = 現狀：設定 `logTier`（最低顯示層）預設 1；最低層 1 時濾網只問原本的 `logHidden`（LOG_HIDDEN_ACTIONS 仍永遠藏，不屬於任何一層），完全不查 textInfo。
- `ui/src/stores/engine.ts`：`logTierCfg`／`setLogTier`；`log` 與 `archivedRows` 套濾網。`archiveRows` 多一個選用的 `show`。
- 設定頁「日誌顯示範圍」；`docs/art/UI.md` 補一段。

## 新不變式（4303～4307）
1. （不變式 4303）日誌分層是顯示時才算：`tierOf` 只依 action 與引擎的正文狀態，不寫進報告與存檔。
2. （不變式 4304）正文狀態修正：written → 4、writing → 3、missing 與 off（AI 關或寫失敗）→ 4；照設計不寫字（quiet／none）的預設 3 降成 2。
3. （不變式 4305）固定第 4 層的 action（bill.due、contract.warn／overdue／sign／end／done、away.trouble、rewind、roster.leave、netrun.end、arena.result、save.repair…）不論正文狀態永遠是 4。
4. （不變式 4306）出現過的正式 action 都有登記預設層；沒登記的回 2 並標 listed = false。
5. （不變式 4307）設定「日誌顯示範圍」預設 1 時，日誌與封存的紀錄顯示與否都等於原本的 `!logHidden`；調高只會變少，LOG_HIDDEN_ACTIONS 永遠藏。
