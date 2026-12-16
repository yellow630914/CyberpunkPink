# 0ij-B：地圖與內容的後續（環礁員工區的固定子網、白石門的店、療養院與二手車行）

- 交給：總指揮驗證、提交（子代理不提交）。`ui/src/stores/engine.ts` 沒動。
- 最高準則：不審核、不處理玩家匯入的任何東西。所有角色是成年人，沒有血腥、沒有懷孕。
- 範圍：dev/work/0ct-followup.md 留下的 ②（固定子網沒有 `net_map`）、⑤（白石門的店；使用者 2026-12-11）、加項（使用者 2026-12-12：0cy 拿掉範例世界後，正式世界沒有療養院與二手車行）。

## 一、做了什麼

| 項目 | 做法 |
|---|---|
| ② 環礁員工區的固定子網 | SITES 新 13.10 節（表）列九家企業各一張 `net_map`（`nm_atoll_<企業>`，region `subnet`，faction 是那一家，`map: map_atoll_staff`）與九個潛網點 `ns_atoll_<企業>_staff`（`kind: netrun`、`need: deck`、`setup.fixed`）。手畫的圖是 COMMISSION_MAPS 新 39 節 `map_atoll_staff`（11×5，兩層：員工區、管理區；入口 E、遭遇 f、閘門 g、檔案庫 a、管理區多一個人 p）。`sea_fixed.py` 新 `_atoll_staff` 讀 13.10 節產出 `net_map`、`net_site`；`maps.py` 讓用到網內格子字元的子網圖帶全 `NET_LEGEND`（引擎檢查要求）。環礁四件的 `where` 沒改（`{face: net, fixed: true}`），進員工區每一層都抽得到；街上、前台、一般子網仍抽不到（不變式 1311 不動） |
| ⑤ 白石門的店 | SITES 13.9 新增 `s_atoll_blackspring_f3`（黑泉前台 F3，全天）、移出「沒有做的店」；13.3 黑泉禮拜亭指向 13.6；13.6 黑泉那一列改寫（見第四節）。`dict/net_shops.json` 新規則：黑泉牌、武器與防禦類、不含違禁的構裝 6 件（聖歌 II、聖盾 II～IV、貞潔鎖 III～IV），沒有 SKIN |
| 療養院 | LAYOUTS 27.1 玻璃岸別墅區多 F8「蜜腺療養院的診間」（11,6），型別 `sanatorium`；大門 F3 仍是地標（進出口、關門時段不影響）。`facility_names.json` 補名字對應。SITES 第 7 節別墅區列補「診間」 |
| 二手車行 | LAYOUTS 28.1 鏽帶東門外多 F9「二手車行」（11,7），型別 `used_car_lot`。SITES 東門外列、16.1 `used_car_lot` 列（原「還沒定」）補地點（暫定） |

## 二、改了哪些檔案

- 設計書：`docs/world/SITES.md`、`docs/content/LAYOUTS.md`、`docs/content/COMMISSION_MAPS.md`
- 轉換器與字典：`tools/import/sea_fixed.py`、`tools/import/maps.py`、`tools/import/dict/net_shops.json`、`tools/import/dict/facility_names.json`、`tools/import/dict/districts.json`（自動，來源行號）
- 正式包：`engine/packs/base/pack.json`（shop 79、net_map 9（新）、net_site 32、special_map 197、block 86；`lore_entry` 仍 328）
- 測試：新 `engine/tests/features/0ij-b-places.test.ts`、`tools/import/tests/test_0ij_b.py`；調數字 `test_world.py`、`test_layouts.py`、`test_net_shops.py`、`test_converters_net.py`

## 三、新的不變式（待編號；各自的測試）

1. （3355）正式世界走得到療養院的診間：玻璃岸別墅區 F8 是 `sanatorium`，站在 F8（白天）`bodyworkHere` 成立，站在大門 F3 與街上不成立；正式包裡擺 `sanatorium` 的只有這一處。測試：`engine/tests/features/0ij-b-places.test.ts`「療養院的診間」、`test_0ij_b.py::test_sanatorium_and_used_car_lot_placed`
2. （3356）正式世界走得到二手車行：鏽帶東門外 F9 是 `used_car_lot`，白天 `shopHere` 是二手車行、買 `vh_yozakura_used` 的檢查通過，夜裡打烊，賣新車的加油站不賣二手車。測試：同檔「二手車行」
3. （3357）白石門商店（`s_atoll_blackspring_f3`）只賣黑泉牌的武器與防禦構裝、沒有違禁、沒有鐵處女、沒有 SKIN。測試：同檔「白石門的店」、`test_0ij_b.py::test_blackspring_gate_shop`
4. （3358）環礁四件在員工區的固定子網每一層（九家 × 兩層）抽得到；`where` 不帶 `fixed` 的 `enter_floor`（前台、街上、一般子網）仍抽不到。測試：同檔「環礁員工區的固定子網」
5. （3359）九張 `nm_atoll_*` 各有恰一個潛網點、`setup.fixed` 指得到、`map_atoll_staff` 兩層且圖例是全 NET_LEGEND、企業各不相同。測試：同檔、`test_0ij_b.py`

## 四、等使用者決定的事

1. **白石門賣什麼（規格互相矛盾）**：13.3 說前台櫃台照 13.6 賣，13.6 說後堂的東西不在白石門賣，13.7 又說黑泉構裝在前台與後堂都有。黑泉只有的兩套 SKIN（聖銀儀仗、騎士・聖銀全甲）是後堂限定，鐵處女（身體構裝）也是後堂限定。暫定：賣合法的黑泉武器與防禦構裝 6 件、不賣 SKIN。要不要改清單請裁決。
2. **員工門後面到底是生成的還是固定的**：SITES 13.6 說員工門後面的子網是生成的，EVENTS_CITY 說環礁四件在「固定子網」。我照後者做固定子網（9 張共用一張 2 層小圖），並新增 9 個潛網點入口。13.6 的員工門 F5（地標）還沒接到子網，是否要接、接哪一個入口請決定。
3. **固定子網的等級（grade）**：文件沒寫，暫定全部 3。
4. **圖的版面**：員工區、管理區兩層的版面與遭遇點數是我暫擬的最小版面（沒有規格）；是否要依企業做不同的圖。
5. **二手車行的位置**：文件沒有寫地點。暫放鏽帶東門外（F9；那一塊已有加油站與貨運站，符合「車」的氣氛，且在閱讀順序最後有空位，不必重編 F 號）。薔薇驛沒有尾端空位所以沒選。營業時段沿用型別的白天三段。
6. **療養院診間的位置**：文件只寫了療養院大門（地標）。診間放在別墅區的 (11,6)，與大門分開，免得大門因關門時段擋住進出的任務。是否要改成大門本身就是診間請決定。

## 五、驗證

- `python3 -I -m unittest discover -s tools/import/tests`：1285 項全過（含新的 test_0ij_b）
- `python3 tools/docs/check.py`：67 個檔案，0 個問題
- check-pack：ok、0 錯誤；`lore_entry` 328
- engine `tsc --noEmit`：過
- vitest（tests/data、0ct-*、0ij-b、M7-ts-bodywork、M7-vehicles、M6-net-maps、0cr-sea、shell/0cv、long/formal-block、smoke）：全過，只有一項既有的失敗：`tests/smoke/m6-layers.test.ts` 的「甲二」報 `features/trade/model.ts` 讀了 `actor.ext.deck`。不是這張單造成的（沒碰 engine/src，base 的狀態就是這樣）。
