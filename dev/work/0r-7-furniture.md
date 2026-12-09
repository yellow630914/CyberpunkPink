# 0r-7-furniture：家具行（待修 0y 的剩餘部分）

- 交給：cpp-data。狀態：做完（2026-12-09），沒有 commit、沒有 stash。
- 目標：正式世界開一到兩間家具行（`furniture_store`），貨架放 FURNITURE.md 的家具。
- 規格出處：FURNITURE.md 第 7 節（新）、SITES 16.1、16.6、17.5 節、LAYOUTS 2.1、17.3 節、TRADE 2 節（天井市場收現金）。不變式 2808～2811。

## 做了什麼

1. **開兩間**（街區版面加一格 F，編號排在最後，前面的 F 不動）：
   - `b_hive_atrium` F10 (10,7)「天井家具行」：天井市場，shop `s_hive_atrium_f10`，轉換器自動用 `furniture_store_cash`（TRADE 2 節「天井市場收」）。
   - `b_sakuramachi_denki` F10 (9,6)「櫻町家具行」：電器街，shop `s_sakuramachi_denki_f10`，`furniture_store`。
   - 兩間用種類的預設：店面範本 `map_fac_shop`、店員（無名）、上午～下午營業；不寫自己的 open／map／staff。
2. **貨架**（FURNITURE.md 第 7 節的表，轉換器 `furniture.py` 讀）：電器街「全部」（31 件）、天井市場「等級 1」（價格 ≤ 600，18 件）。除固定的，店還照商品池每天隨機抽。**只在家具行賣的：沒有**，31 件原本都掛了現有的店，第 2～4 節「賣的店」沒動。
3. 改的檔：`docs/content/LAYOUTS.md`（兩張街區圖與 F 表）、`docs/world/SITES.md`（兩個街區列、16.1 節家具行列，原地改字不增減行，世界書行號沒動）、`docs/content/FURNITURE.md`（第 1 節一句、新第 7 節）、`tools/import/dict/facility_names.json`（兩個名字）、`tools/import/furniture.py`（讀第 7 節）、`tools/import/tests/test_0r7.py`（新）、`tools/import/tests/test_world.py`（shop 數 50 → 52）、`engine/tests/data/0r-7-furniture.test.ts`（新）、`dev/invariants.md`、`dev/待修清單.md`（只動 0y）、重建 `engine/packs/base/pack.json`。
4. pack.json 差異：shop +2、block 2 筆（多一個 F10）、special_map 2 筆（街區版面）。其他不動。

## 測試

- `build_all.py` 兩次 pack.json 逐位元組相同；`check-pack` 0 error。
- `python3 -I -m unittest discover -s tools/import/tests -t tools/import`：920 條全過。
- vitest：`0r-5-data`、`0r-6-named`、`0r-7-furniture` 99 條全過；tsc 沒有 0r-7 的錯。
- long：formal-furniture、formal-home-sleep、formal-npcs、formal-npc-home、formal-board 全過（5 檔 34 條）。
- `python3 tools/docs/check.py`：0 個問題。
- 既有測試只改一處：`test_world.py` COUNTS 的 shop 50 → 52（預期因為多兩間店）。

## 給總指揮

- 店員是無名的店員，沒有具名的店主；要不要給家具行一位具名的人，由 npcs 那邊決定（我沒碰）。
- 千本通、玻璃岸的展示間（SITES 16.1 原寫）沒開；高訂四柱床現在電器街也買得到。
- 天井市場的 F10 擠在 F9 與 E4 之間（相鄰格）；位置要不要換，由版面再調。
- LAYOUTS 末尾總表天井市場一列（設施 10、出口 4）本來就是舊數字，沒改。
