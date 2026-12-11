# 0gh：四十二番街與熔爐補槍店

- 狀態：做完（2026-12-11），待總指揮驗收與重建 `pack.json`；不 commit。
- 來源：使用者 2026-12-11 裁決補上；接 0gd（`dev/work/0gd-gun-shops.md` 第四節）。
- 規格出處：TRADE 2（槍店列）；SITES 3 節、6 節、16.1、16.6；LAYOUTS 1.1、3.5、4.4、11.2；DISTRICTS 4（下城段「便宜、雜亂、什麼都有」）。

## 一、兩間店

| | 四十二番街 | 熔爐 |
|---|---|---|
| 位置 | 下城段 `b_kabuki42_lower` F10（8,7） | 倉庫區 `b_oldport_warehouse` F8（10,7） |
| 名字 | 軍火行（暫定） | 熔爐的軍火檯（暫定） |
| 種類 | `gun_shop` | `gun_shop_cash` |
| 營業 | 上午～深夜（種類預設） | 夜晚：prime、late（SITES 16.1「熔爐只開夜晚」，沿用夜市碼頭 F6 的寫法） |
| 收現金 | 不收（TRADE 2 只寫熔爐等收） | 收（TRADE 2 資料的寫法） |
| shop id | `s_kabuki42_lower_f10` | `s_oldport_warehouse_f8` |

## 二、改了什麼

- `docs/content/LAYOUTS.md`：3.5 下城段加 F10、(8,6) 開成街面；4.4 倉庫區加 F8、(10,6) 開成街面；11.2 加一句說明（2F 沒有商店格，槍店在門外）。
- `docs/world/SITES.md`：3 節下城段設施、6 節倉庫區設施、16.1 槍店列的地點、16.6 個別的店加一列（熔爐軍火檯 prime、late）。
- `docs/systems/TRADE.md`：2 節槍店列的例與收現金欄。
- `tools/import/dict/facility_names.json`：`軍火行`、`熔爐的軍火檯` → `gun_shop`（exact、basis override、notes）。
- `tools/import/dict/shop_places.json`：`cash_variants` 那筆 `b_oldport_forge`（世界包沒有，0gd 已指出）改 `b_oldport_warehouse`。
- `tools/import/tests/test_world.py`：COUNTS shop 53 → 55；`test_gun_shops_per_spec` 改四間；`tools/import/tests/test_0r5.py`：OPEN 加熔爐軍火檯、`open` 數 21 → 22。

## 三、暫定與要回報的

1. **F 編號要照讀取順序連號**（引擎規則；第一次放在街面中段時轉換器報「F4 寫的位置和版面不一樣」），所以新格只能放在讀取順序最後；兩處的最後一格後面都是實心牆，各把一格牆開成街面（下城段 (8,6)、倉庫區 (10,6)）讓新格走得到。既有 F 編號、座標、入口都沒動。
2. **熔爐的店開在街區，不在要地裡**：LAYOUTS 1.1 規定要地不畫 `F`，`shop` 資料又只從街區設施轉，所以放在熔爐大門旁的倉庫區街區。SITES 6.1 的 2F 黑市（E1 側門、G1 貨主）沒動。若要「進熔爐 2F 才買得到」，需要引擎或轉換器支援要地內的商店，這張單不做。
3. 店名與四十二番街落在下城段都是我挑的（原文沒有）；SITES 3 節沒寫槍店在哪一段。
4. 熔爐軍火檯沒有加後台勢力（TRADE 6.1「熔爐是無宿眾」，但槍店不是黑市，規格沒寫這間要看好感）；要加是 `dict/shop_places.json` 的 `backers` 一行。
5. 四十二番街那間不收現金（規格沒寫）；「不問來歷」不等於收現金，不推論。
6. LAYOUTS 第 15 節「第一批的數量」表是歷史數字（下城段的 F 欄本來就和 3.5 節對不上），沒有動。

## 四、驗證

- 隔離快照（`git archive HEAD` 展開，套上本單的改動；另一份純 HEAD 當基準；各跑完整 `python3 -I tools/import/build_all.py`；沒有動主工作區的 `pack.json`）：
  - 與基準相比只有：`shop` 多 2 筆（上表兩間，種類如上）、`block` 兩筆（`b_kabuki42_lower` 多 F10、`b_oldport_warehouse` 多 F8）、`special_map` 兩筆（這兩張的版面）；其餘 kind 零差異；shop 53 → 55，槍店共四間（蜂巢 F7 與夜市 F6 與熔爐為 `gun_shop_cash`，下城 F10 為 `gun_shop`）。
  - 「主角的單位」0 處。
  - `npm run check-pack -- --mode base packs/base/pack.json`：ok、errors 0、5400 筆全部套用、problems 空（warnings 1017 是既有的欄位未填）。
  - `cd tools/import && python3 -m unittest discover -s tests`：1145 個全過。
- `python3 tools/docs/check.py`：0 個問題。

## 五、不變式

- 3009：正式世界的槍店共四間：蜂巢東側 F7、夜市碼頭 F6、倉庫區 F8（熔爐軍火檯，只開夜晚）皆為 `gun_shop_cash`，四十二番街下城段 F10 為 `gun_shop`。
