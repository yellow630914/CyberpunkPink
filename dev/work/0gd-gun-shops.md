# 0gd：補齊規格裡的槍店

- 狀態：做完（2026-12-10），待總指揮驗收與重建 `pack.json`；不 commit。
- 來源：0fu 的第六節第 1 點（`dev/work/0fu-start-weapon.md`）。
- 規格出處：TRADE 第 2 節（商店種類表「槍店」列、資料的寫法）；SITES 16.1 節（槍店列）、16.6 節（營業時段）；LAYOUTS 2.4 節（蜂巢東側）、11 節（熔爐）；DISTRICTS 蜂巢、四十二番街各街區。

## 一、規格寫了什麼

| 地點 | 出處 | 種類 | 收現金 |
|---|---|---|---|
| 四十二番街 | TRADE 2「槍店」列；SITES 16.1 | 槍店 | 沒寫（只寫熔爐收）|
| 舊港熔爐 | 同上；SITES 16.1「熔爐只開夜晚」 | 槍店 | 收（`gun_shop_cash`）|
| 蜂巢東側（TRADE 寫「軍品店」，SITES 16.1 寫「星旗零件黑市」）| 同上 | 槍店 | 沒寫 |
| 夜市碼頭二手武器攤 | TRADE 2「暫定，0f9」；SITES 16.6 F6 | 槍店 | 收（0f9 已做）|

SITES 16.1 黑市列的地點是夜市碼頭、熔爐、地下層、帶子街簾子後，**沒有蜂巢東側**。

## 二、資料原本有什麼

- 夜市碼頭 F6：`gun_shop_cash`（0f9）。
- 蜂巢東側 F7「星旗零件的黑市」：`tools/import/dict/facility_names.json` 依名字裡的「黑市」寫成 `black_market`，與 SITES 16.1 對不上。這就是 0fu 說的「蜂巢東側那間是黑市」的來源。
- 熔爐：`dict/shop_places.json` 的 `cash_variants` 有一筆指 `b_oldport_forge`，但**世界包沒有這個街區**（熔爐是要地 `st_forge`，不是街區）；那一筆永遠不會命中，沒有作用。
- 四十二番街：七個街區的設施格沒有一格是槍店或武器店。

## 三、改了什麼

只改一格：蜂巢東側 F7 的設施種類 `black_market` → `gun_shop`（版面格、名字、座標都不動；`s_hive_east_f7` 因此轉成 `gun_shop`）。

- `tools/import/dict/facility_names.json`：`exact["星旗零件的黑市"]` 改 `gun_shop`，並加 `notes` 寫出處與原因。
- `tools/import/tests/test_world.py`：新增 `test_gun_shops_per_spec`（正式資料裡槍店剛好兩間：蜂巢東側 F7 `gun_shop`、夜市碼頭 F6 `gun_shop_cash`；F7 的設施種類是 `gun_shop`）。`COUNTS` 不變（shop 仍 53、block 仍 70：只是換種類，沒有新增筆）。
- 營業時間：`gun_shop` 預設（SITES 16.6）上午～深夜（morning、noon、afternoon、prime、late），F7 沒有個別規則；結果蜂巢東側全天除清晨外都開，不再只有夜晚。
- 收什麼：`gun_shop` 種類（賣武器、彈藥、零件、護甲；收武器、護甲、零件；I～III 級；掃登記類）。

## 四、沒有補的（要先回報，不編版面）

1. **四十二番街**：LAYOUTS 3.1～3.6 的街區版面沒有任何一格寫槍店，SITES 16.1 也沒說是哪一段。沒有對應設施格，**不補**。要補需要使用者或總指揮決定放在哪一段、版面上哪一格（例：下城段、上城段各有可替換的 `landmark`／當舖，但這是編版面）。
2. **熔爐**：要地 `st_forge` 的 2F 黑市（LAYOUTS 11.2）只有入口 E1 與貨主 G1，沒有商店設施格；SITES 6.1 寫的是「義體的黑市」，也不是槍店。設施格要加在要地版面，不在街區轉換器的範圍。**不補**。TRADE 2「熔爐收現金」目前沒有落到任何一間店。

## 五、暫定與要裁決的

1. **蜂巢東側 F7 改槍店（我做的決定）**：依 SITES 16.1 槍店列與 TRADE 2「軍品店」。名字仍是 LAYOUTS 的「星旗零件的黑市」（原文沒有別的名字；玩家可見名稱照原文，潤色交給 AI）。QUESTS 4a「星旗的骨架」的地點只寫 `block` 蜂巢・東側，不依賴店的種類。
2. **蜂巢東側 F7 收現金**（使用者 2026-12-11 裁決，原本照規格不收）：`dict/shop_places.json` 的 `cash_variants` 加 `b_hive_east`，TRADE 2 收現金欄同步；開局在蜂巢、錢全是現金晶片的玩家在蜂巢就買得到第一把槍。四十二番街與熔爐補槍店另開 0gh（使用者裁決補上）。原文：：TRADE 2 只有熔爐收（夜市碼頭是 0f9 暫定）。所以**開局在蜂巢、錢全是現金晶片的玩家，仍然在蜂巢買不到第一把槍**（槍店不收現金晶片）；這張單只讓他不必挑夜晚、且可用登記帳戶買。如果要讓蜂巢開局真的買得到，需要裁決：F7 改 `gun_shop_cash`（`dict/shop_places.json` 的 `cash_variants` 加一筆 `{"type": "gun_shop", "to": "gun_shop_cash", "blocks": ["b_hive_east"]}`，一行，並同步 TRADE 2 的收現金欄）。我沒有做，因為規格明寫只有熔爐收。
3. 夜市碼頭 F6 的營業時間（prime、late）與收現金維持 0f9 的暫定不動。

## 六、驗證

- 隔離快照（HEAD 的 docs／tools／engine，不含別人未提交的修改；`scratchpad/base` 與 `scratchpad/mine` 各跑一次完整 `python3 -I tools/import/build_all.py`）：
  - 基準重建的 `content` 與 HEAD 的 `pack.json` 完全相等；
  - 加了我的改動後，與基準相比**只有兩筆不同**：`b_hive_east` 的 F7 設施種類、`s_hive_east_f7` 的種類（`black_market` → `gun_shop`）；各種類筆數不變（shop 53、block 70、shop_type 22）；
  - 「主角的單位」0 處；「四號塔的單位」以引號整串的名字數是 7（`四號塔的單位` 4、`（1 級）`、`（2 級）`、`（一級據點）` 各 1；用子字串 grep 會多算兩處「蜂巢四號塔的單位」，共 9，基準與 HEAD 一樣）；
  - `npm run check-pack -- --mode base packs/base/pack.json`（快照內）：5398 筆全部 ok、problems 空。
- Python 測試：快照內 `cd tools/import && python3 -m unittest discover -s tests` 結果：1145 個全過（主工作區的 `tools/import/out/` 沒重建，所以主工作區跑新測試會因舊的 out 而紅，重建後才會過）。
- 沒有動 `engine/packs/base/pack.json`；總指揮要重建請用 HEAD 快照做法（先確認別的 session 的未提交設計書修改要不要一起轉進來）。

## 七、不變式

- 不變式 3008：正式世界的槍店（`gun_shop`、`gun_shop_cash`）位置與 TRADE 2／SITES 16.1 一致：蜂巢東側 F7、夜市碼頭 F6 各一間；沒有版面格的地方（四十二番街、熔爐）不憑空生成。
