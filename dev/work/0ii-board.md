# 0ii：牆報板在正式包列不出「看牆報」

- 交給：總指揮驗證、提交（子代理不提交）。
- 最高準則：不審核、不處理玩家匯入的任何東西。這張單只碰設計書轉換器、正式包與測試。

## 一、做了什麼

- 根因：`facility_type.board`（ADR 0021 W32、CYBERSPACE 2.3）轉換器從來沒寫過，49 種設施種類沒有一種有。
- `tools/import/facility.py`：SITES 16.4「牆報板與牆報亭」那一列（設施名以「牆報板」開頭，id `notice_board`）寫 `board: true`，出處記在該筆的 `extra.board`（SITES 16.4）。重建 `engine/packs/base/pack.json`，差異只有 `notice_board` 多 `"board":true`。
- 網內的牆報廣場（大街・入港廣場 F1，SITES 13.3、LAYOUTS）本來就是 `notice_board`，不必另寫。
- 沒手改 pack.json、沒動引擎程式（`boardsHere`／`isBoardType` 原本就讀這個欄位）。
- `engine/tests/features/0ct-dive-allow.test.ts` 原本替 `notice_board` 臨時補 `board: true`，改成直接用正式包。

## 二、測試

- `tools/import/tests/test_0ii.py`（5 條）
- `engine/tests/features/0ii-board-formal.test.ts`（3 條）

## 三、新不變式（3200～3202）

1. 3200：轉換器讀 SITES 16.4「牆報板與牆報亭」，`notice_board` 寫 `board: true`、別的設施種類不寫，出處記在 `extra.board`。測試：`tools/import/tests/test_0ii.py`。
2. 3201：正式包至少一種設施種類有 `board: true`，`notice_board` 是。測試：`test_0ii.py`、`0ii-board-formal.test.ts`。
3. 3202：站在正式包的牆報板（現實：天井市場、中城段・北的 F7；網內：入港廣場 F1）上，格子的「這裡」列得出「看牆報」（`quest.board`），沒有貼文時灰掉並說原因；站在別的設施不列。測試：`0ii-board-formal.test.ts`。

## 四、待使用者決定

- 正式包兩條 `board` 線（`pth_streamer`：`b_kabuki42_upper`；`fc_nectar`：`b_rustbelt_east_gate`）的 `start.block` 指到的街區沒有牆報板設施，所以這兩則貼文在任何板上都不會出現。要在那兩塊街區補牆報板（SITES 的街區表與設施），或改成 `district`（整區每一塊板都貼）。
- 「暗礁的牆報」（SITES 13.4 節）現在是 `landmark`（0cr 第二批尚未做），不是牆報板；做的時候改成 `notice_board` 就會自動有。
