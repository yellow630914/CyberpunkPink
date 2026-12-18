# B121：單向的連接格沒寫 `land`（或 `land` 寫壞）照樣通過格式檢查，玩家走上去整步當機
- 發現者：cpp-tester-whitebox（白箱第 1 批 core/grid：`wb1-grid`）
- 嚴重度：錯誤（卡死：`Game.gridMove` 丟一般的 `Error`，那一步整個失敗；只有玩家匯入的包或世界編輯器做的圖會碰到，正式包 197 張圖、228 個連接格沒有這種寫法）
- 規格出處：DATA 9.3 節（`links` 的 `land`：沒寫就站在那一張接回這一張的連接格）；GAME_DESIGN 第 3 節第 13 條（格式錯誤一律擋下）；dev/adr/0012。
- 實際行為（修之前）：`engine/src/core/grid/model.ts` 的 `sheetProblems`／`specialMapProblems` 只查 `links[].to` 存在、`at` 站得上去，不看對面那一張有沒有接回來、`land` 合不合格。`gridWalk`（`core/grid/walk.ts`）走上連接格時找不到落點（[-1, -1]）或落在牆上、版面外，丟 `Error('地圖 map_b121：s1 接到 s2 的連接格站不上去')`；`Game.gridMove` 只接 `GridBlocked`，原樣丟出去。
- 重現：`engine/tests/whitebox/fixtures/B121-one-way-link-no-land.json`；測試：`engine/tests/whitebox/B121-one-way-link-no-land.test.ts`（修之前會丟上面那一句）。
- 修法（兩層）：
  1. 讀取時：`sheetShapeProblems` 擋 `land` 不是 `[x, y]` 兩個整數；`specialMapProblems` 在兩張圖各自沒問題時，寫了 `land` 的連接格要站得上去。這是格式檢查（防當機），不是內容審核。
  2. 走路時：`gridWalk` 落點站不上去改丟 `GridBlocked('到不了○○：那一邊沒有站得上去的地方。')`，`gridMove` 拒絕、狀態不動，玩家可以走別的路。單向、沒寫 `land` 的連接格不在讀取時擋（既有測試與玩家做的圖裡有不會被走到的單向連接格，整包拒絕太重）；家具這類實例補丁壓在落點上（dev/adr/0020 留給家園的第 ③ 點）也走這一條。
- 跟著改的既有測試：`engine/tests/whitebox/grid.whitebox.test.ts`「連接格換圖」：`land` 站不上去改成讀取時擋下；沒有落點的改成拒絕（原本期待丟一般的錯）。
- 狀態：已修（白箱第 1 批，2026-12-18；編號暫定，待總指揮確認）。
