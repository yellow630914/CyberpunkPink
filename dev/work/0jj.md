# 0jj：測試 session 重驗的引擎與資料小問題

來源：`dev/reports/0s-verify/0jd-0je-misc.md`（2addbca8 重驗）的問題 1、3、5。只改句子與既有資料，不新增系統。

## 問題與改法

1. **店沒開時說話面板還寫「走進去找找」**
   - 原因：0je 的 `inFacilityHere`（`engine/src/features/npcs/cells.ts`）只看人在不在那間設施，不看那間店現在開不開。
   - 改法：新增 `engine/src/features/npcs/hours.ts`（`hoursLabel`、`closedHoursNow`）：營業時間照內容欄位讀（街區 facilities[標記].open，沒寫看種類 facility_type.hours），規矩與說法和 world 的 `facilityOpen`／`hoursText` 一樣（npcs 不 import world，和 fixer、quest 同一個做法）。店沒開時句子是「X在<店名>裡，店現在沒開（營業時間：黃金時段～深夜（19:00～03:00））。」；開著、沒寫營業時間照舊「X在<店名>裡：走進去找找。」。
   - 為什麼雷上午在小賭場：NPCS 14.2 雷「清晨、上午」那一列寫 F4（小賭場）、說明是「胭脂堂小賭場樓上的租屋（近似）」。樓上是他的住處，但 F4 是賭場本身（19:00～03:00 才開）。資料問題，不是行程邏輯。最小改法：那一列的設施改成 `—`（站在中城段・南的街上），說明改「（街上；樓上不是賭場，不照賭場的營業時間）」。19:24 他在福星是出沒表在黃金時段有三筆（過載權重 2、福星 1、帝國座 1）、一天挑一次，不是問題。
   - 其他人：掃正式包，出沒表的時段不在設施營業時間裡的還有 21 筆（多半是顧店的人 `post: host`，或住處近似成店）；它們現在都會得到「店現在沒開」的句子，不會叫人走進去。沒有逐筆改資料（見回報）。

2. **蜜腺「接受流動體驗」的結果句**
   - 文字：docs/content/QUESTS.md fc_nectar 第 2 點，「一週的流動體驗過去，你的身體輕了一些，也比之前安靜。」改成「流動體驗結束，你的身體輕了一些，也比之前安靜。」（不寫時長；右上時間只過了 15 分鐘）。
   - 句號：設計書本來就有句號，是匯入器 `tools/import/lib/q_lang.py` 的 `parse_outcome` 拆句時把「。」吃掉，整個正式包 811 筆結果小窗的字有 660 筆沒有句號。改成敘述句尾補回句號（已有句尾標點的不補；句尾接著「（工單…設計備註）」括號時句號放在括號前面）。正式包裡 767 筆任務結果字多了句號，其餘不變。
   - 連帶：`tools/import/tests/test_0bt.py`、`test_0da.py`、`test_player_text.py` 的期望字句尾多一個句號。

3. **中城段・北街區圖上看不到半夢的門**
   - 查證：資料與地圖都有。`map_b_kabuki42_mid_north` 的 F1 在 (1,1)（左上角）、名字「半夢」、可走；街區的 facilities.F1 是 doll_house「半夢」。0je 的測試也用 `doorOf` 走到這一格。
   - 原因：街區圖有視野（只畫看過的格子，sight 5）。從東邊（中城段・南）進來落在 (12,4)，看得到 x ≥ 7；半夢在最左上角（x=1），還沒走到的格子不畫。不是資料缺漏。沒有改。

## 不變式（3650～3652）
- （3650）人在這一塊街區的設施裡、那間店現在沒開時，說話面板的原因句是「<名>在<設施名>裡，店現在沒開（營業時間：…）。」，不叫人走進去；營業時間的字與 world 的 `hoursText` 一字不差；開著的店照舊「走進去找找」。測試：`engine/tests/features/0jj-closed-hint.test.ts`（前兩個 it；第四個 it 逐種比對 hoursText）。
- （3651）雷清晨與上午的出沒表不寫小賭場那一間（站在中城段・南的街上），不在打烊的店裡。測試：`engine/tests/features/0jj-closed-hint.test.ts`（第三個 it）。
- （3652）匯入器把設計書結果敘述的句號補回：結果的字句尾有句號（已有句尾標點的不補），蜜腺「接受流動體驗」的結果句是「流動體驗結束，你的身體輕了一些，也比之前安靜。」。測試：`tools/import/tests/test_0jj.py`。

## 驗證
- engine：`npx tsc --noEmit -p .`；`0jj-closed-hint`、`0je-place-text`、任務相關測試與分層檢查通過。
- 匯入：`python3 -I -m unittest discover -s tools/import/tests`（1339 個）通過；`python3 tools/docs/check.py` 0 個問題。
