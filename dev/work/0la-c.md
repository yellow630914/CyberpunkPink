# 0la-C：分段委託裡讀起來像換了地方的段，改配另一張圖

- 來源：`docs/log/DECISIONS.md` 2026-12-19（使用者）「分段委託的地圖（方案甲）」；`dev/待修清單.md` 0la 列。做的人：cpp-data。不提交。
- 最高準則：不因審核處理玩家匯入的東西；這張沒有碰任何匯入處理。
- 做法：新轉換步驟 `tools/import/commission_maps.py`（在 `build_all.py` 的 STEPS，`series.py` 之後），資料表 `tools/import/commission_maps.json`（每筆寫了委託、段、新圖與圖頁、文件出處、理由）。入口照新圖頁的 E 標記重算（避開守衛視線，和 `q_embed._entry_plan` 同一個算法）；原本的目標是 reach 的段，終點換成新圖頁的 X。QUESTS／COMMISSION_TEMPLATES 的原文沒動。
- 結果：13 件委託、25 段；每筆的原圖→新圖與理由在 `commission_maps.json`。

## 新不變式（4277～4278）

1. （不變式 4277）0la-C-1：`tools/import/commission_maps.json` 列的每一段，正式包裡的現實面就是表上的圖與圖頁、和上一個現實段不是同一張圖頁；圖頁上有那一段需要的標記（每條分支的入口是 E、有遭遇時有守衛崗位 G、reach 目標標記在這張圖上，最後一段護送的終點是 X）。十件單圖護送（蜜糖會、女僕公會、野薔薇、千早、瑪拉、夢露、沈棠、拖車、第二劑、雅各）的每一個現實段都和前一個現實段不同圖頁。測試：`engine/tests/data/0la-c-commission-maps.test.ts`。
2. （不變式 4278）0la-C-2：沒列在表上的段維持原樣：押金（fx_lian_c_1a）第 1 段在倉庫、第 2、3 段在小辦公室，上門的目標在 T2、收走的檢定在保險櫃 T1，門禁密碼的連動還指小辦公室的主管室。測試：同上。

## 順手改的既有測試（資料換了，測試的前提跟著換）

- `engine/tests/features/0ew-4-data.pack.test.ts`：押金第 1 段的期望改成倉庫（入口 E1／E2／E3、G1 站崗、G2 巡邏）。
- `engine/tests/features/0i8-a-commission.test.ts`：憑證跨階段那條，走向 K1 的路上守衛會讓走路停在半途，改成每趟處理遭遇卡與戰鬥、站上 K1 才停。
- `engine/tests/features/0iw-b.test.ts`：最後「再接一次押金」那段，第 1 段不再是小辦公室，改成走完倉庫那段再驗第 2 段的兩扇門照版面鎖著。
