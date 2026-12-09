# IMP-61：正式世界的家具（待修清單 0y）
- 交給：cpp-data
- 目標：正式包有家具（床、淋浴設備、儲物、工作台、直播桌、手術椅、接入艙……），商店買得到。
- 規格出處：DOWNTIME 7.4（佔地）、7.5（家具表）、7.7（儲物）；DATA 第 13 節 `item.furniture`；engine/src/features/home/furn.ts（`furnProblems`）；示意世界 `ui/src/data/demo/home.ts` 的 `HOME_FURNITURE`。
- 可以改的路徑：docs/content/FURNITURE.md、tools/import（furniture.py、build_all.py、tests）、engine/tests/long。

## 做了什麼

- docs/content/FURNITURE.md（新）：31 件家具的表（id、名稱、功能、舒適、佔地、其他、風格、價格、賣的店、說明、依據）。7.5、7.7 表上有的數字照表；佔地與欄位照示意世界；兩者都沒有的標「補」。
- tools/import/furniture.py（新，build_all 在 world_shop 之後）：讀上面那份，在 item 加 `furniture` 欄位（類別 misc、貿易類別 furniture、標籤 furniture、legal free、size 1），並把每件掛進「賣的店」的 `shop.fixed`；每一筆有出處（item.src.json 的 doc、section、line、basis；shop.src.json 的 `fixed_furniture`）。
- docs/systems/DOWNTIME.md 7.5：加一行指向 FURNITURE。
- tools/import/tests/test_imp61.py（7 條）、engine/tests/long/formal-furniture.test.ts（3 條）。

## 家具清單（31 件）

- 床：折疊床墊 40、蜂巢折疊壁床 120（補）、上下鋪 250（補）、膠囊床艙 300、和室被褥組 500、雙人床 600、水床 1,500、企業記憶床墊 3,500（補）、高訂四柱床 8,000、醫療床 3,000（補；`bed`＋`surgery`）。
- 座位與裝飾：沙發 500、投影窗 400、植物（真的）200、仿真植物 30、偶像周邊牆 150、霓虹招牌 120。
- 功能：廚房組 800、機械工作台 3,000、手術椅 6,000、整備架 12,000（只放車庫）、培養槽 5,000、接入艙 4,000、直播桌 1,500、充電座 300、拘束架 800（成人向）、淋浴設備 200（固定設備，價格補）。
- 儲物：置物箱 40、衣櫃 180、鐵皮櫃 400、倉庫貨架 600（只放倉庫與後場）、保險箱 1,500。
- 十四種功能（bed、workbench、surgery、netpod、stream、storage、safe、restraint、mechrack、kitchen、seat、decor、charger、tank）每種至少一件。

## 近似與暫定

- 家具行（`furniture_store`、`furniture_store_cash`）種類存在，但**正式世界沒有任何一間家具行**（街區版面沒有這種設施，shop 由設施產生），所以家具改掛在 7.5 寫的地點的同處或隔壁的現有店（`fixed`，不看店的種類與等級）：天井市場的兩間攤位、千本通→神社坡的參道攤販、電器街四間、刀巷兩間、四十二番街的精品店與帶子街、玻璃岸的高級訂製店、薔薇驛的交易棚等（見 FURNITURE 第 5 節）。屋頂村、熔爐、蜜腺診所沒有店，用就近的。
- 價格 ≤ 600 的 1 級家具也會被所有市場攤販與月台市集每天隨機上架（`grade_max` 1）。
- 等級照價格分帶（≤600 為 1、≤3,000 為 2、≤8,000 為 3、其餘 4；暫定）。
- 沒寫進欄位的效果：膠囊床艙的「隔音」、真植物的「要澆水」（`furniture` 格式沒有這兩個欄位，不補）。
- `stock_by_category.misc` 是 [20, 20]，家具屬 misc，所以每種每天上架 20 件（沒有改規則表；平衡時看要不要用 `stock_by_tag` 蓋掉）。

## 驗收

- `python3 -I tools/import/build_all.py` 跑兩次，pack.json 逐位元組相同。
- `check-pack`：0 error。
- import unittest 869 條全綠（含 test_imp61 七條）。
- engine long：formal-furniture 3 條過（買折疊床墊 → 擺進四號塔一級主室 (1,1) → 站 (2,1)，hereUses 有 sleep → 睡一覺）。
- docs/check.py：0 個問題。

## 交回：要總指揮決定的

1. **開局有沒有床**：DOWNTIME 7.1、7.2、CHARACTER 2.3 與建角白給清單都沒寫，所以不給（開局家裡是空的，睡覺不靠床）。要不要送一張折疊床墊、一組淋浴設備？（送的話是出身資料的 `kit_free` 或開家時寫進 `HomeState`，後者要改引擎。）
2. **家具行**要不要補成設施：現在家具掛在別的店上；要正規做法得在 LAYOUTS（街區版面）與 SITES 加 `furniture_store` 設施（天井市場、千本通、玻璃岸），那兩份不在這張單的範圍。
3. 補的款式（蜂巢折疊壁床、上下鋪、企業記憶床墊、醫療床）、淋浴設備的價格 200、補的佔地與等級分帶，請看一眼或交給平衡。

## 總指揮審定（2026-12-09）

收下。
- 家具掛在現有店上，可以接受。正式的家具行設施併入 0r 的範本或名店階段，記在待修 0y 的後續。
- 開局送不送床：問使用者。
- 上架數量、補的款式與價格：交平衡。
