# 探針 HC：日誌封存在真實測試局沒有觸發

腳本：engine/tests/probe/log-archive.probe.test.ts（重跑：`cd engine && PROBE_OUT=../dev/work/probe-HC.md npx vitest run tests/probe/log-archive.probe.test.ts`；重跑會覆蓋本檔，下面「結論」另存在 M7-plan 9.37 HC）。

## 結論（先看這裡）

判定：**(a) 設計如此為主，另有兩個觀察點；沒有找到「漏封」的程式錯誤。**引擎的封存本身（archiveKeepIds、archiveCandidates、archiveReports、門檻）和 ADR 0034 與 archive.ts 檔頭一致。

1. **「save() 之後 state.logArchive 是空的」本來就是這樣**（ADR 0034 第一節，選 (b)）：`Game.save()` 只封存**寫出去的複製**（`savedState()`），現在的狀態不動；UI 的 `archived` 讀活的狀態（`game.logArchive()`，ui/src/stores/engine.ts:561），所以存檔後介面的封存永遠是空的，要讀檔之後才看得到。探針 A：135 則、keep 50，活的狀態 logArchive 0，**存檔檔案裡 63 則**。
2. **真實局即使看存檔檔案也常常是 0**：社群（social）的 `log.keep` 把「動態牆往回看 3 天（feed.days = 3）內的所有報告」都保護起來，而動態牆實際只讀 action 屬於 `feed.sources`（npc.life、commission.finish、event.close）的報告（features/social/feed.ts 的 fromReport）。其他報告被白白保護。探針 B／C（134 則、遊戲內約 1.4～2.8 天）：log.keep 回答 135 則，核心另外保護 76 則，**候選 0**；E（約 5.6 天）候選 43 < 50；D（約 11 天）候選 64，會封。
3. 其他保護佔得不多：最後 50 則（50）、每個 action 最新一則（12 種 action 約 17）、有正文的最新 50（約 33）、前文 continuity（最後 50 則，和「最後 50 則」重疊）；核心合計約 76。

---

## A 純引擎：無功能、4 種 action、每則 30 分鐘（134 則約 2.8 天）

- 總報告數 135；keep 50（門檻 n-keep=85，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度（從 r2 起算，r1 是開局）：第 1 天 8:00 到 4 天（2.79 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 5（5 種 action）；前文 continuity 之後 50；有正文的最新 50 則 34；進行中戰鬥 0
- 核心保護合計 72 則；加上 log.keep 後 72 則；其中只被 log.keep 擋下的 0 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 63（ARCHIVE_BATCH 50）→ 會封存
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 135；存檔檔案裡 logArchive 63、reports 72

## B 城市局：每則 30 分鐘（約 2.8 天）、12 種 action

- 總報告數 136；keep 50（門檻 n-keep=86，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度（從 r2 起算，r1 是開局）：第 6 天 10:00 到 9 天（2.73 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 135 則（r2 … r136）
- 核心保護合計 76 則；加上 log.keep 後 136 則；其中只被 log.keep 擋下的 60 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 0（ARCHIVE_BATCH 50）→ **不封存**
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 136；存檔檔案裡 logArchive 0、reports 136

## C 城市局：每則 15 分鐘（約 1.4 天）、12 種 action

- 總報告數 136；keep 50（門檻 n-keep=86，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度（從 r2 起算，r1 是開局）：第 6 天 10:00 到 7 天（1.36 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 135 則（r2 … r136）
- 核心保護合計 76 則；加上 log.keep 後 136 則；其中只被 log.keep 擋下的 60 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 0（ARCHIVE_BATCH 50）→ **不封存**
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 136；存檔檔案裡 logArchive 0、reports 136

## D 城市局：每則 120 分鐘（約 11 天）、12 種 action

- 總報告數 138；keep 50（門檻 n-keep=88，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度（從 r2 起算，r1 是開局）：第 6 天 10:00 到 17 天（10.92 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 37 則（r102 … r138）
- 核心保護合計 74 則；加上 log.keep 後 74 則；其中只被 log.keep 擋下的 0 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 64（ARCHIVE_BATCH 50）→ 會封存
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 138；存檔檔案裡 logArchive 64、reports 74

## E 城市局：每則 60 分鐘（約 5.6 天）、12 種 action

- 總報告數 136；keep 50（門檻 n-keep=86，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度（從 r2 起算，r1 是開局）：第 6 天 10:00 到 11 天（5.46 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 73 則（r64 … r136）
- 核心保護合計 76 則；加上 log.keep 後 93 則；其中只被 log.keep 擋下的 17 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 43（ARCHIVE_BATCH 50）→ **不封存**
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 136；存檔檔案裡 logArchive 0、reports 136

## 掃描：存檔實際封存的則數（keep 50，12 種 action；社群 log.keep 往回 3 天）

| 每則分鐘 \ 總則數 | 134 | 200 | 300 | 500 |
|---|---|---|---|---|
| 15 | 0 | 0 | 0 | 206 |
| 30 | 0 | 0 | 136 | 337 |
| 60 | 0 | 92 | 191 | 389 |
| 90 | 60 | 109 | 207 | 408 |
| 120 | 61 | 111 | 209 | 406 |
| 240 | 61 | 111 | 208 | 408 |

- social.feed.days = 3（engine/src/features/social/model.ts:153）：往回看 3 天內的報告全部由 log.keep 保護。
