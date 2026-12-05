# 探針 HC：日誌封存（自動產生）

## A 純引擎：無功能、4 種 action、每則 30 分鐘（134 則約 2.8 天）

- 總報告數 135；keep 50（門檻 n-keep=85，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度：第 1 天 8:00 到 4 天（2.79 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 5（5 種 action）；前文 continuity 之後 50；有正文的最新 50 則 34；進行中戰鬥 0
- 核心保護合計 72 則；加上 log.keep 後 72 則；其中只被 log.keep 擋下的 0 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 63（ARCHIVE_BATCH 50）→ 會封存
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 135；存檔檔案裡 logArchive 63、reports 72

## B 城市局：每則 30 分鐘（約 2.8 天）、12 種 action

- 總報告數 136；keep 50（門檻 n-keep=86，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度：第 1 天 8:00 到 9 天（7.81 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 135 則（r2 … r136）
- 核心保護合計 76 則；加上 log.keep 後 136 則；其中只被 log.keep 擋下的 60 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 0（ARCHIVE_BATCH 50）→ **不封存**
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 136；存檔檔案裡 logArchive 0、reports 136

## C 城市局：每則 15 分鐘（約 1.4 天）、12 種 action

- 總報告數 136；keep 50（門檻 n-keep=86，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度：第 1 天 8:00 到 7 天（6.45 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 135 則（r2 … r136）
- 核心保護合計 76 則；加上 log.keep 後 136 則；其中只被 log.keep 擋下的 60 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 0（ARCHIVE_BATCH 50）→ **不封存**
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 136；存檔檔案裡 logArchive 0、reports 136

## D 城市局：每則 120 分鐘（約 11 天）、12 種 action

- 總報告數 138；keep 50（門檻 n-keep=88，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度：第 1 天 8:00 到 17 天（16.00 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 37 則（r102 … r138）
- 核心保護合計 74 則；加上 log.keep 後 74 則；其中只被 log.keep 擋下的 0 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 64（ARCHIVE_BATCH 50）→ 會封存
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 138；存檔檔案裡 logArchive 64、reports 74

## E 城市局：每則 60 分鐘（約 5.6 天）、12 種 action

- 總報告數 136；keep 50（門檻 n-keep=86，ARCHIVE_BATCH=50，過門檻）
- 遊戲時間跨度：第 1 天 8:00 到 11 天（10.54 天）
- 保護（各類單獨擋下幾則，會重疊）：最後 keep 則 50；每個 action 最新一則 17（17 種 action）；前文 continuity 之後 50；有正文的最新 50 則 33；進行中戰鬥 0
- 掛鉤 log.keep（social）回答 73 則（r64 … r136）
- 核心保護合計 76 則；加上 log.keep 後 93 則；其中只被 log.keep 擋下的 17 則
- 外殼 archiveBlock：無（可整理）
- 可封存候選 43（ARCHIVE_BATCH 50）→ **不封存**
- save() 之後：活的狀態 logArchive 0（save 前 0）、reports 136；存檔檔案裡 logArchive 0、reports 136

- social.feed.days = 3（engine/src/features/social/model.ts:153）：往回看 3 天內的報告全部由 log.keep 保護。
